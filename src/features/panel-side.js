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
 * sideways, unless it's turning a knob.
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
// default) or the wheel already goes sideways.
/** @param {HTMLElement} strip */
function wheelSideways(strip) {
  strip.addEventListener(
    "wheel",
    (event) => {
      if (!isPanelBar() || event.defaultPrevented || event.ctrlKey) return;
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY) || strip.scrollWidth <= strip.clientWidth) return;
      strip.scrollLeft += event.deltaY;
      event.preventDefault();
    },
    { passive: false },
  );
}

export function bindPanelSide() {
  apply(getPrefs("layout"));
  onPrefsChange("layout", apply);
  wheelSideways(/** @type {HTMLElement} */ ($("panel").querySelector(".dock")));
  wheelSideways($("marksList"));
}
