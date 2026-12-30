// Marks: the actions on them (their keys are in SHORTCUTS, app.js; the
// sidebar's Point and Region buttons do M and R), the selected mark, the
// region being marked, and the marks list in the sidebar. The marks
// themselves are in the store (`marks`, context.js; src/marks); the
// timeline draws them in its lane and reports drags on them (timeline.js).
// Every change to the store redraws both views. Right-clicking a region
// (in the lane or the list) offers to loop it, and right-clicking the loop
// (on the waveform, or its chip) to save it as a region (ui/context-menu.js).
// Every change to them can be undone (features/undo.js; bindUndo below).
import { CONFIG } from "../config.js";
import { marks, player } from "../context.js";
import { formatTrackTime } from "../core/format.js";
import { MAX_LABEL_LENGTH, describeMarksChange } from "../marks/index.js";
import { MARK_COLORS } from "../themes/index.js";
import { addContextMenu } from "../ui/context-menu.js";
import { dom, element, onClick } from "../ui/dom.js";
import { notify } from "../ui/toast.js";
import { snapToBeat } from "./beats.js";
import { getLoopRegion, setLoopRegion } from "./playback.js";
import { addUndoable } from "./undo.js";

/** @typedef {import("../marks/index.js").Mark} Mark */

let selected = null; // the selected mark's id
let pendingStart = null; // after R once: where the region being marked starts
// The list's rows, by mark id, kept between renders so typing in a name
// isn't interrupted.
/** @type {Map<string, ReturnType<typeof buildRow>>} */
const rows = new Map();

/* ---------- Drawing ---------- */

function drawMarks() {
  const pending = pendingStart === null ? null : { start: pendingStart, end: player.transport.position };
  player.timeline.setMarks(marks.list(), { selected, pending });
}

function show() {
  drawMarks();
  renderList();
}

/* ---------- Actions ---------- */

/** @param {string | null} id */
export function selectMark(id) {
  selected = id && marks.get(id) ? id : null;
  show();
  if (selected) rows.get(selected)?.row.scrollIntoView({ block: "nearest" });
}

/** @param {Mark} mark */
function goTo(mark) {
  player.transport.seek(mark.start);
  selectMark(mark.id);
}

// A new track: no marks, or the ones a project saved (marks.toJSON()'s
// form; throws a MarksFormatError if they can't be read), and nothing
// selected or being marked.
/** @param {number} duration @param {unknown} [saved] */
export function resetMarks(duration, saved) {
  selected = null;
  pendingStart = null;
  marks.reset(duration, saved);
}

/**
 * A downloaded video's chapters, as regions named after them, each in a
 * colour the store picks (never a neighbour's, so chapters that meet end
 * to start are told apart). The store keeps them inside the track and
 * drops ones too short. Returns how many were added.
 * @param {{ start: number, end: number, title: string }[]} chapters
 */
export function importChapters(chapters) {
  let added = 0;
  for (const { start, end, title } of chapters) {
    if (marks.addRegion(start, end, { label: title })) added++;
  }
  return added;
}

// M: a point where it was heard (the key's own time, so tapping along
// while it plays lands on the beat).
/** @param {KeyboardEvent} event */
export function markPoint(event) {
  selectMark(marks.addPoint(snapToBeat(player.transport.positionAt(event.timeStamp))).id);
}

// R: starts a region; R again ends it there (too short: nothing).
/** @param {KeyboardEvent} event */
export function markRegion(event) {
  const time = snapToBeat(player.transport.positionAt(event.timeStamp));
  if (pendingStart === null) {
    pendingStart = time;
    drawMarks();
    return;
  }
  const region = marks.addRegion(pendingStart, time);
  pendingStart = null;
  if (region) selectMark(region.id);
  else drawMarks();
}

/* ---------- The loop and regions ---------- */

// Loop this region: the loop becomes it, on. Paused, the cursor goes to its
// start (playing, the transport jumps in by itself).
/** @param {Mark} region */
function loopRegion(region) {
  if (region.end === null) return;
  setLoopRegion({ start: region.start, end: region.end, enabled: true });
  if (!player.transport.playing) player.transport.seek(region.start);
  selectMark(region.id);
}

