// Which keyboard shortcut a key press or release is: pure (no DOM), for
// ui/shortcuts.js, which handles what this finds. The table is SHORTCUTS
// (app.js); what each property means is in ui/shortcuts.js's header.
//
// Shortcuts are plain keys, Shift + key, Ctrl + key or Ctrl + Shift + key
// (Cmd for Ctrl on a Mac); other presses with Ctrl, and any with Alt, are
// left to the system.
//
//   - Most go by the key's place (`codes`, KeyboardEvent.code), whatever
//     the layout prints on it. A shortcut with a `letter` (Ctrl+Z: Undo) goes
//     by the letter the key types instead, as everywhere else does it, when
//     it types a Latin letter; on another alphabet (Cyrillic, Greek), by
//     place.
//   - A release goes to the first shortcut on that key with a release
//     handler (`up`), whatever was held with it: pressing Shift while
//     holding a play-while-held key can't leave it playing, and Ctrl+Z
//     (Undo, nothing on release) can't swallow the release of Z.
//   - On a Mac with EarBee's menu bar (`menuBar: true`), a press of a
//     shortcut the menu bar has too (`menuBar` on it) is left alone: the
//     menu bar runs it, once (electron/app-menu.js).

const LATIN = /^[a-z]$/i;

/**
 * @typedef {object} Matchable What matching needs of a shortcut (ui/shortcuts.js has the rest).
 * @property {string[]} codes
 * @property {string} [letter]
 * @property {boolean} [ctrl]
 * @property {boolean} [shift]
 * @property {boolean} [menuBar]
 * @property {Function} [up]
 */

/**
 * @param {Matchable} shortcut
 * @param {{ code: string, key: string }} event
 */
const onKey = (shortcut, { code, key }) =>
  shortcut.letter && LATIN.test(key) ? key.toLowerCase() === shortcut.letter : shortcut.codes.includes(code);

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
  if (event.type === "keyup") return shortcuts.find((shortcut) => shortcut.up && shortcut.codes.includes(event.code));
  const ctrl = event.ctrlKey || event.metaKey;
  const found = shortcuts.find(
    (shortcut) =>
      onKey(shortcut, event) && Boolean(shortcut.ctrl) === ctrl && Boolean(shortcut.shift) === event.shiftKey,
  );
  return found?.menuBar && menuBar ? undefined : found;
}
