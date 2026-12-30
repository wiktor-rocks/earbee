// Files on disk that the page may read, without sending it the bytes: a
// downloaded file is served under a private URL, and the page reads it in
// pieces (Mediabunny's UrlSource asks for byte ranges as it needs them),
// as it reads a file the user opened. Before this, a download crossed IPC
// whole and stayed in the page's memory while it was open.
//
//   registerMediaScheme(protocol)  before the app is ready: the scheme may
//                                  be fetched, also from Workers
//   createMediaFiles()             → { share(path, slice?) → url, lookup(url),
//                                      update(url, slice), handle(protocol) }
//
// Only files the app itself shares are served, each under a random token
// (earbee-media://<token>/<name>), never a path the page names. A
// share can be a slice of a file: the media inside a project file
// (project-files.js) is served straight from it, as if it were its own file.
//
// A project file can be replaced while it's open (saved in another window,
// or by a sync program), and then what was in the slice is somewhere else in
// it. So such a slice has a `check` (sliceCheck): which version of the file
// it's from, samples of what it holds, and how to find it again. It's looked
// at with the file already open, before every read (open, below): found
// again, the slice moves there; not found, nothing is read, rather than the
// wrong bytes.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");

const SCHEME = "earbee-media";

function registerMediaScheme(protocol) {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
    },
  ]);
}

/**
 * The bytes a Range header asks for, as { start, end } (end inclusive) and
 * whether that is part of the file; null if nothing can be served
 * (answered 416). No header, or one that isn't a single byte range, means
 * the whole file.
 * @param {string | null} header
 * @param {number} size
 * @returns {{ start: number, end: number, partial: boolean } | null}
 */
function parseRange(header, size) {
  const whole = { start: 0, end: size - 1, partial: false };
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header ?? "").trim());
  if (!match || (match[1] === "" && match[2] === "")) return whole;
  const [first, last] = [match[1], match[2]].map((text) => (text === "" ? null : Number(text)));
  if (first === null) {
    // "bytes=-n": the last n bytes.
    if (last === 0 || size === 0) return null;
    return { start: Math.max(0, size - last), end: size - 1, partial: true };
  }
  if (first >= size || (last !== null && last < first)) return null;
  return { start: first, end: last === null ? size - 1 : Math.min(last, size - 1), partial: true };
}

/** Which version of a file it is: its time and size. @param {fs.Stats} stats */
const stampOf = (stats) => `${stats.mtimeMs}:${stats.size}`;

const SAMPLE = 64 * 1024;
/**
 * A short proof of what a slice holds: the hash of its start, middle and end.
 * @param {fs.promises.FileHandle} handle
 * @param {{ offset: number, size: number }} slice
 */
async function printOf(handle, { offset, size }) {
  const hash = crypto.createHash("sha256");
  const chunk = Buffer.alloc(Math.min(SAMPLE, size));
  for (const at of new Set([0, Math.floor((size - chunk.length) / 2), size - chunk.length])) {
    const { bytesRead } = await handle.read(chunk, 0, chunk.length, offset + at);
    hash.update(chunk.subarray(0, bytesRead));
  }
  return hash.digest("hex");
}

/**
 * @typedef {(handle: fs.promises.FileHandle) => Promise<{ offset: number, size: number } | null>} FindSlice
 *   Where the slice is in another version of the file, or null.
 * @typedef {{ stamp: string, print: string, find: FindSlice }} SliceCheck
 */

/**
 * What a slice of a file that may be replaced is checked by (share's `check`).
 * @param {fs.promises.FileHandle} handle The file, open.
 * @param {{ offset: number, size: number }} slice
 * @param {FindSlice} find
 * @returns {Promise<SliceCheck>}
 */
async function sliceCheck(handle, slice, find) {
  return { stamp: stampOf(await handle.stat()), print: await printOf(handle, slice), find };
}

// The file was replaced, and what the slice held isn't in it any more.
class SliceGoneError extends Error {
  constructor() {
    super("What was in the file isn't there any more.");
  }
}

/**
 * Opens a share to read it: the file, and where to read in it (its slice,
 * never past the file's end; found again if the file was replaced). What's
 * read is one version of the file, whatever replaces it meanwhile. The
 * caller closes `handle`.
 * @param {{ path: string, offset: number, size: number | null, check?: SliceCheck | null }} source
 * @returns {Promise<{ handle: fs.promises.FileHandle, offset: number, size: number }>}
 */
