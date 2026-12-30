// electron/app-menu.js: a Mac's menu bar, the commands it sends to the
// pages, and File › Open's dialog (electron/project-files.js, "project:choose"
// and "project:open-chosen").
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";

const require = createRequire(import.meta.url);
const { COMMANDS, menuTemplate, createMenuCommands, handleAppMenu } = require("../../electron/app-menu.js");
const { handleProjects } = require("../../electron/project-files.js");
const { createMediaFiles } = require("../../electron/media-files.js");

const NO_RECENT = { projects: [], files: [] };
const template = (options = {}) =>
  menuTemplate({
    appName: "EarBee",
    recent: NO_RECENT,
    packaged: true,
    run: () => {},
    newWindow: () => {},
    clearRecent: () => {},
    ...options,
  });
const menuNamed = (menu, label) => menu.find((item) => item.label === label);
const labels = (items) => items.map((item) => item.label ?? item.role ?? item.type);
const itemNamed = (items, label) => items.find((item) => item.label === label);

describe("the menu bar", () => {
  test("File has what a Mac's File menu has", () => {
    const file = menuNamed(template(), "File");
    assert.deepEqual(labels(file.submenu), [
      "New Window",
      "Open…",
      "Open Recent",
      "separator",
      "Save",
      "Save As…",
      "separator",
      "From YouTube…",
      "separator",
      "close",
    ]);
  });

  test("each item sends its command, with the keys a Mac shows", () => {
    const run = [];
    const menu = template({ run: (...args) => run.push(args) });
    const file = menuNamed(menu, "File").submenu;
    for (const [label, accelerator] of [
      ["Open…", "CmdOrCtrl+O"],
      ["Save", "CmdOrCtrl+S"],
      ["Save As…", "Shift+CmdOrCtrl+S"],
      ["From YouTube…", undefined],
    ]) {
      const item = itemNamed(file, label);
      assert.equal(item.accelerator, accelerator, label);
      item.click();
    }
    const settings = itemNamed(menuNamed(menu, "EarBee").submenu, "Settings…");
    assert.equal(settings.accelerator, "CmdOrCtrl+,");
    settings.click();
    for (const item of menu.find((entry) => entry.role === "help").submenu) item.click();
    assert.deepEqual(run, [["open"], ["save"], ["save-as"], ["download"], ["settings"], ["shortcuts"], ["report-bug"]]);
    for (const [command] of run) assert.ok(COMMANDS.includes(command), command);
  });

  test("Edit: Undo and Redo are the page's, with a Mac's keys; the rest are the system's", () => {
    const run = [];
    const edit = menuNamed(template({ run: (...args) => run.push(args) }), "Edit").submenu;
    assert.deepEqual(labels(edit), [
      "Undo",
      "Redo",
      "separator",
      "cut",
      "copy",
      "paste",
      "pasteAndMatchStyle",
      "delete",
      "selectAll",
    ]);
    assert.equal(itemNamed(edit, "Undo").accelerator, "CmdOrCtrl+Z");
    assert.equal(itemNamed(edit, "Redo").accelerator, "Shift+CmdOrCtrl+Z");
    itemNamed(edit, "Undo").click();
    itemNamed(edit, "Redo").click();
    assert.deepEqual(run, [["undo"], ["redo"]]);
    for (const [command] of run) assert.ok(COMMANDS.includes(command), command);
  });

  test("New Window opens a window, in the main process", () => {
    let opened = 0;
    itemNamed(menuNamed(template({ newWindow: () => opened++ }), "File").submenu, "New Window").click();
    assert.equal(opened, 1);
  });

  test("Open Recent lists the projects, then the files, and Clear Menu", () => {
    const run = [];
    let cleared = 0;
    const recent = {
      projects: [{ id: "p1", name: "work.ebee" }],
      files: [
        { id: "f1", name: "a.mp3" },
        { id: "f2", name: "b.mp4" },
      ],
    };
    const menu = template({ recent, run: (...args) => run.push(args), clearRecent: () => cleared++ });
    const openRecent = itemNamed(menuNamed(menu, "File").submenu, "Open Recent");
    assert.equal(openRecent.enabled, true);
    assert.deepEqual(labels(openRecent.submenu), [
      "work.ebee",
      "separator",
      "a.mp3",
      "b.mp4",
      "separator",
      "Clear Menu",
    ]);
    itemNamed(openRecent.submenu, "b.mp4").click();
    itemNamed(openRecent.submenu, "Clear Menu").click();
    assert.deepEqual(run, [["recent", "f2"]]);
    assert.equal(cleared, 1);
  });

  test("a & in a name is doubled, or the menu would drop it", () => {
    const recent = { projects: [{ id: "p1", name: "R&B.ebee" }], files: [{ id: "f1", name: "A & B && C.mp3" }] };
    const openRecent = itemNamed(menuNamed(template({ recent }), "File").submenu, "Open Recent");
    assert.deepEqual(labels(openRecent.submenu).slice(0, 3), ["R&&B.ebee", "separator", "A && B &&&& C.mp3"]);
  });

  test("Open Recent with nothing on the list can't be opened", () => {
    const openRecent = itemNamed(menuNamed(template(), "File").submenu, "Open Recent");
    assert.equal(openRecent.enabled, false);
    assert.deepEqual(openRecent.submenu, []);
  });

  test("only as many recent entries as the page's File menu shows", () => {
    const files = Array.from({ length: 8 }, (_, i) => ({ id: `f${i}`, name: `${i}.mp3` }));
    const openRecent = itemNamed(
      menuNamed(template({ recent: { projects: [], files } }), "File").submenu,
      "Open Recent",
    );
    assert.deepEqual(labels(openRecent.submenu), [
      "0.mp3",
      "1.mp3",
      "2.mp3",
      "3.mp3",
      "4.mp3",
      "separator",
      "Clear Menu",
    ]);
  });

  test("Reload and the developer tools only from the source", () => {
    const view = (packaged) => labels(menuNamed(template({ packaged }), "View").submenu);
    assert.deepEqual(view(true), ["togglefullscreen"]);
    assert.deepEqual(view(false), ["reload", "toggleDevTools", "separator", "togglefullscreen"]);
  });
});

