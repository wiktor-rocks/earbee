// What a shortcut's key is and what it's called (src/core/key-bindings.js):
// the bindings made from the table, and labels in the user's own layout,
// with a Mac's symbols. Matching is in shortcut-match.test.mjs.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  asLetter,
  bindingFromPress,
  bindingsOf,
  cleanCustomKeys,
  comboText,
  fillKeyTemplate,
  findConflict,
  isMissing,
  isReserved,
  keyLabel,
  keysOf,
  letterOf,
  makeBinding,
  modifierLabels,
  onKey,
  placesFor,
  sameKey,
  sameKeyHere,
  scriptOf,
  withCustomKeys,
} from "../../src/core/key-bindings.js";
import { CONFIG } from "../../src/config.js";

/** A layout map as Chromium's getLayoutMap() gives it. @param {Record<string, string>} keys */
const layoutOf = (keys) => new Map(Object.entries(keys));

const FINNISH = layoutOf({ BracketLeft: "å", BracketRight: "¨", Semicolon: "ö", Minus: "+", KeyM: "m" });
const GERMAN = layoutOf({ Minus: "ß", Equal: "´", KeyZ: "y", KeyY: "z", IntlBackslash: "<" });
// Where the symbols are: on Dvorak the US , . ; places type letters; on
// AZERTY the US ; place types M, and the US , place types ;.
const DVORAK = layoutOf({
  KeyQ: "'",
  KeyW: ",",
  KeyE: ".",
  KeyZ: ";",
  Comma: "w",
  Period: "v",
  Semicolon: "s",
  BracketLeft: "/",
  BracketRight: "=",
  Slash: "z",
});
const AZERTY = layoutOf({ KeyM: ",", Comma: ";", Period: ":", Semicolon: "m", KeyQ: "a", KeyA: "q" });
const US_LAYOUT = layoutOf({ Comma: ",", Period: ".", Semicolon: ";", BracketLeft: "[", KeyM: "m" });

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

