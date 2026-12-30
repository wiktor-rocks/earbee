// Downloads a song or a video from a link (YouTube, or any site yt-dlp
// supports) for the page. It runs in the main process: the page is
// sandboxed and has no network access. The page reaches it through
// preload.js (window.earbee).
//
//   yt-dlp    Does the downloading. Fetched from its GitHub releases on first
//             use into <userData>/bin, checked against the release's SHA-256
//             list, and compared with the newest release's at most once a
//             day (update), because YouTube changes often and old copies
//             stop working. A newer one is fetched the same way; the search
//             or download waits a minute for it at most. For YouTube
//             it needs a JavaScript runtime: Electron's own binary, run as
//             Node (ELECTRON_RUN_AS_NODE). So the packaged app keeps the
//             runAsNode fuse on (package.json, build.electronFuses).
//   Formats   Audio: the best audio stream (AAC if there is one). Video: the
//             best picture up to the height set in Settings (1080p unless
//             changed; H.264 where there is one) plus the best audio, as two
//             files; joining them in yt-dlp would need ffmpeg.
//   Joining   Mediabunny copies the streams, without re-encoding, into one
//             ordinary file in the folder set in Settings (by default
//             ~/Downloads/EarBee): .mp4 for video, .m4a
//             (or .ogg) for audio. Audio is rewritten too, because YouTube's
//             .m4a is a "DASH" file that not every player opens.
//   One link, one video: a playlist or search page gets its first video
//             only (--playlist-items 1); the page shows its title.
//   Search    Keywords instead of a link: a flat search (sources and what a
//             result is: src/search/sources.js), one page of results at a
//             time; their pictures are fetched here and handed to the page
//             as data: URLs, so the page itself never touches the network.
//             A result opens in the browser only if it links to a source.
//   Chapters  The ones the uploader gave the video come back with the file
//             ([tb-chapters], from the same run), for the page to add as
//             marks.
//   Progress  Sent to the page as { stage, part, parts, fraction, eta,
//             title }: "setup" (fetching yt-dlp), "update", "download",
//             "join".
const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const searchSources = require("../src/search/sources.js");
const { VIDEO_HEIGHTS } = require("../src/prefs/index.js");
const { singleFileFormats } = require("../src/core/media.js");
const { fetchFile, diskProblem, HttpError, NO_SPACE, STALL_MS } = require("./fetch-file.js");

const RELEASES = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/";
const UPDATE_EVERY_MS = 24 * 60 * 60 * 1000;
const RETRY_UPDATE_MS = 60 * 60 * 1000; // after a check that failed
const UPDATE_WAIT_MS = 60_000; // how long a search or download waits for an update
const PLACE_ATTEMPTS = 5; // tries at putting a new yt-dlp in place (see putInPlace)
const STALE_WORK_MS = 24 * 60 * 60 * 1000; // a work folder this old was left behind
const START_ATTEMPTS = 5; // tries at starting yt-dlp while its file is busy (see run)

// yt-dlp format selectors: "a/b" means a, else b; "x,y" downloads both.
const AUDIO_FORMAT = "ba[ext=m4a]/ba";
// The best picture at most `maxHeight` tall, H.264 if there is one (the
// lightest to decode), plus the best audio. YouTube has H.264 only up to
// AVC_MAX, so above it the best taller picture comes first (VP9 or AV1):
// otherwise asking for 1440p or 2160p would always get the 1080p H.264.
const AVC_MAX = 1080;
const upTo = (height) => `bv[vcodec^=avc1][height<=${height}]/bv[height<=${height}]`;
const videoFormat = (maxHeight) =>
  maxHeight > AVC_MAX
    ? `bv[height<=${maxHeight}][height>${AVC_MAX}]/${upTo(AVC_MAX)}/bv,${AUDIO_FORMAT}`
    : `${upTo(maxHeight)}/bv,${AUDIO_FORMAT}`;
const formatFor = (kind, maxHeight) => (kind === "video" ? videoFormat(maxHeight) : AUDIO_FORMAT);
const PARTS = { audio: 1, video: 2 };
// Search results' pictures: fetched here, at most this big and this slow.
const MAX_THUMBNAIL_BYTES = 300 * 1024;
const THUMBNAIL_TIMEOUT_MS = 10_000;
const THUMBNAILS_AT_ONCE = 4;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A file's SHA-256, or null if it can't be read. @param {string} file @returns {Promise<string | null>} */
async function sumOf(file) {
  const hash = crypto.createHash("sha256");
  try {
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  } catch {
    return null;
  }
  return hash.digest("hex");
}

// A failure whose message is written for the user.
class DownloadError extends Error {}

