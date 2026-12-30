/* =====================================================================
 * KEY LABELS
 * Every place that names a shortcut's key (the shortcuts dialog, the
 * tooltips, hints such as the loop's "[ and ]", messages) names it as the
 * user's own keyboard prints it: the Finnish loop keys are Å and ¨, not
 * the US [ and ] (GitHub #6). A Mac writes ⌘ and ⇧, as its menus do.
 *
 * What a key is called comes from core/key-bindings.js; what the layout
 * prints on each key, from Chromium's navigator.keyboard.getLayoutMap().
 * The map is read again when a window gets focus, and when a key types
 * something the map didn't expect (the layout was switched meanwhile);
 * every label follows. With it, where each place key is on this layout
 * (core/key-bindings.js's placesFor: Dvorak's `,` isn't at the US place):
 * matching and labels both use it.
 *
 *   useShortcutKeys(table)   the shortcuts and their current keys (app.js's
 *                            SHORTCUTS, with the user's own keys applied by
 *                            features/custom-shortcuts.js); again whenever
 *                            those keys change
 *   shortcutTable()          that table: what key presses are matched
 *                            against (ui/shortcuts.js) and what the
 *                            shortcuts dialog and Settings › Shortcuts list
 *   watchKeys(win)           fills the labels in a window's page and
 *                            keeps them current (the main window, the
 *                            video window)
 *   keyTitle(el, template)   a title naming keys: "Stop ({key:play.stop})"
 *   keyText(el, template)    the same for an element's text
 *   fillKeys(template)       the text itself, for a one-off message
 *   shortcutText(id)         a shortcut's main key: "Shift+B", "⇧B"
 *   keysOf(shortcut)         its bindings, for the shortcuts dialog
 *   currentPlaces()          where place keys went on this layout
 *   readPress(event)         a key press as it's matched and recorded: on a
 *                            keyboard on another script (Arabic), Shift+L
 *                            is Shift+L though it types / there
 *   missingHere(binding)     whether a key has no place on this layout
 *   onKeysChange(listener)   called when any label may have changed
 *   watchedDocuments()       how many pages are kept filled (for the tests)
 *
 * In index.html a label is written as a template in data-key-title or
 * data-key-text, filled in by watchKeys. In a template, "({key:<id>})"
 * becomes " (B)", or nothing when the shortcut has no key; "{key:<id>}"
 * becomes "B", or "no key". <id> is the shortcut's `id` in SHORTCUTS.
 * ===================================================================== */

import {
  asLetter,
  comboText,
  fillKeyTemplate,
  isMissing,
  keysOf,
  letterOf,
  placesFor,
  scriptOf,
} from "../core/key-bindings.js";

/** @typedef {import("../core/key-bindings.js").Binding} Binding */

/** Whether this is a Mac: its labels use ⌘ and ⇧. */
export const isMac = /Macintosh/.test(navigator.userAgent);

/**
 * @typedef {{ id?: string, group?: string, description?: string, fixed?: boolean, codes: string[],
 *   ctrl?: boolean, shift?: boolean, char?: string, bindings?: Binding[] }} KeyedShortcut
 */
/** @type {any[]} */
let table = [];
/** @type {Map<string, KeyedShortcut>} */
let shortcutsById = new Map();
/** @type {import("../core/key-bindings.js").LayoutMap | undefined} */
let layout;
let layoutKey = ""; // the map as text, to tell whether a new read changed anything
/** @type {import("../core/key-bindings.js").Places} */
let places = new Map(); // where place keys went on this layout, for this table
const listeners = new Set();
/** @type {Set<Document>} */
const documents = new Set();

export { keysOf };

/** One binding as text, in the user's layout and the platform's way. @param {Binding} binding */
export const bindingText = (binding) => comboText(binding, layout, { mac: isMac, places });

/** The layout map, for labels drawn elsewhere (the shortcuts dialog). */
export const currentLayout = () => layout;

/** Where place keys went on this layout (matching and labels). */
export const currentPlaces = () => places;

// The script the last letter typed was on. The layout map alone doesn't
// say: it may be of the user's Latin layout while another one is in use.
/** @type {"latin" | "other" | undefined} */
let script;

// Before any letter: another script, if the map has no Latin letter.
const mapScript = () => {
  const letters = [...(layout?.entries() ?? [])].filter(([code]) => letterOf(code));
  return letters.length > 0 && letters.every(([code, key]) => scriptOf({ code, key }) !== "latin") ? "other" : "latin";
};

/**
 * A key press or release as it's matched (core/shortcut-match.js) and
 * recorded (bindingFromPress).
 * @param {KeyboardEvent} event
 */
