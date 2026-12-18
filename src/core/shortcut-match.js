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
//     how, for each layout; `places`, where a place key moved on it).
//   - A shortcut that goes by its character (?) comes first: on Dvorak,
//     Shift and the US `[` place types ?, which opens the shortcuts there,
//     not Previous phrase.
//   - A release goes to the first shortcut on that key with a release
//     handler (`up`), whatever was held with it: pressing Shift while
//     holding a play-while-held key can't leave it playing, and Ctrl+Z
//     (Undo, nothing on release) can't swallow the release of Z.
//     (ui/shortcuts.js first gives a release to the shortcut its press
//     started; this is for the rest.)
//   - On a Mac with EarBee's menu bar (`menuBar: true`), a press of a
//     shortcut the menu bar has too (`menuBar` on it) is left alone: the
//     menu bar runs it, once (electron/app-menu.js).

import { keysOf, onKey, sameModifiers } from "./key-bindings.js";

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

/**
 * The shortcut `event` is, or undefined.
 * @template {Matchable} T
 * @param {T[]} shortcuts
 * @param {{ type: string, code: string, key: string, altKey: boolean, ctrlKey: boolean, metaKey: boolean, shiftKey: boolean }} event
 * @param {{ menuBar?: boolean, places?: import("./key-bindings.js").Places }} [options]
 *   menuBar: whether a Mac's menu bar takes the shortcuts it has too; places: where place keys
 *   went on the user's layout (placesFor).
 * @returns {T | undefined}
 */
export function matchShortcut(shortcuts, event, { menuBar = false, places } = {}) {
  if (event.altKey) return undefined;
  if (event.type === "keyup")
    return shortcuts.find(
      (shortcut) => shortcut.up && keysOf(shortcut).some((binding) => onKey(binding, event, places)),
    );
  const held = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
  /** @param {Matchable} shortcut @param {boolean} byChar Only its keys that go by their character. */
  const hit = (shortcut, byChar) =>
    keysOf(shortcut).some(
      (binding) => (!byChar || binding.char) && onKey(binding, event, places) && sameModifiers(binding, held),
    );
  const found = shortcuts.find((shortcut) => hit(shortcut, true)) ?? shortcuts.find((shortcut) => hit(shortcut, false));
  return found?.menuBar && menuBar ? undefined : found;
}
