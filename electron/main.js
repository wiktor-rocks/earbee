// Electron main process: one window showing index.html.
//
//   Security   The page runs sandboxed with context isolation and no Node
//              access; it may not navigate away or open other windows.
//              Its Content-Security-Policy is in index.html.
//              Video window (src/features/video-window/): the one window
//              it may open, for the video's picture (windows.js).
//              The main process hears only the page's own messages, and
//              grants it no permission but writing to the clipboard
//              and locking the pointer (page-guard.js).
//   Downloads  Through the page's bridge (preload.js): downloading a link
//              with yt-dlp, or searching by keywords, done here in
//              downloader.js; a result can be opened in the browser. The page reads the
//              saved file by a private URL (media-files.js), in pieces.
//   System     The memory available for a track (system.js); if the page's
//              process dies, a message and a reload instead of a blank
//              window.
//   Beats      The beat model, run for the page in a utility process
//              (beat-model.js) on the native ONNX Runtime.
//   Stems      Splitting a song into stems (stems/, for src/features/stems/):
//              the model's file, fetched on first use, and a utility
//              process per song that the page's worker talks to directly.
//   Settings   The user's preferences (prefs-store.js, prefs.json): read
//              and changed by the page's Settings dialog through the
//              preload; the folder picker is here. The colour theme
//              (also prefs-store.js) is one section: applied by the preload
//              before the page renders, and the window background.
//              Downloads read theirs for each download.
//   Projects   EarBee files (.ebee) with a session's marks and
//              settings (project-files.js): opened and saved through the
//              preload, with the native dialogs below. Closing the window
//              with unsaved changes asks first (guardClose).
//   Recent     The projects and files opened lately (recent-files.js,
//              recent-files.json), listed and opened through the preload.
//   Menu       On a Mac, the menu bar at the top of the screen
//              (app-menu.js): File › Open, Open Recent, Save and the rest,
//              sent to the page as commands; New Window. Elsewhere there's
//              no menu bar.
//   Last       The last session, kept as you go (session-store.js,
//   session    last-session/), offered back on the next start.
//   Window    Remembers its size, position and maximised state between
//              runs (windows.js). The title follows the page's
//              <title>, which names the open file. While the page loads,
//              hidden, a splash shows the bee and a loader (windows.js).
//   Log        The warnings and errors here and in the utility processes
//              also go to the page's log, Settings › Notifications
//              (main-log.js); with the app's version and system for a
//              copied log. Report a bug opens its email or GitHub issue
//              there too, by a fixed link (src/core/bug-report.js).
//   GPU        Chromium picks the GPU itself and falls back to software
//              rendering if the GPU process keeps crashing.
//              `npm run start:no-gpu` forces software rendering;
//              `npm run start:gpu-info` logs what the GPU is doing.
const {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain: anyonesIpc,
  Menu,
  MessageChannelMain,
  nativeTheme,
  net,
  protocol,
  session,
  shell,
  utilityProcess,
} = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
// First, so every warning from here on reaches the page's log.
const { captureConsole, createMainLog, handleMainLog } = require("./main-log");
const mainLog = createMainLog();
captureConsole(mainLog);
const { handleBeatModel } = require("./beat-model");
const { handleDownloads } = require("./downloader");
const { createMediaFiles, registerMediaScheme } = require("./media-files");
const { handleRendererCrash, handleSystem } = require("./system");
const { createPrefsStore, createThemeView, handlePrefs } = require("./prefs-store");
const { createProjectFiles, guardClose, handleProjects } = require("./project-files");
const { createRecentFiles, handleRecentFiles } = require("./recent-files");
const { createSessionStore, handleSessions, openWithKeptChanges } = require("./session-store");
const { createUnsavedDownloads, BEAT_MS } = require("./unsaved-downloads");
const { handleSplash, loadWindowState, rememberWindowState, showAfterSplash } = require("./windows");
const { allowVideoWindow, handleVideoWindows, videoWindowOwner } = require("./windows"); // Video window (src/features/video-window/)
const { handleStems } = require("./stems"); // Stems (src/features/stems/)
const { handleLeaving } = require("./leaving");
const { handleUpdates, updateMode } = require("./updates"); // Updates (src/features/updates.js)
const { limitPermissions, trustedIpc } = require("./page-guard");
const { fileUrl } = require("./paths");
const { handleAppMenu } = require("./app-menu");

