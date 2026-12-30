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
//   - On another script (Cyrillic, Greek, Arabic, Thai, Hindi), whose keys
//     type no Latin letters, letters go by their place, as on a US keyboard:
//     whether the key types a letter, a vowel sign or two letters at once.
//     Where it types an ASCII sign with Shift (Shift+L is / on an Arabic
//     one), the press alone doesn't tell: a Latin layout may have a sign
//     there too, such as the French `,`. So the page keeps which script the
//     letters typed before were on (scriptOf, ui/key-layout.js), and reads
//     such a press as the letter (asLetter).
//   - Every other key goes by its place (KeyboardEvent.code): `[` and `]`
//     sit side by side on any layout, whatever is printed on them (Å and ¨
//     on a Finnish one). Labels show what the user's layout prints there.
//   - Except where that place types a letter (Dvorak's US `,` place types
//     W, a French keyboard's US `;` place types M): there the key moves to
//     the key that types its US symbol (Dvorak's `,`), unless a shortcut
//     already sits there by its place (the French `;` is Pause / resume):
//     then it has no key on that layout. placesFor works it out for a
//     table and a layout; matching and labels take its answer (`places`).
//   - A binding with a `char` ("?") is whichever key types that character,
//     Shift or not, and comes before a place on the same key (an Arabic
//     keyboard's own question mark counts as "?"). So is a key
//     the user chose that types a symbol from a letter's place (the French
//     `,`, at the US M's place).

const LATIN_LETTER = /^[a-z]$/i;
const LETTER_CODE = /^Key([A-Z])$/;
// What a letter's key types on a script other than the Latin one
// (Cyrillic, Greek, Arabic, Thai…): a letter, a vowel sign, a digit of its
// own, or two at once (Arabic's lam-alef). Not the signs any script shares
// (a German AltGr+M's µ).
const OTHER_SCRIPT = /^(?:(?![\p{Script=Latin}\p{Script=Common}])[\p{L}\p{M}\p{Nd}])+$/u;
// Characters some layouts type in place of a shortcut's.
const SAME_CHAR = { "?": "؟" };

/**
 * @typedef {object} Binding
 * @property {string} code KeyboardEvent.code: the key's place.
 * @property {string} [letter] The letter it goes by (codes KeyA … KeyZ).
 * @property {string} [char] The character it goes by, wherever it is ("?").
 * @property {boolean} [ctrl] With Ctrl (Cmd on a Mac).
 * @property {boolean} [shift] With Shift.
 *
 * @typedef {{ code: string, key: string }} KeyPress What matching needs of a KeyboardEvent.
 * @typedef {{ get(code: string): string | undefined, entries(): Iterable<[string, string]> }} LayoutMap
 *   What each key types, by code (navigator.keyboard.getLayoutMap()); may be missing.
 * @typedef {Map<string, string | null>} Places Where a place key went on this layout (placesFor):
 *   its code, the code it moved to, or null for none.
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
  const letter = char ? undefined : letterOf(code);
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
 * A shortcut's keys: the user's own (`bindings`, custom shortcuts), or
 * those of its `codes`.
 * @param {{ codes: string[], ctrl?: boolean, shift?: boolean, char?: string, bindings?: Binding[] }} shortcut
 * @returns {Binding[]}
 */
export const keysOf = (shortcut) => shortcut.bindings ?? bindingsOf(shortcut);

/** Whether a binding goes by its place (neither a letter nor a character). @param {Binding} binding */
const byPlace = (binding) => !binding.letter && !binding.char;

/**
 * Where a place binding's key is on this layout: its code, the code it
 * moved to, or null when it has none here.
 * @param {Binding} binding
 * @param {Places} [places]
 */
const placeOf = (binding, places) => (places?.has(binding.code) ? places.get(binding.code) : binding.code);

/**
 * Whether a binding has no key on this layout (its place types a letter,
 * and its symbol's key is another shortcut's).
 * @param {Binding} binding
 * @param {Places} [places]
 */
export const isMissing = (binding, places) => byPlace(binding) && placeOf(binding, places) === null;

/**
 * Where the place keys go on this layout: for each place binding in
 * `table` whose key types a Latin letter here, the code of the key that
 * types its US symbol, or null when there's none, or a shortcut already
 * sits there by its place. Keys that don't move aren't in it.
 * @param {{ codes: string[], ctrl?: boolean, shift?: boolean, char?: string, bindings?: Binding[] }[]} table
 * @param {LayoutMap} [layout]
 * @returns {Places}
 */
