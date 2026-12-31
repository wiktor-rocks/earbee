// Installing an update of the AppImage (Linux; updates.js): puts the
// downloaded one in the place of the one that's running.
//   electron-updater's own way deletes the old one first and then moves the
// new one in, so if the new one had gone (a cache cleaner) or didn't fit
// (a full disk), neither was left. Here the new one goes in first, and the
// old one is only ever replaced by a whole one: if anything fails, it's
// still there, as it was.
//
//   replaceAppImage(update, current, { size })  puts `update` in place; answers its path
//   installsAppImage(updater, { size })         makes electron-updater's AppImageUpdater use it
//   canReplace(current)                         whether its folder can be written
const { execFileSync, spawn } = require("node:child_process");
const realFs = require("node:fs");
const path = require("node:path");

/**
 * Where the new one goes: the old one's place, unless the old one has its
 * version in its name (as downloaded); then next to it, under its own name.
 * @param {string} update @param {string} current
 */
function placeFor(update, current) {
  const name = path.basename(current);
  return /\d+\.\d+\.\d+/.test(name) ? path.join(path.dirname(current), path.basename(update)) : current;
}

/**
 * @param {string} update The downloaded AppImage.
 * @param {string} current The one that's running.
 * @param {{ size?: number | null, fs?: typeof realFs }} [options] `size`: what it was once downloaded and checked.
 * @returns {string} Where the new one is now.
 */
function replaceAppImage(update, current, { size = null, fs = realFs } = {}) {
  const found = fs.statSync(update).size;
  if (size !== null && found !== size) throw new Error(`The downloaded update isn't whole (${found} of ${size} bytes)`);
  const place = placeFor(update, current);
  try {
    fs.renameSync(update, place); // replaces what's there, in one step
  } catch (error) {
    if (error.code !== "EXDEV") throw error;
    // On another disk: copied next to it first, under a name of its own.
    const copy = path.join(path.dirname(place), `.${path.basename(place)}.new`);
    try {
      fs.copyFileSync(update, copy);
      fs.chmodSync(copy, 0o755);
      const file = fs.openSync(copy, "r+");
      try {
        fs.fsyncSync(file); // on the disk before it replaces anything
      } finally {
        fs.closeSync(file);
      }
      fs.renameSync(copy, place);
    } catch (failure) {
      fs.rmSync(copy, { force: true });
      throw failure;
    }
    fs.rmSync(update, { force: true });
  }
  if (place !== current) {
    try {
      fs.rmSync(current, { force: true });
    } catch (error) {
      console.warn("Couldn't delete the old AppImage:", error?.message ?? error); // the new one is in all the same
    }
  }
  return place;
}

/** Whether an update could take its place: its folder can be written. @param {string} current */
function canReplace(current) {
  try {
    realFs.accessSync(path.dirname(current), realFs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Has electron-updater's AppImageUpdater install with replaceAppImage, both
 * when EarBee quits and for "Restart and update now". What it throws,
 * electron-updater turns into its "error" event.
 * @param {any} updater
 * @param {{ size: () => number | null, current?: string }} options
 */
function installsAppImage(updater, { size, current = process.env.APPIMAGE }) {
  updater.doInstall = ({ isForceRunAfter }) => {
    if (!current || !path.isAbsolute(current)) throw new Error("This EarBee isn't an AppImage");
    if (!updater.installerPath) throw new Error("There's no downloaded update");
    const place = replaceAppImage(updater.installerPath, current, { size: size() });
    const env = { ...process.env, APPIMAGE_SILENT_INSTALL: "true" };
    if (isForceRunAfter) {
      const started = spawn(place, [], { env, detached: true, stdio: "ignore" });
      started.on("error", (error) => console.warn("Couldn't start the new EarBee:", error?.message ?? error));
      started.unref();
    } else {
      // As electron-updater does: it runs once, and ends straight away.
      execFileSync(place, [], { env: { ...env, APPIMAGE_EXIT_AFTER_INSTALL: "true" } });
    }
    return true;
  };
}

module.exports = { replaceAppImage, installsAppImage, canReplace };
