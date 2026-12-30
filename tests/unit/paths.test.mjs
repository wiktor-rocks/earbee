// electron/paths.js: comparing file paths as the system does.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";

const require = createRequire(import.meta.url);
const { networkHost, pathKey, samePath } = require("../../electron/paths.js");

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

  test("networkHost: the computer a Windows path names", () => {
    const hosts = {
      "\\\\NAS\\music\\song.mp3": "nas",
      "//198.51.100.7/share/song.mp3": "198.51.100.7",
      "\\/nas/music/song.mp3": "nas",
      "\\\\?\\UNC\\nas\\music\\song.mp3": "nas",
      "//?/unc/nas/music/song.mp3": "nas",
      "\\\\.\\UNC\\nas\\music\\song.mp3": "nas",
      "\\\\server@SSL\\dav\\song.mp3": "server@ssl",
      // Other device paths: no computer to ask about, but not a plain path.
      "\\\\.\\pipe\\x": "",
      "\\\\?\\GLOBALROOT\\Device\\Mup\\nas\\x": "",
      "\\\\?\\UNC\\\\nas\\x": "",
      "C:\\Music\\song.mp3": null,
      "Z:/music/song.mp3": null,
      "\\music\\song.mp3": null,
      "song.mp3": null,
    };
    for (const [file, host] of Object.entries(hosts)) assert.equal(networkHost(file, "win32"), host, file);
    // Elsewhere such a path is only an odd name for a file.
    assert.equal(networkHost("//nas/music/song.mp3", "linux"), null);
    assert.equal(networkHost("\\\\nas\\music\\song.mp3", "darwin"), null);
  });
});
