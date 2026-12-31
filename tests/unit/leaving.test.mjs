// electron/leaving.js: what happens once the last window has closed. With a
// fake app that quits as Electron's does: before-quit, then every window is
// closed, and one that prevents it stops the quit.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { test } from "node:test";

const { handleLeaving } = createRequire(import.meta.url)("../../electron/leaving.js");

function setUp({ platform = "darwin", dirty = [true], problem = null } = {}) {
  const log = [];
  const windows = new Set();
  const app = Object.assign(new EventEmitter(), {
    done: false,
    quit() {
      app.emit("before-quit");
      if ([...windows].map((win) => win.close()).every(Boolean)) app.done = true;
    },
    releaseSingleInstanceLock: () => log.push("release"),
    requestSingleInstanceLock: () => (log.push("lock"), true),
  });
  const updates = {
    pending: false,
    restartPending: () => updates.pending,
    forgetRestart: () => (updates.pending = false),
    restart: () => (log.push("restart"), (updates.pending = false), problem),
  };
  const gone = (win) => {
    windows.delete(win);
    if (!windows.size) app.emit("window-all-closed");
  };
  // Closing one with unsaved changes asks; answer() is what's chosen.
  const open = (unsaved) => {
    const win = {
      close() {
        if (unsaved) return false;
        gone(win);
        return true;
      },
      answer: (choice) => (choice === "cancel" ? leaving.stayed() : gone(win)),
    };
    windows.add(win);
    app.emit("browser-window-created");
    return win;
  };
  const leaving = handleLeaving(/** @type {any} */ (app), {
    platform,
    updates: () => updates,
    openAgain: (why) => (log.push(why), open(false)),
  });
  return { app, updates, log, windows, open, wins: dirty.map(open) };
}

test("a Mac: closing the last window leaves EarBee running", () => {
  const { app, wins } = setUp({ dirty: [false] });
  wins[0].close();
  assert.equal(app.done, false);
});

test("elsewhere: closing the last window quits", () => {
  for (const platform of ["linux", "win32"]) {
    const { app, wins } = setUp({ platform, dirty: [false] });
    wins[0].close();
    assert.equal(app.done, true);
  }
});

test("a Mac: a quit goes on once the unsaved changes are dealt with", () => {
  const { app, wins } = setUp();
  app.quit();
  assert.equal(app.done, false, "asking");
  wins[0].answer("save");
  assert.equal(app.done, true);
});

test("a Mac: Cancel forgets the quit; closing the window later leaves EarBee running", () => {
  const { app, wins } = setUp();
  app.quit();
  wins[0].answer("cancel");
  wins[0].answer("discard");
  assert.equal(app.done, false);
  const next = setUp();
  next.app.quit();
  next.wins[0].answer("cancel");
  next.app.quit();
  next.wins[0].answer("discard");
  assert.equal(next.app.done, true, "asked for again: it quits");
});

test("a Mac, two windows: one canceled keeps EarBee, whichever is answered first", () => {
  for (const order of [
    [0, 1],
    [1, 0],
  ]) {
    const { app, wins, windows } = setUp({ dirty: [true, true] });
    app.quit();
    for (const i of order) wins[i].answer(i === 0 ? "save" : "cancel");
    assert.equal(app.done, false);
    assert.deepEqual([...windows], [wins[1]]);
    wins[1].answer("discard");
    assert.equal(app.done, false, "closed later, on its own: no quit");
  }
});

test("a Mac: a window opened while it asks keeps EarBee", () => {
  const { app, wins, open } = setUp();
  app.quit();
  const other = open(false);
  wins[0].answer("save");
  other.close();
  assert.equal(app.done, false);
});

test("Restart and update now: installs once the last window has closed, with the lock let go", () => {
  const { app, wins, updates, log } = setUp({ platform: "linux" });
  updates.pending = true;
  wins[0].answer("save");
  assert.deepEqual(log, ["release", "restart"]);
  assert.equal(app.done, false, "electron-updater quits it");
});

test("Restart and update now, canceled: closing EarBee later just quits", () => {
  const { app, wins, updates, log } = setUp({ platform: "linux" });
  updates.pending = true;
  wins[0].answer("cancel");
  wins[0].answer("discard");
  assert.deepEqual(log, []);
  assert.equal(app.done, true);
});

test("an update that can't be installed: the lock is taken back, and a window says why", () => {
  const { app, wins, updates, log, windows } = setUp({ platform: "linux", problem: "The disk is full" });
  updates.pending = true;
  wins[0].answer("discard");
  assert.deepEqual(log, ["release", "restart", "lock", "The disk is full"]);
  assert.equal(windows.size, 1);
  assert.equal(app.done, false);
});
