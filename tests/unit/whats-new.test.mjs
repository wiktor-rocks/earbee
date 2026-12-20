// src/core/whats-new.js: the welcome screen's What's new, as filled in at
// each release, and the link to a release's notes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";
import { releaseNotesLink, RELEASES_URL, WHATS_NEW } from "../../src/core/whats-new.js";

const require = createRequire(import.meta.url);
const { isNewer } = require("../../electron/updates.js");
const { version } = require("../../package.json");

describe("What's new", () => {
  test("is for this version or the next, never an older one (a release fills it in)", () => {
    assert.match(WHATS_NEW.version, /^\d+\.\d+\.\d+$/);
    assert.ok(
      WHATS_NEW.version === version || isNewer(WHATS_NEW.version, version),
      `What's new is for ${WHATS_NEW.version}, EarBee is ${version}: fill in src/core/whats-new.js`,
    );
  });

  test("has its lines, each plain text, and a note that may be empty", () => {
    assert.ok(Array.isArray(WHATS_NEW.items) && WHATS_NEW.items.length > 0);
    for (const item of WHATS_NEW.items) assert.ok(typeof item === "string" && item.trim() !== "", item);
    assert.equal(typeof WHATS_NEW.note, "string");
  });

  test("the release notes' link: the version's page, or all releases for anything else", () => {
    assert.equal(releaseNotesLink("0.5.0"), "https://github.com/wiktor-rocks/earbee/releases/tag/v0.5.0");
    assert.equal(releaseNotesLink("../evil"), RELEASES_URL);
    assert.equal(releaseNotesLink(undefined), RELEASES_URL);
  });
});
