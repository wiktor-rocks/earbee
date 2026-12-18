// What a shortcut's key is, whether a key press is it, and what to call it:
// pure (no DOM), for core/shortcut-match.js (matching) and ui/key-layout.js
// (labels in the user's own keyboard layout). The table is SHORTCUTS
// (app.js); each of its entries has one binding per code in `codes`.
//
// A binding is a key and its modifiers: { code, letter?, char?, ctrl?,
// shift? }. How a press matches one (GitHub #6):
//
//   - Letters go by the letter printed on the key, wherever the layout puts
//     it: M marks on a French keyboard too, where M is the key a US one
//     calls `;`. Every code KeyA … KeyZ is a letter (`letter`, derived
//     here, never written in the table). A key that types a Latin letter
//     is only ever that letter, never its place, so the French M can't
//     also be the `;` shortcut.
//   - On another alphabet (Cyrillic, Greek), whose keys type no Latin
//     letters, letters go by their place, as on a US keyboard.
//   - Every other key goes by its place (KeyboardEvent.code): `[` and `]`
//     sit side by side on any layout, whatever is printed on them (Å and ¨
//     on a Finnish one). Labels show what the user's layout prints there.
//   - A binding with a `char` ("?") is whichever key types that character,
//     Shift or not.

const LATIN_LETTER = /^[a-z]$/i;
const LETTER_CODE = /^Key([A-Z])$/;
// A letter of an alphabet other than the Latin one (Cyrillic, Greek…).
const OTHER_ALPHABET = /^(?!\p{Script=Latin})\p{L}$/u;

/**
 * @typedef {object} Binding
 * @property {string} code KeyboardEvent.code: the key's place.
 * @property {string} [letter] The letter it goes by (codes KeyA … KeyZ).
 * @property {string} [char] The character it goes by, wherever it is ("?").
 * @property {boolean} [ctrl] With Ctrl (Cmd on a Mac).
 * @property {boolean} [shift] With Shift.
 *
 * @typedef {{ code: string, key: string }} KeyPress What matching needs of a KeyboardEvent.
 * @typedef {{ get(code: string): string | undefined }} LayoutMap What a key types, by code
 *   (navigator.keyboard.getLayoutMap()); may be missing.
 */

/** The letter a code is, lower case ("KeyM" → "m"), or undefined. @param {string} code */
export const letterOf = (code) => LETTER_CODE.exec(code)?.[1].toLowerCase();

/**
 * A binding for `code`.
 * @param {string} code
 * @param {{ ctrl?: boolean, shift?: boolean, char?: string }} [options]
 * @returns {Binding}
 */
export function makeBinding(code, { ctrl = false, shift = false, char } = {}) {
  const letter = letterOf(code);
  return { code, ...(letter ? { letter } : {}), ...(char ? { char } : {}), ctrl, shift };
}

/**
 * A table entry's bindings: one per code, with the entry's modifiers.
 * @param {{ codes: string[], ctrl?: boolean, shift?: boolean, char?: string }} shortcut
 * @returns {Binding[]}
 */
export const bindingsOf = (shortcut) =>
  shortcut.codes.map((code) => makeBinding(code, { ctrl: shortcut.ctrl, shift: shortcut.shift, char: shortcut.char }));

/**
 * Whether a press is on the binding's key (modifiers aside).
 * @param {Binding} binding
 * @param {KeyPress} press
 */
export function onKey(binding, { code, key }) {
  if (binding.char) return key === binding.char;
  if (LATIN_LETTER.test(key)) return key.toLowerCase() === binding.letter;
  if (binding.letter) return OTHER_ALPHABET.test(key) && code === binding.code;
  return code === binding.code;
}

/**
 * Whether the press's modifiers are the binding's. A `char` binding takes
 * whatever Shift its character needs on the layout.
 * @param {Binding} binding
 * @param {{ ctrl: boolean, shift: boolean }} held
 */
export const sameModifiers = (binding, { ctrl, shift }) =>
  Boolean(binding.ctrl) === ctrl && (Boolean(binding.char) || Boolean(binding.shift) === shift);

