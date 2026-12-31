// src/core/about.js: Settings › About's credits, and the links the main
// process opens by name (never a URL from the page).
import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";
import { CREDITS, linkFor } from "../../src/core/about.js";
import { WHATS_NEW } from "../../src/core/whats-new.js";

describe("About's links", () => {
  test("each name opens its page", () => {
    assert.equal(linkFor("website"), "https://earbee.org/");
    assert.equal(linkFor("email"), "mailto:contact@earbee.org");
    assert.equal(linkFor("source"), "https://github.com/wiktor-rocks/earbee");
    assert.equal(linkFor("licence"), "https://github.com/wiktor-rocks/earbee/blob/main/LICENSE");
    assert.equal(linkFor("notices"), "https://github.com/wiktor-rocks/earbee/blob/main/THIRD_PARTY_NOTICES.md");
    assert.equal(linkFor("release-notes"), `https://github.com/wiktor-rocks/earbee/releases/tag/v${WHATS_NEW.version}`);
    assert.equal(linkFor("credit:wavesurfer"), "https://wavesurfer.xyz");
  });

  test("anything else opens nothing", () => {
    for (const name of ["", "https://evil.example", "credit:", "credit:nope", "toString", "__proto__", undefined])
      assert.equal(linkFor(name), null, String(name));
  });
});

describe("the credits", () => {
  test("each has an id, a name, what it's for, a licence and an https page; ids are unique", () => {
    assert.equal(new Set(CREDITS.map((credit) => credit.id)).size, CREDITS.length);
    for (const credit of CREDITS) {
      assert.match(credit.id, /^[a-z0-9-]+$/);
      for (const key of ["name", "usedFor", "licence"]) assert.ok(credit[key], `${credit.id}.${key}`);
      assert.match(credit.url, /^https:\/\//);
    }
  });

  test("every credit is in THIRD_PARTY_NOTICES.md, by its page", () => {
    const notices = fs.readFileSync(new URL("../../THIRD_PARTY_NOTICES.md", import.meta.url), "utf8");
    for (const credit of CREDITS) assert.ok(notices.includes(`](${credit.url})`), credit.name);
  });

  test("the app has its licence and the notices in it, with the texts that don't come with their packages", () => {
    const read = (name) => fs.readFileSync(new URL(`../../${name}`, import.meta.url), "utf8");
    const { files } = JSON.parse(read("package.json")).build;
    for (const name of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) assert.ok(files.includes(name), name);
    const notices = read("THIRD_PARTY_NOTICES.md");
    for (const holder of ["Geraint Luff / Signalsmith Audio Ltd.", "JKU Linz, Austria", "Microsoft Corporation"])
      assert.match(notices, new RegExp(`Copyright \\(c\\) .*${holder}`));
    // The MIT text, as in EarBee's own LICENSE.
    assert.ok(notices.includes(read("LICENSE").trim().split("\n\n").slice(2).join("\n\n")));
  });
});