// Save the loop as a region: a new region with the loop's times, selected;
// if there's one with those times already, that one.
function saveLoopAsRegion() {
  const loop = getLoopRegion();
  if (!loop) return;
  const same = (a, b) => Math.abs(a - b) < 0.001;
  const existing = marks
    .list()
    .find((mark) => mark.end !== null && same(mark.start, loop.start) && same(mark.end, loop.end));
  if (existing) {
    selectMark(existing.id);
    notify(`The loop is already the region “${existing.label}”`);
    return;
  }
  const region = marks.addRegion(loop.start, loop.end);
  if (!region) return;
  selectMark(region.id);
  notify(`Saved the loop as the region “${region.label}”`);
}

// The right-click items: on a region (its bar in the lane, or its row in
// the list), and on the loop (on the waveform, or the loop chip).
/** @param {MouseEvent} event */
function regionAt(event) {
  const target = /** @type {Element} */ (event.target);
  const node = target.closest?.("#marksLane [data-mark-id], #marksList .mark-row[data-id]");
  if (!(node instanceof HTMLElement)) return null;
  const mark = marks.get(node.dataset.markId ?? node.dataset.id ?? "");
  return mark && mark.end !== null ? mark : null;
}

/** @param {MouseEvent} event */
function onTheLoop(event) {
  const loop = getLoopRegion();
  if (!loop) return false;
  const target = /** @type {Element} */ (event.target);
  if (target.closest?.("#loopInfo")) return true;
  if (!target.closest?.("#waveform")) return false;
  const time = player.waveform.timeAtClientX(event.clientX);
  return time > loop.start && time < loop.end;
}

function bindContextItems() {
  addContextMenu((event) => {
    const region = regionAt(event);
    return region ? [{ label: "Loop this region", run: () => loopRegion(region) }] : null;
  });
  addContextMenu((event) =>
    onTheLoop(event) ? [{ label: "Save the loop as a region", run: saveLoopAsRegion }] : null,
  );
}

// Shift+← / Shift+→. While playing, "previous" skips a mark just passed,
// so pressing it twice goes back two.
/** @param {KeyboardEvent} event */
export function previousMark(event) {
  const { transport } = player;
  const tolerance = transport.playing ? CONFIG.marks.jumpBackSeconds : 0;
  const mark = marks.previous(transport.positionAt(event.timeStamp), tolerance);
  if (mark) goTo(mark);
}

/** @param {KeyboardEvent} event */
export function nextMark(event) {
  const mark = marks.next(player.transport.positionAt(event.timeStamp));
  if (mark) goTo(mark);
}

export function deleteSelectedMark() {
  if (selected) marks.remove(selected);
}

// Esc: stops marking a region, or else deselects.
/** Whether R was pressed once: a region's start is set, its end not yet. */
export const isMarkingRegion = () => pendingStart !== null;

export function cancelMarking() {
  if (pendingStart !== null) pendingStart = null;
  else selected = null;
  show();
}

/**
 * A drag in the timeline's marks lane moved a mark.
 * @param {string} id @param {{ start: number, end: number | null }} times
 */
export const moveMark = (id, times) => marks.update(id, times);

/** A double-click on a mark's flag: its name, ready to type. @param {string} id */
export function renameMark(id) {
  selectMark(id);
  const name = rows.get(id)?.name;
  name?.focus();
  name?.select();
}

/* ---------- The list ---------- */

const colorName = (id) => MARK_COLORS.find((color) => color.id === id)?.name ?? id;