const ROOT = path.join(__dirname, ".."); // the app's files: index.html, src/, assets/
// Every handler below hears only the app's own page (page-guard.js).
const ipcMain = trustedIpc(anyonesIpc, path.join(ROOT, "index.html"));

const MIN_SIZE = { width: 900, height: 640 };
const DEFAULT_BOUNDS = { width: 1200, height: 800 };

registerMediaScheme(protocol); // must happen before the app is ready

// Started from a launcher (Gear Lever, a desktop menu), stdout and stderr
// may be pipes nobody reads any more. A log line written there then fails
// with EPIPE, which Electron would show as an error dialog (the updater
// logs every check). Such a line is dropped; any other error still shows.
for (const stream of [process.stdout, process.stderr]) {
  stream.on("error", (error) => {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== "EPIPE") throw error;
  });
}

// The app was called ScriBee until 0.1.1: once, on a start under its
// new name, its settings folder (prefs.json, the window states, the
// page's storage) comes along, over whatever a first start already made
// there (nothing has opened those files yet: the app isn't ready). A
// copy, so going back to an older version still works; a marker file
// says it's done. The old theme ids are translated by prefs-store.js,
// the page's old storage keys where the page reads them.
function adoptOldSettings() {
  const current = app.getPath("userData");
  const old = path.join(app.getPath("appData"), "ScriBee");
  const marker = path.join(current, "adopted-scribee-settings");
  // Not for a folder given on the command line (the smoke test's profile).
  if (app.commandLine.hasSwitch("user-data-dir")) return;
  if (!fs.existsSync(old) || fs.existsSync(marker)) return;
  try {
    fs.cpSync(old, current, { recursive: true, force: true });
    fs.writeFileSync(marker, "");
  } catch (error) {
    console.warn("Couldn't copy the settings from ScriBee:", error);
  }
}
// One EarBee at a time (packaged): starting it again opens another window
// in the one running, so two never clash over the same settings folder
// (the last session's files, the recent files, the settings). Not for
// `npm start`, which is used beside the installed EarBee; and per settings
// folder, so the tests (each with their own) are unaffected. Checked
// before anything touches that folder.
const anotherIsRunning = app.isPackaged && !app.requestSingleInstanceLock();
if (anotherIsRunning) app.quit();
else adoptOldSettings();
app.on("second-instance", () => {
  if (app.isReady()) createWindow();
});

app.on("child-process-gone", (_event, details) => {
  if (details.type === "GPU") {
    console.warn(`GPU process gone: ${details.reason} (exit code ${details.exitCode})`);
  }
});

async function logGpuInfo() {
  // Electron types this as unknown; "basic" has the devices, each with `active`.
  const info = /** @type {{ gpuDevice?: { active: boolean }[] }} */ (await app.getGPUInfo("basic"));
  const activeGpu = info.gpuDevice?.find((device) => device.active);
  console.log("GPU features:", app.getGPUFeatureStatus());
  console.log("Active GPU:", activeGpu ?? info.gpuDevice);
}

// Development only: reload the window when a source file changes. Not for
// what tests, builds and the landing page write or hold (this replaces
// electron-reload's own list, so node_modules and dotfiles are repeated).
if (!app.isPackaged) {
  // Its types declare a default export, but the module is the function itself.
  /** @type {(glob: string, options: object) => void} */ (/** @type {unknown} */ (require("electron-reload")))(ROOT, {
    electron: require(path.join(ROOT, "node_modules", "electron")),
    // local/: the owner's notes and work files (a Python venv of 26,000
    // files among them, which made quitting slow to watch).
    ignored: [/node_modules|[/\\]\./, /[/\\](dist|site|local|tests[/\\](output|fixtures))([/\\]|$)/],
  });
}

/* ---------- Window ---------- */

let themeView = null; // set once the app is ready
const projectState = new Map(); // each page's unsaved changes (project-files.js)

// The native dialogs for project files, over the window that asked.
const owner = (sender) => BrowserWindow.fromWebContents(sender);
// How many are up for each page, by webContents id: a Mac's menu bar sends
// no command to a page with one up (app-menu.js).
const dialogsUp = new Map();
async function withDialog(sender, show) {
  const id = sender?.id;
  dialogsUp.set(id, (dialogsUp.get(id) ?? 0) + 1);
  try {
    return await show();
  } finally {
    const left = dialogsUp.get(id) - 1;
    if (left > 0) dialogsUp.set(id, left);
    else dialogsUp.delete(id);
  }
}
const withOwner = (sender, show, options) =>
  withDialog(sender, () => (owner(sender) ? show(owner(sender), options) : show(options)));
