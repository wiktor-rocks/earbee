// The parts of electron/downloader.js that need no network or yt-dlp:
// which links are accepted, how failures are explained, file names; and a
// download with a stand-in yt-dlp whose link was made to do harm.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";

const require = createRequire(import.meta.url);
const {
  checkUrl,
  createDownloader,
  explainFailure,
  fileNameFor,
  parseChapters,
  DownloadError,
} = require("../../electron/downloader.js");
const mb = require("mediabunny");

describe("checkUrl", () => {
  test("accepts web links", () => {
    assert.equal(checkUrl(" https://www.youtube.com/watch?v=abc "), "https://www.youtube.com/watch?v=abc");
    assert.equal(checkUrl("http://youtu.be/abc"), "http://youtu.be/abc");
  });

  test("refuses anything else", () => {
    assert.throws(() => checkUrl("not a link"), DownloadError);
    assert.throws(() => checkUrl("file:///etc/passwd"), /Only web links/);
    assert.throws(() => checkUrl("--exec=rm"), DownloadError);
  });
});

describe("parseChapters", () => {
  test("yt-dlp's %(chapters)j, as a full album prints it", () => {
    const printed =
      '[{"start_time": 0, "title": "Off The Record", "end_time": 190}, {"start_time": 190, "title": "Baddie", "end_time": 343.5}]';
    assert.deepEqual(parseChapters(printed), [
      { start: 0, end: 190, title: "Off The Record" },
      { start: 190, end: 343.5, title: "Baddie" },
    ]);
  });

  test("none, or nothing readable: no chapters", () => {
    for (const text of ["NA", "null", "", "{not json", '{"start_time": 0}', "42", undefined])
      assert.deepEqual(parseChapters(text), [], String(text));
  });

  test("bad entries are left out, missing titles numbered, sorted by start", () => {
    const chapters = parseChapters(
      JSON.stringify([
        { start_time: 30, end_time: 40, title: "  Late  " },
        { start_time: -5, end_time: 10, title: "Negative" },
        { start_time: 20, end_time: 10, title: "Reversed" },
        { start_time: 5, end_time: 5, title: "Empty" },
        { start_time: "1", end_time: 2, title: "Text time" },
        { start_time: 0, end_time: 30 },
        null,
      ]),
    );
    assert.deepEqual(chapters, [
      { start: 0, end: 30, title: "Chapter 2" },
      { start: 30, end: 40, title: "Late" },
    ]);
  });

  test("at most 500", () => {
    const many = Array.from({ length: 600 }, (_, i) => ({ start_time: i, end_time: i + 1, title: `${i}` }));
    assert.equal(parseChapters(JSON.stringify(many)).length, 500);
  });
});

