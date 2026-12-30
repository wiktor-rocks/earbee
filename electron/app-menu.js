// The Mac's menu bar, at the top of the screen. Windows and Linux have none
// (main.js removes it: everything is in the page), but a Mac always shows
// one, and Electron's own has next to nothing in it: its File menu is only
// Close Window. With the window closed EarBee keeps running on a Mac, and
// there was no way left to open a file but to quit and start it again
// (GitHub #8).
//
// Its items do what the page's own buttons and keys do. Each sends the
// window a command by name (COMMANDS), which src/features/app-menu.js runs
// through the page's usual steps (unsaved changes asked about first); a
// command carries no path, only a recent entry's id. With no window open,
// one opens first and gets the command once its page is listening. While
// a native dialog is up for the window (Open, Save, unsaved changes), a
// command is dropped: a Mac's menu bar can still be used then, and a
// second Open would open over the first.
//
//   menuTemplate({ appName, recent, packaged, run, newWindow, clearRecent })
//       the menu, as Menu.buildFromTemplate takes it (plain objects, so
//       the tests can read it without a Mac)
//   createMenuCommands({ windows, focused, newWindow, ownerOf, dialogUp })
//       { run(command, id?), listening(contents) }: sends a command to the
//       window in front, or to a new one once it listens
//   handleAppMenu(ipcMain, { Menu, recentFiles, windows, focused, newWindow, ownerOf, dialogUp, packaged, appName })
//       sets the menu (and again when the recent files change), and hears
//       each page say it's listening
const { CONFIG } = require("../src/config.js");

// What the page can be asked to do (src/features/app-menu.js runs each).
const COMMANDS = [
  "open",
  "recent",
  "save",
  "save-as",
  "download",
  "undo",
  "redo",
  "settings",
  "shortcuts",
  "report-bug",
];

/**
 * @typedef {{ id: string, name: string }} RecentItem
 * @typedef {{ projects: RecentItem[], files: RecentItem[] }} RecentLists
 * @typedef {(command: string, id?: string) => void} RunCommand
 */

/**
 * The menu bar. Its own items say their keys, as a Mac's menus do; the
 * page handles O, S and Shift+S itself first (src/app.js, SHORTCUTS), so
 * those reach the menu only while no window is open.
 * @param {object} options
 * @param {string} options.appName
 * @param {RecentLists} options.recent
 * @param {boolean} options.packaged Without it (`npm start`), View has Reload and the developer tools.
 * @param {RunCommand} options.run
 * @param {() => void} options.newWindow
 * @param {() => void} options.clearRecent
 * @returns {import("electron").MenuItemConstructorOptions[]}
 */
function menuTemplate({ appName, recent, packaged, run, newWindow, clearRecent }) {
  const separator = /** @type {const} */ ({ type: "separator" });
  /** @returns {import("electron").MenuItemConstructorOptions} */
  const item = (label, command, accelerator) => ({
    label,
    ...(accelerator ? { accelerator } : {}),
    click: () => run(command),
  });
  // A label's "&" marks the next letter as a key on Windows, so Electron
  // drops a single one on a Mac; "&&" is one that shows.
  const entries = (list) =>
    list.slice(0, CONFIG.recent.inMenu).map((entry) => ({
      label: entry.name.replaceAll("&", "&&"),
      click: () => run("recent", entry.id),
    }));
  const projects = entries(recent.projects);
  const files = entries(recent.files);
  const recentItems = [
    ...projects,
    ...(projects.length && files.length ? [separator] : []),
    ...files,
    ...(projects.length || files.length ? [separator, { label: "Clear Menu", click: clearRecent }] : []),
  ];
  return [
    {
      label: appName,
      submenu: [
        { role: "about" },
        separator,
        item("Settings…", "settings", "CmdOrCtrl+,"),
        separator,
        { role: "services" },
        separator,
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        separator,
        { role: "quit" },
      ],
    },
    {
      label: "File",
      submenu: [
        { label: "New Window", accelerator: "CmdOrCtrl+N", click: newWindow },
        item("Open…", "open", "CmdOrCtrl+O"),
        { label: "Open Recent", enabled: recentItems.length > 0, submenu: recentItems },
        separator,
        item("Save", "save", "CmdOrCtrl+S"),
        item("Save As…", "save-as", "Shift+CmdOrCtrl+S"),
        separator,
        item("From YouTube…", "download"),
        separator,
        { role: "close" },
      ],
    },
    // Undo and Redo are the page's (src/features/undo.js): the marks, or in
    // a text field (a mark's name) the text. The rest work in text fields.
    {
      label: "Edit",
      submenu: [
        item("Undo", "undo", "CmdOrCtrl+Z"),
        item("Redo", "redo", "Shift+CmdOrCtrl+Z"),
        separator,
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "pasteAndMatchStyle" },
        { role: "delete" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        ...(packaged ? [] : /** @type {const} */ ([{ role: "reload" }, { role: "toggleDevTools" }, separator])),
        { role: "togglefullscreen" },
      ],
    },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [item("Keyboard Shortcuts", "shortcuts"), item("Report a Bug…", "report-bug")],
    },
  ];
}

