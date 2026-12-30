// Which shortcut a key press or release is (src/core/shortcut-match.js):
// releases, letters by the letter on any layout, other keys by their place,
// "?" by its character, and the keys a Mac's menu bar takes.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { asLetter, placesFor } from "../../src/core/key-bindings.js";
import { matchShortcut } from "../../src/core/shortcut-match.js";

const up = () => {};
// The table's order as app.js has it: File, then Edit, then Playback.
const OPEN = { name: "open", codes: ["KeyO"], ctrl: true, menuBar: true };
const SAVE = { name: "save", codes: ["KeyS"], ctrl: true, menuBar: true };
const UNDO = { name: "undo", codes: ["KeyZ"], ctrl: true, menuBar: true };
const REDO = { name: "redo", codes: ["KeyZ"], ctrl: true, shift: true, menuBar: true };
const REDO_Y = { name: "redo-y", codes: ["KeyY"], ctrl: true };
const HOLD = { name: "hold", codes: ["KeyZ", "Semicolon"], up };
const STEP = { name: "step", codes: ["Comma"] };
const MARK = { name: "mark", codes: ["KeyM"] };
const LOOP_START = { name: "loop-start", codes: ["BracketLeft"] };
const PREVIOUS_PHRASE = { name: "previous-phrase", codes: ["BracketLeft"], shift: true };
const HELP = { name: "help", codes: ["Slash"], shift: true, char: "?" };
const TABLE = [OPEN, SAVE, UNDO, REDO, REDO_Y, HOLD, STEP, MARK, LOOP_START, PREVIOUS_PHRASE, HELP];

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

  test("QWERTZ: letting go of the key printed Z (in Y's place) stops it too", () => {
    assert.equal(find(press("KeyY", "z", { type: "keyup" })), "hold");
    assert.equal(find(press("KeyY", "Z", { type: "keyup", shift: true })), "hold");
  });

  test("a key with nothing on release: nothing", () => {
    assert.equal(find(press("Comma", ",", { type: "keyup" })), undefined);
    assert.equal(find(press("KeyY", "y", { type: "keyup", ctrl: true })), undefined);
  });
});

