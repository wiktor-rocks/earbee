// Downloads not saved in a project: with Settings › Downloads › "Keep every
// download" off, a song or video downloaded then is listed here, in
// unsaved-downloads.json in the settings folder, and deleted at a later
// start, unless a saved project links to it by then (that takes it off the
// list, for good). A project with the media inside has its own copy, so its
// download still goes.
//
// What is never deleted:
//   - a download made while the setting was on, nor any file EarBee didn't
//     download. Nor a download that replaced a file already there (the same
//     song again: an earlier download, maybe one a project links to);
//   - a file a saved project linked to (`kept`, remembered here), even if
//     it's downloaded again later;
//   - with the setting turned back on, anything: the list is emptied, so
//     turning it off again doesn't bring the earlier ones back;
//   - at a start, the last session's song or video (main.js says which), so
//     "Pick up where you left off" still works, and the newest download: the
//     last session is written only once a download has opened, so after a
//     crash in between it may not be the last session's yet. Both stay
//     listed, for a later start;
//   - while another EarBee uses the same settings folder (`npm start` beside
//     the installed one): it may have one of them open. The EarBees running
//     are listed too (`runs`, by process id); one that crashed is dropped.
//
// Paths are compared as the system does (paths.js: letter case on Windows
// and macOS). This knows nothing of projects, sessions or the downloader:
// main.js tells it when a download finishes (downloaded), when a saved
// project links to a file (kept), what to spare at startup (tidy), and when
// this EarBee quits (leave).
const fs = require("fs");
const path = require("path");
const { pathKey } = require("./paths");

const VERSION = 1;
const MAX_KEPT = 500; // the files projects linked to, remembered (newest first)

/** @typedef {{ files: string[], kept: string[], runs: number[] }} List */

const strings = (list) =>
  Array.isArray(list) ? list.filter((item) => typeof item === "string" && path.isAbsolute(item)) : [];
const without = (list, file) => list.filter((item) => pathKey(item) !== pathKey(file));
const includes = (list, file) => list.some((item) => pathKey(item) === pathKey(file));

// Whether process `pid` is running (signal 0 only asks; works on Windows too).
function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM"; // running, but not ours to signal
  }
}

/**
 * @param {string} file Where the list is kept.
 * @param {object} options
 * @param {() => boolean} options.keepAll Whether every download is kept (the setting).
 * @param {(pid: number) => boolean} [options.isAlive] Whether an EarBee with that process id is running.
 * @param {number} [options.pid] This EarBee's process id.
 */
function createUnsavedDownloads(file, { keepAll, isAlive = processAlive, pid = process.pid }) {
  // A missing or damaged file is an empty list.
  /** @returns {List} */
  function read() {
    try {
      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      return {
        files: strings(saved?.files),
        kept: strings(saved?.kept),
        runs: Array.isArray(saved?.runs) ? saved.runs.filter(Number.isInteger) : [],
      };
    } catch {
      return { files: [], kept: [], runs: [] };
    }
  }

  // Written only if it changed, to a temporary file then renamed over the
  // list, so a crash never leaves half of it. Nothing left in it: no file.
  /** @param {List} before @param {List} after */
  function write(before, after) {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    const temporary = `${file}.${process.pid}.tmp`;
    try {
      if (!after.files.length && !after.kept.length && !after.runs.length) {
        fs.rmSync(file, { force: true });
        return;
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(temporary, JSON.stringify({ version: VERSION, ...after }, null, 2));
      fs.renameSync(temporary, file);
    } catch (error) {
      console.warn("Couldn't save the list of unsaved downloads:", error);
    }
  }

  return {
    /** The files listed now (for the tests). */
    list: () => read().files,

    /**
     * A download has finished at `downloaded`; `replaced`: a file was there
     * already. Listed with the setting off, unless it replaced one or a
     * project linked to it; with the setting on, taken off the list.
     * @param {string} downloaded
     * @param {{ replaced?: boolean }} [details]
     */
    downloaded(downloaded, { replaced = false } = {}) {
      if (!path.isAbsolute(downloaded)) return;
      const before = read();
      const listed = includes(before.files, downloaded);
      if (keepAll()) return write(before, { ...before, files: without(before.files, downloaded) });
      if (listed || replaced || includes(before.kept, downloaded)) return;
      write(before, { ...before, files: [...before.files, downloaded] });
    },

    /**
     * A saved project links to the file at `linked`: kept, off the list, and
     * never listed again.
     * @param {string} linked
     */
    kept(linked) {
      if (!path.isAbsolute(linked)) return;
      const before = read();
      if (!includes(before.files, linked) && pathKey(before.kept[0] ?? "") === pathKey(linked)) return;
      const kept = [linked, ...without(before.kept, linked)].slice(0, MAX_KEPT);
      write(before, { ...before, files: without(before.files, linked), kept });
    },

    /**
     * At startup: this EarBee is one of those running. With the setting on,
     * the list is emptied. Otherwise, unless another EarBee is running,
     * deletes each listed file but those in `spare` and the newest one
     * (which stay listed). Only plain files; one that has gone just comes off
     * the list, one that can't be deleted stays, for next time. `removed` is
     * told of each one deleted.
     * @param {{ spare?: (string | null)[], removed?: (file: string) => void }} [options]
     */
    tidy({ spare = [], removed = () => {} } = {}) {
      const before = read();
      const others = before.runs.filter((run) => run !== pid && isAlive(run));
      const runs = [...others, pid];
      if (keepAll()) return write(before, { ...before, files: [], runs });
      if (others.length) return write(before, { ...before, runs });
      const spared = [...strings(spare), ...before.files.slice(-1)];
      const files = [];
      for (const listed of before.files) {
        if (includes(spared, listed)) {
          files.push(listed);
          continue;
        }
        try {
          if (!fs.lstatSync(listed).isFile()) continue; // not a file of ours: off the list, left alone
          fs.rmSync(listed);
          removed(listed);
        } catch (error) {
          if (error?.code !== "ENOENT") {
            console.warn("Couldn't delete an unsaved download:", error);
            files.push(listed); // tried again next time
          }
        }
      }
      write(before, { ...before, files, runs });
    },

    /** This EarBee is quitting: no longer one of those running. */
    leave() {
      const before = read();
      write(before, { ...before, runs: before.runs.filter((run) => run !== pid) });
    },
  };
}

module.exports = { createUnsavedDownloads };
