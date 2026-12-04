// electron/unsaved-downloads.js: downloads not saved in a project, listed
// with Settings › Downloads › Keep every download off, and deleted at a
// later start.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, test } from "node:test";

const require = createRequire(import.meta.url);
const { createUnsavedDownloads, BEAT_MS, STALE_MS } = require("../../electron/unsaved-downloads.js");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-unsaved-downloads-test-"));
const listFile = path.join(root, "settings", "unsaved-downloads.json");
const downloads = path.join(root, "downloads");
after(() => fs.rmSync(root, { recursive: true, force: true }));

const download = (name) => {
  const file = path.join(downloads, name);
  fs.writeFileSync(file, "a song");
  return file;
};
const saved = () => JSON.parse(fs.readFileSync(listFile, "utf8"));

describe("unsaved downloads", () => {
  let keepAll;
  let alive;
  let clock;
  // An EarBee (process `pid`); the processes running are in `alive`.
  const earbee = (pid = 100) =>
    createUnsavedDownloads(listFile, {
      keepAll: () => keepAll,
      pid,
      isAlive: (run) => alive.has(run),
      now: () => clock,
    });
  const runs = () => saved().runs.map((run) => run.pid);
  let store;
  beforeEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.mkdirSync(downloads, { recursive: true });
    keepAll = false;
    alive = new Set();
    clock = 1_000_000;
    store = earbee();
  });

  test("every download kept (the setting on, as at first): nothing is listed", () => {
    keepAll = true;
    store.downloaded(download("song.m4a"));
    assert.deepEqual(store.list(), []);
    assert.equal(fs.existsSync(listFile), false, "nor any file written");
  });

  test("the setting off: a download is listed once; a saved project linking to it takes it off", () => {
    const song = download("song.m4a");
    store.downloaded(song);
    store.downloaded(song);
    assert.deepEqual(store.list(), [song]);
    store.kept(song);
    assert.deepEqual(store.list(), []);
  });

  test("a download that replaced a file already there isn't listed (the same song again)", () => {
    store.downloaded(download("song.m4a"), { replaced: true });
    assert.deepEqual(store.list(), []);
  });

  test("a file a project linked to is never listed again, even deleted by hand and downloaded anew", () => {
    const song = download("song.m4a");
    store.kept(song);
    fs.rmSync(song);
    store.downloaded(download("song.m4a"));
    assert.deepEqual(store.list(), []);
  });

  test("the setting turned back on: a download again comes off the list, and the next start deletes nothing", () => {
    const [one, two] = [download("one.m4a"), download("two.m4a")];
    store.downloaded(one);
    store.downloaded(two);
    keepAll = true;
    store.downloaded(one, { replaced: true });
    assert.deepEqual(store.list(), [two]);
    earbee(101).tidy();
    assert.equal(fs.existsSync(one) && fs.existsSync(two), true);
    assert.deepEqual(store.list(), [], "emptied: turning it off again doesn't bring them back");
  });

  test("on Windows, paths differing only in case are one", { skip: process.platform !== "win32" }, () => {
    const song = download("Song.m4a");
    store.downloaded(song);
    store.kept(song.toLowerCase());
    assert.deepEqual(store.list(), []);
  });

  test("downloaded again while listed: it's the newest, which the next start spares", () => {
    const [x, y] = ["x.m4a", "y.m4a"].map(download);
    store.downloaded(x);
    store.downloaded(y);
    store.downloaded(x, { replaced: true }); // the same song again, over the first
    assert.deepEqual(store.list(), [y, x]);
    earbee(101).tidy();
    assert.equal(fs.existsSync(x), true, "the newest stays");
    assert.equal(fs.existsSync(y), false);
  });

  test("at the next start: listed files go, but the spared one and the newest, which stay listed", () => {
    const [one, two, spared, newest] = ["one.m4a", "two.mp4", "last.m4a", "newest.m4a"].map(download);
    for (const file of [one, two, spared, newest]) store.downloaded(file);
    const removed = [];
    earbee(101).tidy({ spare: [spared, null], removed: (file) => removed.push(file) });
    assert.deepEqual(removed, [one, two]);
    assert.equal(fs.existsSync(one) || fs.existsSync(two), false);
    assert.equal(fs.existsSync(spared) && fs.existsSync(newest), true);
    assert.deepEqual(store.list(), [spared, newest], "for the start after");
  });

  test("a file that has gone just comes off the list; a directory is never touched", () => {
    const gone = download("gone.m4a");
    const folder = path.join(downloads, "a folder");
    fs.mkdirSync(folder);
    store.downloaded(gone);
    store.downloaded(folder);
    store.downloaded(download("newest.m4a"));
    fs.rmSync(gone);
    const removed = [];
    earbee(101).tidy({ removed: (file) => removed.push(file) });
    assert.deepEqual(removed, []);
    assert.equal(fs.existsSync(folder), true);
    assert.equal(store.list().length, 1, "only the newest left");
  });

  test("while another EarBee uses the folder, nothing is deleted; one that crashed doesn't count", () => {
    store.tidy(); // EarBee 100 starts: runs = [100]
    alive.add(100);
    const [one, newest] = [download("one.m4a"), download("newest.m4a")];
    store.downloaded(one); // (downloaded in 100)
    store.downloaded(newest);
    earbee(101).tidy(); // another starts while 100 runs
    assert.equal(fs.existsSync(one), true);
    assert.deepEqual(runs(), [100, 101]);
    alive.delete(100); // 100 crashed (it never left)
    earbee(102).tidy();
    assert.equal(fs.existsSync(one), false);
    assert.deepEqual(runs(), [102]);
  });

  test("the setting turned back on keeps the listed ones at once, even if it's off again by the next start", () => {
    const [one, newest] = [download("one.m4a"), download("newest.m4a")];
    store.downloaded(one);
    store.downloaded(newest);
    keepAll = true;
    store.keepingAll();
    assert.deepEqual(store.list(), []);
    keepAll = false;
    store.keepingAll(); // turned off: nothing to do
    earbee(101).tidy();
    assert.equal(fs.existsSync(one), true);
  });

  test("an EarBee not seen for a while is gone, even if another program has its process id now", () => {
    store.tidy(); // EarBee 100 starts, and crashes (it never leaves)
    alive.add(100); // the id is another program's now
    const [one, newest] = [download("one.m4a"), download("newest.m4a")];
    store.downloaded(one);
    store.downloaded(newest);
    clock += STALE_MS - 1;
    earbee(101).tidy();
    assert.equal(fs.existsSync(one), true, "seen lately: it may still be running");
    earbee(101).leave();
    clock += 2;
    earbee(102).tidy();
    assert.equal(fs.existsSync(one), false);
    assert.deepEqual(runs(), [102]);
  });

  test("a running EarBee's beat keeps it counted", () => {
    store.tidy();
    alive.add(100);
    const [one, newest] = [download("one.m4a"), download("newest.m4a")];
    store.downloaded(one);
    store.downloaded(newest);
    for (let i = 0; i < 6; i++) {
      clock += BEAT_MS;
      store.beat();
    }
    earbee(101).tidy();
    assert.equal(fs.existsSync(one), true);
    assert.deepEqual(runs(), [100, 101]);
  });

  test("an older list's bare process ids count as not running", () => {
    const [one, newest] = [download("one.m4a"), download("newest.m4a")];
    fs.mkdirSync(path.dirname(listFile), { recursive: true });
    fs.writeFileSync(listFile, JSON.stringify({ version: 1, files: [one, newest], kept: [], runs: [123] }));
    alive.add(123);
    store.tidy();
    assert.equal(fs.existsSync(one), false);
    assert.deepEqual(runs(), [100]);
  });

  test("nothing written when nothing changed; quitting leaves no empty file behind", () => {
    store.tidy();
    const written = fs.statSync(listFile).mtimeMs;
    store.kept(path.join(downloads, "not listed.m4a"));
    store.kept(path.join(downloads, "not listed.m4a")); // already the newest kept: no change
    const once = fs.statSync(listFile).mtimeMs;
    store.downloaded(path.join(downloads, "not listed.m4a")); // kept: not listed, no change
    assert.equal(fs.statSync(listFile).mtimeMs, once);
    assert.ok(once >= written);
    const plain = earbee(200);
    plain.tidy();
    plain.leave();
    store.leave();
    assert.deepEqual(runs(), [], "the kept file is still remembered");
    fs.rmSync(listFile);
    const fresh = earbee(300);
    fresh.tidy();
    fresh.leave();
    assert.equal(fs.existsSync(listFile), false, "a user who never turns it off ends with no file");
  });

  test("a damaged list is an empty one, and a relative path is never listed", () => {
    fs.mkdirSync(path.dirname(listFile), { recursive: true });
    fs.writeFileSync(listFile, "{ not json");
    assert.deepEqual(store.list(), []);
    store.downloaded("relative/song.m4a");
    assert.deepEqual(store.list(), []);
    store.tidy(); // nothing to do, nothing thrown
  });
});