/**
 * @typedef {object} CommandOptions
 * @property {() => import("electron").BrowserWindow[]} windows The app's own windows, oldest first.
 * @property {() => import("electron").BrowserWindow | null} focused The window in front, if any.
 * @property {() => import("electron").BrowserWindow} newWindow Opens an app window.
 * @property {(win: import("electron").BrowserWindow) => import("electron").BrowserWindow | null} [ownerOf]
 *   The app window a video window belongs to (windows.js, videoWindowOwner), or null.
 * @property {(contents: import("electron").WebContents) => boolean} [dialogUp] Whether a native dialog is up for the page.
 */

/**
 * Sends each command to the window in front (a video window's own app
 * window, if that's in front), or opens a window for it when there's
 * none. A page gets commands once it says it's listening; until then (a
 * window just opened, a page reloading) they wait. A command for a window
 * with a native dialog up is dropped.
 *
 * A command never goes to a window you can't see: with no EarBee window in
 * front (EarBee's only window minimised, say), the newest one is brought
 * back and forward first, or File › Open's sheet would open on a window
 * that isn't on screen, and every later command would be dropped while it
 * waits. A video window's app window is only brought back if it's
 * minimised, so the video window stays in front. This happens before the
 * dialog check, so a sheet already left up on a minimised window comes
 * back into view too.
 * @param {CommandOptions} options
 */
function createMenuCommands({ windows, focused, newWindow, ownerOf = () => null, dialogUp = () => false }) {
  /** @type {Set<number>} pages listening, by webContents id */
  const listening = new Set();
  /** @type {Map<number, { command: string, id?: string }[]>} commands waiting for a page to listen */
  const waiting = new Map();
  /** @type {WeakSet<object>} pages whose closing is watched */
  const known = new WeakSet();

  /** The window a command goes to, if any, and whether it must come to the front for it. */
  function target() {
    const own = windows().filter((win) => !win.isDestroyed());
    const front = focused();
    if (front && own.includes(front)) return { win: front, forward: false };
    const owner = front ? ownerOf(front) : null;
    if (owner && own.includes(owner)) return { win: owner, forward: false };
    return { win: own.at(-1) ?? null, forward: true };
  }

  /**
   * Puts a window back on screen if it's minimised, and in front if asked.
   * @param {import("electron").BrowserWindow} win
   * @param {boolean} forward
   */
  function show(win, forward) {
    if (win.isMinimized()) win.restore();
    if (forward) win.focus();
  }

  function send(contents, message) {
    if (listening.has(contents.id)) return contents.send("menu:command", message);
    if (!waiting.has(contents.id)) waiting.set(contents.id, []);
    waiting.get(contents.id).push(message);
  }

  return {
    /** @type {RunCommand} */
    run(command, id) {
      if (!COMMANDS.includes(command)) return;
      const message = id === undefined ? { command } : { command, id: String(id) };
      const { win, forward } = target();
      if (win) show(win, forward);
      if (win && dialogUp(win.webContents)) return;
      send((win ?? newWindow()).webContents, message);
    },

    /** A page has started listening (preload.js): what waited for it, it gets now. */
    listening(contents) {
      if (listening.has(contents.id)) return;
      listening.add(contents.id);
      // A reload: the new page listens again, and nothing goes to it until then.
      contents.once("did-start-loading", () => listening.delete(contents.id));
      if (!known.has(contents)) {
        known.add(contents);
        const { id } = contents; // (gone with the page, once destroyed)
        contents.once("destroyed", () => {
          listening.delete(id);
          waiting.delete(id);
        });
      }
      const messages = waiting.get(contents.id) ?? [];
      waiting.delete(contents.id);
      for (const message of messages) contents.send("menu:command", message);
    },
  };
}

/**
 * Sets the Mac's menu bar (only on a Mac: elsewhere there is none), and
 * hears the pages say they're listening.
 * @param {import("electron").IpcMain} ipcMain
 * @param {CommandOptions & {
 *   Menu: typeof import("electron").Menu,
 *   recentFiles: ReturnType<typeof import("./recent-files").createRecentFiles>,
 *   packaged: boolean,
 *   appName: string,
 *   platform?: string,
 * }} options
 */
function handleAppMenu(ipcMain, { Menu, recentFiles, packaged, appName, platform = process.platform, ...options }) {
  const { newWindow } = options;
  const commands = createMenuCommands(options);
  ipcMain.on("menu:listening", (event) => commands.listening(event.sender));
  if (platform !== "darwin") return commands;
  const build = () =>
    Menu.setApplicationMenu(
      Menu.buildFromTemplate(
        menuTemplate({
          appName,
          recent: recentFiles.list(),
          packaged,
          run: commands.run,
          newWindow: () => void newWindow(),
          clearRecent: () => recentFiles.clear(),
        }),
      ),
    );
  build();
  recentFiles.onChange(build);
  return commands;
}

module.exports = { COMMANDS, menuTemplate, createMenuCommands, handleAppMenu };