/* ---------- Labels ---------- */

// Keys with a name instead of a character.
const NAMES = {
  Space: "Space",
  Enter: "Enter",
  NumpadEnter: "Keypad Enter",
  Escape: "Esc",
  Delete: "Delete",
  Backspace: "Backspace",
  Tab: "Tab",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Home: "Home",
  End: "End",
  PageUp: "Page Up",
  PageDown: "Page Down",
  Insert: "Insert",
  NumpadAdd: "Keypad +",
  NumpadSubtract: "Keypad −",
  NumpadMultiply: "Keypad ×",
  NumpadDivide: "Keypad ÷",
  NumpadDecimal: "Keypad .",
};

// What a US keyboard prints, for a key the layout map doesn't know.
const US = {
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  IntlBackslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Equal: "=",
  Minus: "-",
  Backquote: "`",
};

/** A key's name from its code alone: F5, Keypad 0, 7, or the US symbol. @param {string} code */
function nameOf(code) {
  if (NAMES[code]) return NAMES[code];
  if (US[code]) return US[code];
  const digit = /^(Digit|Numpad)(\d)$/.exec(code);
  if (digit) return digit[1] === "Numpad" ? `Keypad ${digit[2]}` : digit[2];
  return code; // F1 … F12 and the rest are their own names
}

/** A printed character as a keycap shows it: upper case, where that's one character. @param {string} char */
function keycap(char) {
  const upper = char.toUpperCase();
  return upper.length === 1 ? upper : char;
}

/**
 * What the binding's key is called, without its modifiers: the letter, the
 * character the user's layout prints on that place, or the key's name.
 * @param {Binding} binding
 * @param {LayoutMap} [layout]
 */
export function keyLabel(binding, layout) {
  if (binding.char) return binding.char;
  if (binding.letter) return binding.letter.toUpperCase();
  if (NAMES[binding.code]) return NAMES[binding.code];
  const printed = layout?.get(binding.code);
  // A printable character (a dead key may come back empty or as a space).
  if (printed && printed.trim() && [...printed].length === 1) return keycap(printed);
  return nameOf(binding.code);
}

/**
 * The binding's modifiers, as the platform writes them: ["Ctrl", "Shift"],
 * or a Mac's ["⇧", "⌘"] (its own order: Shift before Command). A `char`
 * binding's Shift is part of its character, so it isn't named.
 * @param {Binding} binding
 * @param {{ mac?: boolean }} [options]
 * @returns {string[]}
 */
export function modifierLabels(binding, { mac = false } = {}) {
  const shift = binding.shift && !binding.char;
  if (mac) return [...(shift ? ["⇧"] : []), ...(binding.ctrl ? ["⌘"] : [])];
  return [...(binding.ctrl ? ["Ctrl"] : []), ...(shift ? ["Shift"] : [])];
}

/**
 * The whole binding as text: "Ctrl+Shift+S", "Shift+Å", or a Mac's "⇧⌘S"
 * (its symbols written together, as its menus do).
 * @param {Binding} binding
 * @param {LayoutMap} [layout]
 * @param {{ mac?: boolean }} [options]
 */
export function comboText(binding, layout, { mac = false } = {}) {
  const parts = [...modifierLabels(binding, { mac }), keyLabel(binding, layout)];
  return parts.join(mac ? "" : "+");
}

/**
 * A text naming shortcuts' keys, filled in: "({key:<id>})" becomes " (B)",
 * or nothing when that shortcut has no key; "{key:<id>}" becomes "B", or
 * "no key". For tooltips, hints and messages (ui/key-layout.js).
 * @param {string} template
 * @param {(id: string) => string} keyText A shortcut's key as text, or "" when it has none.
 */
export const fillKeyTemplate = (template, keyText) =>
  template
    .replace(/ ?\(\{key:([\w.-]+)\}\)/g, (_, id) => {
      const text = keyText(id);
      return text ? ` (${text})` : "";
    })
    .replace(/\{key:([\w.-]+)\}/g, (_, id) => keyText(id) || "no key");