// A stand-in window: its page records what it was sent, and can be told
// it's reloading or gone. (Its parent, as Electron would answer it: a video
// window has none, which the menu mustn't rely on.) It can be minimised,
// and records being restored and focused, in `shown`.
function fakeWindow(id, parent = null, { minimized = false } = {}) {
  const handlers = {};
  const sent = [];
  const shown = [];
  const webContents = {
    id,
    send: (channel, message) => sent.push([channel, message]),
    once: (name, handler) => (handlers[name] = handler),
    emit: (name) => handlers[name]?.(),
  };
  return {
    webContents,
    sent,
    shown,
    isDestroyed: () => false,
    getParentWindow: () => parent,
    isMinimized: () => minimized,
    restore() {
      minimized = false;
      shown.push("restore");
    },
    focus: () => shown.push("focus"),
  };
}

describe("sending the commands", () => {
  function setup({ windows = [], focused = null, owners = new Map() } = {}) {
    const state = { windows, focused, opened: [], dialogsUp: new Set() };
    const commands = createMenuCommands({
      windows: () => state.windows,
      focused: () => state.focused,
      ownerOf: (win) => owners.get(win) ?? null,
      dialogUp: (contents) => state.dialogsUp.has(contents.id),
      newWindow: () => {
        const win = fakeWindow(100 + state.opened.length);
        state.opened.push(win);
        state.windows.push(win);
        return win;
      },
    });
    return { commands, state };
  }

  test("to the window in front, once its page listens", () => {
    const [a, b] = [fakeWindow(1), fakeWindow(2)];
    const { commands } = setup({ windows: [a, b], focused: a });
    commands.listening(a.webContents);
    commands.listening(b.webContents);
    commands.run("save");
    commands.run("recent", "f1");
    assert.deepEqual(a.sent, [
      ["menu:command", { command: "save" }],
      ["menu:command", { command: "recent", id: "f1" }],
    ]);
    assert.deepEqual(b.sent, []);
  });

  test("a video window in front: to the app window it belongs to, not the newest", () => {
    const [older, newer] = [fakeWindow(1), fakeWindow(2)];
    const video = fakeWindow(3); // no parent: opened by window.open
    const { commands } = setup({ windows: [older, newer], focused: video, owners: new Map([[video, older]]) });
    commands.listening(older.webContents);
    commands.listening(newer.webContents);
    commands.run("save");
    assert.deepEqual(older.sent, [["menu:command", { command: "save" }]]);
    assert.deepEqual(newer.sent, []);
  });

  test("a native dialog up for the window: the command is dropped, not kept", () => {
    const win = fakeWindow(1);
    const { commands, state } = setup({ windows: [win], focused: win });
    commands.listening(win.webContents);
    state.dialogsUp.add(1);
    commands.run("open");
    commands.run("recent", "f1");
    assert.deepEqual(win.sent, []);
    assert.equal(state.opened.length, 0, "no window opened for it either");
    state.dialogsUp.delete(1);
    commands.run("save");
    assert.deepEqual(win.sent, [["menu:command", { command: "save" }]]);
  });

  test("nothing in front (EarBee in the background): to the newest window", () => {
    const [a, b] = [fakeWindow(1), fakeWindow(2)];
    const { commands } = setup({ windows: [a, b] });
    commands.listening(b.webContents);
    commands.run("open");
    assert.deepEqual(b.sent, [["menu:command", { command: "open" }]]);
    assert.deepEqual(b.shown, ["focus"], "brought to the front for it");
    assert.deepEqual(a.shown, []);
  });

  test("nothing in front and the only window minimised: it comes back, then gets the command", () => {
    const win = fakeWindow(1, null, { minimized: true });
    const { commands } = setup({ windows: [win] });
    commands.listening(win.webContents);
    commands.run("open");
    assert.deepEqual(win.shown, ["restore", "focus"]);
    assert.equal(win.isMinimized(), false);
    assert.deepEqual(win.sent, [["menu:command", { command: "open" }]]);
  });

  test("a window in front: left as it is", () => {
    const win = fakeWindow(1);
    const { commands } = setup({ windows: [win], focused: win });
    commands.listening(win.webContents);
    commands.run("open");
    assert.deepEqual(win.shown, []);
  });

  test("a video window in front: its app window isn't brought over it, only back if minimised", () => {
    const [app, video] = [fakeWindow(1), fakeWindow(2)];
    const { commands } = setup({ windows: [app], focused: video, owners: new Map([[video, app]]) });
    commands.listening(app.webContents);
    commands.run("save");
    assert.deepEqual(app.shown, [], "the video window stays in front");
    assert.deepEqual(app.sent, [["menu:command", { command: "save" }]]);

    const [minimised, itsVideo] = [fakeWindow(3, null, { minimized: true }), fakeWindow(4)];
    const { commands: again } = setup({
      windows: [minimised],
      focused: itsVideo,
      owners: new Map([[itsVideo, minimised]]),
    });
    again.listening(minimised.webContents);
    again.run("open");
    assert.deepEqual(minimised.shown, ["restore"]);
    assert.deepEqual(minimised.sent, [["menu:command", { command: "open" }]]);
  });

  test("a dialog left up on a minimised window: it comes back into view, and the command is still dropped", () => {
    const win = fakeWindow(1, null, { minimized: true });
    const { commands, state } = setup({ windows: [win] });
    commands.listening(win.webContents);
    state.dialogsUp.add(1);
    commands.run("open");
    assert.deepEqual(win.shown, ["restore", "focus"]);
    assert.deepEqual(win.sent, []);
    assert.equal(state.opened.length, 0);
  });

  test("no window open (a Mac): one opens, and gets it once it listens", () => {
    const { commands, state } = setup();
    commands.run("open");
    assert.equal(state.opened.length, 1);
    const [win] = state.opened;
    assert.deepEqual(win.sent, []);
    commands.listening(win.webContents);
    assert.deepEqual(win.sent, [["menu:command", { command: "open" }]]);
    commands.run("save"); // now there's a window: no second one
    assert.equal(state.opened.length, 1);
    assert.deepEqual(win.sent.at(-1), ["menu:command", { command: "save" }]);
  });

  test("a page reloading gets nothing until it listens again", () => {
    const win = fakeWindow(1);
    const { commands } = setup({ windows: [win], focused: win });
    commands.listening(win.webContents);
    win.webContents.emit("did-start-loading");
    commands.run("settings");
    assert.deepEqual(win.sent, []);
    commands.listening(win.webContents);
    assert.deepEqual(win.sent, [["menu:command", { command: "settings" }]]);
  });

  test("only the page's own commands, and an id only as text", () => {
    const win = fakeWindow(1);
    const { commands } = setup({ windows: [win], focused: win });
    commands.listening(win.webContents);
    commands.run("delete-everything");
    commands.run("recent", /** @type {any} */ (42));
    assert.deepEqual(win.sent, [["menu:command", { command: "recent", id: "42" }]]);
  });
});

