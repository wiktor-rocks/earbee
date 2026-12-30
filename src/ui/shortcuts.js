/* =====================================================================
 * KEYBOARD SHORTCUTS
 * How keys reach shortcuts. The table itself (SHORTCUTS) is in app.js,
 * which knows the actions; the shortcuts dialog (the ? button or key)
 * lists it, by group.
 *
 *   id      a name that stays (key labels and the user's own keys find it
 *           by this): "loop.toggle", "marks.point"
 *   fixed   true if the user can't change its keys (Settings › Shortcuts):
 *           the standard ones, the same in every app (optional)
 *   group   the heading it's listed under ("Playback", "Marks", …)
 *   codes   KeyboardEvent.code values, as a US keyboard has them. A letter
 *           (KeyA … KeyZ) goes by the letter printed on the key, any other
 *           key by its place (core/key-bindings.js says how, per layout).
 *           Its usual keys: the user's own replace them (Settings › Shortcuts,
 *           features/custom-shortcuts.js)
 *   char    the character it goes by instead, wherever the layout has it:
 *           "?" (optional)
 *   ctrl    true if the shortcut is Ctrl (Cmd on a Mac) + the key (optional);
 *           these also work in text fields, unless inTextFields is false
 *   inTextFields  false if, in a text field, the key is left to the field
 *           (Ctrl+Z: the text's own undo) (optional)
 *   menuBar true if a Mac's menu bar has it too (File › Open, Edit › Undo):
 *           there the key is left to the menu bar, which runs it once
 *           (electron/app-menu.js) (optional)
 *   shift   true if the shortcut is Shift + the key (optional)
 *   description  what it does, for the shortcuts dialog; a key it names is
 *           written "{key:<id>}" (ui/key-layout.js)
 *   down    called on key press, with the KeyboardEvent
 *   up      called on key release (optional), with the KeyboardEvent
 *   repeat  whether holding the key keeps firing `down`
 *   anytime true if it works before a track is loaded (optional)
 * Shortcuts only fire when a track is loaded (unless `anytime`) and
 * nothing (a load, a dialog) blocks them. Their keys are named, in the
 * dialog and everywhere else, in the user's own layout (ui/key-layout.js).
 * In a text field, only Ctrl (⌘) shortcuts work, and the keys that move or
 * delete in the text stay the field's (CONFIG.shortcuts.textKeys).
 * A key held for a shortcut with `up` is let go, as its release would,
 * when ⌘ goes up (a Mac drops releases meanwhile) or the window loses
 * focus (see bindShortcuts).
 * ===================================================================== */

import { CONFIG } from "../config.js";
import { hasAudio } from "../context.js";
import { keyLabel, modifierLabels } from "../core/key-bindings.js";
import { matchShortcut } from "../core/shortcut-match.js";
import { dom, element, guarded } from "./dom.js";
import {
  bindingText,
  currentLayout,
  currentPlaces,
  fillKeys,
  isMac,
  keysOf,
  missingHere,
  onKeysChange,
  readPress,
  shortcutTable,
} from "./key-layout.js";

/**
 * @typedef {object} Shortcut
 * @property {string} [id]
 * @property {boolean} [fixed]
 * @property {string} group
 * @property {string[]} codes
 * @property {string} [char]
 * @property {import("../core/key-bindings.js").Binding[]} [bindings]
 * @property {boolean} [ctrl]
 * @property {boolean} [shift]
 * @property {boolean} [anytime]
 * @property {boolean} [inTextFields]
 * @property {boolean} [menuBar]
 * @property {string} description
 * @property {(event: KeyboardEvent) => void} down
 * @property {(event: KeyboardEvent) => void} [up]
 * @property {boolean} [repeat]
 */

// A Mac with EarBee's menu bar (electron/app-menu.js): the keys it has too
// are left to it (a shortcut's menuBar), so each runs once.
const menuBar = isMac && Boolean(/** @type {any} */ (window).earbee?.onMenuCommand);

export const isTextField = (target) =>
  target.isContentEditable ||
  target.tagName === "TEXTAREA" ||
  (target.tagName === "INPUT" && !["range", "button", "checkbox", "file"].includes(target.type));

