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
// one opens first and gets the command once its page is listening.
//
//   menuTemplate({ appName, recent, packaged, run, newWindow, clearRecent })
//       the menu, as Menu.buildFromTemplate takes it (plain objects, so
//       the tests can read it without a Mac)
//   createMenuCommands({ windows, focused, newWindow })
//       { run(command, id?), listening(contents) }: sends a command to the
//       window in front, or to a new one once it listens
//   handleAppMenu(ipcMain, { Menu, recentFiles, windows, focused, newWindow, packaged, appName })
//       sets the menu (and again when the recent files change), and hears
//       each page say it's listening
const { CONFIG } = require("../src/config.js");

// What the page can be asked to do (src/features/app-menu.js runs each).
const COMMANDS = ["open", "recent", "save", "save-as", "download", "settings", "shortcuts", "report-bug"];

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
  const entries = (list) =>
    list.slice(0, CONFIG.recent.inMenu).map((entry) => ({ label: entry.name, click: () => run("recent", entry.id) }));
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
    // Undo and the rest work in text fields (a mark's name). (GitHub #7:
    // undoing marks and regions comes later.)
    { role: "editMenu" },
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
 * Sends each command to the window in front (a video window's own app
 * window, if that's in front), or opens a window for it when there's
 * none. A page gets commands once it says it's listening; until then (a
 * window just opened, a page reloading) they wait.
 * @param {object} options
 * @param {() => import("electron").BrowserWindow[]} options.windows The app's own windows, oldest first.
 * @param {() => import("electron").BrowserWindow | null} options.focused The window in front, if any.
 * @param {() => import("electron").BrowserWindow} options.newWindow Opens an app window.
 */
function createMenuCommands({ windows, focused, newWindow }) {
  /** @type {Set<number>} pages listening, by webContents id */
  const listening = new Set();
  /** @type {Map<number, { command: string, id?: string }[]>} commands waiting for a page to listen */
  const waiting = new Map();
  /** @type {WeakSet<object>} pages whose closing is watched */
  const known = new WeakSet();

  function target() {
    const own = windows().filter((win) => !win.isDestroyed());
    const front = focused();
    if (front && own.includes(front)) return front;
    const parent = front?.getParentWindow?.();
    if (parent && own.includes(parent)) return parent;
    return own.at(-1) ?? null;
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
      send((target() ?? newWindow()).webContents, message);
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
 * @param {object} options
 * @param {typeof import("electron").Menu} options.Menu
 * @param {ReturnType<typeof import("./recent-files").createRecentFiles>} options.recentFiles
 * @param {() => import("electron").BrowserWindow[]} options.windows
 * @param {() => import("electron").BrowserWindow | null} options.focused
 * @param {() => import("electron").BrowserWindow} options.newWindow
 * @param {boolean} options.packaged
 * @param {string} options.appName
 * @param {string} [options.platform]
 */
function handleAppMenu(
  ipcMain,
  { Menu, recentFiles, windows, focused, newWindow, packaged, appName, platform = process.platform },
) {
  const commands = createMenuCommands({ windows, focused, newWindow });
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