export function placesFor(table, layout) {
  /** @type {Places} */
  const places = new Map();
  if (!layout) return places;
  const taken = new Set(
    table
      .flatMap(keysOf)
      .filter(byPlace)
      .map((binding) => binding.code),
  );
  const printed = [...layout.entries()];
  for (const code of [...taken]) {
    if (!LATIN_LETTER.test(layout.get(code) ?? "")) continue;
    const target = US[code] && printed.find(([, char]) => char === US[code])?.[0];
    places.set(code, target && !taken.has(target) ? target : null);
    if (target) taken.add(target);
  }
  return places;
}

/**
 * Whether a press is on the binding's key (modifiers aside).
 * @param {Binding} binding
 * @param {KeyPress} press
 * @param {Places} [places] Where place keys went on this layout.
 */
export function onKey(binding, { code, key }, places) {
  if (binding.char) return key === binding.char || key === SAME_CHAR[binding.char];
  if (LATIN_LETTER.test(key)) return key.toLowerCase() === binding.letter;
  if (binding.letter) return OTHER_SCRIPT.test(key) && code === binding.code;
  return code === placeOf(binding, places);
}

/**
 * Which script a press shows the keyboard is on: "latin" or "other", or
 * undefined where the key doesn't tell (a sign, a digit, Enter…).
 * @param {KeyPress} press
 * @returns {"latin" | "other" | undefined}
 */
export function scriptOf({ code, key }) {
  if (LATIN_LETTER.test(key)) return "latin";
  return letterOf(code) && OTHER_SCRIPT.test(key) ? "other" : undefined;
}

/**
 * A press on a keyboard on another script (scriptOf), as it's matched: with
 * Shift, a letter's key that types an ASCII sign there is that letter. A
 * character shortcuts go by stays it (a Thai keyboard has ? on Shift+M).
 * Without Shift the press is left alone: there it's more likely that the
 * keyboard was just switched to a Latin one (the French `,`).
 * @template {KeyPress & { shiftKey: boolean }} T
 * @param {T} press
 * @returns {T}
 */
export function asLetter(press) {
  const letter = letterOf(press.code);
  const isSign = /^[!-~]$/.test(press.key) && !LATIN_LETTER.test(press.key) && !(press.key in SAME_CHAR);
  return letter && press.shiftKey && isSign ? { ...press, key: letter } : press;
}

/**
 * The binding a press makes, for the user's own keys: a Latin letter by
 * its letter (stored as its US place, so the same key on an alphabet
 * without Latin letters); a character other shortcuts go by (`chars`: "?")
 * by it too, so it's plainly the same key as theirs; a symbol typed at a
 * letter's place by its character (a French `,`), since that place is a
 * letter elsewhere; any other key by its place. Ctrl (or Cmd) and Shift as
 * held. Null for a dead key at a letter's place (bépo's ^), which types
 * nothing to go by, on a place that's a letter elsewhere.
 * @param {{ code: string, key: string, ctrlKey: boolean, metaKey: boolean, shiftKey: boolean }} press
 * @param {string[]} [chars]
 * @returns {Binding | null}
 */
