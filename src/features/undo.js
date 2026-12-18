// Undo and redo (Ctrl+Z; Ctrl+Shift+Z or Ctrl+Y; a Mac's Edit menu): one
// history for the page (src/core/undo.js), which each feature joins for
// what it can take back, with addUndoable (features/marks.js does, for the
// marks). Each undo or redo says what it did. A new track starts with
// nothing to undo (features/open-file.js, clearUndo).
import { CONFIG } from "../config.js";
import { createUndo } from "../core/undo.js";
import { notify } from "../ui/toast.js";

const history = createUndo({ limit: CONFIG.undo.limit });

/**
 * Makes something undoable: its saved form (`capture`) and a way to put one
 * back (`restore`); `describe(before, after)` says what a change did, else
 * `label` is said. Call the answer's `changed()` after each edit, and
 * `reset()` when it starts over (a new track's, a project's loaded).
 * @param {import("../core/undo.js").UndoArea} area
 */
export const addUndoable = (area) => history.addArea(area);

export function undo() {
  const did = history.undo();
  notify(did === null ? "Nothing to undo" : `Undone: ${did}`);
}

export function redo() {
  const did = history.redo();
  notify(did === null ? "Nothing to redo" : `Redone: ${did}`);
}

/** A new track: nothing to undo or redo. */
export const clearUndo = () => history.clear();
