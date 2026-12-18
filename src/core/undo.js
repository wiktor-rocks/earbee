// Undo and redo, for whatever registers itself: pure (no DOM), one history
// for the page (src/features/undo.js), which features join with
// addUndoable.
//
// Each undoable thing is an area: its saved form now (`capture`, plain
// JSON) and a way to put a saved form back (`restore`), as a project's
// sections are (features/project/sections.js). The history keeps each
// change as the forms before and after it, so an area needs no code for
// undoing each kind of edit. An area says when it changed (`changed()`);
// changes made in the same moment (one task: importing a video's chapters
// adds many regions) are one step, recorded once that task is done. An area
// that starts over (a new track's marks, a project's loaded) says
// `reset()`: what it holds then is where it starts, not a change.
//
//   const history = createUndo({ limit });
//   const marks = history.addArea({ id, label, capture, restore, describe });
//   marks.changed();            after an edit
//   marks.reset();              when it starts over
//   history.undo() / redo()     the step's description, or null if none
//   history.clear()             a new track: nothing to undo or redo

/**
 * @typedef {object} UndoArea
 * @property {string} id
 * @property {string} label What a step says when `describe` doesn't ("the marks").
 * @property {() => any} capture Its saved form now: plain JSON.
 * @property {(form: any) => void} restore Puts a saved form back.
 * @property {(before: any, after: any) => string} [describe] What a change did ("added “Mark 3”").
 */

/** @typedef {{ area: UndoArea, before: any, after: any }} Part */
/** @typedef {Part[]} Step One undoable change: each area it changed, before and after. */

/**
 * @param {object} [options]
 * @param {number} [options.limit] The most steps kept; older ones go.
 * @param {(flush: () => void) => void} [options.later] When a moment's changes
 *   are recorded (the tests pass their own).
 */
export function createUndo({ limit = 200, later = queueMicrotask } = {}) {
  /** @type {Map<string, { area: UndoArea, form: any, json: string }>} each area, with its form as last recorded */
  const areas = new Map();
  /** @type {Step[]} */
  let done = [];
  /** @type {Step[]} */
  let undone = [];
  /** @type {Set<string>} areas changed since the last recording */
  const changed = new Set();
  let scheduled = false;
  let restoring = false;

  function takeForm(id) {
    const entry = areas.get(id);
    entry.form = entry.area.capture();
    entry.json = JSON.stringify(entry.form);
  }

  // Records what changed: one step for all the areas that did.
  function flush() {
    scheduled = false;
    /** @type {Step} */
    const step = [];
    for (const id of changed) {
      const entry = areas.get(id);
      const form = entry.area.capture();
      const json = JSON.stringify(form);
      if (json === entry.json) continue; // an edit that changed nothing
      step.push({ area: entry.area, before: entry.form, after: form });
      entry.form = form;
      entry.json = json;
    }
    changed.clear();
    if (!step.length) return;
    done.push(step);
    if (done.length > limit) done = done.slice(-limit);
    undone = [];
  }

  const describe = (/** @type {Step} */ step) =>
    step.map(({ area, before, after }) => area.describe?.(before, after) ?? area.label).join(", ");

  // Puts each part's `which` form back (in reverse for undo), as the form
  // last recorded. What restoring changes isn't a change.
  function apply(/** @type {Step} */ step, /** @type {"before" | "after"} */ which) {
    restoring = true;
    try {
      for (const part of which === "before" ? [...step].reverse() : step) {
        part.area.restore(part[which]);
        takeForm(part.area.id);
      }
    } finally {
      restoring = false;
    }
  }

  return {
    /**
     * Joins the history. Call `changed()` after each edit, `reset()` when it starts over.
     * @param {UndoArea} area
     */
    addArea(area) {
      if (areas.has(area.id)) throw new Error(`There's an undo area "${area.id}" already.`);
      areas.set(area.id, { area, form: null, json: "" });
      takeForm(area.id);
      return {
        changed() {
          if (restoring) return;
          changed.add(area.id);
          if (!scheduled) {
            scheduled = true;
            later(flush);
          }
        },
        reset() {
          if (restoring) return;
          changed.delete(area.id);
          takeForm(area.id);
        },
      };
    },

    /** Undoes the newest step: what it did, or null if there's nothing to undo. */
    undo() {
      if (scheduled) flush();
      const step = done.pop();
      if (!step) return null;
      apply(step, "before");
      undone.push(step);
      return describe(step);
    },

    /** Does the newest undone step again: what it did, or null if there's nothing to redo. */
    redo() {
      if (scheduled) flush();
      const step = undone.pop();
      if (!step) return null;
      apply(step, "after");
      done.push(step);
      return describe(step);
    },

    /** Nothing to undo or redo, and each area starts from what it holds now (a new track). */
    clear() {
      done = [];
      undone = [];
      changed.clear();
      for (const id of areas.keys()) takeForm(id);
    },

    canUndo: () => done.length > 0 || (scheduled && changed.size > 0),
    canRedo: () => undone.length > 0,
  };
}
