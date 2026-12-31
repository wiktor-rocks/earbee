// The end-to-end harness: an offscreen window with the app, and the helpers
// the topic files use (see run.cjs for how the run works). createHarness()
// returns them all in one object, `h`.
const { app, BrowserWindow, ipcMain: anyonesIpc, nativeTheme, protocol, session, utilityProcess } = require("electron");
const path = require("path");
const fs = require("fs");

// The app under test: the project root, or a packaged app's resources dir
// (TB_APP_PATH, see launch.cjs). Fixtures and screenshots live in tests/.
const TESTS = path.join(__dirname, "..");
const PROJECT = process.env.TB_APP_PATH || path.resolve(TESTS, "..");
const FIXTURES = path.join(TESTS, "fixtures");
const OUTPUT = path.join(TESTS, "output");
const DOWNLOADS = path.join(OUTPUT, "downloads");
// TB_VISIBLE=1: a real, visible window instead of the offscreen one, to
// watch a run or measure what the screen shows (local/bench). The topics
// expect the offscreen window; some checks may differ in a visible one.
const VISIBLE = process.env.TB_VISIBLE === "1";
// As main.js: the handlers hear only the app's page, and the page gets no
// permission but the clipboard (electron/page-guard.js).
const pageGuard = require(path.join(PROJECT, "electron", "page-guard.js"));
const { fileUrl } = require(path.join(PROJECT, "electron", "paths.js"));
const ipcMain = pageGuard.trustedIpc(anyonesIpc, path.join(PROJECT, "index.html"));

const results = { pass: 0, fail: 0 };
const check = (name, ok, detail = "") => {
  ok ? results.pass++ : results.fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, within = 0.06) => Math.abs(a - b) <= within;

// Call before app is ready.
function prepare() {
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.rmSync(DOWNLOADS, { recursive: true, force: true });
  app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
  require(path.join(PROJECT, "electron", "media-files.js")).registerMediaScheme(protocol); // as main.js does
}

