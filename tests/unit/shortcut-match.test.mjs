// Which shortcut a key press or release is (src/core/shortcut-match.js):
// releases, Undo by its letter on any layout, and the keys a Mac's menu bar
// takes.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { matchShortcut } from "../../src/core/shortcut-match.js";

const up = () => {};
// The table's order as app.js has it: File, then Edit, then Playback.
const OPEN = { name: "open", codes: ["KeyO"], ctrl: true, menuBar: true };
const SAVE = { name: "save", codes: ["KeyS"], ctrl: true, menuBar: true };
const UNDO = { name: "undo", codes: ["KeyZ"], letter: "z", ctrl: true, menuBar: true };
const REDO = { name: "redo", codes: ["KeyZ"], letter: "z", ctrl: true, shift: true, menuBar: true };
const REDO_Y = { name: "redo-y", codes: ["KeyY"], letter: "y", ctrl: true };
const HOLD = { name: "hold", codes: ["KeyZ", "Semicolon"], up };
const STEP = { name: "step", codes: ["Comma"] };
const TABLE = [OPEN, SAVE, UNDO, REDO, REDO_Y, HOLD, STEP];

/** A key event: `code` is the key's place, `key` what it types. */
function press(code, key, { ctrl = false, shift = false, alt = false, meta = false, type = "keydown" } = {}) {
  return { type, code, key, ctrlKey: ctrl, shiftKey: shift, altKey: alt, metaKey: meta };
}
const find = (event, options) => matchShortcut(TABLE, event, options)?.name;

describe("releases", () => {
  test("letting go of Z goes to Play while held, though Undo comes first", () => {
    assert.equal(find(press("KeyZ", "z", { type: "keyup" })), "hold");
    assert.equal(find(press("KeyZ", "z", { type: "keyup", ctrl: true })), "hold");
    assert.equal(find(press("Semicolon", ";", { type: "keyup", shift: true })), "hold");
  });

  test("a key with nothing on release: nothing", () => {
    assert.equal(find(press("Comma", ",", { type: "keyup" })), undefined);
    assert.equal(find(press("KeyY", "y", { type: "keyup", ctrl: true })), undefined);
  });
});

describe("Undo and Redo by their letter", () => {
  test("QWERTY", () => {
    assert.equal(find(press("KeyZ", "z", { ctrl: true })), "undo");
    assert.equal(find(press("KeyZ", "Z", { ctrl: true, shift: true })), "redo");
    assert.equal(find(press("KeyY", "y", { ctrl: true })), "redo-y");
    assert.equal(find(press("KeyZ", "z", { meta: true })), "undo");
  });

  test("QWERTZ: the key printed Z, in Y's place, undoes; the one printed Y redoes", () => {
    assert.equal(find(press("KeyY", "z", { ctrl: true })), "undo");
    assert.equal(find(press("KeyZ", "y", { ctrl: true })), "redo-y");
  });

  test("AZERTY: the key printed Z, in W's place, undoes; the one in Z's place doesn't", () => {
    assert.equal(find(press("KeyW", "z", { ctrl: true })), "undo");
    assert.equal(find(press("KeyZ", "w", { ctrl: true })), undefined);
  });

  test("another alphabet: by the key's place", () => {
    assert.equal(find(press("KeyZ", "я", { ctrl: true })), "undo");
    assert.equal(find(press("KeyZ", "Я", { ctrl: true, shift: true })), "redo");
  });

  test("Play while held is still Z's place: the key in Z's place, whatever it types", () => {
    assert.equal(find(press("KeyZ", "y")), "hold");
    assert.equal(find(press("KeyY", "z")), undefined);
  });

  test("with Alt: nothing (it's the system's)", () => {
    assert.equal(find(press("KeyZ", "z", { ctrl: true, alt: true })), undefined);
    assert.equal(find(press("KeyZ", "z", { alt: true, type: "keyup" })), undefined);
  });
});

describe("a Mac's menu bar", () => {
  test("takes the keys it has too", () => {
    const options = { menuBar: true };
    assert.equal(find(press("KeyO", "o", { meta: true }), options), undefined);
    assert.equal(find(press("KeyS", "s", { meta: true }), options), undefined);
    assert.equal(find(press("KeyZ", "z", { meta: true }), options), undefined);
    assert.equal(find(press("KeyZ", "Z", { meta: true, shift: true }), options), undefined);
  });

  test("leaves the rest to the page: Ctrl+Y, plain keys, releases", () => {
    const options = { menuBar: true };
    assert.equal(find(press("KeyY", "y", { meta: true }), options), "redo-y");
    assert.equal(find(press("KeyZ", "z"), options), "hold");
    assert.equal(find(press("Comma", ","), options), "step");
    assert.equal(find(press("KeyZ", "z", { type: "keyup" }), options), "hold");
  });

  test("without one, the page has them all", () => {
    assert.equal(find(press("KeyO", "o", { ctrl: true })), "open");
    assert.equal(find(press("KeyS", "s", { ctrl: true })), "save");
  });
});

describe("other keys go by their place", () => {
  test("plain keys and the wrong modifiers", () => {
    assert.equal(find(press("Comma", ",")), "step");
    assert.equal(find(press("Comma", ";")), "step");
    assert.equal(find(press("Comma", ",", { ctrl: true })), undefined);
    assert.equal(find(press("KeyO", "o")), undefined);
  });
});
