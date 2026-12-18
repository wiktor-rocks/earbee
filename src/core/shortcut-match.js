// Which keyboard shortcut a key press or release is: pure (no DOM), for
// ui/shortcuts.js, which handles what this finds. The table is SHORTCUTS
// (app.js); what each property means is in ui/shortcuts.js's header.
//
// Shortcuts are plain keys, Shift + key, Ctrl + key or Ctrl + Shift + key
// (Cmd for Ctrl on a Mac); other presses with Ctrl, and any with Alt, are
// left to the system.
//
//   - Letters go by the letter printed on the key, other keys by the key's
//     place, whatever the layout prints on it (core/key-bindings.js says
//     how, for each layout).
//   - A release goes to the first shortcut on that key with a release
//     handler (`up`), whatever was held with it: pressing Shift while
//     holding a play-while-held key can't leave it playing, and Ctrl+Z
//     (Undo, nothing on release) can't swallow the release of Z.
//     (ui/shortcuts.js first gives a release to the shortcut its press
//     started; this is for the rest.)
//   - On a Mac with EarBee's menu bar (`menuBar: true`), a press of a
//     shortcut the menu bar has too (`menuBar` on it) is left alone: the
//     menu bar runs it, once (electron/app-menu.js).

import { bindingsOf, onKey, sameModifiers } from "./key-bindings.js";

/**
 * @typedef {object} Matchable What matching needs of a shortcut (ui/shortcuts.js has the rest).
 * @property {string[]} codes
 * @property {string} [char]
 * @property {boolean} [ctrl]
 * @property {boolean} [shift]
 * @property {import("./key-bindings.js").Binding[]} [bindings] Its keys, if not those of `codes`.
 * @property {boolean} [menuBar]
 * @property {Function} [up]
 */

/** @param {Matchable} shortcut */
const keysOf = (shortcut) => shortcut.bindings ?? bindingsOf(shortcut);

/**
 * The shortcut `event` is, or undefined.
 * @template {Matchable} T
 * @param {T[]} shortcuts
 * @param {{ type: string, code: string, key: string, altKey: boolean, ctrlKey: boolean, metaKey: boolean, shiftKey: boolean }} event
 * @param {{ menuBar?: boolean }} [options] Whether a Mac's menu bar takes the shortcuts it has too.
 * @returns {T | undefined}
 */
export function matchShortcut(shortcuts, event, { menuBar = false } = {}) {
  if (event.altKey) return undefined;
  if (event.type === "keyup")
    return shortcuts.find((shortcut) => shortcut.up && keysOf(shortcut).some((binding) => onKey(binding, event)));
  const held = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
  const found = shortcuts.find((shortcut) =>
    keysOf(shortcut).some((binding) => onKey(binding, event) && sameModifiers(binding, held)),
  );
  return found?.menuBar && menuBar ? undefined : found;
}