export function readPress({ type, code, key, altKey, ctrlKey, metaKey, shiftKey }) {
  const press = { type, code, key, altKey, ctrlKey, metaKey, shiftKey };
  return (script ?? mapScript()) === "other" ? asLetter(press) : press;
}

/** Whether a key has no place on this layout. @param {Binding} binding */
export const missingHere = (binding) => isMissing(binding, places);

/**
 * A shortcut's main key as text ("Shift+B", a Mac's "⇧B"), or "" when it
 * has none here. Tooltips name only that one; the shortcuts dialog lists them all.
 * @param {string} id
 */
export function shortcutText(id) {
  const binding = keysOf(shortcutsById.get(id) ?? { codes: [] }).find((key) => !missingHere(key));
  return binding ? bindingText(binding) : "";
}

/** A template with its keys filled in (the header says how). @param {string} template */
export const fillKeys = (template) => fillKeyTemplate(template, shortcutText);

/** @param {HTMLElement} element */
function fillElement(element) {
  if (element.dataset.keyTitle !== undefined) element.title = fillKeys(element.dataset.keyTitle);
  if (element.dataset.keyText !== undefined) element.textContent = fillKeys(element.dataset.keyText);
}

/** Gives `element` a title naming keys, kept current. @param {HTMLElement} element @param {string} template */
export function keyTitle(element, template) {
  element.dataset.keyTitle = template;
  fillElement(element);
}

/** Gives `element` a text naming keys, kept current. @param {HTMLElement} element @param {string} template */
export function keyText(element, template) {
  element.dataset.keyText = template;
  fillElement(element);
}

/** Calls `listener` whenever labels may have changed (layout, keys). @param {() => void} listener */
export function onKeysChange(listener) {
  listeners.add(listener);
}

function refresh() {
  places = placesFor(table, layout);
  for (const doc of documents) {
    // A closed window's document has no window at all (watchKeys drops it
    // first, on pagehide).
    if (!doc.defaultView || doc.defaultView.closed) {
      documents.delete(doc);
      continue;
    }
    for (const element of doc.querySelectorAll("[data-key-title], [data-key-text]"))
      fillElement(/** @type {HTMLElement} */ (element));
  }
  for (const listener of listeners) listener();
}

/**
 * The shortcuts whose keys are named; again whenever their keys change.
 * @param {KeyedShortcut[]} shortcuts
 */
export function useShortcutKeys(shortcuts) {
  table = shortcuts;
  shortcutsById = new Map(shortcuts.filter((shortcut) => shortcut.id).map((shortcut) => [shortcut.id, shortcut]));
  refresh();
}

/**
 * The shortcuts with their current keys (the table useShortcutKeys was last given).
 * @template T
 * @returns {T[]}
 */
export const shortcutTable = () => table;

/* ---------- Reading the layout ---------- */

let reading = null; // the read in progress
let lastRead = 0;
const REREAD_GAP_MS = 1000; // a mismatching key rereads at most this often

/** Reads the layout map again; labels follow if it changed. */
function readLayout() {
  const keyboard = /** @type {any} */ (navigator).keyboard;
  if (reading || !keyboard?.getLayoutMap) return;
  lastRead = Date.now();
  reading = keyboard
    .getLayoutMap()
    .then((map) => {
      const text = JSON.stringify([...map.entries()].sort());
      if (text === layoutKey) return;
      layout = map;
      layoutKey = text;
      script = undefined;
      refresh();
    })
    .catch((error) => console.warn("Couldn't read the keyboard layout:", error))
    .finally(() => (reading = null));
}

// A plain key that types something else than the map says: the user
// switched layouts since it was read.
/** @param {KeyboardEvent} event */
function checkKey(event) {
  // With Ctrl or Cmd a key may type a Latin letter on any layout (a Mac).
  if (!event.ctrlKey && !event.metaKey && !event.altKey) script = scriptOf(event) ?? script;
  const modified = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
  if (!layout || modified || event.getModifierState("AltGraph") || event.key.length !== 1) return;
  const expected = layout.get(event.code);
  if (expected && expected !== event.key.toLowerCase() && Date.now() - lastRead > REREAD_GAP_MS) readLayout();
}

/**
 * Fills the key labels in `win`'s page and keeps them current.
 * @param {Window} [win]
 */
export function watchKeys(win = window) {
  documents.add(win.document);
  // Closed (the video window brought back): its page, with its canvas, is let go.
  win.addEventListener("pagehide", () => documents.delete(win.document));
  win.addEventListener("focus", readLayout);
  win.addEventListener("keydown", checkKey, { capture: true });
  for (const element of win.document.querySelectorAll("[data-key-title], [data-key-text]"))
    fillElement(/** @type {HTMLElement} */ (element));
  readLayout();
}

/** How many pages watchKeys keeps filled (for the tests: a closed window's isn't one). */
export const watchedDocuments = () => documents.size;
