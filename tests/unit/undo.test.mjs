// src/core/undo.js: the history of undoable changes, with stand-in areas.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createUndo } from "../../src/core/undo.js";

// A history whose moments end when the test says (`settle()`), and an area
// holding a value, with what each change did.
function setup({ limit } = {}) {
  let pending = [];
  const history = createUndo({ limit, later: (flush) => pending.push(flush) });
  const settle = () => {
    const flushes = pending;
    pending = [];
    for (const flush of flushes) flush();
  };
  const area = (id, initial = 0) => {
    const state = { value: initial, restored: [] };
    const handle = history.addArea({
      id,
      label: `the ${id}`,
      capture: () => ({ value: state.value }),
      restore: (form) => {
        state.restored.push(form.value);
        state.value = form.value;
        handle.changed(); // what a store does on a change: ignored while restoring
      },
      describe: (before, after) => `${id} ${before.value} → ${after.value}`,
    });
    const set = (value) => {
      state.value = value;
      handle.changed();
    };
    return { state, set, handle };
  };
  return { history, settle, area };
}

describe("undo and redo", () => {
  test("undo puts the change back, redo does it again", () => {
    const { history, settle, area } = setup();
    const a = area("a");
    a.set(1);
    settle();
    a.set(2);
    settle();
    assert.equal(history.undo(), "a 1 → 2");
    assert.equal(a.state.value, 1);
    assert.equal(history.undo(), "a 0 → 1");
    assert.equal(a.state.value, 0);
    assert.equal(history.redo(), "a 0 → 1");
    assert.equal(a.state.value, 1);
  });

  test("nothing to undo or redo: null, and nothing changes", () => {
    const { history, area } = setup();
    const a = area("a");
    assert.equal(history.undo(), null);
    assert.equal(history.redo(), null);
    assert.deepEqual(a.state.restored, []);
    assert.equal(history.canUndo(), false);
    assert.equal(history.canRedo(), false);
  });

  test("a new change after undoing: nothing to redo", () => {
    const { history, settle, area } = setup();
    const a = area("a");
    a.set(1);
    settle();
    history.undo();
    a.set(5);
    settle();
    assert.equal(history.canRedo(), false);
    assert.equal(history.redo(), null);
    assert.equal(history.undo(), "a 0 → 5");
  });

  test("changes in the same moment are one step", () => {
    const { history, settle, area } = setup();
    const a = area("a");
    a.set(1);
    a.set(2);
    a.set(3);
    settle();
    assert.equal(history.undo(), "a 0 → 3");
    assert.equal(a.state.value, 0);
    assert.equal(history.undo(), null);
  });

  test("two areas changed together are one step, put back in reverse", () => {
    const { history, settle, area } = setup();
    const [a, b] = [area("a"), area("b")];
    a.set(1);
    b.set(7);
    settle();
    assert.equal(history.undo(), "a 0 → 1, b 0 → 7");
    assert.deepEqual([a.state.value, b.state.value], [0, 0]);
    assert.equal(history.redo(), "a 0 → 1, b 0 → 7");
    assert.deepEqual([a.state.value, b.state.value], [1, 7]);
  });

  test("undo records what's still waiting first", () => {
    const { history, area } = setup();
    const a = area("a");
    a.set(4); // not settled yet
    assert.equal(history.canUndo(), true);
    assert.equal(history.undo(), "a 0 → 4");
    assert.equal(a.state.value, 0);
  });

  test("putting a form back isn't recorded as a change", () => {
    const { history, settle, area } = setup();
    const a = area("a");
    a.set(1);
    settle();
    history.undo();
    settle();
    assert.equal(history.undo(), null, "the restore didn't make a step");
    assert.equal(history.redo(), "a 0 → 1");
  });

  test("an edit that changes nothing records nothing", () => {
    const { history, settle, area } = setup();
    const a = area("a");
    a.set(0);
    settle();
    assert.equal(history.undo(), null);
  });

  test("reset: where the area starts, not a change", () => {
    const { history, settle, area } = setup();
    const a = area("a");
    a.set(1);
    settle();
    a.state.value = 50; // a project's loaded
    a.handle.reset();
    a.set(51);
    settle();
    assert.equal(history.undo(), "a 50 → 51");
    assert.equal(a.state.value, 50);
  });

  test("clear: nothing to undo or redo, from what's there now", () => {
    const { history, settle, area } = setup();
    const a = area("a");
    a.set(1);
    settle();
    a.set(2);
    settle();
    history.undo();
    a.state.value = 9; // a new track
    history.clear();
    assert.equal(history.undo(), null);
    assert.equal(history.redo(), null);
    a.set(10);
    settle();
    assert.equal(history.undo(), "a 9 → 10");
  });

  test("only the newest steps are kept", () => {
    const { history, settle, area } = setup({ limit: 3 });
    const a = area("a");
    for (const value of [1, 2, 3, 4, 5]) {
      a.set(value);
      settle();
    }
    const undone = [];
    for (let said = history.undo(); said !== null; said = history.undo()) undone.push(said);
    assert.deepEqual(undone, ["a 4 → 5", "a 3 → 4", "a 2 → 3"]);
    assert.equal(a.state.value, 2);
  });

  test("an area without describe is named by its label", () => {
    const history = createUndo({ later: (flush) => flush() });
    let value = 0;
    const handle = history.addArea({
      id: "loop",
      label: "the loop",
      capture: () => value,
      restore: (v) => (value = v),
    });
    value = 3;
    handle.changed();
    assert.equal(history.undo(), "the loop");
    assert.equal(value, 0);
  });

  test("an id joins once", () => {
    const { history, area } = setup();
    area("a");
    assert.throws(() => history.addArea({ id: "a", label: "", capture: () => 0, restore() {} }), /already/);
  });
});