describe("the user's own keys", () => {
  const TABLE = [
    { id: "file.save", fixed: true, codes: ["KeyS"], ctrl: true },
    { id: "loop.toggle", codes: ["KeyL"] },
    { id: "loop.clear", codes: ["KeyL"], shift: true },
    { id: "marks.point", codes: ["KeyM"] },
    { id: "help", codes: ["Slash"], shift: true, char: "?" },
  ];
  const K = makeBinding("KeyK");

  test("the same key: letter, place or character, and the same modifiers", () => {
    assert.ok(sameKey(makeBinding("KeyL"), makeBinding("KeyL")));
    assert.ok(!sameKey(makeBinding("KeyL"), makeBinding("KeyL", { shift: true })));
    assert.ok(!sameKey(makeBinding("KeyL"), makeBinding("KeyL", { ctrl: true })));
    assert.ok(!sameKey(makeBinding("BracketLeft"), makeBinding("BracketRight")));
    assert.ok(sameKey(makeBinding("Slash", { char: "?" }), makeBinding("Minus", { shift: true, char: "?" })));
  });

  test("applied to the table, as copies; the standard ones keep theirs; unknown ids are ignored", () => {
    const custom = { "marks.point": [K], "file.save": [K], "no.such": [K] };
    const table = withCustomKeys(TABLE, custom);
    assert.deepEqual(keysOf(table.find((s) => s.id === "marks.point")), [K]);
    assert.deepEqual(keysOf(table.find((s) => s.id === "file.save")), [makeBinding("KeyS", { ctrl: true })]);
    assert.equal(TABLE[3].bindings, undefined);
    assert.equal(table.length, TABLE.length);
  });

  test("no key at all", () => {
    const table = withCustomKeys(TABLE, { "loop.toggle": [] });
    assert.deepEqual(keysOf(table[1]), []);
  });

  test("which other shortcut has a key", () => {
    assert.equal(findConflict(TABLE, makeBinding("KeyL"), "marks.point")?.id, "loop.toggle");
    assert.equal(findConflict(TABLE, makeBinding("KeyL", { shift: true }), "marks.point")?.id, "loop.clear");
    assert.equal(findConflict(TABLE, makeBinding("KeyM"), "marks.point"), undefined); // its own
    assert.equal(findConflict(TABLE, K), undefined);
    assert.equal(findConflict(TABLE, makeBinding("KeyS", { ctrl: true }))?.id, "file.save");
  });

  test("keys the system keeps: copy and paste with Ctrl, Tab with anything", () => {
    const reserved = CONFIG.shortcuts.reserved;
    assert.ok(isReserved(makeBinding("KeyC", { ctrl: true }), reserved));
    assert.ok(isReserved(makeBinding("KeyC", { ctrl: true, shift: true }), reserved));
    assert.ok(!isReserved(makeBinding("KeyC"), reserved));
    assert.ok(isReserved(makeBinding("Tab", { shift: true }), reserved));
    assert.ok(!isReserved(K, reserved));
  });

  test("a key kept for the system goes by what it types, when the user's does", () => {
    const reserved = CONFIG.shortcuts.reserved;
    const ctrl = (code, key) => bindingFromPress({ code, key, ctrlKey: true, metaKey: false, shiftKey: false });
    // Dvorak: ' is at the US Q's place, Q at the US X's, and , at the US W's.
    assert.ok(!isReserved(ctrl("KeyQ", "'"), reserved));
    assert.ok(isReserved(ctrl("KeyX", "q"), reserved));
    assert.ok(isReserved(ctrl("KeyW", ","), reserved));
  });

  test("the same key on this layout: a character, and the place that types it", () => {
    const comma = makeBinding("Comma");
    const typed = makeBinding("KeyW", { char: "," }); // Dvorak's , as recorded
    const places = placesFor([{ codes: ["Comma"] }], DVORAK);
    assert.ok(sameKeyHere(comma, typed, DVORAK, places));
    assert.ok(sameKeyHere(typed, comma, DVORAK, places));
    assert.ok(sameKeyHere(comma, typed, US_LAYOUT, new Map()));
    assert.ok(sameKeyHere(comma, comma, undefined, new Map()));
    assert.ok(!sameKeyHere(makeBinding("Comma", { ctrl: true }), typed, DVORAK, places));
    assert.ok(!sameKeyHere(makeBinding("Comma", { shift: true }), typed, DVORAK, places)); // that's <
    assert.ok(!sameKeyHere(makeBinding("Period"), typed, DVORAK, places));
    assert.ok(!sameKeyHere(comma, makeBinding("KeyM", { char: "," }), AZERTY, new Map())); // its US , place types ;
    assert.ok(!sameKeyHere(comma, typed, DVORAK, new Map([["Comma", null]]))); // no key here
  });

  test("stored keys, cleaned: letters derived, extra fields dropped, at most two each", () => {
    assert.deepEqual(cleanCustomKeys({ a: [{ code: "KeyK", letter: "x", ctrl: "yes", extra: 1 }] }), { a: [K] });
    assert.deepEqual(cleanCustomKeys({ a: [K, K, K], b: [null], "": [K], c: [K] }), { c: [K] });
    assert.deepEqual(cleanCustomKeys({ a: [{ code: "Slash", shift: true, char: "?" }] }), {
      a: [makeBinding("Slash", { shift: true, char: "?" })],
    });
    assert.equal(cleanCustomKeys(null), undefined);
    assert.equal(cleanCustomKeys([]), undefined);
  });
});

describe("place keys whose place types a letter on the layout", () => {
  const TABLE = [
    { id: "play.toggle", codes: ["Comma"] },
    { id: "play.stop", codes: ["Period"] },
    { id: "play.hold", codes: ["KeyZ", "Semicolon"] },
    { id: "loop.start", codes: ["BracketLeft"] },
    { id: "help", codes: ["Slash"], shift: true, char: "?" },
  ];
  const comma = makeBinding("Comma");
  const semicolon = makeBinding("Semicolon");

  test("Dvorak: each moves to the key that types its symbol", () => {
    assert.deepEqual([...placesFor(TABLE, DVORAK)].sort(), [
      ["Comma", "KeyW"],
      ["Period", "KeyE"],
      ["Semicolon", "KeyZ"],
    ]);
  });

  test("AZERTY: ; would go where , is, which Pause / resume has: none", () => {
    assert.deepEqual([...placesFor(TABLE, AZERTY)], [["Semicolon", null]]);
  });

  test("a US-like, Finnish or missing layout: nothing moves", () => {
    assert.equal(placesFor(TABLE, US_LAYOUT).size, 0);
    assert.equal(placesFor(TABLE, FINNISH).size, 0);
    assert.equal(placesFor(TABLE, undefined).size, 0);
  });

  test("a moved key is matched and named where it went; a missing one, never", () => {
    const dvorak = placesFor(TABLE, DVORAK);
    assert.ok(onKey(comma, { code: "KeyW", key: "," }, dvorak));
    assert.ok(!onKey(comma, { code: "Comma", key: "w" }, dvorak));
    assert.equal(keyLabel(comma, DVORAK, dvorak), ",");
    assert.equal(comboText(makeBinding("Comma", { shift: true }), DVORAK, { places: dvorak }), "Shift+,");
    const azerty = placesFor(TABLE, AZERTY);
    assert.ok(isMissing(semicolon, azerty));
    assert.ok(!isMissing(comma, azerty));
    assert.ok(!onKey(semicolon, { code: "Semicolon", key: "m" }, azerty));
    assert.ok(!onKey(semicolon, { code: "Comma", key: ";" }, azerty));
    assert.equal(keyLabel(semicolon, AZERTY, azerty), ";");
  });
});

