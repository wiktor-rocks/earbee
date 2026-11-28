// electron/paths.js: comparing file paths as the system does.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";

const require = createRequire(import.meta.url);
const { pathKey, samePath } = require("../../electron/paths.js");

describe("paths", () => {
  test("samePath: letter case counts on Linux, not on Windows or macOS", () => {
    assert.equal(samePath("/music/Song.ebee", "/music/song.ebee", "linux"), false);
    assert.equal(samePath("/music/song.ebee", "/music/./song.ebee", "linux"), true);
    assert.equal(samePath("C:\\Music\\Song.ebee", "c:\\music\\song.ebee", "win32"), true);
    assert.equal(samePath("C:\\Music\\Song.ebee", "C:\\Music\\Other.ebee", "win32"), false);
    assert.equal(samePath("/Users/me/Song.ebee", "/users/me/song.ebee", "darwin"), true);
  });

  test("pathKey: resolved, and in one case where the system ignores it", () => {
    assert.equal(pathKey("/music/a/../Song.m4a", "linux"), "/music/Song.m4a");
    assert.equal(pathKey("C:\\Music\\Song.m4a\\", "win32"), "c:\\music\\song.m4a");
  });
});