describe("setting the menu", () => {
  function setup(platform) {
    const set = [];
    const Menu = { buildFromTemplate: (items) => items, setApplicationMenu: (menu) => set.push(menu) };
    const listeners = [];
    let lists = NO_RECENT;
    const recentFiles = { list: () => lists, onChange: (listener) => listeners.push(listener), clear() {} };
    const ipc = new Map();
    const ipcMain = { on: (channel, listener) => ipc.set(channel, listener) };
    handleAppMenu(ipcMain, {
      Menu,
      recentFiles,
      windows: () => [],
      focused: () => null,
      newWindow: () => fakeWindow(1),
      packaged: true,
      appName: "EarBee",
      platform,
    });
    const change = (next) => {
      lists = next;
      for (const listener of listeners) listener();
    };
    return { set, ipc, change };
  }

  test("on a Mac, and again when the recent files change", () => {
    const { set, change } = setup("darwin");
    assert.equal(set.length, 1);
    change({ projects: [], files: [{ id: "f1", name: "a.mp3" }] });
    assert.equal(set.length, 2);
    const openRecent = itemNamed(menuNamed(set[1], "File").submenu, "Open Recent");
    assert.equal(openRecent.submenu[0].label, "a.mp3");
  });

  test("not on Windows or Linux, which have no menu bar; the pages are heard anyway", () => {
    for (const platform of ["win32", "linux"]) {
      const { set, ipc } = setup(platform);
      assert.deepEqual(set, []);
      assert.ok(ipc.has("menu:listening"));
    }
  });

  test("the window lookups reach the commands: the video's own window, a dialog up", () => {
    const [app, other, video] = [fakeWindow(1), fakeWindow(2), fakeWindow(3)];
    let up = true;
    const ipc = new Map();
    const commands = handleAppMenu(
      { on: (channel, listener) => ipc.set(channel, listener) },
      {
        Menu: null,
        recentFiles: { list: () => NO_RECENT, onChange() {}, clear() {} },
        windows: () => [app, other],
        focused: () => video,
        newWindow: () => assert.fail("no new window: there are two"),
        ownerOf: (win) => (win === video ? app : null),
        dialogUp: () => up,
        packaged: true,
        appName: "EarBee",
        platform: "linux",
      },
    );
    for (const win of [app, other]) ipc.get("menu:listening")({ sender: win.webContents });
    commands.run("open");
    assert.deepEqual(app.sent, []);
    up = false;
    commands.run("open");
    assert.deepEqual(app.sent, [["menu:command", { command: "open" }]]);
    assert.deepEqual(other.sent, []);
  });
});