describe("a press, recorded as the user's own key", () => {
  const press = (code, key, { ctrl = false, shift = false } = {}) => ({
    code,
    key,
    ctrlKey: ctrl,
    metaKey: false,
    shiftKey: shift,
  });

  test("a Latin letter: that letter, wherever it is", () => {
    assert.deepEqual(bindingFromPress(press("KeyY", "z")), makeBinding("KeyZ"));
    assert.deepEqual(bindingFromPress(press("KeyK", "K", { shift: true })), makeBinding("KeyK", { shift: true }));
  });

  test("a symbol at a letter's place (AZERTY ,): by its character, not that letter", () => {
    const binding = bindingFromPress(press("KeyM", ","));
    assert.deepEqual(binding, { code: "KeyM", char: ",", ctrl: false, shift: false });
    assert.equal(binding.letter, undefined);
    assert.equal(keyLabel(binding), ",");
  });

  test("another alphabet at a letter's place: that place's letter", () => {
    assert.deepEqual(bindingFromPress(press("KeyM", "ь")), makeBinding("KeyM"));
    assert.deepEqual(bindingFromPress(press("KeyB", "لا")), makeBinding("KeyB")); // Arabic: two letters
    assert.deepEqual(bindingFromPress(press("KeyB", "ิ")), makeBinding("KeyB")); // Thai: a vowel sign
  });

  test("a character a shortcut goes by: by it, wherever it is", () => {
    const help = makeBinding("Slash", { char: "?", shift: true });
    for (const [code, key] of [
      ["Slash", "?"], // US
      ["Minus", "?"], // German
      ["KeyM", "?"], // French
      ["Slash", "؟"], // Arabic
    ]) {
      const binding = bindingFromPress(press(code, key, { shift: true }), ["?"]);
      assert.equal(binding?.char, "?", code);
      assert.ok(sameKey(binding, help), code);
    }
    assert.deepEqual(bindingFromPress(press("Slash", "/"), ["?"]), makeBinding("Slash"));
  });

  test("a dead key at a letter's place (bépo's ^): none; anywhere else, its place", () => {
    assert.equal(bindingFromPress(press("KeyY", "Dead")), null);
    assert.equal(bindingFromPress(press("KeyY", "Dead", { shift: true })), null);
    assert.deepEqual(bindingFromPress(press("BracketRight", "Dead")), makeBinding("BracketRight")); // Finnish ¨
  });

  test("any other key: its place", () => {
    assert.deepEqual(bindingFromPress(press("BracketLeft", "å")), makeBinding("BracketLeft"));
    assert.deepEqual(bindingFromPress(press("F5", "F5", { ctrl: true })), makeBinding("F5", { ctrl: true }));
  });
});

describe("a keyboard on another script", () => {
  const press = (code, key, shiftKey = false) => ({ code, key, shiftKey });

  test("a letter's key says which script it's on; other keys and shared signs don't", () => {
    assert.equal(scriptOf(press("KeyG", "ل")), "other");
    assert.equal(scriptOf(press("KeyB", "لا")), "other");
    assert.equal(scriptOf(press("KeyL", "L", true)), "latin");
    assert.equal(scriptOf(press("Semicolon", "m")), "latin"); // French M
    for (const [code, key] of [
      ["KeyL", "/"],
      ["KeyM", "µ"],
      ["KeyY", "Dead"],
      ["Slash", "ظ"],
      ["Space", " "],
      ["Enter", "Enter"],
    ])
      assert.equal(scriptOf(press(code, key)), undefined, key);
  });

  test("there, Shift and a letter's key that types a sign is that letter; ? stays ?", () => {
    assert.equal(asLetter(press("KeyL", "/", true)).key, "l"); // Arabic
    assert.equal(asLetter(press("KeyZ", "~", true)).key, "z");
    assert.equal(asLetter(press("KeyM", "?", true)).key, "?"); // Thai
    assert.equal(asLetter(press("Slash", "؟", true)).key, "؟");
    assert.equal(asLetter(press("KeyM", ",")).key, ","); // no Shift: a French , after a switch of layouts
    assert.equal(asLetter(press("KeyS", "\u064d", true)).key, "\u064d"); // goes by its place already
    assert.equal(asLetter(press("KeyY", "Dead", true)).key, "Dead");
    assert.equal(asLetter(press("Comma", "<", true)).key, "<");
  });
});
