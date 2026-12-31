// Updates: a packaged EarBee checks GitHub for a newer release, while
// Settings › General › Check for updates is on.
//   On Windows (the NSIS installer) and Linux (the AppImage), electron-
//   updater downloads it in the background and installs it when EarBee
//   quits ("install"). On a Mac, which can't update itself (not signed by
//   Apple), and on Linux run any other way than as the AppImage, the page
//   only says there is one, with a link to it ("notice"). So does an
//   AppImage in a folder EarBee can't write to, such as /opt.
//   An AppImage is put in place by appimage.js, which never leaves you
//   without one.
//   The page shows either as a pill in the top bar (src/features/updates.js),
//   from the state sent on "updates:state": null, { kind: "ready", version }
//   or { kind: "available", version, url }. "updates:restart" closes the
//   windows (each asks about unsaved work, as when quitting) and then
//   installs and starts the new version (leaving.js), unless one of them
//   stays; "updates:open" opens the release. If the downloaded file has gone
//   meanwhile, nothing closes: it says so and downloads it again.
//
//   updateMode({ platform, isAppImage, packaged })  "install" | "notice" | "off"
//   isNewer(latest, current)                        whether a version is newer
//   handleUpdates(ipc, options)                     starts checking; returns
//                                                   { restartPending, forgetRestart, restart }
//
// Where releases are: package.json's build.publish (electron-updater reads
// it from the app-update.yml electron-builder puts in the app); RELEASES
// below for the notice. Playback is king: this is only a little network
// traffic in the main process, and an update installs after EarBee quits.

const fs = require("node:fs");
const { canReplace, installsAppImage } = require("./appimage");
const { diskProblem } = require("./fetch-file");

// The latest published release (GitHub leaves drafts and prereleases out).
// EARBEE_UPDATES_URL replaces it, for trying the notice on a local file.
const RELEASES = "https://api.github.com/repos/wiktor-rocks/earbee/releases/latest";
const RELEASE_PAGE = "https://github.com/wiktor-rocks/earbee/releases/tag/v";
// The first check a while after starting, then every few hours.
const FIRST_CHECK_MS = 30_000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * How this copy of EarBee is updated.
 * @param {{ platform: string, isAppImage: boolean, packaged: boolean }} where
 * @returns {"install" | "notice" | "off"}
 */
function updateMode({ platform, isAppImage, packaged }) {
  if (!packaged) return "off"; // npm start and the tests never ask
  if (platform === "win32" || (platform === "linux" && isAppImage)) return "install";
  return "notice";
}

/** A file's size, or null if it isn't there. @param {string} file */
function sizeOf(file) {
  try {
    return fs.statSync(file).size;
  } catch {
    return null;
  }
}

/** "0.3.1" or "v0.3.1" as numbers, or null. @param {unknown} version */
function parseVersion(version) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(version ?? "").trim());
  return match ? match.slice(1).map(Number) : null;
}

/** Whether `latest` is a newer version than `current` (prereleases never are). */
function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  const i = a.findIndex((part, index) => part !== b[index]);
  return i >= 0 && a[i] > b[i];
}

/**
 * @param {Electron.IpcMain} ipcMain
 * @param {object} options
 * @param {{ get: (id: string) => Record<string, any>, onChange: (fn: (section: string) => void) => void }} options.prefs
 * @param {string} options.version This EarBee's.
 * @param {"install" | "notice" | "off"} options.mode
 * @param {() => Electron.WebContents[]} options.pages The windows to tell.
 * @param {typeof globalThis.fetch} options.fetch
 * @param {(url: string) => void} options.openExternal
 * @param {() => { close: () => void }[]} options.windows The app's own windows, closed for a restart.
 * @param {string | null} [options.appImage] This EarBee's AppImage, if it is one.
 * @param {() => any} [options.loadUpdater] electron-updater, for this kind of copy.
 */