async function open(source) {
  const handle = await fs.promises.open(source.path, "r");
  try {
    const stats = await handle.stat();
    const { check } = source;
    if (check && check.stamp !== stampOf(stats)) {
      const found = await check.find(handle);
      if (!found || found.size !== source.size || (await printOf(handle, found)) !== check.print)
        throw new SliceGoneError();
      source.offset = found.offset;
      source.check = { ...check, stamp: stampOf(stats) };
      return { handle, ...found };
    }
    const rest = Math.max(0, stats.size - source.offset);
    return { handle, offset: source.offset, size: source.size === null ? rest : Math.min(source.size, rest) };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

/** A file's size, or null if it can't be read. @param {string} file */
function sizeOf(file) {
  try {
    return fs.statSync(file).size;
  } catch {
    return null;
  }
}

// The token in a URL from share(), or null.
function tokenOf(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === `${SCHEME}:` ? parsed.hostname : null;
  } catch {
    return null;
  }
}

function createMediaFiles() {
  // token → { path, name, offset, size, project, check, fileSize } (size
  // null: to the end; fileSize: the file's when it was shared, for a project
  // that links to it once it has gone)
  const shared = new Map();

  const headers = {
    "Accept-Ranges": "bytes",
    // The page's origin is file://, which fetches as "null".
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Range",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
  };

  /** @param {Request} request */
  async function respond(request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const source = shared.get(new URL(request.url).hostname);
    if (!source) return new Response(null, { status: 404, headers });
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers });

    let opened;
    try {
      opened = await open(source);
    } catch {
      return new Response(null, { status: 404, headers });
    }
    const { handle, offset, size } = opened;
    const range = parseRange(request.headers.get("Range"), size);
    if (!range) await handle.close();
    if (!range) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });

    const { start, end, partial } = range;
    const length = Math.max(0, end - start + 1);
    const empty = request.method === "HEAD" || length === 0;
    if (empty) await handle.close();
    const body = empty
      ? null
      : /** @type {ReadableStream} */ (
          Readable.toWeb(handle.createReadStream({ start: offset + start, end: offset + end })) // (closes it at the end)
        );
    return new Response(body, {
      status: partial ? 206 : 200,
      headers: {
        ...headers,
        "Content-Length": String(length),
        ...(partial ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
      },
    });
  }

  return {
    /**
     * Serves `file` to the page, or `slice.size` bytes of it from
     * `slice.offset`, under `slice.name`; returns its URL. `slice.project`
     * says it's a project's song or video, opened with that project file
     * (recent-files.js then lists the project, not the song). `slice.check`:
     * the file may be replaced (sliceCheck).
     * @param {string} file
     * @param {{ offset?: number, size?: number | null, name?: string, project?: string, check?: SliceCheck }} [slice]
     */
    share(file, { offset = 0, size = null, name = path.basename(file), project = null, check = null } = {}) {
      const token = crypto.randomUUID();
      shared.set(token, { path: file, name, offset, size, project, check, fileSize: sizeOf(file) });
      // Half an emoji (a name cut short) can't be in a URL.
      return `${SCHEME}://${token}/${encodeURIComponent(name.replace(/\p{Cs}/gu, "\ufffd"))}`;
    },
    /**
     * Serves something else under a URL from share(), from now on (a
     * project saved with the media inside: the media's new place).
     * @param {string} url
     * @param {{ path: string, offset?: number, size?: number | null, name?: string, check?: SliceCheck }} slice
     */
    update(url, { path: file, offset = 0, size = null, name = path.basename(file), check = null }) {
      const token = tokenOf(url);
      if (token && shared.has(token))
        shared.set(token, { ...shared.get(token), path: file, name, offset, size, check });
    },
    /**
     * The URL's song or video is `project`'s from now on (it was saved as one).
     * @param {string} url
     * @param {string} project
     */
    belongsTo(url, project) {
      const token = tokenOf(url);
      if (token && shared.has(token)) shared.set(token, { ...shared.get(token), project });
    },
    /**
     * What a URL from share() serves, or null if it isn't one.
     * @param {string} url
     * @returns {{ path: string, name: string, offset: number, size: number | null, project: string | null,
     *   check: SliceCheck | null, fileSize: number | null } | null}
     */
    lookup(url) {
      return shared.get(tokenOf(url)) ?? null;
    },
    /** @param {import("electron").Protocol} protocol */
    handle(protocol) {
      protocol.handle(SCHEME, respond);
    },
    respond, // for the tests
  };
}

module.exports = {
  SCHEME,
  registerMediaScheme,
  createMediaFiles,
  parseRange,
  open,
  sliceCheck,
  stampOf,
  SliceGoneError,
};
