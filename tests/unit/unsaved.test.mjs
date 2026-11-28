// src/project/unsaved.js: when the • shows.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { showsUnsaved } from "../../src/project/unsaved.js";

const facts = (overrides = {}) => ({
  dirty: true,
  savesItself: true,
  failed: false,
  keepable: true,
  kept: "A",
  now: "A",
  ...overrides,
});

describe("showsUnsaved", () => {
  test("nothing unsaved: no •", () => {
    assert.equal(showsUnsaved(facts({ dirty: false })), false);
    assert.equal(showsUnsaved(facts({ dirty: false, savesItself: false, kept: null })), false);
  });

  test("a project that saves itself, its changes in the last session: no •", () => {
    assert.equal(showsUnsaved(facts()), false);
  });

  test("not saving itself (the setting off, or a song never saved): the •, kept or not", () => {
    assert.equal(showsUnsaved(facts({ savesItself: false })), true);
  });

  test("the last session doesn't hold it yet: the •", () => {
    assert.equal(showsUnsaved(facts({ kept: null })), true);
    assert.equal(showsUnsaved(facts({ kept: "A", now: "B" })), true); // a change since
  });

  test("unsaved by what the last session can't keep (a song found elsewhere): the •", () => {
    assert.equal(showsUnsaved(facts({ keepable: false })), true);
  });

  test("a save by itself failed: the •, even if kept", () => {
    assert.equal(showsUnsaved(facts({ failed: true })), true);
  });

  test("no state known: the •", () => {
    assert.equal(showsUnsaved(facts({ kept: null, now: null })), true);
  });
});
