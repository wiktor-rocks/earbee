// electron/downloader.js: fetching yt-dlp and keeping it up to date, with a
// stand-in "yt-dlp" (a shell script that finds nothing) and a stand-in
// GitHub (`release`), and the disk filling up meanwhile.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

const { createDownloader, DownloadError } = createRequire(import.meta.url)("../../electron/downloader.js");

const HOUR = 60 * 60 * 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const within = (promise, ms) =>
  Promise.race([promise, sleep(ms).then(() => assert.fail(`still waiting after ${ms} ms`))]);

describe("yt-dlp's setup and updates", { skip: process.platform === "win32" }, () => {
  let folder, binary, stamp, release, warn;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-setup-test-"));
    binary = path.join(folder, "yt-dlp");
    stamp = path.join(folder, "yt-dlp-checked");
    release = { file: version("new"), asked: [] };
    warn = console.warn; // (a failed update is only a line in the log)
    console.warn = () => {};
  });
  afterEach(() => {
    console.warn = warn;
    fs.rmSync(folder, { recursive: true, force: true });
  });

  // A yt-dlp that writes its name in `ran`; searching for "wait", it runs
  // until there's a file called "go".
  const version = (name) =>
    Buffer.from(`#!/bin/sh
cd "$(dirname "$0")"
echo "${name}" >> ran
case "$*" in *wait*) while [ ! -e go ]; do sleep 0.02; done;; esac
`);
  const ran = () => {
    try {
      return fs.readFileSync(path.join(folder, "ran"), "utf8").trim().split("\n");
    } catch {
      return [];
    }
  };
  const installed = () => fs.readFileSync(binary).equals(release.file);
  const checkedAgo = () => Date.now() - fs.statSync(stamp).mtimeMs;
  const setChecked = (ago) => {
    const at = new Date(Date.now() - ago);
    fs.writeFileSync(stamp, "");
    fs.utimesSync(stamp, at, at);
  };
  const install = (name, ago = 25 * HOUR) => {
    fs.writeFileSync(binary, version(name), { mode: 0o755 });
    setChecked(ago);
  };

  // GitHub's latest release: `release.file`; `offline`, `damaged`, or held
  // back until `release.held` settles.
  const fetch = async (url, { signal } = {}) => {
    release.asked.push(url.split("/").at(-1));
    if (release.offline) throw new TypeError("fetch failed");
    if (url.endsWith("SHA2-256SUMS")) {
      const sum = crypto.createHash("sha256").update(release.file).digest("hex");
      return new Response(
        ["yt-dlp_linux", "yt-dlp_linux_aarch64", "yt-dlp_macos"].map((name) => `${sum}  ${name}`).join("\n"),
      );
    }
    signal?.throwIfAborted();
    const body = release.damaged ? Buffer.concat([release.file, Buffer.from("#")]) : release.file;
    const half = Math.floor(body.length / 2);
    return new Response(
      new ReadableStream({
        async start(controller) {
          controller.enqueue(new Uint8Array(body.subarray(0, half)));
          await release.held;
          controller.enqueue(new Uint8Array(body.subarray(half)));
          controller.close();
        },
      }),
      { headers: { "content-length": String(body.length) } },
    );
  };
  const create = (options = {}) => createDownloader({ binDir: folder, saveDir: folder, fetch, ...options });
  const search = (downloader, words = "a", onProgress = () => {}) =>
    within(downloader.search(words, "youtube", 1, onProgress), 5000);
  const filesFetched = () => release.asked.filter((name) => name !== "SHA2-256SUMS").length;
  const until = async (done) => {
    for (let i = 0; i < 200 && !done(); i++) await sleep(10);
    assert.ok(done(), String(done));
  };

  test("a full disk is said to be one, at once, and the next search starts afresh", async (t) => {
    if (!fs.existsSync("/dev/full")) return t.skip("no /dev/full here");
    fs.symlinkSync("/dev/full", `${binary}.part`); // every write fails, as on a full disk
    const downloader = create();
    await assert.rejects(
      search(downloader),
      (error) => error instanceof DownloadError && /no space left on the disk/i.test(error.message),
    );
    assert.deepEqual(await search(downloader), { results: [], more: false });
    assert.ok(installed());
  });

  test("a folder that can't be written says so, not “check your internet connection”", async (t) => {
    if (process.getuid?.() === 0) return t.skip("root can write anywhere");
    const locked = path.join(folder, "locked");
    fs.mkdirSync(locked, { mode: 0o555 });
    await assert.rejects(search(create({ binDir: locked })), (error) => {
      assert.ok(error instanceof DownloadError);
      assert.ok(error.message.includes(locked), error.message);
      assert.doesNotMatch(error.message, /internet/);
      return true;
    });
  });

  test("no network the first time: says so", async () => {
    release.offline = true;
    await assert.rejects(search(create()), /internet connection/);
  });

  test("the version installed is the newest: only the list is read, once a day", async () => {
    install("new");
    const downloader = create();
    await search(downloader);
    await search(downloader);
    assert.deepEqual(release.asked, ["SHA2-256SUMS"]);
    assert.deepEqual(ran(), ["new", "new"], "yt-dlp ran for the two searches only");
    assert.ok(checkedAgo() < HOUR);
  });

  test("a newer one takes its place, with its progress, before the search", async () => {
    install("old");
    const steps = [];
    await search(create(), "a", (step) => steps.push(step));
    assert.deepEqual(ran(), ["new"]);
    assert.ok(checkedAgo() < HOUR);
    assert.ok(steps.every(({ stage }) => stage === "update"));
    assert.equal(steps.at(-1).fraction, 1);
    assert.deepEqual(
      fs.readdirSync(folder).filter((name) => name.startsWith("yt-dlp")),
      ["yt-dlp", "yt-dlp-checked"],
    );
  });

  for (const how of ["offline", "damaged"]) {
    test(`an update that fails (${how}) keeps the old one, and is tried again after an hour`, async () => {
      install("old");
      release[how] = true;
      const downloader = create();
      await search(downloader);
      assert.deepEqual(ran(), ["old"]);
      const asked = release.asked.length;
      await search(downloader);
      assert.equal(release.asked.length, asked, "not again at once");

      release[how] = false;
      setChecked(checkedAgo() + HOUR); // an hour later
      await search(downloader);
      assert.deepEqual(ran(), ["old", "old", "new"]);
    });
  }

  test("a slow one doesn't hold up the search: it goes on, and is used from the next one", async () => {
    install("old");
    let go;
    release.held = new Promise((resolve) => (go = resolve));
    const downloader = create({ updateWaitMs: 60 });
    await search(downloader);
    await search(downloader); // it doesn't wait a second time, nor fetch it twice
    assert.deepEqual(ran(), ["old", "old"]);
    assert.equal(filesFetched(), 1);
    go();
    await until(installed);
    await search(downloader);
    assert.equal(ran().at(-1), "new");
    assert.ok(checkedAgo() < HOUR);
  });

  test("one that stops coming is given up, and tried again after an hour", async () => {
    install("old");
    release.held = new Promise(() => {});
    await search(create({ stallMs: 60 }));
    assert.deepEqual(ran(), ["old"]);
    assert.ok(checkedAgo() > 22 * HOUR && checkedAgo() < 24 * HOUR);
    assert.ok(!fs.existsSync(`${binary}.part`));
  });

  test("never put in place while a yt-dlp runs", async () => {
    install("old");
    let go;
    release.held = new Promise((resolve) => (go = resolve));
    const downloader = create({ updateWaitMs: 20 });
    const running = search(downloader, "wait");
    await until(() => ran().length === 1);
    go();
    await until(() => checkedAgo() < HOUR); // the update is done…
    assert.ok(!installed(), "…but waits");
    fs.writeFileSync(path.join(folder, "go"), "");
    await running;
    await search(downloader);
    assert.deepEqual(ran(), ["old", "new"]);
    assert.ok(installed());
  });
});