describe("letters by the letter printed on the key", () => {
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

  test("Play while held is the key printed Z too, wherever it is", () => {
    assert.equal(find(press("KeyY", "z")), "hold"); // QWERTZ
    assert.equal(find(press("KeyW", "z")), "hold"); // AZERTY
    assert.equal(find(press("KeyZ", "y")), undefined); // QWERTZ: the key printed Y
  });

  test("AZERTY: the key printed M marks; the one in M's place (printed ,) doesn't", () => {
    assert.equal(find(press("Semicolon", "m")), "mark");
    assert.equal(find(press("KeyM", ",")), undefined);
  });

  test("a key that types a Latin letter is only that letter, never its place", () => {
    // AZERTY's M is in the place of US ;, which Play while held has too.
    assert.equal(find(press("Semicolon", "m")), "mark");
    assert.equal(find(press("Semicolon", "m", { type: "keyup" })), undefined);
  });

  test("keys that type vowel signs, or two letters at once: by their place too", () => {
    const BEATS = { name: "beats", codes: ["KeyB"] };
    const SAVE_AS = { name: "save-as", codes: ["KeyS"], ctrl: true, shift: true };
    const find = (event) => matchShortcut([...TABLE, BEATS, SAVE_AS], event)?.name;
    assert.equal(find(press("KeyB", "لا")), "beats"); // Arabic
    assert.equal(find(press("KeyB", "ิ")), "beats"); // Thai
    assert.equal(find(press("KeyS", "े", { ctrl: true })), "save"); // Hindi
    assert.equal(find(press("KeyS", "\u064d", { ctrl: true, shift: true })), "save-as"); // Arabic, a vowel sign
  });

  test("Arabic: Shift and a letter that type a sign, read as that letter", () => {
    const CLEAR = { name: "clear", codes: ["KeyL"], shift: true };
    const find = (event) => matchShortcut([...TABLE, CLEAR], asLetter(event))?.name;
    assert.equal(find(press("KeyL", "/", { shift: true })), "clear");
    assert.equal(find(press("KeyZ", "~", { ctrl: true, shift: true })), "redo");
    assert.equal(find(press("KeyM", "?", { shift: true })), "help"); // Thai
    assert.equal(find(press("KeyM", ",")), undefined); // French, right after a switch
  });

  test("letters with accents, dead keys and symbols on a letter's place: never that letter", () => {
    // Turkish (I's place), BÉPO (W's), a Polish AltGr+V on Linux, a German AltGr+M.
    const table = ["KeyI", "KeyW", "KeyV", "KeyM"].map((code) => ({ name: code, codes: [code] }));
    for (const [code, key] of [
      ["KeyI", "ı"],
      ["KeyW", "é"],
      ["KeyV", "„"],
      ["KeyM", "µ"],
      ["KeyM", "Dead"],
      ["KeyM", ","],
    ])
      assert.equal(matchShortcut(table, press(code, key)), undefined, key);
  });

  test("another alphabet: plain letters by their place too", () => {
    assert.equal(find(press("KeyM", "ь")), "mark");
    assert.equal(find(press("KeyZ", "я")), "hold");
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

  test("whatever they type: Finnish Å, a dead key, a German Ö", () => {
    assert.equal(find(press("BracketLeft", "å")), "loop-start");
    assert.equal(find(press("BracketLeft", "Dead")), "loop-start");
    assert.equal(find(press("Semicolon", "ö")), "hold"); // a Latin letter, but not A … Z
  });
});

describe("? by its character", () => {
  test("wherever the layout has it, with the Shift it needs", () => {
    assert.equal(find(press("Slash", "?", { shift: true })), "help"); // US
    assert.equal(find(press("Minus", "?", { shift: true })), "help"); // German: Shift+ß
    assert.equal(find(press("KeyM", "?", { shift: true })), "help"); // French: Shift+,
  });

  test("Arabic's own question mark is one too", () => {
    assert.equal(find(press("Slash", "؟", { shift: true })), "help");
  });

  test("not the key in its US place when that types something else", () => {
    assert.equal(find(press("Slash", "_", { shift: true })), undefined); // German: Shift+-
    assert.equal(find(press("Slash", "?", { shift: true, ctrl: true })), undefined);
  });
});

describe("Dvorak and AZERTY: place keys whose place types a letter", () => {
  // Dvorak: the US , place types W, and , is the key in US W's place; the
  // US ; place types S, and ; is in US Z's.
  const dvorak = placesFor(
    TABLE,
    new Map([
      ["KeyW", ","],
      ["KeyZ", ";"],
      ["Comma", "w"],
      ["Semicolon", "s"],
      ["BracketLeft", "/"],
    ]),
  );
  // AZERTY: the US ; place types M, and its ; is in US ,'s place, which Pause has.
  const azerty = placesFor(
    TABLE,
    new Map([
      ["Semicolon", "m"],
      ["Comma", ";"],
      ["KeyM", ","],
    ]),
  );

  test("Dvorak: , is where the layout has it", () => {
    assert.equal(find(press("KeyW", ","), { places: dvorak }), "step");
    assert.equal(find(press("Comma", "w"), { places: dvorak }), undefined);
  });

  test("Dvorak: the ; of Play while held too, and its release", () => {
    assert.equal(find(press("KeyZ", ";"), { places: dvorak }), "hold");
    assert.equal(find(press("KeyZ", ";", { type: "keyup" }), { places: dvorak }), "hold");
  });

  test("AZERTY: M marks, and the ; key stays Pause", () => {
    assert.equal(find(press("Semicolon", "m"), { places: azerty }), "mark");
    assert.equal(find(press("Comma", ";"), { places: azerty }), "step");
  });

  test("Dvorak: ? (Shift and the US [ place) opens the shortcuts, not Previous phrase", () => {
    assert.equal(find(press("BracketLeft", "?", { shift: true }), { places: dvorak }), "help");
    assert.equal(find(press("BracketLeft", "{", { shift: true })), "previous-phrase"); // US: Shift+[
  });
});