describe("File › Open's dialog", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-app-menu-test-"));
  after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const songFile = path.join(folder, "song.mp3");
  const projectFile = path.join(folder, "work.ebee");
  fs.writeFileSync(songFile, "song");
  fs.writeFileSync(projectFile, "project");
  const sender = { id: 1 };

  function setup(chosen) {
    const handlers = new Map();
    const ipcMain = { handle: (channel, handler) => handlers.set(channel, handler), on() {} };
    const mediaFiles = createMediaFiles();
    const opened = [];
    const asked = [];
    handleProjects(ipcMain, /** @type {any} */ ({}), {
      mediaFiles,
      dialogs: /** @type {any} */ ({ choose: async (from) => (asked.push(from), chosen) }),
      state: new Map(),
      recentFiles: /** @type {any} */ ({ add() {} }),
      open: async (from, file) => (opened.push([from, file]), { ok: true, path: file, sections: {} }),
    });
    // The page sends nothing but the request: a path it added is ignored.
    const choose = (from = sender) => handlers.get("project:choose")({ sender: from }, "/etc/passwd");
    const openChosen = (from = sender) => handlers.get("project:open-chosen")({ sender: from }, "/etc/passwd");
    return { choose, openChosen, mediaFiles, opened, asked };
  }

  test("choosing opens nothing yet: it answers the name, for asking about unsaved changes", async () => {
    const { choose, opened, asked } = setup(projectFile);
    assert.deepEqual(await choose(), { ok: true, name: "work.ebee" });
    assert.deepEqual(opened, []);
    assert.deepEqual(asked, [sender]);
  });

  test("a song or video: then its URL, from the path the dialog gave", async () => {
    const { choose, openChosen, mediaFiles } = setup(songFile);
    await choose();
    const answer = await openChosen();
    assert.equal(answer.ok, true);
    assert.equal(answer.media.name, "song.mp3");
    assert.equal(mediaFiles.lookup(answer.media.url).path, songFile);
  });

  test("a project: then opened as the page's own Open opens it", async () => {
    const { choose, openChosen, opened } = setup(projectFile);
    await choose();
    assert.equal((await openChosen()).path, projectFile);
    assert.deepEqual(opened, [[sender, projectFile]]);
  });

  test("canceled: nothing to open", async () => {
    const { choose, openChosen, opened } = setup(null);
    assert.deepEqual(await choose(), { ok: false, canceled: true });
    assert.equal((await openChosen()).ok, false);
    assert.deepEqual(opened, []);
  });

  test("what was chosen opens once, and only in its own window", async () => {
    const { choose, openChosen, opened } = setup(projectFile);
    await choose();
    assert.deepEqual(await openChosen({ id: 2 }), { ok: false, error: "Nothing was chosen." });
    assert.equal((await openChosen()).ok, true);
    assert.deepEqual(await openChosen(), { ok: false, error: "Nothing was chosen." });
    assert.deepEqual(opened, [[sender, projectFile]]);
  });

  test("a file gone since it was chosen: says so", async () => {
    const gone = path.join(folder, "gone.mp3");
    fs.writeFileSync(gone, "song");
    const { choose, openChosen } = setup(gone);
    await choose();
    fs.rmSync(gone);
    assert.deepEqual(await openChosen(), { ok: false, error: "Not a file." });
  });
});