export function bindingFromPress({ code, key, ctrlKey, metaKey, shiftKey }, chars = []) {
  const held = { ctrl: ctrlKey || metaKey, shift: shiftKey };
  if (LATIN_LETTER.test(key)) return makeBinding(`Key${key.toUpperCase()}`, held);
  const char = chars.find((each) => key === each || key === SAME_CHAR[each]);
  if (char) return makeBinding(code, { ...held, char });
  if (letterOf(code) && key === "Dead") return null;
  if (letterOf(code) && [...key].length === 1 && key.trim() && !OTHER_SCRIPT.test(key))
    return makeBinding(code, { ...held, char: key });
  return makeBinding(code, held);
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
 * character the user's layout prints on that place (or where it moved), or
 * the key's name. A key missing on this layout keeps its US name.
 * @param {Binding} binding
 * @param {LayoutMap} [layout]
 * @param {Places} [places]
 */
export function keyLabel(binding, layout, places) {
  if (binding.char) return binding.char;
  if (binding.letter) return binding.letter.toUpperCase();
  if (NAMES[binding.code]) return NAMES[binding.code];
  const at = placeOf(binding, places);
  if (at === null) return nameOf(binding.code);
  const printed = layout?.get(at);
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
 * @param {{ mac?: boolean, places?: Places }} [options]
 */
export function comboText(binding, layout, { mac = false, places } = {}) {
  const parts = [...modifierLabels(binding, { mac }), keyLabel(binding, layout, places)];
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

/* ---------- The user's own keys (custom shortcuts) ---------- */

// How many keys one shortcut can have.
export const MAX_KEYS = 2;

const SHORTCUT_ID = /^[a-z][\w.-]{0,63}$/i;
const CODE = /^[A-Za-z0-9]{1,32}$/;

/** What a binding's key is, modifiers aside: its letter, character or place. @param {Binding} binding */
const keyName = (binding) =>
  binding.char ? `char:${binding.char}` : binding.letter ? `letter:${binding.letter}` : `code:${binding.code}`;

/**
 * Whether two bindings are the same key with the same modifiers.
 * @param {Binding} a
 * @param {Binding} b
 */
export const sameKey = (a, b) =>
  keyName(a) === keyName(b) &&
  Boolean(a.ctrl) === Boolean(b.ctrl) &&
  (Boolean(a.char) || Boolean(a.shift) === Boolean(b.shift));

/**
 * Whether two bindings are the same key on this layout: sameKey, or one
 * goes by a character and the other by the place that types it here
 * (Dvorak's `,` chosen by the user, and the usual Comma, moved to it).
 * @param {Binding} a
 * @param {Binding} b
 * @param {LayoutMap} [layout]
 * @param {Places} [places]
 */
export function sameKeyHere(a, b, layout, places) {
  if (sameKey(a, b)) return true;
  const [typed, placed] = a.char ? [a, b] : [b, a];
  if (!typed.char || !byPlace(placed) || placed.shift || Boolean(typed.ctrl) !== Boolean(placed.ctrl)) return false;
  const at = placeOf(placed, places);
  return at !== null && (layout?.get(at) ?? US[at]) === typed.char;
}

/** A stored binding, cleaned up, or undefined. @param {any} value @returns {Binding | undefined} */
function cleanBinding(value) {
  if (!value || typeof value !== "object" || typeof value.code !== "string" || !CODE.test(value.code)) return undefined;
  const char =
    typeof value.char === "string" && [...value.char].length === 1 && value.char.trim() ? value.char : undefined;
  return makeBinding(value.code, { ctrl: value.ctrl === true, shift: value.shift === true, char });
}

/**
 * The user's own keys as stored (Settings › Shortcuts, prefs.json), cleaned
 * up: { [shortcut id]: Binding[] }, at most MAX_KEYS each (none: the
 * shortcut has no key). A shortcut whose keys are bad is dropped, so it
 * has its usual keys; the rest stay. Undefined if it isn't an object at all.
 * Which ids exist isn't known here: an unknown one is ignored when applied.
 * @param {unknown} value
 * @returns {Record<string, Binding[]> | undefined}
 */
export function cleanCustomKeys(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  /** @type {Record<string, Binding[]>} */
  const clean = {};
  for (const [id, list] of Object.entries(value).slice(0, 500)) {
    if (!SHORTCUT_ID.test(id) || !Array.isArray(list) || list.length > MAX_KEYS) continue;
    const bindings = list.map(cleanBinding);
    if (bindings.every(Boolean)) clean[id] = /** @type {Binding[]} */ (bindings);
  }
  return clean;
}

/**
 * The table with the user's own keys: an entry they changed gets them as
 * its `bindings` (a copy of the entry; the table isn't changed). A `fixed`
 * entry (Open, Save, Undo…) keeps its keys whatever is stored.
 * @template {{ id?: string, fixed?: boolean }} T
 * @param {T[]} table
 * @param {Record<string, Binding[]>} custom
 * @returns {(T & { bindings?: Binding[] })[]}
 */
export const withCustomKeys = (table, custom) =>
  table.map((shortcut) =>
    shortcut.id && !shortcut.fixed && Object.hasOwn(custom, shortcut.id)
      ? { ...shortcut, bindings: custom[shortcut.id] }
      : shortcut,
  );

/**
 * The other shortcut that already has this key, or undefined.
 * @template {{ id?: string, codes: string[], bindings?: Binding[] }} T
 * @param {T[]} table
 * @param {Binding} binding
 * @param {string} [exceptId] The shortcut being changed.
 * @returns {T | undefined}
 */
export const findConflict = (table, binding, exceptId) =>
  table.find((shortcut) => shortcut.id !== exceptId && keysOf(shortcut).some((other) => sameKey(other, binding)));

/**
 * Whether a key is kept for the system (CONFIG.shortcuts.reserved): an
 * entry is a code and, if given, whether Ctrl is held; Shift doesn't matter.
 * A binding that goes by its letter or character is compared by that:
 * Dvorak's ' is at the US Q's place, but Ctrl+' isn't Ctrl+Q.
 * @param {Binding} binding
 * @param {{ code: string, ctrl?: boolean }[]} reserved
 */
export const isReserved = (binding, reserved) =>
  reserved.some(
    (entry) =>
      (binding.letter
        ? letterOf(entry.code) === binding.letter
        : binding.char
          ? US[entry.code] === binding.char
          : entry.code === binding.code) &&
      (entry.ctrl === undefined || entry.ctrl === Boolean(binding.ctrl)),
  );