const PROJECT_FILTERS = [{ name: "EarBee projects", extensions: ["ebee"] }];
const projectDialogs = {
  async save(sender, defaultPath) {
    const { canceled, filePath } = await withOwner(sender, dialog.showSaveDialog, {
      title: "Save project",
      defaultPath,
      filters: PROJECT_FILTERS,
      properties: ["showOverwriteConfirmation", "createDirectory"],
    });
    return canceled || !filePath ? null : filePath;
  },
  async locate(sender, name, defaultPath) {
    const { canceled, filePaths } = await withOwner(sender, dialog.showOpenDialog, {
      title: `Where is “${name}”?`,
      message: `“${name}” isn't where it was. Where is it now?`,
      defaultPath,
      properties: ["openFile"],
    });
    return canceled || !filePaths.length ? null : filePaths[0];
  },
  // Windows: the media is on another computer (project-files.js).
  async network(sender, name, host) {
    const { response } = await withOwner(sender, dialog.showMessageBox, {
      type: "question",
      message: `“${name}” is on another computer, “${host}”. Look for it there?`,
      detail: "Only look there if you know that computer: Windows may offer it your sign-in.",
      buttons: ["Choose the file…", "Look there", "Cancel"],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    return /** @type {const} */ (["choose", "look", "cancel"])[response];
  },
  // The project was changed since this window opened it (project-files.js).
  async changed(sender, name) {
    const { response } = await withOwner(sender, dialog.showMessageBox, {
      type: "warning",
      message: `“${name}” was changed since you opened it`,
      detail:
        "It was saved in another window, or by another program. If you replace it, those changes are lost. Save as keeps both.",
      buttons: ["Save as…", "Replace", "Cancel"],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    return /** @type {const} */ (["saveAs", "replace", "cancel"])[response] ?? "cancel";
  },
  // Save as, to a name typed without .ebee that a project has.
  async replace(sender, name) {
    const { response } = await withOwner(sender, dialog.showMessageBox, {
      type: "warning",
      message: `“${name}” already exists. Replace it?`,
      detail: "What's in it now is lost.",
      buttons: ["Replace", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    return response === 0;
  },
  // File › Open in a Mac's menu bar (app-menu.js). Every file shows: the
  // page says so if one can't be played. Over its window only once that
  // shows: a window just opened for it may still be behind the splash.
  async choose(sender) {
    /** @type {import("electron").OpenDialogOptions} */
    const options = { title: "Open a song, video or project", properties: ["openFile"] };
    const shown = owner(sender)?.isVisible() ? owner(sender) : null;
    const { canceled, filePaths } = await withDialog(sender, () =>
      shown ? dialog.showOpenDialog(shown, options) : dialog.showOpenDialog(options),
    );
    return canceled || !filePaths.length ? null : filePaths[0];
  },
  async confirm(sender, name) {
    const { response } = await withOwner(sender, dialog.showMessageBox, {
      type: "warning",
      message: name ? `Save the changes to “${name}”?` : "Save this session as a project?",
      detail: "Your marks, settings and stems are lost if you don't save them.",
      buttons: ["Save…", "Don't save", "Cancel"],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    return /** @type {const} */ (["save", "discard", "cancel"])[response] ?? "cancel";
  },
  // Stems (src/features/stems/): closing would stop a separation, or the
  // model's download. Resolves true to close anyway.
  async confirmBusy(sender, what) {
    const separating = what === "separate";
    const { response } = await withOwner(sender, dialog.showMessageBox, {
      type: "warning",
      message: separating ? "The stems are still being separated" : "The stem model is still downloading",
      detail: separating
        ? "If you close EarBee now, separating stops and what's done so far is lost."
        : "If you close EarBee now, the download stops, and starts over next time.",
      buttons: [separating ? "Keep separating" : "Keep downloading", "Close anyway"],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    return response === 1;
  },
};

let stems = null; // Stems (src/features/stems/): what handleStems gives, once ready
/** @type {ReturnType<typeof handleUpdates> | null} */
let updates = null; // Updates (src/features/updates.js), once ready
let sessions = null; // The last session (session-store.js), once ready
let prefsStore = null; // The settings (prefs-store.js), once ready

// Quitting, and restarting for an update, once the last window has closed.
const leaving = handleLeaving(app, {
  platform: process.platform,
  updates: () => updates,
  openAgain(problem) {
    const win = createWindow();
    // Once it shows: until then, it's behind the splash.
    win.once("show", () =>
      dialog.showMessageBox(win, { type: "error", message: "EarBee wasn't updated", detail: problem }),
    );
  },
});

// The app's own windows (not the video window, which stays black).
const mainWindows = new Set();

function createWindow() {
  // (The saved state also has the video window's alwaysOnTop: not for this one.)
  const { x, y, width, height, maximized } = loadWindowState(MIN_SIZE, DEFAULT_BOUNDS);
  const icon = path.join(ROOT, "assets", "icon-512.png");
  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    title: "EarBee",
    icon,
    show: false, // until the page is ready; a splash shows meanwhile (showAfterSplash, below)
    backgroundColor: themeView.current().colors.bg, // the page background, so opening doesn't flash
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  // No menu bar: everything is in the page. (Linux and Windows; a Mac's
  // menu is the system's, at the top of the screen, and stays.)
  win.removeMenu();
  mainWindows.add(win);
  const contentsId = win.webContents.id;
  win.on("closed", () => {
    mainWindows.delete(win);
    sessions?.closed(contentsId);
  });

  // The page never navigates or opens windows; a dropped file or a stray
  // link must not replace the app.
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  allowVideoWindow(win, { icon }); // Video window (src/features/video-window/); else deny all: setWindowOpenHandler(() => ({ action: "deny" }))

  rememberWindowState(win);
  // Before handleRendererCrash: its dialog needs the window shown.
  showAfterSplash(win, { around: { x, y, width, height }, colors: themeView.current().colors, icon, maximized });
  guardClose(win, {
    ipcMain,
    dialogs: projectDialogs,
    state: projectState,
    busy: (contents) => stems?.busy(contents) ?? null, // Stems (src/features/stems/)
    autosave: () => prefsStore?.get("general")?.autosave === true,
    // Don't save: the last session doesn't offer back what was thrown away.
    onDiscard: (contents) => sessions?.discard(contents.id),
    onStay: leaving.stayed,
  });
  handleRendererCrash(win, dialog);
  win.loadURL(fileUrl(path.join(ROOT, "index.html"))); // not loadFile: see fileUrl
  return win;
}

app.whenReady().then(() => {
  if (anotherIsRunning) return; // quitting: the one running opens the window
  limitPermissions(session.defaultSession);
  const userData = app.getPath("userData");
  const downloadsFolder = path.join(app.getPath("downloads"), "EarBee");
  prefsStore = createPrefsStore(path.join(userData, "prefs.json"), {
    legacyThemeFile: path.join(userData, "theme.json"),
  });
  themeView = createThemeView(prefsStore, nativeTheme);
  const followTheme = () => {
    for (const win of mainWindows) win.setBackgroundColor(themeView.current().colors.bg);
  };
  handlePrefs(ipcMain, prefsStore, {
    initialTheme: themeView.initial,
    defaultPaths: { "downloads.folder": downloadsFolder },
    async chooseFolder(sender, defaultPath) {
      const { canceled, filePaths } = await withOwner(sender, dialog.showOpenDialog, {
        defaultPath,
        properties: ["openDirectory", "createDirectory"],
      });
      return canceled || !filePaths.length ? null : filePaths[0];
    },
    pages: () => BrowserWindow.getAllWindows().map((win) => win.webContents),
  });
  prefsStore.onChange((section) => section === "theme" && followTheme());
  handleSystem(ipcMain);
  handleMainLog(ipcMain, mainLog, {
    clipboard,
    // Report a bug's email or issue: the mail app or the browser (the
    // handler says if it couldn't).
    openExternal: (url) => shell.openExternal(url),
    appInfo: () => ({
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      osRelease: os.release(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
    }),
  });
  handleBeatModel(ipcMain, { utilityProcess });
  // Stems (src/features/stems/): from the source, the model exported into models/ is used.
  stems = handleStems(ipcMain, {
    utilityProcess,
    MessageChannelMain,
    userData,
    devCopy: app.isPackaged ? null : path.join(ROOT, "models", "htdemucs-6s.onnx"),
    fetch: net.fetch,
  });
  handleSplash(ipcMain);
  handleVideoWindows(ipcMain); // Video window (src/features/video-window/)
  nativeTheme.on("updated", followTheme); // "Automatic" follows the system
  const mediaFiles = createMediaFiles();
  mediaFiles.handle(protocol);
  const projectFiles = createProjectFiles({ mediaFiles, dialogs: projectDialogs, appVersion: app.getVersion() });
  const recentFiles = createRecentFiles(path.join(userData, "recent-files.json"));
  const pages = () => [...mainWindows].map((win) => win.webContents);
  sessions = createSessionStore(path.join(userData, "last-session"), {
    mediaFiles,
    projectFiles,
    // Its session isn't the last one any more: what it kept, it hasn't.
    onDisplaced: (id) =>
      pages()
        .find((page) => page.id === id && !page.isDestroyed())
        ?.send("session:displaced"),
  });
  // A project opens with the changes the last session kept of it, if
  // EarBee closed without saving them (session-store.js).
  const openProject = openWithKeptChanges(projectFiles, sessions);
  // Downloads not saved in a project, with Settings › Downloads › Keep
  // every download off (unsaved-downloads.js): listed as they finish, and
  // deleted at the next start, unless a saved project links to them.
  const unsavedDownloads = createUnsavedDownloads(path.join(userData, "unsaved-downloads.json"), {
    keepAll: () => prefsStore.get("downloads")?.keep !== false,
  });
  app.on("will-quit", () => unsavedDownloads.leave()); // no longer one of the EarBees running
  // Still running: so a crashed EarBee's process id, given to another
  // program, isn't taken for this one (unsaved-downloads.js).
  setInterval(() => unsavedDownloads.beat(), BEAT_MS).unref();
  // Keep every download turned back on: the listed ones are kept at once.
  prefsStore.onChange((section) => section === "downloads" && unsavedDownloads.keepingAll());
  handleProjects(ipcMain, projectFiles, {
    mediaFiles,
    dialogs: projectDialogs,
    state: projectState,
    recentFiles,
    open: openProject,
    mediaKept: unsavedDownloads.kept,
  });
  handleRecentFiles(ipcMain, recentFiles, { mediaFiles, projectFiles, pages, open: openProject });
  // A Mac's menu bar (app-menu.js); elsewhere, only the pages' "listening".
  handleAppMenu(ipcMain, {
    Menu,
    recentFiles,
    windows: () => [...mainWindows],
    focused: () => BrowserWindow.getFocusedWindow(),
    newWindow: createWindow,
    // A video window in front: its own app window (Video window (src/features/video-window/)).
    ownerOf: (win) => [...mainWindows].find((own) => own.webContents.id === videoWindowOwner(win)) ?? null,
    dialogUp: (contents) => dialogsUp.has(contents.id),
    packaged: app.isPackaged,
    appName: app.name,
  });
  // An earlier run's stems copies nothing names any more, a day old, go
  // now, not only after the next change. (Not younger ones: `npm start`
  // beside the installed EarBee uses the same folder, lock or not.)
  sessions.tidy();
  // The last start's unsaved downloads go now, but the last session's (and
  // the newest; nothing while another EarBee uses this settings folder).
  unsavedDownloads.tidy({ spare: [sessions.mediaPath()], removed: (file) => recentFiles.forget(file) });
  handleSessions(ipcMain, sessions);
  handleDownloads(ipcMain, {
    binDir: path.join(userData, "bin"),
    saveDir: downloadsFolder,
    prefs: () => /** @type {{ folder: string | null, maxHeight: number }} */ (prefsStore.get("downloads")),
    fetch: net.fetch, // follows the system's proxy settings
    share: mediaFiles.share,
    onDownloaded: unsavedDownloads.downloaded,
    // A search result, in the browser (no browser: just a warning).
    openExternal: (url) => shell.openExternal(url).catch((error) => console.warn("Couldn't open the link:", error)),
  });
  // Updates (src/features/updates.js)
  updates = handleUpdates(ipcMain, {
    prefs: prefsStore,
    version: app.getVersion(),
    mode: updateMode({
      platform: process.platform,
      isAppImage: Boolean(process.env.APPIMAGE),
      packaged: app.isPackaged,
    }),
    pages: () => [...mainWindows].map((win) => win.webContents),
    fetch: net.fetch,
    openExternal: (url) => shell.openExternal(url).catch((error) => console.warn("Couldn't open the link:", error)),
    windows: () => [...mainWindows],
    appImage: process.platform === "linux" ? (process.env.APPIMAGE ?? null) : null,
  });
  createWindow();

  if (app.commandLine.hasSwitch("gpu-info")) {
    logGpuInfo().catch((error) => console.error("Couldn't read GPU info:", error));
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});
