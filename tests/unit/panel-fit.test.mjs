// The panel as a bar: how many sections fold into pills (src/features/panel-fit.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { foldCount } from "../../src/features/panel-fit.js";

// Pills 100 px each, any number of them (the real ones stack in columns).
const pills = (count) => count * 100;

test("everything fits: nothing folds", () => {
  assert.equal(foldCount([200, 300, 150], 650, pills), 0);
  assert.equal(foldCount([200, 300, 150], 1000, pills), 0);
});

test("too wide: the fewest from the end fold, counting the pills' width", () => {
  // 650 in 600: folding the last (150) leaves 500 + a pill = 600.
  assert.equal(foldCount([200, 300, 150], 600, pills), 1);
  // 599: one pill isn't enough (500 + 100), two (200 + 200) are.
  assert.equal(foldCount([200, 300, 150], 599, pills), 2);
});

test("nothing fits, not even the pills: all of them fold", () => {
  assert.equal(foldCount([200, 300, 150], 250, pills), 3);
  assert.equal(foldCount([200, 300, 150], 10, pills), 3);
  assert.equal(foldCount([], 10, pills), 0);
});

test("a hidden section (width 0) takes no pill", () => {
  // The hidden last one is folded with the one before it, for one pill.
  assert.equal(foldCount([200, 300, 0], 400, pills), 2);
  // One in the middle stays in the row when folding past it gains nothing…
  assert.equal(foldCount([200, 0, 300, 150], 450, pills), 2);
  // …and when all fold, it adds no pill: two pills (200) fit in 250.
  assert.equal(foldCount([200, 0, 300, 150], 250, pills), 4);
  // Hidden at the end and everything else fits: nothing folds.
  assert.equal(foldCount([200, 300, 0], 500, pills), 0);
});

test("unfolding needs slack to spare; folding more doesn't", () => {
  // Fits exactly with one folded fewer, but not with 8 px to spare.
  assert.equal(foldCount([200, 300, 150], 650, pills, { current: 1, slack: 8 }), 1);
  assert.equal(foldCount([200, 300, 150], 658, pills, { current: 1, slack: 8 }), 0);
  // Narrower: folds more at once, slack or not.
  assert.equal(foldCount([200, 300, 150], 599, pills, { current: 1, slack: 8 }), 2);
  // With slack, it unfolds as far as the room allows, never more than it had folded.
  assert.equal(foldCount([200, 300, 150], 1000, pills, { current: 3, slack: 8 }), 0);
});
