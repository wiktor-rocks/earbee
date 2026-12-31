// electron/updates.js: how a copy of EarBee is updated, which versions are
// newer, and "Restart and update now". And electron/appimage.js: an update
// that can't be installed leaves the AppImage as it was. With electron-
// updater's own AppImage class, and small scripts as the AppImages.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

const require = createRequire(import.meta.url);
const { updateMode, isNewer, handleUpdates } = require("../../electron/updates.js");
const { replaceAppImage, installsAppImage } = require("../../electron/appimage.js");

describe("updateMode", () => {
  test("installs on Windows and from the AppImage; a notice on a Mac and other Linux; off unpackaged", () => {
    const mode = (platform, isAppImage = false, packaged = true) => updateMode({ platform, isAppImage, packaged });
    assert.equal(mode("win32"), "install");
    assert.equal(mode("linux", true), "install");
    assert.equal(mode("linux", false), "notice");
    assert.equal(mode("darwin"), "notice");
    for (const platform of ["win32", "linux", "darwin"]) assert.equal(mode(platform, true, false), "off");
  });
});

describe("isNewer", () => {
  test("compares each number, with or without a v", () => {
    assert.equal(isNewer("v0.3.1", "0.3.0"), true);
    assert.equal(isNewer("0.10.0", "0.9.9"), true);
    assert.equal(isNewer("1.0.0", "0.99.99"), true);
    assert.equal(isNewer("v0.3.0", "0.3.0"), false);
    assert.equal(isNewer("0.2.9", "0.3.0"), false);
  });

  test("anything else is never newer: prereleases, nonsense, nothing", () => {
    assert.equal(isNewer("v0.4.0-beta.1", "0.3.0"), false);
    assert.equal(isNewer("latest", "0.3.0"), false);
    assert.equal(isNewer(undefined, "0.3.0"), false);
    assert.equal(isNewer("0.4.0", "0.3.0-test.1"), false);
  });
});

const OLD = "#!/bin/sh\n# the old EarBee\n";
const NEW = '#!/bin/sh\n# the new EarBee\necho "$APPIMAGE_EXIT_AFTER_INSTALL" > "$(dirname "$0")/../ran"\n';

/** A folder with an AppImage in apps/, and a downloaded one in cache/. */
function files(t, { name = "EarBee-0.4.1-linux-x86_64.AppImage" } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-update-"));
  t.after(() => {
    fs.chmodSync(path.join(root, "apps"), 0o755);
    fs.rmSync(root, { recursive: true, force: true });
  });
  for (const folder of ["apps", "cache"]) fs.mkdirSync(path.join(root, folder));
  const current = path.join(root, "apps", name);
  const update = path.join(root, "cache", "EarBee-0.5.0-linux-x86_64.AppImage");
  fs.writeFileSync(current, OLD, { mode: 0o755 });
  fs.writeFileSync(update, NEW, { mode: 0o755 });
  const inApps = () =>
    Object.fromEntries(
      fs
        .readdirSync(path.join(root, "apps"))
        .map((each) => [each, fs.readFileSync(path.join(root, "apps", each), "utf8")]),
    );
  return { root, current, update, inApps };
}

const failing = (code, syscall) => () => {
  throw Object.assign(new Error(`${code}: ${syscall}`), { code, syscall });
};
/** The update on another disk: the first rename can't be done. */
const otherDisk = (update, more = {}) => ({
  ...fs,
  renameSync: (from, to) => (from === update ? failing("EXDEV", "rename")() : fs.renameSync(from, to)),
  ...more,
});

