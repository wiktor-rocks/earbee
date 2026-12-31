// electron/project-files.js guardClose: closing the window asks first when
// there are unsaved changes, and, before that, while something closing
// would stop is still running (Stems: a separation, or the model's
// download). With a fake window whose close() goes through unless a
// listener prevents it.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { test } from "node:test";

const { guardClose } = createRequire(import.meta.url)("../../electron/project-files.js");

function setUp({
  dirty = false,
  running = null,
  closeAnyway = true,
  choice = "discard",
  autosave = false,
  name = "Song.ebee",
  discardFails = false,
} = {}) {
  const contents = Object.assign(new EventEmitter(), {
    id: 7,
    sent: [],
    send: (channel) => contents.sent.push(channel),
  });
  const win = Object.assign(new EventEmitter(), {
    webContents: contents,
    closed: false,
    close() {
      let prevented = false;
      win.emit("close", { preventDefault: () => (prevented = true) });
      if (!prevented) {
        win.closed = true;
        win.emit("closed");
      }
    },
  });
  const asked = [];
  const dialogs = {
    confirm: async (_sender, name) => (asked.push(["confirm", name]), choice),
    confirmBusy: async (_sender, what) => (asked.push(["busy", what]), closeAnyway),
  };
  const state = new Map(dirty ? [[7, { dirty: true, name }]] : []);
  const ipcMain = Object.assign(new EventEmitter(), { removeListener: EventEmitter.prototype.removeListener });
  const status = { running };
  const discarded = [];
  const stayed = [];
  guardClose(win, {
    ipcMain,
    dialogs,
    state,
    busy: () => status.running,
    autosave: () => autosave,
    onDiscard: (sender) => {
      discarded.push(sender.id);
      if (discardFails) throw new Error("EPERM: the file is held");
    },
    onStay: () => stayed.push(true),
  });
  // close(), then the dialogs' answers.
  const close = async () => {
    win.close();
    await new Promise((resolve) => setImmediate(resolve));
  };
  // The page says its save failed; then the dialogs' answers.
  const saveFails = async () => {
    ipcMain.emit("project:save-failed", { sender: contents });
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { win, contents, asked, close, status, ipcMain, discarded, stayed, saveFails };
}

test("nothing unsaved and nothing running: it just closes", async () => {
  const { win, asked, close } = setUp();
  await close();
  assert.equal(win.closed, true);
  assert.deepEqual(asked, []);
});

test("unsaved changes: asked as before", async () => {
  const { win, asked, close } = setUp({ dirty: true, choice: "cancel" });
  await close();
  assert.equal(win.closed, false);
  assert.deepEqual(asked, [["confirm", "Song.ebee"]]);
});

test("a separation running: asked first; keeping it keeps the window", async () => {
  const { win, asked, close } = setUp({ running: "separate", closeAnyway: false });
  await close();
  assert.equal(win.closed, false);
  assert.deepEqual(asked, [["busy", "separate"]]);
});

test("closing anyway, with nothing unsaved: it closes, and isn't asked again", async () => {
  const { win, asked, close } = setUp({ running: "download" });
  await close();
  assert.equal(win.closed, true);
  assert.deepEqual(asked, [["busy", "download"]]);
});

test("closing anyway with unsaved changes: then the usual question", async () => {
  const kept = setUp({ dirty: true, running: "separate", choice: "cancel" });
  await kept.close();
  assert.equal(kept.win.closed, false, "Cancel there keeps it open, still separating");
  assert.deepEqual(kept.asked, [
    ["busy", "separate"],
    ["confirm", "Song.ebee"],
  ]);

  const dropped = setUp({ dirty: true, running: "separate", choice: "discard" });
  await dropped.close();
  assert.equal(dropped.win.closed, true);

  const saved = setUp({ dirty: true, running: "separate", choice: "save" });
  await saved.close();
  assert.deepEqual(saved.contents.sent, ["project:save-then-close"]);
  saved.ipcMain.emit("project:close", { sender: saved.contents });
  assert.equal(saved.win.closed, true, "once saved, it closes without asking again");
  assert.equal(saved.asked.length, 2);
});

test("projects saving themselves: a project with unsaved changes is saved, without asking", async () => {
  const { win, contents, asked, close, ipcMain } = setUp({ dirty: true, autosave: true });
  await close();
  assert.deepEqual(asked, []);
  assert.deepEqual(contents.sent, ["project:save-then-close"]);
  ipcMain.emit("project:close", { sender: contents });
  assert.equal(win.closed, true);
});

test("projects saving themselves: a song not yet a project still asks", async () => {
  const { asked, close } = setUp({ dirty: true, autosave: true, name: "", choice: "cancel" });
  await close();
  assert.deepEqual(asked, [["confirm", ""]]);
});

test("projects saving themselves, with a separation running: that's asked first, then saved", async () => {
  const { asked, contents, close } = setUp({ dirty: true, autosave: true, running: "separate" });
  await close();
  assert.deepEqual(asked, [["busy", "separate"]]);
  assert.deepEqual(contents.sent, ["project:save-then-close"]);
});

test("Don't save: the last session is told, then it closes", async () => {
  const { win, close, discarded } = setUp({ dirty: true, choice: "discard" });
  await close();
  assert.equal(win.closed, true);
  assert.deepEqual(discarded, [7]);
});

test("Don't save, and the last session can't be told: it closes all the same", async () => {
  const { win, close, discarded } = setUp({ dirty: true, choice: "discard", discardFails: true });
  const warn = console.warn;
  console.warn = () => {};
  try {
    await close();
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(discarded, [7]);
  assert.equal(win.closed, true);
});

test("a project saving itself that can't be saved: then it asks, and Don't save closes", async () => {
  const { win, contents, asked, close, saveFails, discarded } = setUp({ dirty: true, autosave: true });
  await close();
  assert.deepEqual(contents.sent, ["project:save-then-close"]);
  await saveFails();
  assert.deepEqual(asked, [["confirm", "Song.ebee"]]);
  assert.equal(win.closed, true);
  assert.deepEqual(discarded, [7]);
});

test("a save that fails, then Cancel: it stays open; Save tries again", async () => {
  const kept = setUp({ dirty: true, autosave: true, choice: "cancel" });
  await kept.close();
  await kept.saveFails();
  assert.equal(kept.win.closed, false);
  assert.deepEqual(kept.discarded, []);

  const again = setUp({ dirty: true, autosave: true, choice: "save" });
  await again.close();
  await again.saveFails();
  assert.deepEqual(again.contents.sent, ["project:save-then-close", "project:save-then-close"]);
  assert.equal(again.win.closed, false, "not until the page says it's saved");
});

test("another window's failed save isn't this one's", async () => {
  const { asked, ipcMain } = setUp({ dirty: true });
  ipcMain.emit("project:save-failed", { sender: { id: 8 } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(asked, []);
});

test("every Cancel says the window stays, so a quit that closed it is off", async () => {
  const canceled = setUp({ dirty: true, choice: "cancel" });
  await canceled.close();
  assert.equal(canceled.stayed.length, 1, "at the unsaved changes");

  const kept = setUp({ running: "separate", closeAnyway: false });
  await kept.close();
  assert.equal(kept.stayed.length, 1, "at what's still running");

  const saveAs = setUp({ dirty: true, choice: "save" });
  await saveAs.close();
  assert.equal(saveAs.stayed.length, 0, "not while it saves");
  saveAs.ipcMain.emit("project:stay", { sender: { id: 8 } });
  assert.equal(saveAs.stayed.length, 0, "another window's Cancel is that window's");
  saveAs.ipcMain.emit("project:stay", { sender: saveAs.contents });
  assert.equal(saveAs.stayed.length, 1, "in the page's Save as");

  const failed = setUp({ dirty: true, autosave: true, choice: "cancel" });
  await failed.close();
  await failed.saveFails();
  assert.equal(failed.stayed.length, 1, "after a save that failed");
});

test("closing never says it stays when it closes", async () => {
  for (const options of [{}, { dirty: true }, { running: "download" }]) {
    const { win, close, stayed } = setUp(options);
    await close();
    assert.equal(win.closed, true);
    assert.equal(stayed.length, 0);
  }
});