function handleUpdates(
  ipcMain,
  {
    prefs,
    version,
    mode,
    pages,
    fetch,
    openExternal,
    windows,
    appImage = null,
    loadUpdater = () => require("electron-updater").autoUpdater,
  },
) {
  /** @type {null | { kind: "ready", version: string } | { kind: "available", version: string, url: string }} */
  let state = null;
  let timer = null;
  let restartPending = false;
  /** @type {any} */
  let updater = null;
  // The downloaded update, and its size once electron-updater had checked it.
  /** @type {{ file: string, size: number } | null} */
  let downloaded = null;

  const send = (next) => {
    state = next;
    for (const page of pages()) page.send("updates:state", state);
  };

  // electron-updater only where it installs: loading it elsewhere is
  // wasted time at startup.
  function installer() {
    if (updater) return updater;
    updater = loadUpdater();
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.logger = console;
    if (appImage) installsAppImage(updater, { current: appImage, size: () => downloaded?.size ?? null });
    updater.on("update-downloaded", (info) => {
      const size = sizeOf(info.downloadedFile);
      downloaded = size === null ? null : { file: info.downloadedFile, size };
      if (appImage && !canReplace(appImage))
        send({ kind: "available", version: info.version, url: RELEASE_PAGE + info.version });
      else send({ kind: "ready", version: info.version });
    });
    // Offline, or it couldn't be installed: try again later.
    updater.on("error", (error) => console.warn("Update check failed:", error?.message ?? error));
    return updater;
  }

  // Whether what was downloaded is still there, and whole (a cache cleaner
  // may have been).
  const isThere = () => downloaded !== null && sizeOf(downloaded.file) === downloaded.size;

  // It isn't: nothing is ready any more, and it's downloaded again. (What's
  // left of it goes first: electron-updater would take it for the update.)
  function downloadAgain() {
    try {
      if (downloaded) fs.rmSync(downloaded.file, { force: true });
    } catch (error) {
      console.warn("Couldn't delete what's left of the update:", error?.message ?? error);
    }
    downloaded = null;
    send(null);
    check();
  }

  async function checkForNotice() {
    const response = await fetch(process.env.EARBEE_UPDATES_URL || RELEASES, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const release = await response.json();
    if (isNewer(release.tag_name, version))
      send({ kind: "available", version: String(release.tag_name).replace(/^v/, ""), url: release.html_url });
  }

  async function check() {
    if (state?.kind === "ready") return; // one is waiting to be installed
    try {
      if (mode === "install") await installer().checkForUpdates();
      else await checkForNotice();
    } catch (error) {
      console.warn("Update check failed:", error?.message ?? error);
    }
  }

  // Checking follows the setting: on, a check soon and then every few
  // hours; off, no more checks (a download already going finishes).
  function follow() {
    const on = mode !== "off" && prefs.get("general").checkUpdates;
    if (on && !timer) {
      timer = setTimeout(function next() {
        check();
        timer = setTimeout(next, CHECK_EVERY_MS);
      }, FIRST_CHECK_MS);
    } else if (!on && timer) {
      clearTimeout(timer);
      timer = null;
    }
  }
  follow();
  prefs.onChange((section) => section === "general" && follow());

  ipcMain.handle("updates:state", () => state);
  ipcMain.on("updates:open", () => {
    if (state?.kind === "available" && /^https:\/\/github\.com\//.test(state.url)) openExternal(state.url);
  });
  // Every window is closed first, each asking about unsaved work as when
  // quitting; once they're all gone, leaving.js calls restart(). (A video
  // window closes with its own: after Cancel, it's still there.)
  ipcMain.handle("updates:restart", () => {
    if (state?.kind !== "ready") return { ok: true };
    if (!isThere()) {
      const { version: wanted } = state;
      downloadAgain();
      return {
        ok: false,
        error: `The downloaded EarBee ${wanted} isn't there any more, so EarBee is downloading it again. “Update ready” shows once it's done.`,
      };
    }
    restartPending = true;
    for (const win of windows()) win.close();
    return { ok: true };
  });

  return {
    restartPending: () => restartPending,
    // A window stays open after all.
    forgetRestart: () => (restartPending = false),
    /**
     * Installs the downloaded update and starts the new EarBee. Answers
     * what went wrong, in words, or null: then EarBee is quitting.
     * @returns {string | null}
     */
    restart() {
      restartPending = false;
      const wanted = state?.kind === "ready" ? state.version : "the update";
      /** @type {any} */
      let failure = null;
      const failed = (error) => (failure ??= error);
      const updating = installer();
      updating.on("error", failed); // it says so there, not by throwing
      try {
        updating.quitAndInstall(true, true);
      } catch (error) {
        failed(error);
      } finally {
        updating.removeListener("error", failed);
      }
      if (!failure) return null;
      if (!isThere()) downloadAgain();
      const reason = diskProblem(failure) ?? String(failure?.message ?? failure);
      return `Couldn't install EarBee ${wanted}: ${reason}\n\nEarBee ${version} is still here, and works as before.`;
    },
  };
}

module.exports = { updateMode, isNewer, handleUpdates };
