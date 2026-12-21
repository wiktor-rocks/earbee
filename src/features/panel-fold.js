// The panel as a bar (Settings › Layout › The panel, at the top or the
// bottom; panel-side.js): when its row of sections is wider than the
// window, the last ones fold into pills at the row's end, and a pill opens
// its section in a popover, away from the window's edge.
//
//   Which fold   As few as let the rest and the pills fit, from the end of
//                the row (panel-fit.js). Checked when the row or a section
//                changes size, a section is hidden or shown, or the order
//                changes (panel-order.js); not while a pointer is down in
//                the panel (a knob being turned), but when it's let go.
//   A pill       The section's title and its value, read from the
//                section's own readout (READOUTS) and kept current; a
//                click opens the section, the same element with its
//                listeners, moved into the pill's popover. A folded
//                section has no grip: it can't be dragged or moved by keys.
//   Last resort  If even the pills don't fit, the row scrolls sideways,
//                and the wheel turns it (and the marks' lane) sideways
//                when it isn't turning a knob.
//
//   bindPanelFold()  at start-up, after the panel order and side.
import { $, element } from "../ui/dom.js";
import { foldCount } from "./panel-fit.js";
import { onPanelLayout, sectionKey } from "./panel-order.js";
import { isPanelBar } from "./panel-side.js";

// What a folded section's pill shows: the first of these (ids in
// index.html) that's shown and says something.
/** @type {Record<string, string[]>} */
const READOUTS = {
  speed: ["speedValue"],
  pitch: ["pitchValue"],
  mixer: ["volumeValue"],
  eq: ["eqFocusSummary", "eqToggle"],
  beats: ["beatInfo"],
  points: ["startPoint"],
  loop: ["loopInfo"],
};
// A folded section comes back only with this many px to spare, so one
// whose value is being turned doesn't fold and unfold over and over.
const SLACK = 8;

const panel = $("panel");
const row = /** @type {HTMLElement} */ (panel.querySelector(".dock"));
const box = element("div", { className: "panel-pills", hidden: true });
/** @type {Map<HTMLElement, { key: string, pill: HTMLButtonElement, pop: HTMLElement, value: HTMLElement }>} */
const folds = new Map();
/** Each section's width in the row, kept for when it's folded. @type {WeakMap<HTMLElement, number>} */
const widths = new WeakMap();
let pointerDown = false;
let pending = false;

/** @param {HTMLElement} section */
const isFolded = (section) => section.parentElement?.classList.contains("panel-fold-pop") ?? false;

/** @param {string} key */
function readValue(key) {
  for (const id of READOUTS[key] ?? []) {
    const readout = document.getElementById(id);
    const text = readout && !readout.hidden ? readout.textContent.trim() : "";
    if (text) return text;
  }
  return "";
}

/** A section's pill and popover, made once, in the sections' order. @param {HTMLElement} section */
function makeFold(section) {
  const key = sectionKey(section) ?? "";
  const title = section.querySelector("h2")?.textContent.trim() ?? key;
  const value = element("span", { className: "panel-pill-value" });
  const caret = element("span", { className: "panel-pill-caret", ariaHidden: "true" });
  caret.innerHTML = `<svg class="icon"><use href="#i-chevron" /></svg>`;
  const pill = element(
    "button",
    { type: "button", className: "panel-pill", hidden: true },
    element("span", { className: "panel-pill-title" }, title),
    value,
    caret,
  );
  const pop = element("div", { className: "panel-fold-pop", popover: "auto", ariaLabel: title });
  pill.popoverTargetElement = pop;
  pill.style.setProperty("anchor-name", `--fold-${key}`);
  pop.style.setProperty("position-anchor", `--fold-${key}`);
  box.append(pill, pop);
  folds.set(section, { key, pill, pop, value });
}