// The user canceled; not shown as an error.
class DownloadCanceled extends DownloadError {
  constructor() {
    super("Canceled.");
  }
}

// The yt-dlp executable for this computer, as named in its releases.
function releaseAsset() {
  const { platform, arch } = process;
  if (platform === "win32") return arch === "arm64" ? "yt-dlp_arm64.exe" : "yt-dlp.exe";
  if (platform === "darwin") return "yt-dlp_macos";
  if (platform === "linux" && arch === "x64") return "yt-dlp_linux";
  if (platform === "linux" && arch === "arm64") return "yt-dlp_linux_aarch64";
  return null;
}

// Only web links, so a "URL" can never be a local file or an option.
function checkUrl(url) {
  let parsed;
  try {
    parsed = new URL(String(url).trim());
  } catch {
    throw new DownloadError("That isn't a link. Paste the address of a YouTube video.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new DownloadError("Only web links (https://…) can be downloaded.");
  }
  return parsed.href;
}

// yt-dlp's last error line, shortened for the user.
function explainFailure(stderrLines) {
  const line = [...stderrLines].reverse().find((text) => text.startsWith("ERROR:"));
  if (!line) return "The download failed.";
  const message = line.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?([\w-]+:\s)?/, "");
  // yt-dlp's own words, or the system's (28: Linux and macOS, 112: Windows).
  if (
    /No space left on device|not enough space on the disk|Disk quota exceeded|Errno 28\b|WinError 112\b/i.test(message)
  )
    return NO_SPACE;
  // Linux, Windows and macOS word "no network" differently.
  const offline =
    /name resolution|getaddrinfo|Name or service not known|nodename nor servname|Failed to resolve|Network is unreachable|timed out/i;
  if (offline.test(message)) {
    return "Couldn't reach the site. Check your internet connection.";
  }
  if (/^Unsupported URL/i.test(message)) return "That link isn't a video that can be downloaded.";
  if (/HTTP Error 403/.test(message)) {
    return "YouTube refused the download (HTTP 403). Try again in a minute; if it keeps happening, YouTube may have changed and the downloader needs its next update.";
  }
  // YouTube does this to some networks (often a VPN's) and to busy ones.
  if (/confirm you.re not a bot/i.test(message)) {
    return "YouTube is asking to confirm you're not a bot, and EarBee can't sign in to YouTube. Try again later, or from another network (with a VPN, try turning it off).";
  }
  // yt-dlp's advice for its command line ("Use --cookies-from-browser …")
  // is no use here, and always comes last.
  return message.replace(/\s*\(caused by .*\)$/, "").replace(/\s*Use --cookies.*$/, "");
}

// The chapters the uploader gave the video ("0:00 Intro, 1:23 Verse…"),
// from yt-dlp's %(chapters)j: [{ start, end, title }], in time order; []
// when there are none ("NA") or they can't be read.
const MAX_CHAPTERS = 500;
function parseChapters(text) {
  let raw;
  try {
    raw = JSON.parse(String(text ?? "").trim());
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const chapters = [];
  for (const entry of raw) {
    const start = entry?.start_time;
    const end = entry?.end_time;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) continue;
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    chapters.push({ start, end, title: title || `Chapter ${chapters.length + 1}` });
    if (chapters.length === MAX_CHAPTERS) break;
  }
  return chapters.sort((a, b) => a.start - b.start);
}

// What yt-dlp printed as JSON ("%(title)j"): the text, or "" for none
// ("NA"). As JSON, and in plain ASCII, so that a line break in a title
// can't start a line of its own, which could pass for another of the lines
// asked for, and so that no system's character set can garble it.
function parsePrinted(text) {
  try {
    return String(JSON.parse(text) ?? "");
  } catch {
    return "";
  }
}

const MAX_ID_LENGTH = 64;
const MAX_TITLE_LENGTH = 150;
// Linux allows a name of 255 bytes, where a Japanese letter takes 3 and an
// emoji 4 or more. The rest is for what's added to the name while saving:
// ".part" here, and ".ebee.<pid>-<time>.tmp" for a project named after the
// song (project-files.js).
const MAX_NAME_BYTES = 220;
const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// `text`, cut to `length` and `bytes` (as UTF-8) at a whole character: not
// inside an emoji, or between a letter and its accents.
function cutText(text, length, bytes) {
  let end = 0;
  for (const { segment, index } of characters.segment(text)) {
    bytes -= Buffer.byteLength(segment);
    if (bytes < 0 || index + segment.length > length) break;
    end = index + segment.length;
  }
  return text.slice(0, end).trimEnd();
}

// A file name made from the video's title, safe on every system: no
// characters a system refuses, not too long, and not one Windows keeps for
// itself ("CON.", whatever follows the dot). The id
// is yt-dlp's: a YouTube id is letters, digits, - and _, but for another
// site it can come from the link itself, so anything else becomes _ (no
// folder, no ..), and a long one is cut. Such an id ends in a hash of the
// whole one: two that differ never give one name, where the second
// download would replace the first.
function fileNameFor(title, id, extension) {
  const clean = String(title)
    .replace(/[\\/:*?"<>|\p{Cc}\p{Cs}]+/gu, " ") // (Cs: half an emoji)
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(con|prn|aux|nul|com\d|lpt\d)\s?\.\s?/i, "$1 ");
  let safeId = String(id).replace(/[^A-Za-z0-9_-]/g, "_");
  if (safeId !== String(id) || safeId.length > MAX_ID_LENGTH) {
    const hash = crypto.createHash("sha256").update(String(id)).digest("hex").slice(0, 8);
    safeId = `${safeId.slice(0, MAX_ID_LENGTH - hash.length - 1)}-${hash}`;
  }
  const rest = ` [${safeId}].${extension}`;
  return (cutText(clean, MAX_TITLE_LENGTH, MAX_NAME_BYTES - Buffer.byteLength(rest)) || "Download") + rest;
}

// Removes work folders older than a day: left behind when the app was
// killed mid-download, or when one couldn't be removed after its download
// (removeWorkFolder; a normal exit or a cancel removes its own).
function removeStaleWorkFolders() {
  try {
    for (const name of fs.readdirSync(os.tmpdir())) {
      if (!name.startsWith("earbee-download-")) continue;
      const folder = path.join(os.tmpdir(), name);
      if (Date.now() - fs.statSync(folder).mtimeMs > STALE_WORK_MS) fs.rmSync(folder, { recursive: true, force: true });
    }
  } catch (error) {
    console.warn("Couldn't clean up old download folders:", error);
  }
}

// Removes a download's work folder, in the background, and never fails
// the download: on Windows a file can't go while it's still open, and
// Mediabunny closes the parts join() read without waiting for it
// (FilePathSource's dispose), so removing the folder at once failed
// ("ENOTEMPTY, Directory not empty") and turned a finished download into
// "The download failed". fs.promises.rm tries again for such errors
// (maxRetries, waiting retryDelay longer each time); a folder that still
// won't go is left for removeStaleWorkFolders.
/** @param {string} work */
function removeWorkFolder(work) {
  fs.promises
    .rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    .catch((error) => console.warn("Couldn't remove a download's temporary folder:", error));
}

/**
 * @param {object} options
 * @param {string} options.binDir      Where yt-dlp is kept.
 * @param {string} options.saveDir     Where finished files go, unless the settings say otherwise.
 * @param {() => { folder: string | null, maxHeight: number }} [options.prefs]
 *   The Downloads settings (prefs-store.js), read at the start of each download.
 * @param {string} [options.ytDlp]     A yt-dlp to use as is (no setup or updates); the tests pass a fake.
 * @param {string} [options.jsRuntime] The Node-compatible runtime yt-dlp uses (default: this Electron).
 * @param {typeof globalThis.fetch} [options.fetch]
 * @param {number} [options.updateWaitMs] How long to wait for yt-dlp's update before going on without it (the tests: less).
 * @param {number} [options.stallMs] When to give up on GitHub, without data (the tests: less).
 */
function createDownloader({
  binDir,
  saveDir,
  prefs,
  ytDlp,
  jsRuntime = process.execPath,
  fetch = globalThis.fetch,
  updateWaitMs = UPDATE_WAIT_MS,
  stallMs = STALL_MS,
}) {
  const managed = !ytDlp;
  const asset = releaseAsset();
  const binary = ytDlp ?? (asset && path.join(binDir, asset.endsWith(".exe") ? "yt-dlp.exe" : "yt-dlp"));
  const fresh = `${binary}.new`; // a newer one, fetched and checked, to be put in its place
  let running = 0; // how many yt-dlp are running
  const updateStamp = path.join(binDir, "yt-dlp-checked");
  let current = null; // the running download: { child, canceled, abort }

  removeStaleWorkFolders();

  /* ---------- yt-dlp itself ---------- */

  // The newest yt-dlp's SHA-256, from its release's list (a small file).
  async function newestSum(job) {
    let sums;
    try {
      const signal = AbortSignal.any([job.abort.signal, AbortSignal.timeout(stallMs)]);
      const response = await fetch(RELEASES + "SHA2-256SUMS", { signal });
      if (!response.ok) throw new HttpError(response.status);
      sums = await response.text();
    } catch (error) {
      throw fetchFailure(job, error);
    }
    const expected = sums
      .split("\n")
      .map((line) => line.trim().split(/\s+/))
      .find(([, name]) => name === asset)?.[0];
    if (!expected) throw new DownloadError(`The downloader isn't available for this system (${asset}).`);
    return expected;
  }

  // Fetches the newest yt-dlp, checked, into `fresh`.
  async function fetchYtDlp(job, expected, onFraction) {
    const partial = `${binary}.part`;
    try {
      const { sha256 } = await fetchFile({
        fetch,
        url: RELEASES + asset,
        file: partial,
        signal: job.abort.signal,
        stallMs,
        onBytes: (received, total) => onFraction(total ? received / total : null),
      });
      if (sha256 !== expected) throw new DownloadError("The downloaded yt-dlp was damaged. Try again.");
      fs.chmodSync(partial, 0o755);
      fs.renameSync(partial, fresh);
    } catch (error) {
      fs.rmSync(partial, { force: true });
      throw fetchFailure(job, error);
    }
  }

  function fetchFailure(job, error) {
    if (job.canceled) return new DownloadCanceled();
    if (error instanceof DownloadError) return error;
    if (error instanceof HttpError) return new DownloadError(`Couldn't download yt-dlp (HTTP ${error.status}).`);
    const reason = diskProblem(error) ?? "Check your internet connection.";
    return new DownloadError(`Couldn't download yt-dlp. ${reason}`, { cause: error });
  }

  // Puts a fetched yt-dlp (`fresh`) in the place of the one in use, unless
  // one is running: Windows can't replace a running program, and yt-dlp
  // may still read from its own file. Then it waits for the next search or
  // download. A new .exe can be held for a moment by a virus scanner, so
  // it's tried a few times.
  async function putInPlace() {
    for (let attempt = 1; !running && fs.existsSync(fresh); attempt++) {
      try {
        fs.renameSync(fresh, binary);
        return;
      } catch (error) {
        if (attempt === PLACE_ATTEMPTS) return console.warn("Couldn't put the new yt-dlp in place:", error);
      }
      await sleep(attempt * 100);
    }
  }

  // Makes sure yt-dlp is there and reasonably fresh. A search and a
  // download share one setup, which runs as a job of its own: canceling
  // `job` (e.g. a new search replacing the one that started the setup)
  // only stops waiting for it, so whoever else waits still gets it. Its
  // progress goes to everyone waiting.
  let preparing = null;
  const waitingForSetup = new Set(); // their onProgress
  function prepare(job, onProgress) {
    waitingForSetup.add(onProgress);
    preparing ??= setUp({ child: null, canceled: false, abort: new AbortController() }, (progress) => {
      for (const listener of waitingForSetup) listener(progress);
    }).finally(() => (preparing = null));
    let onAbort;
    const canceled = new Promise((resolve) => {
      onAbort = resolve;
      job.abort.signal.addEventListener("abort", onAbort, { once: true });
    });
    return Promise.race([preparing, canceled]).finally(() => {
      waitingForSetup.delete(onProgress);
      job.abort.signal.removeEventListener("abort", onAbort);
    });
  }

  async function setUp(job, onProgress) {
    if (!managed) return;
    if (!asset)
      throw new DownloadError(`Downloading isn't supported on this system (${process.platform} ${process.arch}).`);
    if (!fs.existsSync(binary)) await updating; // (removed while a new one is on its way)
    await putInPlace();
    if (!fs.existsSync(binary)) {
      onProgress({ stage: "setup", fraction: 0 });
      await fetchYtDlp(job, await newestSum(job), (fraction) => onProgress({ stage: "setup", fraction }));
      await putInPlace();
      if (!fs.existsSync(binary)) throw new DownloadError("Couldn't put the downloader in its place. Try again.");
      checkAgainIn(UPDATE_EVERY_MS);
      return;
    }
    if (updating || !timeToCheck()) return;
    onProgress({ stage: "update" });
    updating = update(job, onProgress).finally(() => (updating = null));
    // A slow one goes on by itself, while the installed copy is used.
    let timer;
    await Promise.race([updating, new Promise((resolve) => (timer = setTimeout(resolve, updateWaitMs)))]);
    clearTimeout(timer);
  }

  // Fetches a newer yt-dlp, if there is one. EarBee does it, not `yt-dlp
  // --update`: that says nothing until it's done, so a slow connection
  // can't be told from a dead one. A failure (offline, GitHub down, a full
  // disk) keeps the copy there is, and it's tried again sooner.
  let updating = null; // the update being fetched; it never fails
  async function update(job, onProgress) {
    try {
      const newest = await newestSum(job);
      if ((await sumOf(binary)) !== newest && (await sumOf(fresh)) !== newest)
        await fetchYtDlp(job, newest, (fraction) => onProgress({ stage: "update", fraction }));
      await putInPlace();
      checkAgainIn(UPDATE_EVERY_MS);
    } catch (error) {
      console.warn("yt-dlp's update failed; using the installed copy:", error);
      checkAgainIn(RETRY_UPDATE_MS);
    }
  }

  // The stamp's time says when yt-dlp was last checked; for a check sooner
  // than a day from now, it's set as much earlier.
  /** @param {number} ms */
  function checkAgainIn(ms) {
    try {
      const at = new Date(Date.now() + ms - UPDATE_EVERY_MS);
      fs.writeFileSync(updateStamp, "");
      fs.utimesSync(updateStamp, at, at);
    } catch (error) {
      console.warn("Couldn't note when yt-dlp was checked:", error);
    }
  }
  function timeToCheck() {
    const age = Date.now() - (fs.statSync(updateStamp, { throwIfNoEntry: false })?.mtimeMs ?? 0);
    return age < -UPDATE_EVERY_MS || age >= UPDATE_EVERY_MS; // (a stamp from the future: the clock was wrong)
  }

  /* ---------- Running yt-dlp ---------- */

  // Runs yt-dlp for `job` (whose cancel kills it), calling onLine for each
  // line it prints to stdout. (It's asked to print in UTF-8, --encoding: on
  // Windows it would use the system's own character set.)
  //
  // Starting it can fail with ETXTBSY ("text file busy") just after the
  // setup wrote it: on Linux, a process started elsewhere at that moment
  // briefly holds the new file open for writing. That passes within
  // milliseconds, so the start is tried again, a little later each time.
  // (spawn() throws this one, rather than reporting it as the child's
  // "error" event the way it does a missing file.)
  async function run(job, args, onLine, timeoutMs = 0) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await runOnce(job, args, onLine, timeoutMs);
      } catch (error) {
        if (error?.code !== "ETXTBSY" || attempt === START_ATTEMPTS || job.canceled) throw error;
      }
      await sleep(attempt * 50);
    }
  }

  function runOnce(job, args, onLine, timeoutMs) {
    const child = spawn(binary, args, {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      windowsHide: true,
      detached: process.platform !== "win32", // own process group, so cancel stops all of it
    });
    job.child = child;
    running++;
    const stderr = [];
    let stdoutRest = "";
    let stderrRest = "";
    const lines = (rest, chunk, each) => {
      const parts = (rest + chunk).split(/\r?\n/);
      const last = parts.pop() ?? "";
      parts.forEach(each);
      return last;
    };
    child.stdout.setEncoding("utf8").on("data", (chunk) => (stdoutRest = lines(stdoutRest, chunk, onLine)));
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderrRest = lines(stderrRest, chunk, (line) => stderr.push(line) > 50 && stderr.shift());
    });
    const timer = timeoutMs ? setTimeout(() => kill(child), timeoutMs) : null;
    return new Promise((resolve) => {
      child.on("error", (error) => {
        stderr.push(`ERROR: ${error.message}`);
      });
      child.on("close", (code) => {
        running--;
        clearTimeout(timer);
        if (stdoutRest) onLine(stdoutRest);
        if (stderrRest) stderr.push(stderrRest);
        resolve({ code, stderr });
      });
    });
  }

  function kill(child) {
    if (child.exitCode !== null || !child.pid) return;
    try {
      if (process.platform === "win32")
        spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
      else process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill();
    }
  }

  /* ---------- Joining ---------- */

  // Copies every track of `inputs` into one file, without re-encoding.
  // Answers the file, and whether it replaced one already there (the same
  // song or video downloaded again: unsaved-downloads.js leaves it alone).
  async function join(inputs, title, id, isVideo, folder) {
    const mb = require("mediabunny");
    const formats = singleFileFormats(mb);
    const opened = inputs.map((file) => new mb.Input({ source: new mb.FilePathSource(file), formats }));
    try {
      const tracks = (await Promise.all(opened.map((input) => input.getTracks()))).flat();
      if (!tracks.length) throw new DownloadError("The download contained no audio or video.");
      const audioCodec = tracks.find((track) => track.isAudioTrack())?.codec;
      const [format, extension] = isVideo
        ? [new mb.Mp4OutputFormat({ fastStart: "in-memory" }), "mp4"]
        : audioCodec === "opus" || audioCodec === "vorbis"
          ? [new mb.OggOutputFormat(), "ogg"]
          : audioCodec === "mp3"
            ? [new mb.Mp3OutputFormat(), "mp3"]
            : [new mb.Mp4OutputFormat({ fastStart: "in-memory" }), "m4a"];

      try {
        fs.mkdirSync(folder, { recursive: true });
      } catch (error) {
        throw new DownloadError(`Couldn't save in ${folder}: ${error.message}. Choose another folder in Settings.`);
      }
      const target = path.join(folder, fileNameFor(title, id, extension));
      // Never anywhere but the download folder itself (fileNameFor makes sure).
      if (path.dirname(path.resolve(target)) !== path.resolve(folder))
        throw new DownloadError("The download's name isn't one EarBee can save.");
      const partial = `${target}.part`;
      const output = new mb.Output({ format, target: new mb.FilePathTarget(partial) });
      const copies = [];
      for (const track of tracks) {
        if (!track.codec) continue;
        if (track.isVideoTrack()) {
          const source = new mb.EncodedVideoPacketSource(track.codec);
          output.addVideoTrack(source, { rotation: track.rotation });
          copies.push({ track, source });
        } else if (track.isAudioTrack()) {
          const source = new mb.EncodedAudioPacketSource(track.codec);
          output.addAudioTrack(source);
          copies.push({ track, source });
        }
      }
      try {
        await output.start();
        for (const { track, source } of copies) {
          const decoderConfig = await track.getDecoderConfig();
          let first = true;
          for await (const packet of new mb.EncodedPacketSink(track).packets()) {
            if (current?.canceled) throw new DownloadCanceled();
            await source.add(packet, first ? { decoderConfig } : undefined);
            first = false;
          }
          source.close();
        }
        await output.finalize();
      } catch (error) {
        await output.cancel().catch(() => {});
        fs.rmSync(partial, { force: true });
        throw error;
      }
      const replaced = fs.existsSync(target);
      fs.renameSync(partial, target);
      return { target, replaced };
    } finally {
      for (const input of opened) input.dispose();
    }
  }

  /* ---------- A download ---------- */

  // One run of yt-dlp: downloads the link's parts into `work`.
  async function fetchParts(link, kind, format, work, job, onProgress) {
    const parts = PARTS[kind];
    let part = 0;
    let title = "";
    let id = "";
    let chapters = null; // from the first part (a video's sound part says it again)
    let height = null; // the picture's, as downloaded (null for audio, or unknown)
    const files = [];
    let movedOn = false; // stopped at the start of a second video
    onProgress({ stage: "download", part: 1, parts, fraction: 0 });
    const { code, stderr } = await run(
      job,
      [
        "--ignore-config",
        "--encoding",
        "utf-8",
        "--no-playlist",
        "--playlist-items",
        "1",
        "--newline",
        "--progress",
        "--no-colors",
        "--fixup",
        "never",
        "--no-js-runtimes",
        "--js-runtimes",
        `node:${jsRuntime}`,
        "--print",
        "before_dl:[tb-id] %(id)j",
        "--print",
        "before_dl:[tb-title] %(title)j",
        "--print",
        "before_dl:[tb-chapters] %(chapters)j",
        "--print",
        "before_dl:[tb-height] %(height)s",
        "--print",
        "after_move:[tb-file] %(filepath)j",
        "--progress-template",
        "download:[tb-progress] %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.eta)s",
        "-f",
        format,
        "-o",
        path.join(work, "part-%(format_id)s.%(ext)s"),
        "--",
        link,
      ],
      (line) => {
        const [tag, ...rest] = line.split(" ");
        const printed = rest.join(" ");
        if (movedOn) return;
        if (tag === "[tb-id]") {
          // Never more than one video, even if yt-dlp moves on to another.
          const next = parsePrinted(printed);
          if (id && next !== id) {
            movedOn = true;
            return kill(job.child);
          }
          id = next;
        } else if (tag === "[tb-title]") {
          part = Math.min(part + 1, parts);
          title = parsePrinted(printed);
          onProgress({ stage: "download", part, parts, fraction: 0, title });
        } else if (tag === "[tb-chapters]") {
          chapters ??= parseChapters(printed);
        } else if (tag === "[tb-height]") {
          // "NA" for the sound part.
          const value = Number(rest[0]);
          if (Number.isInteger(value) && value > 0) height = Math.max(height ?? 0, value);
        } else if (tag === "[tb-progress]") {
          const [done, total, estimate, eta] = rest.map(Number);
          const size = total || estimate;
          onProgress({
            stage: "download",
            part: Math.max(part, 1),
            parts,
            fraction: size ? Math.min(done / size, 1) : null,
            eta: Number.isFinite(eta) ? eta : null,
          });
        } else if (tag === "[tb-file]") {
          // Only ever a file in the download's own folder, whatever it says.
          const file = path.join(work, path.basename(parsePrinted(printed)));
          if (fs.statSync(file, { throwIfNoEntry: false })?.isFile()) files.push(file);
        }
      },
    );
    const ok = code === 0 || (movedOn && files.length === parts);
    return { ok, stderr, files, title, id, chapters: chapters ?? [], height };
  }

  /**
   * Downloads `url` as audio or video into the download folder; returns
   * the file's path and the video's chapters. `maxHeight`, the best video
   * quality the dialog chose, is taken only if it's one Settings offers
   * (VIDEO_HEIGHTS, as it goes into yt-dlp's format); otherwise the
   * setting's.
   * @param {string} url
   * @param {"audio" | "video"} kind
   * @param {(progress: object) => void} onProgress
   * @param {{ maxHeight?: number }} [choice]
   */
  async function download(url, kind, onProgress, choice = {}) {
    if (current) throw new DownloadError("A download is already running.");
    if (!(kind in PARTS)) throw new DownloadError(`Unknown download kind: ${kind}`);
    const { folder = null, maxHeight: setting = 1080 } = prefs?.() ?? {};
    const maxHeight = VIDEO_HEIGHTS.includes(choice.maxHeight) ? choice.maxHeight : setting;
    const format = formatFor(kind, maxHeight);
    const link = checkUrl(url);
    const job = { child: null, canceled: false, abort: new AbortController() };
    current = job;
    let work = null;
    try {
      work = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-download-"));
      await prepare(job, onProgress);
      if (job.canceled) throw new DownloadCanceled();

      // YouTube sometimes refuses a stream link (HTTP 403); a fresh run
      // gets new links, so try once more before giving up.
      let result;
      for (let attempt = 1; attempt <= 2; attempt++) {
        result = await fetchParts(link, kind, format, work, job, onProgress);
        if (job.canceled) throw new DownloadCanceled();
        if (result.ok || !result.stderr.some((line) => line.includes("HTTP Error 403"))) break;
        // A fresh folder: the old one may not be free to remove yet.
        removeWorkFolder(work);
        work = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-download-"));
      }
      const { ok, stderr, files, title, id, chapters, height } = result;
      if (!ok) throw new DownloadError(explainFailure(stderr));
      if (!files.length) throw new DownloadError("The download produced no file.");

      onProgress({ stage: "join" });
      const { target, replaced } = await join(files, title, id, kind === "video", folder ?? saveDir);
      return { file: target, replaced, chapters, height };
    } finally {
      current = null;
      if (work) removeWorkFolder(work);
    }
  }

  /* ---------- Searching ---------- */

  let searching = null; // the running search's job

  /**
   * Searches `sourceId` (src/search/sources.js) for `text`: page 1 is the
   * first PAGE_SIZE results, page 2 the next, and so on. A new search
   * cancels one still running. `more`: a full page came back, so there
   * may be another.
   * @param {string} text
   * @param {string} sourceId
   * @param {number} page
   * @param {(progress: object) => void} onProgress Only while yt-dlp is set up.
   * @returns {Promise<{ results: import("../src/search/sources.js").SearchResult[], more: boolean }>}
   */
  async function search(text, sourceId, page, onProgress) {
    const source = searchSources.sourceById(String(sourceId));
    if (!source) throw new DownloadError(`Unknown place to search: ${sourceId}`);
    const query = searchSources.cleanQuery(text);
    if (!query) throw new DownloadError("Type what to search for.");
    const pageNumber = Number.isInteger(page) && page >= 1 && page <= 20 ? page : 1;
    const first = (pageNumber - 1) * searchSources.PAGE_SIZE + 1;
    const last = pageNumber * searchSources.PAGE_SIZE;

    cancelSearch();
    const job = { child: null, canceled: false, abort: new AbortController() };
    searching = job;
    try {
      await prepare(job, onProgress);
      if (job.canceled) throw new DownloadCanceled();
      const results = [];
      const { code, stderr } = await run(
        job,
        [
          "--ignore-config",
          "--encoding",
          "utf-8",
          "--flat-playlist",
          "--dump-json",
          "--playlist-items",
          `${first}:${last}`,
          "--no-colors",
          "--no-js-runtimes",
          "--js-runtimes",
          `node:${jsRuntime}`,
          "--",
          source.query(query, last),
        ],
        (line) => {
          let entry;
          try {
            entry = JSON.parse(line);
          } catch {
            return; // not a result
          }
          const result = searchSources.normalizeResult(entry, source);
          if (result) results.push(result);
        },
        60_000,
      );
      if (job.canceled) throw new DownloadCanceled();
      if (code !== 0 && !results.length) throw new DownloadError(explainFailure(stderr));
      return { results, more: results.length === searchSources.PAGE_SIZE };
    } finally {
      if (searching === job) searching = null;
    }
  }

  function cancelSearch() {
    if (!searching) return;
    searching.canceled = true;
    searching.abort.abort();
    if (searching.child) kill(searching.child);
    searching = null;
  }

  /**
   * A result's picture as a data: URL, for the page (which never fetches
   * anything itself); null if it isn't a small https image.
   * @param {string} url
   */
  async function fetchThumbnail(url) {
    if (typeof url !== "string" || !url.startsWith("https://")) return null;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(THUMBNAIL_TIMEOUT_MS) });
      const type = response.headers.get("content-type")?.split(";")[0].trim() ?? "";
      if (!response.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) return null;
      if (Number(response.headers.get("content-length")) > MAX_THUMBNAIL_BYTES) return null;
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > MAX_THUMBNAIL_BYTES) return null;
      return `data:${type};base64,${bytes.toString("base64")}`;
    } catch {
      return null;
    }
  }

  function cancel() {
    if (!current) return;
    current.canceled = true;
    current.abort.abort();
    if (current.child) kill(current.child);
  }

  return { download, cancel, search, cancelSearch, fetchThumbnail };
}