describe("replaceAppImage", () => {
  test("a name with the version in it: the new one under its own, the old one gone", (t) => {
    const { current, update, inApps } = files(t);
    const place = replaceAppImage(update, current, { size: NEW.length });
    assert.equal(path.basename(place), "EarBee-0.5.0-linux-x86_64.AppImage");
    assert.deepEqual(inApps(), { "EarBee-0.5.0-linux-x86_64.AppImage": NEW });
    assert.equal(fs.statSync(place).mode & 0o777, 0o755);
  });

  test("a name of your own is kept", (t) => {
    const { current, update, inApps } = files(t, { name: "EarBee.AppImage" });
    assert.equal(replaceAppImage(update, current), current);
    assert.deepEqual(inApps(), { "EarBee.AppImage": NEW });
  });

  test("from another disk: copied whole, and nothing else left", (t) => {
    for (const name of ["EarBee.AppImage", "EarBee-0.4.1-linux-x86_64.AppImage"]) {
      const { current, update, inApps } = files(t, { name });
      const place = replaceAppImage(update, current, { fs: otherDisk(update) });
      assert.deepEqual(inApps(), { [path.basename(place)]: NEW });
      assert.equal(fs.statSync(place).mode & 0o777, 0o755);
      assert.equal(fs.existsSync(update), false);
    }
  });

  test("gone, or not whole: the old one stays as it was", (t) => {
    const { current, update, inApps } = files(t);
    const before = inApps();
    assert.throws(() => replaceAppImage(update, current, { size: NEW.length + 1 }), /isn't whole/);
    assert.deepEqual(inApps(), before);
    fs.rmSync(update);
    assert.throws(() => replaceAppImage(update, current), { code: "ENOENT" });
    assert.deepEqual(inApps(), before);
  });

  test("a full disk, halfway through the copy: the old one stays, and the half is removed", (t) => {
    const { current, update, inApps } = files(t);
    const before = inApps();
    const half = (_from, to) => {
      fs.writeFileSync(to, NEW.slice(0, 10));
      failing("ENOSPC", "copyfile")();
    };
    assert.throws(() => replaceAppImage(update, current, { fs: otherDisk(update, { copyFileSync: half }) }), {
      code: "ENOSPC",
    });
    assert.deepEqual(inApps(), before);
    assert.equal(fs.existsSync(update), true, "to try again later");
  });
});

// The rest runs the scripts, and electron-updater's class for Linux.
const linuxOnly = { skip: process.platform !== "linux" };

/** electron-updater's own updater, with a downloaded update. */
function realUpdater(update) {
  const { AppImageUpdater } = require("electron-updater/out/AppImageUpdater.js");
  const app = { version: "0.4.1", name: "EarBee", isPackaged: true, whenReady: async () => {}, quit() {}, onQuit() {} };
  const updater = new AppImageUpdater(null, app);
  updater.logger = null;
  updater.downloadedUpdateHelper = { file: update, downloadedFileInfo: { isAdminRightsRequired: false } };
  return updater;
}

describe("electron-updater's AppImage class, installing our way", linuxOnly, () => {
  test("when EarBee quits: the new one is in place, and run once to end straight away", (t) => {
    const { root, current, update, inApps } = files(t);
    const updater = realUpdater(update);
    installsAppImage(updater, { current, size: () => NEW.length });
    assert.equal(updater.install(true, false), true);
    assert.deepEqual(inApps(), { "EarBee-0.5.0-linux-x86_64.AppImage": NEW });
    assert.equal(fs.readFileSync(path.join(root, "ran"), "utf8"), "true\n");
  });

  test("gone, or its folder can't be written: an error, and the old one as it was", (t) => {
    for (const spoil of ["gone", "locked"]) {
      if (spoil === "locked" && process.getuid?.() === 0) continue; // root can write anywhere
      const { root, current, update, inApps } = files(t);
      const before = inApps();
      if (spoil === "gone") fs.rmSync(update);
      else fs.chmodSync(path.join(root, "apps"), 0o555);
      const updater = realUpdater(update);
      const errors = [];
      updater.on("error", (error) => errors.push(error.code));
      installsAppImage(updater, { current, size: () => NEW.length });
      assert.equal(updater.install(true, false), false);
      assert.deepEqual(errors, [spoil === "gone" ? "ENOENT" : "EACCES"]);
      assert.deepEqual(inApps(), before);
    }
  });
});

describe("Restart and update now", () => {
  /** updates.js with a stand-in updater, once it has downloaded `update`. */
  async function setUp(t, { onInstall = () => {}, appImage = null, lock = false } = {}) {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { root, current, update } = files(t);
    if (lock) fs.chmodSync(path.join(root, "apps"), 0o555);
    const handlers = new Map();
    const sent = [];
    const closed = [];
    const updater = Object.assign(new EventEmitter(), {
      checks: 0,
      checkForUpdates: async () => void updater.checks++,
      quitAndInstall: () => onInstall(updater),
    });
    const updates = handleUpdates(
      /** @type {any} */ ({ handle: (name, fn) => handlers.set(name, fn), on: (name, fn) => handlers.set(name, fn) }),
      {
        prefs: { get: () => ({ checkUpdates: true }), onChange: () => {} },
        version: "0.4.1",
        mode: "install",
        pages: () => [/** @type {any} */ ({ send: (_channel, state) => sent.push(state) })],
        fetch,
        openExternal: (url) => sent.push(url),
        windows: () => [{ close: () => closed.push(true) }],
        appImage: appImage === null ? null : current,
        loadUpdater: () => updater,
      },
    );
    t.mock.timers.tick(30_000);
    updater.emit("update-downloaded", { version: "0.5.0", downloadedFile: update });
    return { updates, updater, update, sent, closed, restart: () => handlers.get("updates:restart")(), handlers };
  }

  test("closes the windows; one that stays forgets it", async (t) => {
    const { updates, sent, closed, restart } = await setUp(t);
    assert.deepEqual(sent, [{ kind: "ready", version: "0.5.0" }]);
    assert.deepEqual(restart(), { ok: true });
    assert.equal(closed.length, 1);
    assert.equal(updates.restartPending(), true);
    updates.forgetRestart();
    assert.equal(updates.restartPending(), false);
  });

  test("the downloaded file has gone, or only half is left: nothing closes, and it's downloaded again", async (t) => {
    for (const spoil of [(file) => fs.rmSync(file), (file) => fs.truncateSync(file, 5)]) {
      const { updates, updater, update, sent, closed, restart } = await setUp(t);
      spoil(update);
      const answer = restart();
      assert.equal(answer.ok, false);
      assert.match(answer.error, /downloading it again/);
      assert.equal(closed.length, 0);
      assert.equal(updates.restartPending(), false);
      assert.equal(sent.at(-1), null);
      assert.equal(updater.checks, 2);
      assert.equal(fs.existsSync(update), false);
      t.mock.timers.reset();
    }
  });

  test("installing fails: it says why, and the update stays ready", async (t) => {
    const full = Object.assign(new Error("ENOSPC"), { code: "ENOSPC", syscall: "copyfile" });
    const { updates, updater, sent, restart } = await setUp(t, { onInstall: (it) => it.emit("error", full) });
    const listeners = updater.listenerCount("error");
    restart();
    assert.match(updates.restart(), /^Couldn't install EarBee 0\.5\.0: There's no space left/);
    assert.equal(updates.restartPending(), false);
    assert.equal(updater.listenerCount("error"), listeners);
    assert.equal(sent.length, 1);
  });

  test("installing works: nothing to say", async (t) => {
    const { updates, restart } = await setUp(t);
    restart();
    assert.equal(updates.restart(), null);
  });

  test("an AppImage in a folder that can't be written: the notice, with the release's page", linuxOnly, async (t) => {
    if (process.getuid?.() === 0) return;
    const { sent, handlers, closed } = await setUp(t, { appImage: "yes", lock: true });
    const url = "https://github.com/wiktor-rocks/earbee/releases/tag/v0.5.0";
    assert.deepEqual(sent, [{ kind: "available", version: "0.5.0", url }]);
    handlers.get("updates:restart")();
    assert.equal(closed.length, 0);
    handlers.get("updates:open")();
    assert.equal(sent.at(-1), url);
  });
});
