// What a shortcut's key is and what it's called (src/core/key-bindings.js):
// the bindings made from the table, and labels in the user's own layout,
// with a Mac's symbols. Matching is in shortcut-match.test.mjs.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  bindingsOf,
  comboText,
  fillKeyTemplate,
  keyLabel,
  letterOf,
  makeBinding,
  modifierLabels,
} from "../../src/core/key-bindings.js";

/** A layout map as Chromium's getLayoutMap() gives it. @param {Record<string, string>} keys */
const layoutOf = (keys) => new Map(Object.entries(keys));

const FINNISH = layoutOf({ BracketLeft: "å", BracketRight: "¨", Semicolon: "ö", Minus: "+", KeyM: "m" });
const GERMAN = layoutOf({ Minus: "ß", Equal: "´", KeyZ: "y", KeyY: "z", IntlBackslash: "<" });

describe("bindings", () => {
  test("a letter's code is that letter", () => {
    assert.equal(letterOf("KeyM"), "m");
    assert.equal(letterOf("Semicolon"), undefined);
    assert.equal(letterOf("Digit1"), undefined);
  });

  test("one per code, with the entry's modifiers", () => {
    assert.deepEqual(bindingsOf({ codes: ["KeyZ", "Semicolon"] }), [
      { code: "KeyZ", letter: "z", ctrl: false, shift: false },
      { code: "Semicolon", ctrl: false, shift: false },
    ]);
    assert.deepEqual(bindingsOf({ codes: ["KeyS"], ctrl: true, shift: true }), [
      { code: "KeyS", letter: "s", ctrl: true, shift: true },
    ]);
    assert.deepEqual(bindingsOf({ codes: ["Slash"], shift: true, char: "?" }), [
      { code: "Slash", char: "?", ctrl: false, shift: true },
    ]);
  });
});

describe("labels", () => {
  test("a letter is its capital, whatever the layout puts in its US place", () => {
    assert.equal(keyLabel(makeBinding("KeyM"), FINNISH), "M");
    assert.equal(keyLabel(makeBinding("KeyZ"), GERMAN), "Z");
  });

  test("other keys: what the user's layout prints there", () => {
    assert.equal(keyLabel(makeBinding("BracketLeft"), FINNISH), "Å");
    assert.equal(keyLabel(makeBinding("BracketRight"), FINNISH), "¨");
    assert.equal(keyLabel(makeBinding("Minus"), GERMAN), "ß"); // its capital is two letters: kept as it is
    assert.equal(keyLabel(makeBinding("IntlBackslash"), GERMAN), "<");
  });

  test("without a layout, or a key it leaves empty: the US symbol", () => {
    assert.equal(keyLabel(makeBinding("BracketLeft")), "[");
    assert.equal(keyLabel(makeBinding("BracketLeft"), layoutOf({ BracketLeft: "" })), "[");
    assert.equal(keyLabel(makeBinding("Equal"), layoutOf({ Equal: " " })), "=");
    assert.equal(keyLabel(makeBinding("Digit0")), "0");
  });

  test("named keys, whatever the layout says", () => {
    assert.equal(keyLabel(makeBinding("Space"), layoutOf({ Space: " " })), "Space");
    assert.equal(keyLabel(makeBinding("ArrowLeft")), "←");
    assert.equal(keyLabel(makeBinding("NumpadEnter")), "Keypad Enter");
    assert.equal(keyLabel(makeBinding("NumpadAdd")), "Keypad +");
    assert.equal(keyLabel(makeBinding("Numpad0")), "Keypad 0");
    assert.equal(keyLabel(makeBinding("Escape")), "Esc");
    assert.equal(keyLabel(makeBinding("F5")), "F5");
  });

  test("a character binding is its character", () => {
    assert.equal(keyLabel(makeBinding("Slash", { shift: true, char: "?" }), GERMAN), "?");
  });
});

describe("with modifiers", () => {
  test("Windows and Linux: Ctrl+Shift+key", () => {
    assert.equal(comboText(makeBinding("KeyS", { ctrl: true, shift: true })), "Ctrl+Shift+S");
    assert.equal(comboText(makeBinding("BracketLeft", { shift: true }), FINNISH), "Shift+Å");
    assert.equal(comboText(makeBinding("KeyM")), "M");
  });

  test("a Mac: ⇧ then ⌘, written together, as its menus do", () => {
    const mac = { mac: true };
    assert.equal(comboText(makeBinding("KeyS", { ctrl: true, shift: true }), undefined, mac), "⇧⌘S");
    assert.equal(comboText(makeBinding("KeyZ", { ctrl: true }), undefined, mac), "⌘Z");
    assert.equal(comboText(makeBinding("KeyL", { shift: true }), undefined, mac), "⇧L");
    assert.deepEqual(modifierLabels(makeBinding("KeyS", { ctrl: true, shift: true }), mac), ["⇧", "⌘"]);
  });

  test("a character's Shift isn't named: ? is ?", () => {
    const help = makeBinding("Slash", { shift: true, char: "?" });
    assert.equal(comboText(help), "?");
    assert.equal(comboText(help, undefined, { mac: true }), "?");
  });
});

describe("texts naming keys", () => {
  const keys = { "marks.point": "M", "loop.start": "Å" };
  const fill = (template) => fillKeyTemplate(template, (id) => keys[id] ?? "");

  test("a key in brackets, and one in the sentence", () => {
    assert.equal(fill("Mark a point ({key:marks.point})"), "Mark a point (M)");
    assert.equal(fill("Press {key:loop.start} to start the loop"), "Press Å to start the loop");
  });

  test("a shortcut without a key: no empty brackets", () => {
    assert.equal(fill("Stop ({key:play.stop})"), "Stop");
    assert.equal(fill("{key:play.stop} stops"), "no key stops");
  });

  test("other brackets are left alone", () => {
    assert.equal(fill("Stop (and rewind) ({key:marks.point})"), "Stop (and rewind) (M)");
  });
});