/**
 * Answers the page's download requests (see preload.js). The page gets the
 * saved file's URL from `share` (media-files.js), never its bytes: it reads
 * the file from disk in pieces, as it does a file the user opens.
 * @param {import("electron").IpcMain} ipcMain
 * @param {Parameters<typeof createDownloader>[0] & { share: (file: string) => string,
 *   openExternal: (url: string) => unknown, onDownloaded?: (file: string, details: { replaced: boolean }) => void }} options The system
 *   browser (shell.openExternal), for search results; `onDownloaded`, told of each file downloaded.
 */
function handleDownloads(ipcMain, { share, openExternal, onDownloaded = () => {}, ...options }) {
  const downloader = createDownloader(options);

  ipcMain.handle("download:start", async (event, url, kind, maxHeight) => {
    const send = (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send("download:progress", progress);
    };
    try {
      const { file, replaced, chapters, height } = await downloader.download(url, kind, send, { maxHeight });
      onDownloaded(file, { replaced }); // (main.js: an unsaved download, maybe)
      return { ok: true, name: path.basename(file), path: file, url: share(file), chapters, height };
    } catch (error) {
      if (!(error instanceof DownloadError)) console.error("Download failed:", error);
      return {
        ok: false,
        canceled: error instanceof DownloadCanceled,
        error:
          error instanceof DownloadError
            ? error.message
            : (diskProblem(error) ?? `The download failed: ${error?.message ?? error}`),
      };
    }
  });

  ipcMain.handle("download:cancel", () => downloader.cancel());

  // Answers { ok: true, searchId, results, more } or { ok: false, canceled, error };
  // the pictures follow, one "download:thumbnail" { searchId, index, src } each.
  let searchCount = 0;
  ipcMain.handle("download:search", async (event, text, source, page) => {
    const searchId = ++searchCount;
    const send = (channel, message) => !event.sender.isDestroyed() && event.sender.send(channel, message);
    try {
      const { results, more } = await downloader.search(text, source, page, (progress) =>
        send("download:progress", progress),
      );
      // The page ignores pictures for a list it no longer shows.
      sendThumbnails(results, (index, src) => send("download:thumbnail", { searchId, index, src }));
      return { ok: true, searchId, results, more };
    } catch (error) {
      if (!(error instanceof DownloadError)) console.error("Search failed:", error);
      return {
        ok: false,
        canceled: error instanceof DownloadCanceled,
        error: error instanceof DownloadError ? error.message : `The search failed: ${error?.message ?? error}`,
      };
    }
  });
  ipcMain.handle("download:cancel-search", () => downloader.cancelSearch());
  ipcMain.handle("download:open-external", (_event, url) => {
    if (!searchSources.isResultLink(url)) return false;
    openExternal(String(url));
    return true;
  });

  // Fetches the results' pictures, a few at a time, and hands each over as it arrives.
  function sendThumbnails(results, deliver) {
    let next = 0;
    const worker = async () => {
      while (next < results.length) {
        const index = next++;
        const src = await downloader.fetchThumbnail(results[index].thumbnail);
        if (src) deliver(index, src);
      }
    };
    for (let i = 0; i < THUMBNAILS_AT_ONCE; i++) worker();
  }
}

module.exports = {
  createDownloader,
  handleDownloads,
  DownloadError,
  DownloadCanceled,
  checkUrl,
  explainFailure,
  fileNameFor,
  parseChapters,
  videoFormat,
};