/** @param {string} id */
function buildRow(id) {
  const color = element("button", { type: "button", className: "mark-color" });
  const name = element("input", { type: "text", className: "mark-name", maxLength: MAX_LABEL_LENGTH });
  name.spellcheck = false;
  name.setAttribute("aria-label", "Name");
  const time = element("button", { type: "button", className: "mark-time" });
  time.title = "Go there";
  const remove = element("button", { type: "button", className: "small mark-remove" }, "×");
  remove.title = "Delete this mark";
  remove.setAttribute("aria-label", "Delete");
  const row = element("li", { className: "mark-row" }, color, name, time, remove);
  row.dataset.id = id;

  onClick(color, () => {
    const index = MARK_COLORS.findIndex((each) => each.id === marks.get(id)?.color);
    marks.update(id, { color: MARK_COLORS[(index + 1) % MARK_COLORS.length].id });
    selectMark(id);
  });
  name.addEventListener("focus", () => selected !== id && selectMark(id));
  name.addEventListener("change", () => marks.update(id, { label: name.value }));
  // Enter keeps the name, Esc puts the old one back; both leave the field.
  name.addEventListener("keydown", (event) => {
    if (event.key === "Escape") name.value = marks.get(id)?.label ?? "";
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      name.blur();
    }
  });
  onClick(time, () => {
    const mark = marks.get(id);
    if (mark) goTo(mark);
  });
  onClick(remove, () => marks.remove(id));
  return { row, color, name, time };
}

function renderList() {
  const list = marks.list();
  const kept = new Set(list.map((mark) => mark.id));
  for (const [id, { row }] of rows) {
    if (kept.has(id)) continue;
    row.remove();
    rows.delete(id);
  }

  for (const mark of list) {
    if (!rows.has(mark.id)) rows.set(mark.id, buildRow(mark.id));
    const { row, color, name, time } = rows.get(mark.id);
    row.classList.toggle("selected", mark.id === selected);
    row.ariaCurrent = mark.id === selected ? "true" : null;
    color.style.setProperty("--mark-color", `var(--mark-${mark.color})`);
    color.title = `Colour: ${colorName(mark.color)} (click for the next)`;
    color.setAttribute("aria-label", color.title);
    if (document.activeElement !== name) name.value = mark.label;
    name.title = mark.label; // whole, where the field cuts it
    time.textContent =
      mark.end === null ? formatTrackTime(mark.start) : `${formatTrackTime(mark.start)} – ${formatTrackTime(mark.end)}`;
  }

  // In time order. Only moved when the order changed: moving a row would
  // take the focus out of its name field.
  const order = list.map((mark) => rows.get(mark.id).row);
  if (order.some((row, i) => dom.marksList.children[i] !== row)) dom.marksList.replaceChildren(...order);
  dom.marksEmpty.hidden = list.length > 0;
  dom.marksCount.textContent = list.length ? String(list.length) : "";
}

// Undo and redo: the marks' saved form is what's kept and put back. A new
// track's marks, or a project's, are where undoing starts, not a change.
function bindUndo() {
  const undoable = addUndoable({
    id: "marks",
    label: "the marks",
    capture: () => marks.toJSON(),
    restore: (form) => marks.restore(form),
    describe: describeMarksChange,
  });
  marks.on("change", (_list, reason) => {
    if (reason === "edit") undoable.changed();
    else if (reason === "reset") undoable.reset();
  });
}

export function bindMarks() {
  // The sidebar's buttons do what M and R do.
  onClick(dom.addPointButton, markPoint);
  onClick(dom.addRegionButton, markRegion);
  marks.on("change", () => {
    if (selected && !marks.get(selected)) selected = null;
    show();
  });
  // The region being marked grows with the cursor.
  player.transport.on("position", () => pendingStart !== null && drawMarks());
  // The marks Shift+← / Shift+→ would go to are the video's ready points.
  marks.on("change", readyNearestMarks);
  player.transport.on("position", readyNearestMarks);
  bindContextItems();
  bindUndo();
  renderList();
}

// Video ready points (video/view.js): the marks previousMark and nextMark
// would go to from here. Sent only when they change.
function readyNearestMarks() {
  const { transport } = player;
  const tolerance = transport.playing ? CONFIG.marks.jumpBackSeconds : 0;
  const times = [marks.previous(transport.position, tolerance), marks.next(transport.position)];
  player.videoView.setReadyPoints(
    "marks",
    times.map((mark) => mark?.start),
  );
}
