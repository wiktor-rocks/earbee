// electron/page-guard.js: the handlers hear only the app's own page, and
// the page gets no permission but the clipboard and the pointer lock.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, test } from "node:test";

const { fromPage, limitPermissions, trustedIpc } = createRequire(import.meta.url)("../../electron/page-guard.js");
const { fileUrl } = createRequire(import.meta.url)("../../electron/paths.js");

const PAGE = path.resolve("/app/index.html");
const pageUrl = pathToFileURL(PAGE).href;
// An event as Electron gives it: from a frame at `url`, the top one unless `parent`.
const eventFrom = (url, parent = null) => ({ senderFrame: url === null ? null : { url, parent }, sender: { id: 1 } });

// A stand-in for ipcMain: listeners as an EventEmitter's, handlers by channel.
function fakeIpcMain() {
  const ipc = new EventEmitter();
  const handlers = new Map();
  return Object.assign(ipc, {
    handlers,
    handle: (channel, handler) => handlers.set(channel, handler),
    invoke: async (channel, event, ...args) => handlers.get(channel)(event, ...args),
  });
}

describe("fromPage", () => {
  test("the top frame of the app's page", () => {
    assert.equal(fromPage(eventFrom(pageUrl), PAGE), true);
    assert.equal(fromPage(eventFrom(`${pageUrl}?x=1#y`), PAGE), true, "a query or a hash doesn't matter");
  });

  test("nothing else", () => {
    for (const url of [
      "about:blank",
      "https://example.com/index.html",
      pathToFileURL(path.resolve("/app/other.html")).href,
      pathToFileURL(path.resolve("/elsewhere/index.html")).href,
      "not a url",
      "",
    ])
      assert.equal(fromPage(eventFrom(url), PAGE), false, url);
    assert.equal(fromPage(eventFrom(pageUrl, { url: pageUrl }), PAGE), false, "a frame inside the page");
    assert.equal(fromPage(eventFrom(null), PAGE), false, "a frame that has gone");
    assert.equal(fromPage({}, PAGE), false);
  });
});

describe("the page, wherever the app is", () => {
  // The URL main.js loads the page by (paths.js's fileUrl) is the page's,
  // in any folder: a % that starts no escape, one that does, a space, Polish.
  // (loadFile left the % as it was: "100%%20done", which doesn't decode.)
  for (const folder of ["/home/u/100% done", "/home/u/x%zz y", "/home/u/a%20b", "/home/u/zażółć"]) {
    const page = path.resolve(folder, "index.html");
    test(folder, () => {
      const url = fileUrl(page);
      assert.equal(new URL(url).href, url, "already as Chromium writes it");
      assert.equal(fromPage(eventFrom(url), page), true);
      assert.equal(fromPage(eventFrom(fileUrl(path.resolve("/home/u/elsewhere/index.html"))), page), false);
    });
  }
});

describe("trustedIpc", () => {
  test("invoke: answered for the page, rejected for others", async () => {
    const raw = fakeIpcMain();
    const ipc = trustedIpc(raw, PAGE);
    ipc.handle("x", (_event, a) => a * 2);
    assert.equal(await raw.invoke("x", eventFrom(pageUrl), 21), 42);
    await assert.rejects(raw.invoke("x", eventFrom("about:blank"), 21), /Not EarBee's page/);
  });

  test("send: heard from the page, dropped from others; sendSync gets null", () => {
    const raw = fakeIpcMain();
    const ipc = trustedIpc(raw, PAGE);
    const heard = [];
    ipc.on("y", (_event, value) => heard.push(value));
    raw.emit("y", eventFrom(pageUrl), "page");
    const other = eventFrom("https://example.com/");
    raw.emit("y", other, "other");
    assert.deepEqual(heard, ["page"]);
    assert.equal(other.returnValue, null, "a sendSync isn't left waiting");
  });

  test("removeListener takes off the listener given to on()", () => {
    const raw = fakeIpcMain();
    const ipc = trustedIpc(raw, PAGE);
    const heard = [];
    const listener = (_event, value) => heard.push(value);
    ipc.on("a", listener);
    ipc.on("b", listener);
    ipc.removeListener("a", listener);
    raw.emit("a", eventFrom(pageUrl), "a");
    raw.emit("b", eventFrom(pageUrl), "b");
    assert.deepEqual(heard, ["b"], "only that channel's");
    assert.equal(raw.listenerCount("a"), 0);
  });
});

describe("limitPermissions", () => {
  test("the clipboard and the knobs' pointer lock only", () => {
    let request;
    let check;
    limitPermissions({
      setPermissionRequestHandler: (handler) => (request = handler),
      setPermissionCheckHandler: (handler) => (check = handler),
    });
    const asked = (permission) => {
      let answer;
      request(null, permission, (allowed) => (answer = allowed));
      return answer;
    };
    for (const permission of ["clipboard-sanitized-write", "pointerLock"]) {
      assert.equal(asked(permission), true, permission);
      assert.equal(check(null, permission), true, permission);
    }
    for (const permission of ["media", "notifications", "geolocation", "clipboard-read", "openExternal"]) {
      assert.equal(asked(permission), false, permission);
      assert.equal(check(null, permission), false, permission);
    }
  });
});