async function createHarness() {
  pageGuard.limitPermissions(session.defaultSession);
  const blocked = [];
  const filesRead = []; // every file: address the page asked for (the app's own files too)
  session.defaultSession.webRequest.onBeforeRequest((details, cb) => {
    if (details.url.startsWith("file:")) filesRead.push(details.url);
    const ok =
      details.url.startsWith("file:") ||
      details.url.startsWith("devtools:") ||
      details.url.startsWith("data:") ||
      details.url.startsWith("blob:") ||
      details.url.startsWith("earbee-media:");
    if (!ok) blocked.push(details.url);
    cb({ cancel: !ok });
  });
  // As main.js does, but with the fake yt-dlp. The app's preload runs
  // alongside the instrumentation preload.
  // Its reads are counted (mediaReads), to see downloads read by URL.
  const { SCHEME, createMediaFiles } = require(path.join(PROJECT, "electron", "media-files.js"));
  const mediaFiles = createMediaFiles();
  const mediaReads = { count: 0 };
  protocol.handle(SCHEME, (request) => {
    mediaReads.count++;
    return mediaFiles.respond(request);
  });
  // The settings as main.js keeps them, in a fresh file each run; the
  // system is treated as dark, so "Automatic" is predictable. The folder
  // picker is a stand-in: it answers `folderChoice.path` (null = canceled)
  // and counts how often it was asked.
  nativeTheme.themeSource = "dark";
  const prefsFile = path.join(OUTPUT, "prefs.json");
  fs.rmSync(prefsFile, { force: true });
  const { createPrefsStore, createThemeView, handlePrefs } = require(path.join(PROJECT, "electron", "prefs-store.js"));
  const prefsStore = createPrefsStore(prefsFile);
  const folderChoice = { path: null, asked: 0 };
  handlePrefs(ipcMain, prefsStore, {
    initialTheme: createThemeView(prefsStore, nativeTheme).initial,
    defaultPaths: { "downloads.folder": DOWNLOADS },
    chooseFolder: async () => (folderChoice.asked++, folderChoice.path),
    pages: () => BrowserWindow.getAllWindows().map((win) => win.webContents),
  });
  // Downloads as main.js does them, but with the fake yt-dlp. Search
  // results' pictures come from a stand-in fetch (a 1×1 PNG for
  // https://fake.test/…), and the browser is a list of what it was asked
  // to open (externalOpens).
  const PIXEL = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const fakeFetch = async (url) =>
    String(url).startsWith("https://fake.test/")
      ? new Response(PIXEL, { headers: { "content-type": "image/png" } })
      : new Response(null, { status: 404 });
  const externalOpens = [];
  // Unsaved downloads as main.js keeps them, in a fresh file each run.
  const { createUnsavedDownloads } = require(path.join(PROJECT, "electron", "unsaved-downloads.js"));
  const unsavedDownloadsFile = path.join(OUTPUT, "unsaved-downloads.json");
  fs.rmSync(unsavedDownloadsFile, { force: true });
  const unsavedDownloads = createUnsavedDownloads(unsavedDownloadsFile, {
    keepAll: () => prefsStore.get("downloads")?.keep !== false,
  });
  prefsStore.onChange((section) => section === "downloads" && unsavedDownloads.keepingAll());
  require(path.join(PROJECT, "electron", "downloader.js")).handleDownloads(ipcMain, {
    fetch: fakeFetch,
    openExternal: (url) => externalOpens.push(url),
    binDir: path.join(OUTPUT, "unused-bin"),
    saveDir: DOWNLOADS,
    prefs: () => prefsStore.get("downloads"),
    ytDlp: path.join(TESTS, "fake-yt-dlp.cjs"),
    share: mediaFiles.share,
    onDownloaded: unsavedDownloads.downloaded,
  });
  // Project files as main.js handles them, with stand-in dialogs: each
  // answers what `projectDialogs` holds (save/locate/choose: a path or null;
  // network: "look" | "choose" | "cancel";
  // confirm: "save" | "discard" | "cancel") and is recorded in `asked`. A
  // promise there keeps that dialog up until it settles. Each counts as up
  // for its page meanwhile (`dialogsUp`, by webContents id), as main.js counts
  // the real ones.
  const projectDialogs = {
    save: null,
    locate: null,
    network: null,
    choose: null,
    changed: null,
    replace: null,
    confirm: "discard",
    asked: [],
  };
  const { createProjectFiles, handleProjects } = require(path.join(PROJECT, "electron", "project-files.js"));
  const dialogsUp = new Map();
  const answer = (kind) => async (sender, detail) => {
    projectDialogs.asked.push([kind, detail]);
    const id = sender?.id;
    dialogsUp.set(id, (dialogsUp.get(id) ?? 0) + 1);
    try {
      return await projectDialogs[kind];
    } finally {
      const left = dialogsUp.get(id) - 1;
      if (left > 0) dialogsUp.set(id, left);
      else dialogsUp.delete(id);
    }
  };
  const stubDialogs = {
    save: answer("save"),
    locate: answer("locate"),
    network: answer("network"), // (only for Windows' paths to another computer)
    confirm: answer("confirm"),
    changed: answer("changed"), // "saveAs" | "replace" | "cancel" (null: cancel)
    replace: answer("replace"), // true | false
    choose: answer("choose"), // File › Open in a Mac's menu bar
  };
  const projectState = new Map();
  const projectFiles = createProjectFiles({ mediaFiles, dialogs: stubDialogs, appVersion: "test" });
  // setSaveDelay(ms): each project save starts that much later, as a big
  // project's would take, so a test can change something while it goes.
  let saveDelay = 0;
  const saveRightAway = projectFiles.save;
  projectFiles.save = async (...args) => {
    if (saveDelay) await new Promise((resolve) => setTimeout(resolve, saveDelay));
    return saveRightAway(...args);
  };
  // Recent files as main.js keeps them, in a fresh file each run.
  const { createRecentFiles, handleRecentFiles } = require(path.join(PROJECT, "electron", "recent-files.js"));
  const recentFilesPath = path.join(OUTPUT, "recent-files.json");
  fs.rmSync(recentFilesPath, { force: true });
  const recentFiles = createRecentFiles(recentFilesPath);
  // The last session as main.js keeps it, in a fresh folder each run.
  const { createSessionStore, handleSessions, openWithKeptChanges } = require(
    path.join(PROJECT, "electron", "session-store.js"),
  );
  const lastSessionFolder = path.join(OUTPUT, "last-session");
  fs.rmSync(lastSessionFolder, { recursive: true, force: true });
  const sessions = createSessionStore(lastSessionFolder, {
    mediaFiles,
    projectFiles,
    onDisplaced: (id) =>
      BrowserWindow.getAllWindows()
        .map((win) => win.webContents)
        .find((page) => page.id === id && !page.isDestroyed())
        ?.send("session:displaced"),
  });
  // A project opens with the last session's kept changes, as in main.js.
  const openProject = openWithKeptChanges(projectFiles, sessions);
  handleProjects(ipcMain, projectFiles, {
    mediaFiles,
    dialogs: stubDialogs,
    state: projectState,
    recentFiles,
    open: openProject,
    mediaKept: unsavedDownloads.kept,
  });
  // Closing (guardClose isn't wired here: the window never closes): what the
  // page answers when asked to save, then close. askToClose() asks it, as
  // guardClose does after Save; `closeReplies` records "close" (saved, close
  // now), "save-failed" (couldn't save: ask again) and "stay" (canceled).
  const closeReplies = [];
  ipcMain.on("project:close", () => closeReplies.push("close"));
  ipcMain.on("project:save-failed", () => closeReplies.push("save-failed"));
  ipcMain.on("project:stay", () => closeReplies.push("stay"));
  handleRecentFiles(ipcMain, recentFiles, {
    mediaFiles,
    projectFiles,
    pages: () => BrowserWindow.getAllWindows().map((win) => win.webContents),
    open: openProject,
  });
  // A Mac's menu bar (electron/app-menu.js), as main.js sets it up, but
  // without the menu (this isn't a Mac): `menu.run(command, id?)` sends the
  // page what an item of it sends. Always to the one window.
  const menu = require(path.join(PROJECT, "electron", "app-menu.js")).handleAppMenu(ipcMain, {
    Menu: null,
    recentFiles,
    windows: () => [win],
    focused: () => win,
    newWindow: () => win,
    dialogUp: (contents) => dialogsUp.has(contents.id),
    packaged: false,
    appName: "EarBee",
    platform: "linux",
  });
  // setStemCopyDelay(ms): each stem kept for the last session takes that
  // much longer, so a test can play, save or open something meanwhile.
  let stemCopyDelay = 0;
  const addStemRightAway = sessions.addStem;
  sessions.addStem = async (...args) => {
    if (stemCopyDelay) await new Promise((resolve) => setTimeout(resolve, stemCopyDelay));
    return addStemRightAway(...args);
  };
  handleSessions(ipcMain, sessions);
  // As main.js does, except that a test can pretend the system has only
  // `memory.available` bytes left, or `memory.total` in all (null: the
  // real figure; `memory.available` undefined: unknown, as on macOS).
  const memory = { available: null, total: null };
  const { availableMemory, totalMemory } = require(path.join(PROJECT, "electron", "system.js"));
  ipcMain.handle("system:available-memory", () =>
    memory.available === undefined ? null : (memory.available ?? availableMemory()),
  );
  ipcMain.handle("system:total-memory", () => memory.total ?? totalMemory());
  // The main process's log (electron/main-log.js), as main.js has it, but
  // without the harness's own console: a test adds an entry with
  // `mainLog.add(text, detail)`. Report a bug's mail app and browser are a
  // list of the links they were asked to open (`report.opened`); with
  // `report.fails` they can't open.
  const { createMainLog, handleMainLog } = require(path.join(PROJECT, "electron", "main-log.js"));
  const mainLog = createMainLog();
  const report = { opened: [], fails: false };
  handleMainLog(ipcMain, mainLog, {
    openExternal: async (url) => {
      report.opened.push(url);
      if (report.fails) throw new Error("No mail app or browser (a test)");
    },
    clipboard: require("electron").clipboard,
    appInfo: () => ({
      version: require(path.join(PROJECT, "package.json")).version, // the harness isn't EarBee: app.getVersion() is Electron's
      platform: process.platform,
      arch: process.arch,
      osRelease: require("os").release(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
    }),
  });
  // Updates (src/features/updates.js): main.js only checks when packaged,
  // so nothing is checked here. A test shows the pill with
  // `updates.set(state)` and counts what its clicks asked for.
  const updates = {
    state: null,
    restarts: 0,
    opens: 0,
    gone: "", // what a restart answers when the downloaded update has gone
    set(state) {
      updates.state = state;
      wc.send("updates:state", state);
    },
  };
  ipcMain.handle("updates:state", () => updates.state);
  ipcMain.handle("updates:restart", () => {
    updates.restarts++;
    return updates.gone ? { ok: false, error: updates.gone } : { ok: true };
  });
  ipcMain.on("updates:open", () => updates.opens++);
  // The beat model as main.js runs it.
  require(path.join(PROJECT, "electron", "beat-model.js")).handleBeatModel(ipcMain, { utilityProcess });
  // Stems (src/features/stems/): as main.js runs it from the source, but
  // with a stand-in model (scripts/make-fake-stem-model.py: the stems are
  // the song ÷ 6), so separating takes seconds and needs no download.
  // TB_STEM_MODEL=real uses the model exported into models/ instead.
  const stemsUserData = path.join(OUTPUT, "stems-user-data");
  fs.rmSync(stemsUserData, { recursive: true, force: true });
  const stemModel =
    process.env.TB_STEM_MODEL === "real"
      ? path.join(PROJECT, "models", "htdemucs-6s.onnx")
      : path.join(TESTS, "unit", "fixtures", "stem-model-fake.onnx");
  // The app sees the model through a link here, so setStemModelGone(true)
  // can take it away (as if its file were deleted) and false bring it back.
  const stemModelSeen = path.join(OUTPUT, "stem-model.onnx");
  const showStemModel = (shown) => {
    fs.rmSync(stemModelSeen, { force: true });
    if (!shown) return;
    try {
      fs.symlinkSync(stemModel, stemModelSeen);
    } catch {
      fs.copyFileSync(stemModel, stemModelSeen);
    }
  };
  showStemModel(true);
  // setStemDelay(ms): each segment takes that much longer (stem-process-slow.cjs).
  // setStemStartFails(true): the stem process can't be started.
  let stemDelay = 0;
  let stemStartFails = false;
  const stemsUtility = {
    fork(script, args, options) {
      if (stemStartFails) throw new Error("the stem process can't start (a test)");
      return stemDelay
        ? utilityProcess.fork(
            path.join(TESTS, "e2e", "stem-process-slow.cjs"),
            [String(stemDelay), script, ...args],
            options,
          )
        : utilityProcess.fork(script, args, options);
    },
  };
  require(path.join(PROJECT, "electron", "stems", "index.js")).handleStems(ipcMain, {
    utilityProcess: stemsUtility,
    MessageChannelMain: require("electron").MessageChannelMain,
    userData: stemsUserData,
    devCopy: stemModelSeen,
    fetch: fakeFetch,
  });
  // Video window (src/features/video-window/): as main.js allows it, but
  // hidden (an offscreen window.open window gets no size); videoWin() is
  // the open one (or null).
  const videoWindow = require(path.join(PROJECT, "electron", "windows.js"));
  videoWindow.handleVideoWindows(ipcMain);
  session.defaultSession.registerPreloadScript({
    type: "frame",
    filePath: path.join(PROJECT, "electron", "preload.js"),
  });
  const win = new BrowserWindow({
    show: VISIBLE,
    width: 1200,
    height: 800,
    webPreferences: {
      offscreen: !VISIBLE,
      preload: path.join(TESTS, "preload.cjs"),
      sandbox: true, // as in main.js
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });
  win.webContents.setFrameRate(60);
  videoWindow.allowVideoWindow(win, {
    extraOptions: { show: false, webPreferences: { backgroundThrottling: false } },
  });
  const videoWin = () => BrowserWindow.getAllWindows().find((other) => other !== win && !other.isDestroyed()) ?? null;
  win.webContents.focus();
  const securityWarnings = [];
  win.webContents.on("console-message", (e) => {
    if (e.message.includes("Electron Security Warning")) securityWarnings.push(e.message.split("\n")[0]);
    else if (e.level === "error" || e.level === "warning") console.log("  [page]", e.message);
  });
  await win.loadURL(fileUrl(path.join(PROJECT, "index.html"))); // as main.js does (electron/paths.js)
  const wc = win.webContents;
  const js = (code) => wc.executeJavaScript(code);
  const dbg = wc.debugger;
  dbg.attach("1.3");
  await dbg.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true });

  // Chooses `file` in the page's (hidden) file input, as the Open dialog
  // would; openFile also waits for it to load.
  async function setFiles(file) {
    const { root } = await dbg.sendCommand("DOM.getDocument");
    const { nodeId } = await dbg.sendCommand("DOM.querySelector", { nodeId: root.nodeId, selector: "#file" });
    await dbg.sendCommand("DOM.setFileInputFiles", { nodeId, files: [file] });
  }

  // Moves the slider with this id to `value`, as dragging it would.
  const slide = (id, value) =>
    js(
      `(() => { const s = document.getElementById("${id}"); s.value = "${value}"; s.dispatchEvent(new Event("input")); })()`,
    );

  async function openFile(file) {
    await setFiles(file);
    for (let i = 0; i < 200; i++) {
      await sleep(50);
      if (await js(`document.getElementById("loadingOverlay").hidden && !document.getElementById("play").disabled`))
        break;
    }
    await sleep(300);
    // A file opens zoomed in on its start; the topics assume the whole
    // track in view, so note the opening view (06-zoom checks it) and zoom
    // all the way out.
    opened.view = await js(VIEW);
    const { x, y } = await js(
      `(() => { const r = document.getElementById("waveform").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`,
    );
    for (let i = 0; i < 20; i++) wc.sendInputEvent({ type: "mouseWheel", x, y, deltaX: 0, deltaY: -3000 });
    await sleep(300);
  }
  // The whole waveform's left edge and width, the visible part's, and the scroll.
  const VIEW = `(() => { const host = document.querySelector("#waveform > div").shadowRoot; const w = host.querySelector(".wrapper").getBoundingClientRect(); const c = document.getElementById("waveform").getBoundingClientRect(); return { wl: w.left, ww: w.width, cl: c.left, cw: c.width, scroll: host.querySelector(".scroll").scrollLeft }; })()`;
  const opened = { view: null };
  function key(keyCode, modifiers = []) {
    wc.sendInputEvent({ type: "keyDown", keyCode, modifiers });
    wc.sendInputEvent({ type: "keyUp", keyCode, modifiers });
  }
  const rect = () =>
    js(
      `(() => { const w = document.querySelector("#waveform > div").shadowRoot.querySelector(".wrapper").getBoundingClientRect(); const c = document.getElementById("waveform").getBoundingClientRect(); return { left: w.left, width: w.width, y: c.top + c.height / 2 }; })()`,
    );
  const duration = () => js(`__parseTime(document.getElementById("trackTime").textContent.split(" / ")[1])`);
  async function xAt(time) {
    const r = await rect();
    const d = await duration();
    return Math.round(r.left + (time / d) * r.width);
  }
  async function click(time, modifiers = []) {
    const r = await rect();
    const x = await xAt(time);
    const y = Math.round(r.y);
    wc.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1, modifiers });
    wc.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1, modifiers });
    await sleep(120);
  }
  async function drag(from, to, modifiers = [], fromX, toX) {
    const r = await rect();
    const y = Math.round(r.y);
    const x1 = fromX ?? (await xAt(from));
    const x2 = toX ?? (await xAt(to));
    wc.sendInputEvent({ type: "mouseDown", x: x1, y, button: "left", clickCount: 1, modifiers });
    for (let i = 1; i <= 6; i++) {
      wc.sendInputEvent({ type: "mouseMove", x: Math.round(x1 + ((x2 - x1) * i) / 6), y, button: "left", modifiers });
      await sleep(20);
    }
    wc.sendInputEvent({ type: "mouseUp", x: x2, y, button: "left", clickCount: 1, modifiers });
    await sleep(150);
  }
  async function shot(name) {
    for (let attempt = 0; attempt < 5; attempt++) {
      wc.invalidate();
      await sleep(100);
      try {
        fs.writeFileSync(path.join(OUTPUT, name), (await win.capturePage()).toPNG());
        return;
      } catch (e) {
        if (attempt === 4) console.log("  screenshot failed:", name, e.message);
      }
    }
  }
  const pos = () => js(`__parseTime(document.getElementById("trackTime").textContent)`);
  // The confirmations showing (ui/toast.js): [{ text, detail }], oldest
  // first. The notice or error showing is __message() (tests/preload.cjs).
  const toasts = () =>
    js(
      `[...document.querySelectorAll("#notices .toast-done:not(.leaving)")].map((t) => ({ text: t.querySelector(".toast-text").textContent, detail: t.querySelector("small")?.textContent ?? "" }))`,
    );
  const clearToasts = () => js(`document.querySelectorAll("#notices .toast").forEach((t) => t.remove())`);
  const loopInfo = () =>
    js(
      `(() => { const e = document.getElementById("loopInfo"); return { hidden: e.hidden, text: e.textContent, disabled: e.classList.contains("disabled") }; })()`,
    );
  const loopRange = async () => {
    const l = await loopInfo();
    if (l.hidden) return null;
    const [a, b] = l.text
      .replace("↻", "")
      .split("–")
      .map((t) => js(`__parseTime(${JSON.stringify(t.trim())})`));
    return { start: await a, end: await b, enabled: !l.disabled };
  };
  const sample = (ms) => js(`__sample(${ms})`);
  // First position after the key press took effect (the cursor moved).
  const firstMoved = (s, before) => (s.find((q) => Math.abs(q.pos - before) > 0.0005) ?? s.at(-1)).pos;
  const playing = () => js(`document.getElementById("play").textContent.includes("Pause")`);
  const ensurePaused = async () => {
    if (await playing()) {
      key(",");
      await sleep(150);
    }
  };

  return {
    blocked,
    filesRead,
    mediaReads,
    share: mediaFiles.share, // serves a file to the page by URL, as downloads are
    win,
    securityWarnings,
    wc,
    js,
    dbg,
    setFiles,
    openFile,
    opened, // { view }: the waveform's view right after the last openFile
    key,
    rect,
    duration,
    xAt,
    click,
    drag,
    slide,
    shot,
    pos,
    loopInfo,
    loopRange,
    toasts,
    clearToasts,
    sample,
    firstMoved,
    playing,
    ensurePaused,
    prefsFile,
    prefsStore,
    folderChoice,
    mainLog, // the main process's log (electron/main-log.js)
    report, // Report a bug: { opened: the links asked for, fails: whether they can't open }
    clipboardText: () => require("electron").clipboard.readText(),
    projectDialogs,
    menu, // a Mac's menu bar: menu.run(command, id?)
    recentFiles,
    recentFilesPath,
    sessions, // the last session (electron/session-store.js)
    lastSessionFolder,
    unsavedDownloads,
    setStemDelay: (ms) => (stemDelay = ms), // Stems: each segment this much slower
    setSaveDelay: (ms) => (saveDelay = ms), // each project save this much slower
    setStemCopyDelay: (ms) => (stemCopyDelay = ms), // each stem kept for the last session this much slower
    setStemStartFails: (yes) => (stemStartFails = yes), // Stems: the stem process can't start
    setStemModelGone: (gone) => showStemModel(!gone), // Stems: the model's file deleted, or back
    externalOpens, // the links Open on YouTube passed to the system browser
    projectState, // the page's unsaved state, as the main process hears it
    askToClose: () => wc.send("project:save-then-close"), // see closeReplies
    closeReplies,
    videoWin, // the video window (src/features/video-window/), or null
    memory,
    updates,
    check,
    sleep,
    near, // a and b within `within` seconds of each other
    FIXTURES,
    OUTPUT,
    DOWNLOADS,
  };
}

module.exports = { prepare, createHarness, results };