// A slider reached with Tab keeps its arrow keys, for keyboard-only use.
// A slider that was clicked doesn't: after dragging the speed, ← / → still
// step the cursor. (:focus-visible can't tell these apart: Chromium turns
// it on for the focused element as soon as any key is pressed.) Each
// window bound keeps its own clickedElement (see bindShortcuts).
const isKeyboardFocusedSlider = (target, clickedElement) =>
  target.tagName === "INPUT" && target.type === "range" && target !== clickedElement;

// Enter on a button, link or menu item reached with Tab activates it, as
// everywhere (one clicked gives its focus back, see FOCUS below), so Enter
// is only a shortcut while nothing like that is focused.
const ACTIVATED_BY_ENTER = "button, a[href], select, summary, [role=button], [role^=menuitem], [role=option]";
const isEnterForControl = (event) =>
  (event.code === "Enter" || event.code === "NumpadEnter") &&
  // (Not `instanceof Element`: the video window's elements are its own window's.)
  typeof event.target?.closest === "function" &&
  event.target.closest(ACTIVATED_BY_ENTER) !== null;

/**
 * @param {() => boolean} isBlocked
 * @param {KeyboardEvent} event
 * @param {Element | null} clickedElement
 * @param {Map<string, Shortcut>} held The shortcuts with a release handler whose key is down, by code.
 */
function handleShortcutKey(isBlocked, event, clickedElement, held) {
  // A release goes to the shortcut its press started: a letter's place
  // isn't the table's on every layout (Z is in Y's place on a German
  // keyboard), and Shift pressed in between changes what the key types.
  const started = event.type === "keyup" ? held.get(event.code) : undefined;
  if (event.type === "keyup") held.delete(event.code);
  // It ends whatever has changed since the press: Ctrl let go first in a
  // text field, or a dialog open now. Nothing else would let the key go.
  if (started) {
    event.preventDefault();
    guarded(started.up)(event);
    return;
  }
  if (isBlocked()) return;
  if (event.code.startsWith("Arrow") && isKeyboardFocusedSlider(event.target, clickedElement)) return;
  if (isEnterForControl(event)) return;

  const table = /** @type {Shortcut[]} */ (shortcutTable());
  const shortcut = matchShortcut(table, readPress(event), { menuBar, places: currentPlaces() });
  // In a text field only Ctrl shortcuts work: by the press, since the
  // user's own keys may differ from the table's (Settings › Shortcuts).
  // The keys that move or delete in the text stay the field's, Ctrl+← too
  // (CONFIG.shortcuts.textKeys).
  const withCtrl = event.ctrlKey || event.metaKey;
  const fieldKeeps = CONFIG.shortcuts.textKeys.includes(event.key);
  if (!shortcut || (isTextField(event.target) && (fieldKeeps || !(withCtrl && shortcut.inTextFields !== false))))
    return;

  // Also stops e.g. Space from clicking a focused button.
  event.preventDefault();

  const handler = event.type === "keydown" ? shortcut.down : shortcut.up;
  if (!handler || !(hasAudio() || shortcut.anytime)) return;
  if (event.type === "keydown" && event.repeat && !shortcut.repeat) return;

  if (event.type === "keydown" && shortcut.up) held.set(event.code, shortcut);
  guarded(handler)(event);
}

/**
 * A shortcut's keys for the shortcuts dialog: "Ctrl + Shift + S" as keycaps
 * (modifiers once, when all its keys share them), or a Mac's "⇧⌘S". Keys
 * this layout doesn't have are left out; with none left, "—".
 * @param {Shortcut} shortcut
 */
function keycaps(shortcut) {
  const bindings = keysOf(shortcut).filter((binding) => !missingHere(binding));
  const keys = element("span", { className: "shortcut-keys" });
  if (!bindings.length) {
    keys.append("—");
    return keys;
  }
  const modifiers = (binding) => modifierLabels(binding).join("+");
  const shared = !isMac && bindings.every((binding) => modifiers(binding) === modifiers(bindings[0]));
  if (shared && bindings.length)
    for (const name of modifierLabels(bindings[0])) keys.append(element("kbd", {}, name), "+");
  const labels = bindings.map((binding) =>
    shared ? keyLabel(binding, currentLayout(), currentPlaces()) : bindingText(binding),
  );
  // Each label once: both backslash keys may print the same.
  [...new Set(labels)].forEach((label, i) => {
    if (i > 0) keys.append("/");
    keys.append(element("kbd", {}, label));
  });
  return keys;
}

