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
 * ===================================================================== */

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

export function bindPanelSide() {
  apply(getPrefs("layout"));
  onPrefsChange("layout", apply);
}
