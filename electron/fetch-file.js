// Fetches a file from the web onto the disk, for what EarBee gets when it's
// first needed: yt-dlp (downloader.js) and the stem model
// (stems/model-file.js). They check what arrived (its SHA-256) before they
// use it, and say in their own words what went wrong.
//
//   fetchFile({ fetch, url, file, signal, stallMs?, onBytes? })
//       → { bytes, sha256 }   once it's written and closed
//     Rejects when `signal` aborts, after `stallMs` without data, with an
//     HttpError, or with what the network or the disk said; `file` is
//     removed then.
//   diskProblem(error)  what to tell the user when the disk is to blame
//                       (full, or not writable), or null when it isn't.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");
const { pipeline } = require("stream/promises");

const STALL_MS = 30_000; // give up after this long without data

// The server answered, but not with the file.
class HttpError extends Error {
  /** @param {number} status */
  constructor(status) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

/**
 * @param {{
 *   fetch: typeof globalThis.fetch, url: string, file: string, signal: AbortSignal,
 *   stallMs?: number, onBytes?: (received: number, total: number) => void,
 * }} options `onBytes`: `total` is 0 when the server doesn't say.
 * @returns {Promise<{ bytes: number, sha256: string }>}
 */
async function fetchFile({ fetch, url, file, signal, stallMs = STALL_MS, onBytes = () => {} }) {
  const stalled = new AbortController();
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  const waitForData = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stalled.abort(), stallMs);
  };
  const abort = AbortSignal.any([signal, stalled.signal]);
  const hash = crypto.createHash("sha256");
  let bytes = 0;
  /** @type {fs.WriteStream | undefined} */
  let out;
  try {
    waitForData();
    const response = await fetch(url, { signal: abort });
    if (!response.ok) throw new HttpError(response.status);
    const total = Number(response.headers.get("content-length")) || 0;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    out = fs.createWriteStream(file);
    // pipeline ends all of it when any part fails: a full disk too, which
    // would otherwise leave the rest waiting for the disk for ever.
    await pipeline(
      Readable.fromWeb(/** @type {any} */ (response.body)),
      async function* (chunks) {
        for await (const chunk of chunks) {
          waitForData();
          hash.update(chunk);
          bytes += chunk.length;
          onBytes(bytes, total);
          yield chunk;
        }
      },
      out,
      { signal: abort },
    );
    await closed(out); // or it couldn't be renamed (Windows) or run (Linux) yet
    return { bytes, sha256: hash.digest("hex") };
  } catch (error) {
    if (out) await closed(out);
    fs.rmSync(file, { force: true });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** @param {fs.WriteStream} stream */
const closed = (stream) =>
  new Promise((resolve) => (stream.closed ? resolve(undefined) : stream.once("close", () => resolve(undefined))));

const NO_SPACE = "There's no space left on the disk. Free some space and try again.";
const FULL = new Set(["ENOSPC", "EDQUOT"]);
const REFUSED = new Set(["EACCES", "EPERM", "EROFS", "EBUSY", "EIO"]);
const FILE_CALLS = new Set(["open", "write", "close", "mkdir", "mkdtemp", "rename", "copyfile", "chmod"]);

/**
 * @param {any} error
 * @returns {string | null}
 */
function diskProblem(error) {
  if (FULL.has(error?.code)) return NO_SPACE;
  if (!REFUSED.has(error?.code) || !FILE_CALLS.has(error.syscall)) return null; // (a network has EACCES too)
  const where = error.path ? path.dirname(error.path) : "the disk";
  return `EarBee couldn't write to ${where} (${error.code}). Check that the folder can be written to.`;
}

module.exports = { fetchFile, diskProblem, HttpError, NO_SPACE, STALL_MS };
