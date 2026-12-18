// Comparing file paths as the system does: on Windows and macOS, whose
// disks ignore letter case (as they come), "Song.ebee" and "song.ebee" are
// one file. Used where a path from one place (the last session, the list of
// unsaved downloads) is matched against one from another (a project opened,
// a project saved). Symlinked folders and Windows junctions aren't resolved:
// a path through one counts as another file. And the URL a window loads one
// of the app's own files by (fileUrl).
const path = require("path");
const { pathToFileURL } = require("url");

/**
 * The form of `file` two paths to the same file share, on `platform`.
 * @param {string} file
 * @param {NodeJS.Platform} [platform]
 */
function pathKey(file, platform = process.platform) {
  const resolved = (platform === "win32" ? path.win32 : path.posix).resolve(file);
  return platform === "win32" || platform === "darwin" ? resolved.toLowerCase() : resolved;
}

/**
 * Whether two paths name the same file on `platform`. (On a Mac disk set to
 * tell cases apart, two files differing only in case are taken for one;
 * where that matters, something else, such as a file's time, is compared too.)
 * @param {string} a
 * @param {string} b
 * @param {NodeJS.Platform} [platform]
 */
const samePath = (a, b, platform = process.platform) => pathKey(a, platform) === pathKey(b, platform);

/**
 * The file: URL of `file`, for a window to load it by. Not loadFile: it puts
 * a `%` in the path into the URL as it is, so in a folder such as
 * "100% done" the URL doesn't decode back to the file, and the page guard
 * (page-guard.js) refuses the page; a folder named "a%20b" isn't even
 * found. This one encodes it, as every other character that needs it.
 * @param {string} file
 */
const fileUrl = (file) => pathToFileURL(file).href;

module.exports = { fileUrl, pathKey, samePath };