// The list in the shortcuts dialog: one section per group, in the order
// the groups first appear in the table (ui/key-layout.js's, with the
// user's own keys). Drawn again whenever the keys or their labels change.
export function renderShortcutLegend() {
  const draw = () => {
    const lists = new Map();
    dom.shortcutList.replaceChildren();
    for (const shortcut of /** @type {Shortcut[]} */ (shortcutTable())) {
      if (!lists.has(shortcut.group)) {
        const list = element("ul", { className: "shortcut-list" });
        lists.set(shortcut.group, list);
        dom.shortcutList.append(
          element("section", { className: "shortcut-group" }, element("h3", {}, shortcut.group), list),
        );
      }
      lists.get(shortcut.group).append(element("li", {}, keycaps(shortcut), fillKeys(shortcut.description)));
    }
  };
  draw();
  onKeysChange(draw);
}

/**
 * Starts listening for the shortcuts (ui/key-layout.js's table, with the
 * user's own keys); while isBlocked() is true, keys are left alone.
 * @param {() => boolean} isBlocked
 * @param {Window} [target] The window whose keys these are (another same-origin window can share them).
 */
export function bindShortcuts(isBlocked, target = window) {
  let clickedElement = null; // last element pressed with the pointer here; Tab clears it
  const held = new Map(); // this window's keys held down for a shortcut with a release handler
  const handle = (event) => handleShortcutKey(isBlocked, event, clickedElement, held);
  // A held key whose release won't come: a Mac reports none for a key let
  // go while ⌘ is down, and no system does once the window has lost focus.
  // Each is let go then, as its own release would.
  const releaseHeld = () => {
    for (const [code, shortcut] of [...held]) {
      held.delete(code);
      guarded(shortcut.up)(new KeyboardEvent("keyup", { code }));
    }
  };
  target.addEventListener("keyup", (event) => event.key === "Meta" && releaseHeld(), { capture: true });
  target.addEventListener("blur", releaseHeld);
  target.addEventListener("pointerdown", (event) => (clickedElement = event.target), { capture: true });
  target.addEventListener("keydown", (event) => event.key === "Tab" && (clickedElement = null), { capture: true });
  target.addEventListener("keydown", handle);
  target.addEventListener("keyup", handle);
}

/* =====================================================================
 * FOCUS
 * Keys shouldn't light up buttons. A button, slider or chip clicked with
 * the pointer gives its focus back at once, so later keys (Space, the
 * arrows) go to the shortcuts and no focus ring appears on it; so does
 * the button a dialog or menu hands focus back to when it closes. Text
 * fields keep their focus (typing goes there), and so do controls inside
 * an open dialog or menu.
 *
 * Someone moving around with Tab keeps everything as it is: after a Tab,
 * focus is left alone until the next pointer press.
 * ===================================================================== */

/** @param {Document} doc @param {boolean} tabbing */
function releaseFocus(doc, tabbing) {
  const focused = /** @type {HTMLElement | null} */ (doc.activeElement);
  if (tabbing || !focused || focused === doc.body || isTextField(focused)) return;
  if (focused.closest("dialog[open], :popover-open")) return;
  focused.blur();
}

/** @param {Window} [target] The window to look after (another same-origin window can be handed in). */
export function bindFocus(target = window) {
  const doc = target.document;
  let tabbing = false; // a Tab in this window since its last pointer press
  // After the click (and whatever it opened or focused) has happened.
  const releaseSoon = () => setTimeout(() => releaseFocus(doc, tabbing));
  target.addEventListener("pointerdown", () => (tabbing = false), { capture: true });
  target.addEventListener("keydown", (event) => event.key === "Tab" && (tabbing = true), { capture: true });
  target.addEventListener("pointerup", releaseSoon, { capture: true });
  // Dialogs and menus give focus back to their button as they close.
  for (const dialog of doc.querySelectorAll("dialog")) dialog.addEventListener("close", releaseSoon);
  for (const popover of doc.querySelectorAll("[popover]"))
    popover.addEventListener("toggle", (/** @type {any} */ event) => event.newState === "closed" && releaseSoon());
}