/** How wide `count` pills are: in columns of --pill-rows, each --pill-width (style.css). @param {number} count */
function pillsWidth(count) {
  if (!count) return 0;
  const style = getComputedStyle(box);
  const columns = Math.ceil(count / (Number(style.getPropertyValue("--pill-rows")) || 3));
  const width = parseFloat(style.getPropertyValue("--pill-width")) || 150;
  const gap = parseFloat(style.columnGap) || 0;
  return columns * width + (columns - 1) * gap + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
}

/** The pills' values, from their sections' readouts. */
function showValues() {
  for (const { key, pill, value } of folds.values()) if (!pill.hidden) value.textContent = readValue(key);
}

/** Folds and unfolds the sections so the row fits; outside a bar, unfolds them all. */
function fit() {
  if (pointerDown) {
    pending = true;
    return;
  }
  const sections = [
    .../** @type {NodeListOf<HTMLElement>} */ (row.querySelectorAll(":scope > .dock-group")),
    .../** @type {NodeListOf<HTMLElement>} */ (box.querySelectorAll(":scope > .panel-fold-pop > .dock-group")),
  ];
  let count = 0;
  if (isPanelBar()) {
    const sizes = sections.map((section) => {
      if (section.hidden) return 0;
      const width = section.getBoundingClientRect().width; // 0 while folded and closed
      if (width > 0) widths.set(section, width);
      return widths.get(section) ?? 0;
    });
    const current = sections.filter(isFolded).length;
    count = foldCount(sizes, row.clientWidth, pillsWidth, { current, slack: SLACK });
  }
  sections.forEach((section, index) => {
    const fold = folds.get(section);
    if (!fold) return;
    const folding = index >= sections.length - count;
    if (folding && !isFolded(section)) fold.pop.append(section);
    else if (!folding && isFolded(section)) {
      if (fold.pop.matches(":popover-open")) fold.pop.hidePopover();
      row.insertBefore(section, box);
    }
    fold.pill.hidden = !folding || section.hidden;
  });
  box.hidden = ![...folds.values()].some(({ pill }) => !pill.hidden);
  showValues();
}

// After panel-order.js puts the sections in order (all of them back in
// the row): the pills in the same order, at the row's end, then fit.
function relaid() {
  for (const { pop } of folds.values()) if (pop.matches(":popover-open")) pop.hidePopover();
  for (const section of /** @type {NodeListOf<HTMLElement>} */ (panel.querySelectorAll(".dock > .dock-group"))) {
    const fold = folds.get(section);
    if (fold) box.append(fold.pill, fold.pop);
  }
  row.append(box);
  fit();
}

// The wheel over a row that scrolls sideways turns it sideways, unless a
// knob took it (ui/knob.js prevents the default) or it's already sideways.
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

export function bindPanelFold() {
  for (const section of /** @type {NodeListOf<HTMLElement>} */ (panel.querySelectorAll(".dock > .dock-group")))
    makeFold(section);
  row.append(box);

  const resized = new ResizeObserver(() => fit());
  resized.observe(row);
  for (const section of folds.keys()) resized.observe(section);
  // A section hidden or shown (Settings › Layout, panel-sections.js).
  const shown = new MutationObserver(() => fit());
  for (const section of folds.keys()) shown.observe(section, { attributes: true, attributeFilter: ["hidden"] });
  // The pills' values.
  const changed = new MutationObserver(showValues);
  for (const id of Object.values(READOUTS).flat()) {
    const readout = document.getElementById(id);
    if (readout)
      changed.observe(readout, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["hidden"],
      });
  }

  panel.addEventListener("pointerdown", () => (pointerDown = true), true);
  const letGo = () => {
    pointerDown = false;
    if (!pending) return;
    pending = false;
    fit();
  };
  window.addEventListener("pointerup", letGo);
  window.addEventListener("pointercancel", letGo);

  wheelSideways(row);
  wheelSideways($("marksList"));
  onPanelLayout(relaid);
  fit();
}
