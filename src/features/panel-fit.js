// The panel as a bar (panel-fold.js): how many sections, counted from the
// end of the row, fold into pills so the rest fit. Pure, for the unit
// tests (tests/unit/panel-fit.test.mjs).

/**
 * How many sections fold, from the row's end. The fewest that let the
 * others and the pills fit in `room`; all of them when even that doesn't
 * fit (the row then scrolls sideways). Hidden sections (width 0) count
 * among the folded ones but take no pill. Unfolding (fewer than `current`)
 * needs `slack` px to spare, so a section whose width changes by a few px
 * (a value being turned) doesn't fold and unfold over and over.
 * @param {number[]} widths each section's width, in the row's order (0 for a hidden one)
 * @param {number} room the row's width
 * @param {(pills: number) => number} pillsWidth how wide `pills` pills are (0 for none)
 * @param {{ current?: number, slack?: number }} [options] how many are folded now
 * @returns {number}
 */
export function foldCount(widths, room, pillsWidth, { current = 0, slack = 0 } = {}) {
  /** @param {number} space */
  const fewest = (space) => {
    let kept = widths.reduce((sum, width) => sum + width, 0);
    for (let folded = 0; folded < widths.length; folded++) {
      const pills = widths.slice(widths.length - folded).filter((width) => width > 0).length;
      if (kept + pillsWidth(pills) <= space) return folded;
      kept -= widths[widths.length - 1 - folded];
    }
    return widths.length;
  };
  const count = fewest(room);
  return count < current ? Math.min(current, fewest(room - slack)) : count;
}
