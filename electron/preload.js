// The page's only ways out of its sandbox, exposed as window.earbee:
//   - downloading a link, or searching by keywords (see downloader.js); the page hides its download
//     buttons when this is missing (e.g. opened in a plain browser);
//   - the memory available for a track, and all of it (see system.js);
//   - running the beat model on one window of a spectrogram (see beat-model.js);
//   - separating the open song's stems (see stems/index.js): the model's
//     file, and a process the page's worker talks to over a port;
//   - saying the page is ready, so its window shows (see windows.js, "The splash");
//   - project files (.ebee; see project-files.js): opening, saving, and
//     whether there are unsaved changes; a File's path is found here, so
//     the page never names a path itself;
//   - the recent files (see recent-files.js): listed and opened by id;
//   - a Mac's menu bar (see app-menu.js): the commands chosen there, by
//     name, and its File › Open, whose dialog the main process shows;
//   - the settings (see prefs-store.js): read at startup, changed one at a
//     time, and every change heard; the saved colour theme is applied here,
//     before the page renders, so it never flashes the default colours;
//   - the main process's warnings and errors, for the page's log (see
//     main-log.js), and the app's version and system, for a bug report;
//     and the bug report's email or GitHub issue, opened by name ("email"
//     or "github"), never by a link the page gives.
const { contextBridge, ipcRenderer, webUtils } = require("electron");

// Electron runs this preload in the video window too (src/features/video-
// window/): an empty about:blank window that the page opens and fills. It
// has nothing to say to the main process, which would refuse it anyway
// (page-guard.js), so there it sends nothing at start.
const isPage = location.protocol === "file:";

// This page load, for the last session (electron/session-store.js): each
// write says which page it's from, and a new page (a reload, after a crash
// too) says it has started, so the store knows when the page that kept the
// last session is gone. Not something the page itself handles.
const pageId = crypto.randomUUID();
if (isPage) ipcRenderer.send("session:page-started", pageId);
const fromPage = (request) => ({ ...request, page: pageId });

// The path of a File the user chose or dropped; "" if it has none.
const pathOf = (file) => {
  try {
    return webUtils.getPathForFile(file);
  } catch {
    return "";
  }
};

/* ---------- Settings, and the theme ---------- */

let initial = null; // { values, defaultPaths, theme: { scheme, variables } }
try {
  if (isPage) initial = ipcRenderer.sendSync("prefs:initial");
} catch (error) {
  console.warn("No saved settings:", error);
}
const initialTheme = initial?.theme;

// <html> doesn't exist yet when the preload runs; set the variables the
// moment it appears, before anything inside it is parsed.
function applyInitialTheme() {
  const root = document.documentElement;
  for (const [variable, value] of Object.entries(initialTheme.variables)) root.style.setProperty(variable, value);
  root.style.colorScheme = initialTheme.scheme;
}

if (initialTheme?.variables) {
  if (document.documentElement) applyInitialTheme();
  else {
    const watcher = new MutationObserver(() => {
      if (!document.documentElement) return;
      watcher.disconnect();
      applyInitialTheme();
    });
    watcher.observe(document, { childList: true });
  }
}

// Stems (src/features/stems/): the stem process's port, to the page.
ipcRenderer.on("stems:port", (event) => window.postMessage("earbee:stems-port", "*", event.ports));

