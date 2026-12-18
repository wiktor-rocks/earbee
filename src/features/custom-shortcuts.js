// Custom shortcuts: the user's own keys for the shortcuts (GitHub #6), set
// in Settings › Shortcuts (ui/shortcut-editor.js) and kept with the other
// settings (the "shortcuts" section, src/prefs/index.js). Up to two keys a
// shortcut; the standard ones (`fixed` in SHORTCUTS: Open, Save, Undo,
// Esc…) can't be changed.
//
// This is the only place that applies them: it hands ui/key-layout.js the
// table with the user's keys (core/key-bindings.js's withCustomKeys), and
// again whenever they change, in this window or another. Matching, the
// shortcuts dialog, the tooltips and the Settings tab all read that table.
// Without this file, app.js would hand it SHORTCUTS as they are.
//
//   bindCustomShortcuts(table)   applies the stored keys to `table`
//                                (app.js's SHORTCUTS), now and on change

import { withCustomKeys } from "../core/key-bindings.js";
import { useShortcutKeys } from "../ui/key-layout.js";
import { getPrefs, onPrefsChange } from "../ui/prefs.js";

/** @param {import("../ui/shortcuts.js").Shortcut[]} table */
export function bindCustomShortcuts(table) {
  const apply = () => useShortcutKeys(withCustomKeys(table, getPrefs("shortcuts")?.keys ?? {}));
  apply();
  onPrefsChange("shortcuts", apply);
}
