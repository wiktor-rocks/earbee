/* =====================================================================
 * THE PANEL'S SIDE
 * Settings › Layout › The panel: on the right of the stage and the
 * transport, on the left, or a bar at the top (between the top bar and
 * the stage) or at the bottom (between the stage and the transport).
 * Marked on <html> as data-panel-side, and as data-panel-axis: "column"
 * for a panel beside the stage, "row" for a bar. The CSS reads both
 * (style.css, the workspace's grid in section 5, and "The panel as a
 * bar"); the sections' order is laid out again when the axis changes
 * (features/panel-order.js).
 *
 * A bar that's wider than the window scrolls sideways, as the side panel
 * scrolls down, and so does the marks' lane: the wheel turns them
 * sideways, unless it's turning a knob. Tab brings the control it lands on
 * all into view.
 * ===================================================================== */

import { $ } from "../ui/dom.js";
import { getPrefs, onPrefsChange } from "../ui/prefs.js";

/** Whether the panel is a bar (at the top or the bottom). @param {string} side */
const isBar = (side) => side === "top" || side === "bottom";

/** @type {Set<() => void>} */
const axisListeners = new Set();

/** Whether the panel is a bar now. */
export const isPanelBar = () => document.documentElement.dataset.panelAxis === "row";

/** Calls `listener` when the panel turns from a side panel into a bar, or back. @param {() => void} listener */
export function onPanelAxisChange(listener) {
  axisListeners.add(listener);
}

/** @param {Record<string, any>} layout Settings › Layout's values. */
function apply(layout) {
  const root = document.documentElement;
  const axis = isBar(layout.panelSide) ? "row" : "column";
  // Until it's first set, the panel is laid out as a column (the page's
  // own order), so a bar at start-up counts as a change.
  const changed = (root.dataset.panelAxis ?? "column") !== axis;
  root.dataset.panelSide = layout.panelSide;
  root.dataset.panelAxis = axis;
  if (changed) for (const listener of axisListeners) listener();
}

// The wheel over a bar's row (or the marks' lane) that's wider than the
// window turns it sideways, unless a knob took it (ui/knob.js prevents the
// default) or the wheel already goes sideways. Once it has turned the row,
// it goes on doing so until the pointer moves: a knob the row brings under a
// still pointer mustn't take the wheel, or scrolling past Volume turns it.
/** @param {HTMLElement} strip */
function wheelSideways(strip) {
  // Where the pointer was when the row last scrolled. Compared with where a
  // wheel turn is (not cleared by pointermove): the browser sends a
  // pointermove of its own when the page scrolls under a still pointer.
  /** @type {{ x: number, y: number } | null} */
  let scrolledAt = null;
  // A press is a new start: after a knob's drag the pointer is back where
  // it was, and the wheel is the knob's.
  strip.addEventListener("pointerdown", () => (scrolledAt = null), { capture: true });

  /** @param {WheelEvent} event */
  const ours = (event) =>
    isPanelBar() &&
    !event.ctrlKey &&
    strip.scrollWidth > strip.clientWidth &&
    !(/** @type {Element} */ (event.target).closest("[popover]"));

  /** @param {WheelEvent} event */
  function scroll(event) {
    scrolledAt = { x: event.clientX, y: event.clientY };
    if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return; // the browser scrolls it
    strip.scrollLeft += event.deltaY;
    event.preventDefault();
  }

  // On its way down, before a knob hears it.
  strip.addEventListener(
    "wheel",
    (event) => {
      if (!ours(event) || scrolledAt?.x !== event.clientX || scrolledAt.y !== event.clientY) return;
      event.stopPropagation();
      scroll(event);
    },
    { capture: true, passive: false },
  );
  strip.addEventListener(
    "wheel",
    (event) => {
      if (ours(event) && !event.defaultPrevented) scroll(event);
    },
    { passive: false },
  );
}

// Tab onto a control that's half out of the row (or the lane) brings all of
// it in: the browser leaves one that's partly in view where it is. Not for a
// click: the control would move from under the pointer before the release.
/** @param {HTMLElement} strip */
function focusInView(strip) {
  strip.addEventListener("focusin", (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!isPanelBar() || !target.matches(":focus-visible") || target.closest("[popover]")) return;
    (target.closest(".knob") ?? target).scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}

export function bindPanelSide() {
  apply(getPrefs("layout"));
  onPrefsChange("layout", apply);
  for (const strip of [/** @type {HTMLElement} */ ($("panel").querySelector(".dock")), $("marksList")]) {
    wheelSideways(strip);
    focusInView(strip);
  }
}