contextBridge.exposeInMainWorld("earbee", {
  // Resolves to { ok: true, name, path, url } or { ok: false, canceled, error };
  // `url` serves the saved file in pieces (media-files.js).
  download: (url, kind, maxHeight) =>
    ipcRenderer.invoke("download:start", String(url), String(kind), Number(maxHeight)),
  cancelDownload: () => ipcRenderer.invoke("download:cancel"),
  // Resolves to { ok: true, searchId, results, more } or { ok: false, canceled, error }
  // (src/search/sources.js says what a result is); setup progress comes
  // through onDownloadProgress.
  search: (text, source, page) => ipcRenderer.invoke("download:search", String(text), String(source), Number(page)),
  cancelSearch: () => ipcRenderer.invoke("download:cancel-search"),
  // Calls `callback` with { searchId, index, src } as each result's picture arrives; returns a function that stops it.
  onThumbnail(callback) {
    const listener = (_event, thumbnail) => callback(thumbnail);
    ipcRenderer.on("download:thumbnail", listener);
    return () => ipcRenderer.removeListener("download:thumbnail", listener);
  },
  // A search result's page in the system browser (only the sources' sites).
  openExternal: (url) => ipcRenderer.invoke("download:open-external", String(url)),
  // Calls `callback` with each progress report; returns a function that stops it.
  onDownloadProgress(callback) {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on("download:progress", listener);
    return () => ipcRenderer.removeListener("download:progress", listener);
  },

  // Bytes the system can still give programs, or null if unknown.
  availableMemory: () => ipcRenderer.invoke("system:available-memory"),
  // All of the system's memory, in bytes.
  totalMemory: () => ipcRenderer.invoke("system:total-memory"),

  // The beat model on one spectrogram window (a Float32Array of 1500 × 128):
  // resolves to { ok: true, beat, downbeat } (logits) or { ok: false, error }.
  beatWindow: (input) =>
    input instanceof Float32Array
      ? ipcRenderer.invoke("beats:window", input)
      : Promise.resolve({ ok: false, error: "not a Float32Array" }),

  // Stems (src/features/stems/): see electron/stems/index.js. After
  // start(), the process's port arrives as a window "message" event whose
  // data is "earbee:stems-port" (a port can't cross the bridge itself).
  stems: {
    model: () => ipcRenderer.invoke("stems:model"),
    download: () => ipcRenderer.invoke("stems:download"),
    start: () => ipcRenderer.invoke("stems:start"),
    cancel: () => ipcRenderer.invoke("stems:cancel"),
    // Each calls `callback` with what was sent; returns a function that stops it.
    onProgress(callback) {
      const listener = (_event, progress) => callback(progress);
      ipcRenderer.on("stems:progress", listener);
      return () => ipcRenderer.removeListener("stems:progress", listener);
    },
    onStopped(callback) {
      const listener = (_event, stopped) => callback(stopped);
      ipcRenderer.on("stems:stopped", listener);
      return () => ipcRenderer.removeListener("stems:stopped", listener);
    },
  },

  // The main process's warnings and errors (main-log.js), for Settings ›
  // Notifications: pending() resolves to those from before the page asked
  // (oldest first), then onEntry calls `callback` with each new one. Each
  // is { time, text, detail? }.
  mainLog: {
    pending: () => ipcRenderer.invoke("log:pending"),
    onEntry(callback) {
      const listener = (_event, entry) => callback(entry);
      ipcRenderer.on("log:entry", listener);
      return () => ipcRenderer.removeListener("log:entry", listener);
    },
  },
  // { version, platform, arch, osRelease, electron, chrome }, for the top
  // of a copied log.
  appInfo: () => ipcRenderer.invoke("app:info"),
  // Text onto the clipboard (the log's Copy), whether or not the window
  // has the focus.
  copyText: (text) => ipcRenderer.invoke("clipboard:write", String(text)),
  // Report a bug (src/features/report-bug.js): the mail app with an email
  // to EarBee ("email"), or the browser at a new GitHub issue ("github");
  // resolves to whether it opened.
  openReport: (way) => ipcRenderer.invoke("report:open", String(way)),
  // One of the app's links in the browser, by its name (src/core/about.js's
  // linkFor: "website", "release-notes", "credit:<id>"…): Settings › About
  // and What's new. The main process has the URLs. Resolves to whether it opened.
  openLink: (name) => ipcRenderer.invoke("app:open-link", String(name)),

  // The page is built: the window shows and the splash closes.
  ready: () => ipcRenderer.send("app:ready"),

  // See src/features/project/. Each resolves to { ok: true, … } or
  // { ok: false, canceled?, error? }.
  project: {
    // A media file the user opened: its URL, so a project can name it.
    registerMedia: (file) => ipcRenderer.invoke("project:register-media", pathOf(file)),
    // { path, name, sections, media: { name, url }, embedded, linkable, relinked }
    open: (file) => ipcRenderer.invoke("project:open", pathOf(file)),
    // File › Open in a Mac's menu bar: the native Open dialog. The main
    // process keeps the file; this answers { ok: true, name } or
    // { ok: false, canceled?, error? }.
    choose: () => ipcRenderer.invoke("project:choose"),
    // Then, once unsaved changes are dealt with, opening it: what open
    // answers for a project, or { ok: true, media: { name, url } } for a
    // song or video (as recent.open).
    openChosen: () => ipcRenderer.invoke("project:open-chosen"),
    // { file (null: ask), mediaUrl, embed, duration, sections } → { path, name, embedded, linkable }.
    // `file` must be a path open or save gave this window (project-files.js).
    save: (request) => ipcRenderer.invoke("project:save", request),
    // "save" | "discard" | "cancel"
    confirm: (name) => ipcRenderer.invoke("project:confirm", String(name ?? "")),
    setDirty: (dirty, name) => ipcRenderer.send("project:dirty", Boolean(dirty), String(name ?? "")),
    // The window is closing and the user chose Save (or the project saves
    // itself): `callback` saves, then calls close(), or saveFailed() if it
    // couldn't, which asks Save / Don't save / Cancel, or stay() if the
    // user canceled.
    onSaveThenClose(callback) {
      const listener = () => callback();
      ipcRenderer.on("project:save-then-close", listener);
      return () => ipcRenderer.removeListener("project:save-then-close", listener);
    },
    close: () => ipcRenderer.send("project:close"),
    saveFailed: () => ipcRenderer.send("project:save-failed"),
    stay: () => ipcRenderer.send("project:stay"),
  },

  // Recent files (src/features/recent.js, electron/recent-files.js). The
  // lists are { projects, files }, each a list of { id, name, folder },
  // newest first; an entry is named by its id, never by a path.
  recent: {
    list: () => ipcRenderer.invoke("recent:list"),
    // { ok: true, media: { name, url } } for a file, what project.open answers
    // for a project (which has `sections` too), or { ok: false, canceled?, error? }.
    open: (id) => ipcRenderer.invoke("recent:open", String(id)),
    // What has just loaded, by the URL it's served under.
    note: (url) => ipcRenderer.invoke("recent:note", String(url)),
    // Each resolves to the lists after it.
    remove: (id) => ipcRenderer.invoke("recent:remove", String(id)),
    clear: () => ipcRenderer.invoke("recent:clear"),
    // Calls `callback` with the lists after every change; returns a function that stops it.
    onChanged(callback) {
      const listener = (_event, lists) => callback(lists);
      ipcRenderer.on("recent:changed", listener);
      return () => ipcRenderer.removeListener("recent:changed", listener);
    },
  },

  // A Mac's menu bar (src/features/app-menu.js, electron/app-menu.js):
  // calls `callback` with each { command, id? } chosen there for this
  // window. The main process holds them back until this is called.
  // Returns a function that stops it.
  onMenuCommand(callback) {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on("menu:command", listener);
    ipcRenderer.send("menu:listening");
    return () => ipcRenderer.removeListener("menu:command", listener);
  },

  // The last session (src/features/project/last-session.js,
  // electron/session-store.js): kept as you go, offered on the next start.
  session: {
    // { mediaUrl, sections, unsaved } → whether it was kept (it landed)
    write: (request) => ipcRenderer.invoke("session:write", fromPage(request)),
    // The same, as the page goes: done before it returns.
    writeFinal: (request) => ipcRenderer.sendSync("session:write-final", fromPage(request)),
    // { name, savedAt, project, unsaved }, or null
    summary: () => ipcRenderer.invoke("session:summary"),
    // { ok: true, kind: "media", media, sections }, or what project.open
    // answers plus { session, changedSince }; or { ok: false, canceled?, error? }
    open: () => ipcRenderer.invoke("session:open"),
    forget: () => ipcRenderer.invoke("session:forget"),
    // Don't save, in the page: what it kept of the session is thrown away
    // (a project goes back to as last saved).
    dropChanges: () => ipcRenderer.invoke("session:drop-changes"),
    // Calls `callback` when another window's session has taken this one's
    // place (one last session per computer); returns a function that stops it.
    onDisplaced(callback) {
      const listener = () => callback();
      ipcRenderer.on("session:displaced", listener);
      return () => ipcRenderer.removeListener("session:displaced", listener);
    },
    // The stems' bytes, a stem at a time: begin → { ok, token }, add each,
    // end; or abort, which throws away what was written.
    beginStems: () => ipcRenderer.invoke("session:stems-begin"),
    addStem: (token, id, bytes) => ipcRenderer.invoke("session:stems-add", String(token), String(id), bytes),
    endStems: (token) => ipcRenderer.invoke("session:stems-end", String(token)),
    abortStems: (token) => ipcRenderer.invoke("session:stems-abort", String(token)),
  },

  // See src/ui/prefs.js. set, reset and chooseFolder resolve to
  // { ok: true, values } (the section's values after it) or { ok: false, error }.
  prefs: {
    values: initial?.values ?? null, // { [section]: { [key]: value } }
    defaultPaths: initial?.defaultPaths ?? {}, // what a folder's null means, by "section.key"
    set: (section, key, value) => ipcRenderer.invoke("prefs:set", String(section), String(key), value),
    reset: (section, key) => ipcRenderer.invoke("prefs:reset", String(section), key == null ? undefined : String(key)),
    chooseFolder: (section, key) => ipcRenderer.invoke("prefs:choose-folder", String(section), String(key)),
    // Calls `callback` with { section, values } after every change; returns a function that stops it.
    onChanged(callback) {
      const listener = (_event, change) => callback(change);
      ipcRenderer.on("prefs:changed", listener);
      return () => ipcRenderer.removeListener("prefs:changed", listener);
    },
  },

  // Updates (src/features/updates.js, electron/updates.js): the state is
  // null, { kind: "ready", version } (installs on quit) or
  // { kind: "available", version, url } (a newer release to download).
  updates: {
    state: () => ipcRenderer.invoke("updates:state"),
    // Calls `callback` with each new state; returns a function that stops it.
    onState(callback) {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on("updates:state", listener);
      return () => ipcRenderer.removeListener("updates:state", listener);
    },
    // { ok }, or { ok: false, error }: the downloaded update has gone.
    restart: () => ipcRenderer.invoke("updates:restart"),
    openRelease: () => ipcRenderer.send("updates:open"),
  },

  // Video window (src/features/video-window/): its "always on top"; each
  // resolves to the state now (electron/windows.js).
  videoWindow: {
    alwaysOnTop: () => ipcRenderer.invoke("video-window:always-on-top"),
    setAlwaysOnTop: (on) => ipcRenderer.invoke("video-window:always-on-top", Boolean(on)),
  },
});