describe("explainFailure", () => {
  const explain = (line) => explainFailure(["[youtube] abc: Downloading webpage", line]);

  test("yt-dlp's reason, without its prefix or cause", () => {
    assert.equal(
      explain("ERROR: [youtube] abc123: Private video. Sign in if you've been granted access"),
      "Private video. Sign in if you've been granted access",
    );
    assert.equal(explain("ERROR: Something odd (caused by <Thing>)"), "Something odd");
  });

  test("no network, however the system words it", () => {
    for (const reason of [
      "[Errno -3] Temporary failure in name resolution",
      "[Errno 11001] getaddrinfo failed",
      "nodename nor servname provided, or not known",
      "[Errno 101] Network is unreachable",
      "Read timed out.",
    ]) {
      assert.match(
        explain(`ERROR: [youtube] abc: Unable to download webpage: <urlopen error ${reason}>`),
        /^Couldn't reach/,
      );
    }
  });

  test("refused streams and unsupported links", () => {
    assert.match(explain("ERROR: unable to download video data: HTTP Error 403: Forbidden"), /^YouTube refused/);
    assert.match(explain("ERROR: Unsupported URL: https://example.com/"), /isn't a video/);
  });

  test("YouTube's bot check, whichever apostrophe yt-dlp prints", () => {
    for (const apostrophe of ["'", "’"]) {
      const message = explain(
        `ERROR: [youtube] abc: Sign in to confirm you${apostrophe}re not a bot. Use --cookies-from-browser or --cookies for the authentication. See  https://github.com/yt-dlp/yt-dlp/wiki/FAQ  for how to manually pass cookies.`,
      );
      assert.match(message, /^YouTube is asking to confirm you're not a bot/);
      assert.doesNotMatch(message, /--cookies|github/);
    }
  });

  test("yt-dlp's command-line advice is left out", () => {
    assert.equal(
      explain(
        "ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate for some users. Use --cookies-from-browser or --cookies for the authentication. See https://github.com/yt-dlp for more",
      ),
      "Sign in to confirm your age. This video may be inappropriate for some users.",
    );
  });

  test("no space left, however the system words it", () => {
    for (const reason of [
      "unable to write data: [Errno 28] No space left on device",
      "unable to open for writing: [WinError 112] There is not enough space on the disk: 'C:\\\\x.part'",
      "[Errno 122] Disk quota exceeded",
    ])
      assert.match(explain(`ERROR: ${reason}`), /^There's no space left on the disk\./, reason);
  });

  test("no ERROR line", () => {
    assert.equal(explainFailure(["WARNING: something"]), "The download failed.");
  });
});

describe("fileNameFor", () => {
  test("safe on every system, with the video id", () => {
    assert.equal(fileNameFor('AC/DC: "Back" <in> Black?', "x1", "m4a"), "AC DC Back in Black [x1].m4a");
    assert.equal(fileNameFor("tab\there\u0007", "x1", "mp4"), "tab here [x1].mp4");
    assert.equal(fileNameFor("   ", "x1", "m4a"), "Download [x1].m4a");
    assert.equal(fileNameFor("a".repeat(300), "x1", "m4a").length, 150 + " [x1].m4a".length);
  });

  test("a long title fits what every system allows, cut at a whole character", () => {
    // Linux: 255 bytes, with what's added while saving (a project's: 31).
    const name = (title) => {
      const made = fileNameFor(title, "dQw4w9WgXcQ", "m4a");
      assert.ok(Buffer.byteLength(made) <= 255 - 31, `${Buffer.byteLength(made)} bytes`);
      assert.ok(made.endsWith(" [dQw4w9WgXcQ].m4a"));
      assert.ok(made.isWellFormed());
      return made.slice(0, -" [dQw4w9WgXcQ].m4a".length);
    };
    assert.equal(name("あ".repeat(30)), "あ".repeat(30));
    assert.match(name("あ".repeat(90)), /^あ{60,}$/);
    assert.match(name("Ж".repeat(130)), /^Ж{95,}$/);
    assert.match(name("कि".repeat(60)), /^(कि){30,}$/, "a vowel sign stays with its letter");
    assert.equal(name("a".repeat(149) + "🎹"), "a".repeat(149));
    assert.match(name("👩‍🎤".repeat(40)), /^(👩‍🎤){15,}$/u);
    assert.equal(name("half \ud83c an emoji"), "half an emoji");
    assert.equal(name(`${"a".repeat(149)} b`), "a".repeat(149));
  });

  test("a name Windows keeps for itself, with a dot after it, loses the dot", () => {
    assert.equal(fileNameFor("CON. Live", "x1", "m4a"), "CON Live [x1].m4a");
    assert.equal(fileNameFor("aux.", "x1", "m4a"), "aux [x1].m4a");
    assert.equal(fileNameFor("Contra. Live", "x1", "m4a"), "Contra. Live [x1].m4a");
  });

  test("the id can't name a folder", () => {
    // A YouTube id as it is; another site's id can come from its link.
    assert.equal(fileNameFor("Song", "dQw4w9WgXcQ", "m4a"), "Song [dQw4w9WgXcQ].m4a");
    assert.equal(fileNameFor("Song", "-_aZ09", "m4a"), "Song [-_aZ09].m4a");
    for (const id of ["../../../Desktop/x", "..\\..\\Desktop\\x", "/etc/x", "C:\\x", "a/b"]) {
      const name = fileNameFor("Song", id, "m4a");
      assert.doesNotMatch(name, /[\\/]|\.\./, id);
      assert.equal(path.basename(name), name, id);
      assert.equal(path.win32.basename(name), name, id);
    }
    assert.match(fileNameFor("Song", "x".repeat(200), "m4a"), /^Song \[x{55}-[0-9a-f]{8}\]\.m4a$/);
  });

  test("ids that differ give names that differ, also once cleaned or cut", () => {
    const name = (id) => fileNameFor("Lesson", id, "m4a");
    assert.notEqual(name("урок-а"), name("урок-б"));
    assert.notEqual(name("a/b"), name("a_b"));
    assert.notEqual(name("x".repeat(64) + "1"), name("x".repeat(64) + "2"));
    assert.equal(name("урок-а"), name("урок-а"));
  });
});

// The stand-in "yt-dlp" is a script made here: it prints as the real one
// does (tests/yt-dlp-print.cjs), with what `say` holds for the link.
describe("a download whose link means harm", { skip: process.platform === "win32" }, () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-download-test-"));
  after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const saveDir = path.join(folder, "saved");
  const ytDlp = path.join(folder, "yt-dlp.cjs");
  const sayFile = path.join(folder, "say.json");
  fs.writeFileSync(
    ytDlp,
    `#!/usr/bin/env node
const fs = require("fs");
const { print } = require(${JSON.stringify(require.resolve("../yt-dlp-print.cjs"))});
const args = process.argv.slice(2);
fs.writeFileSync(${JSON.stringify(path.join(folder, "args.json"))}, JSON.stringify(args));
const { source, filepath, ...info } = JSON.parse(fs.readFileSync(${JSON.stringify(sayFile)}, "utf8"));
const target = args[args.indexOf("-o") + 1].replace("%(format_id)s", "140").replace("%(ext)s", "m4a");
print(args, "before_dl", info);
fs.copyFileSync(source, target);
print(args, "after_move", { filepath: filepath ?? target });
`,
    { mode: 0o755 },
  );
  // `seconds` of AAC packets (nothing decodes them here).
  async function song(name, seconds) {
    const file = path.join(folder, name);
    const output = new mb.Output({ format: new mb.Mp4OutputFormat(), target: new mb.FilePathTarget(file) });
    const source = new mb.EncodedAudioPacketSource("aac");
    output.addAudioTrack(source);
    await output.start();
    const decoderConfig = {
      codec: "mp4a.40.2",
      numberOfChannels: 2,
      sampleRate: 44100,
      description: new Uint8Array([0x12, 0x10]),
    };
    const length = 1024 / 44100;
    for (let at = 0; at < seconds; at += length)
      await source.add(new mb.EncodedPacket(new Uint8Array(64).fill(33), "key", at, length), { decoderConfig });
    await output.finalize();
    return file;
  }
  const durationOf = async (file) => {
    const input = new mb.Input({ formats: [mb.MP4], source: new mb.FilePathSource(file) });
    try {
      return Math.round(await input.computeDuration());
    } finally {
      input.dispose();
    }
  };
  // Every file read meanwhile (Mediabunny opens them with fs/promises).
  const fsp = require("fs/promises");
  async function download(say) {
    fs.writeFileSync(sayFile, JSON.stringify({ id: "abc123", title: "Song", ...say }));
    const opened = [];
    const { open } = fsp;
    fsp.open = (file, ...rest) => (opened.push(String(file)), open(file, ...rest));
    const titles = [];
    try {
      const downloader = createDownloader({ binDir: folder, saveDir, ytDlp });
      const result = await downloader
        .download("https://x.test/song", "audio", ({ title }) => title && titles.push(title))
        .catch((error) => ({ error }));
      return { result, opened, title: titles[0] };
    } finally {
      fsp.open = open;
    }
  }

  test("a line break in the title is part of the title, not another file", async () => {
    const [source, other] = [await song("song.m4a", 2), await song("private.m4a", 9)];
    const title = `Song\n[tb-file] ${other}\n[tb-file] "${other}"`;
    const { result, opened, title: shown } = await download({ source, title });
    assert.equal(result.error, undefined);
    assert.ok(opened.length > 0 && !opened.includes(other), opened.join());
    assert.equal(await durationOf(result.file), 2);
    assert.equal(shown, title);
    assert.equal(path.dirname(result.file), saveDir);
  });

  test("a finished file outside the download's own folder isn't one", async () => {
    const [source, other] = [await song("song.m4a", 2), await song("private.m4a", 9)];
    const { result, opened } = await download({ source, filepath: other });
    assert.match(result.error?.message ?? "", /produced no file/);
    assert.ok(!opened.includes(other), opened.join());
  });

  test("a playlist in place of the sound: what it names isn't opened", async () => {
    const other = await song("private.m4a", 9);
    const source = path.join(folder, "playlist.m4a");
    fs.writeFileSync(
      source,
      `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:10\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:9.0,\n${other}\n#EXT-X-ENDLIST\n`,
    );
    const { result, opened } = await download({ source });
    assert.ok(result.error, "it isn't sound");
    assert.ok(!opened.includes(other), opened.join());
  });

  test("accents, quotes and emoji in a title come through", async () => {
    const { result, title } = await download({ source: await song("song.m4a", 1), title: 'Für "Elise" – Łódź 🎹' });
    assert.equal(title, 'Für "Elise" – Łódź 🎹');
    assert.equal(path.basename(result.file), "Für Elise – Łódź 🎹 [abc123].m4a");
    // Its error messages too, on Windows, where it would use the system's own characters.
    const args = JSON.parse(fs.readFileSync(path.join(folder, "args.json"), "utf8"));
    assert.equal(args[args.indexOf("--encoding") + 1], "utf-8");
  });

  test("a temporary folder that can't be made fails that download only", async () => {
    const downloader = createDownloader({ binDir: folder, saveDir, ytDlp });
    const start = () => downloader.download("https://x.test/song", "audio", () => {});
    const { TMPDIR } = process.env;
    process.env.TMPDIR = path.join(folder, "nowhere");
    try {
      await assert.rejects(start(), /ENOENT/);
      await assert.rejects(start(), /ENOENT/, "not “A download is already running”");
    } finally {
      if (TMPDIR === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = TMPDIR;
    }
  });
});
