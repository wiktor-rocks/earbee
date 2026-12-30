// The last session: what is open, kept as you go, so the next start can
// offer it back ("Pick up where you left off", on the welcome screen), after
// quitting or a crash, even if it was never saved as a project. The main
// process keeps it (electron/session-store.js); a project's own file is
// never written here, only its unsaved changes beside it.
//
// What is kept is every section's saved form (sections.js), as a project
// would save it, except the stems' bytes: those are copied once, when the
// stems are ready and nothing is playing, a stem at a time in idle moments
// (playback comes first: the copy waits while it plays). Stems the open
// project already has aren't copied at all: the session names them
// "project" ("file": the copy). A copy that's no longer wanted (another
// file opened, newer stems) stops, and what it wrote is thrown away.
//
// When: a moment after any change (CONFIG.session.autosaveDelay), checked
// after the same inputs, clicks and keys as unsaved changes; now and then
// while playing, for the place; and as the page goes (closing, reloading),
// synchronously, so a normal quit always leaves the latest. A kill leaves
// the write before it. Only when something changed.
//
// For a project, this is its journal: its changes are kept here even while
// it plays, when the project's own file waits for a pause, and opening the
// project after a crash, however it's opened, brings them back
// (electron/session-store.js, changesFor). journalEvents says when what is
// open is kept in full, "kept" { state, complete }: `state` is the page's
// dirtying state it was taken with (features/project/index.js), and
// `complete` is false while new stems wait to be copied. "displaced": another
// window's session has taken this one's place (one per computer), so what
// was kept of this one isn't any more. The project feature decides what
// that means for the • (src/project/unsaved.js); this file doesn't. Don't
// save, as something else opens: changesThrownAway, so they aren't
// brought back either.
import { CONFIG } from "../../config.js";
import { hasAudio, marks, player } from "../../context.js";
import { createEmitter } from "../../core/emitter.js";
import { formatWhen } from "../../core/format.js";
import { dom, element, onClick } from "../../ui/dom.js";
import { beatEvents } from "../beats.js";
import { tuningEvents } from "../tuning.js"; // Tuning (src/features/tuning.js)
import { stemsRevision, stemsStage, stemsToSave, stemsUnread, whenPrepared } from "../stems/index.js";
import { coveredLength } from "../stems/spans.js";
import { SECTIONS } from "./sections.js";

/**
 * @typedef {object} SessionBridge
 * @property {(request: SessionRequest) => Promise<boolean>} write
 * @property {(request: SessionRequest) => boolean} writeFinal
 * @property {() => Promise<SessionSummary | null>} summary
 * @property {() => Promise<any>} open
 * @property {() => Promise<void>} forget
 * @property {() => Promise<{ ok: boolean, token?: string, error?: string }>} beginStems
 * @property {(token: string, id: string, bytes: Uint8Array) => Promise<{ ok: boolean, error?: string }>} addStem
 * @property {(token: string) => Promise<{ ok: boolean, error?: string }>} endStems
 * @property {(token: string) => Promise<{ ok: boolean, error?: string }>} abortStems
 * @property {(callback: () => void) => () => void} onDisplaced
 * @property {() => Promise<void>} dropChanges
 *
 * @typedef {{ mediaUrl: string, sections: Record<string, any>, unsaved: boolean }} SessionRequest
 * @typedef {{ mediaUrl: string | null, unsaved: boolean, state: string | null }} OpenNow What is open, from features/project/index.js.
 * @typedef {{ name: string, savedAt: number, project: string | null, unsaved: boolean }} SessionSummary
 * @typedef {"project" | "file"} StemsFrom Where the session's stems are: the open project's, or the copy.
 */

export const bridge = /** @type {SessionBridge | undefined} */ (/** @type {any} */ (window).earbee?.session);

/** "kept" { state, complete }, "displaced": see the top of this file. */
export const journalEvents = createEmitter();

/** What is open, from features/project/index.js. */
let current = () => /** @type {OpenNow} */ ({ mediaUrl: null, unsaved: false, state: null });

// The stems' bytes the session can name, and where they are: their
// revision (features/stems/: it changes whenever new stems are separated,
// not when they're loaded), how much of the song they cover (`covered`;
// null: whatever was brought back, which a revision alone tells apart) and
// "project" or "file". A separation goes on with the same revision, so a
// project saved while separating has fewer stems than there are later:
// `section` is its stems section as saved, which the session names until
// the rest are copied. Null: none yet.
/** @typedef {{ revision: number, covered: number | null }} StemsMark */
/** @type {(StemsMark & { from: StemsFrom, section?: Record<string, any> | null }) | null} */
let named = null;
// The stems section as last kept, for while stems are loading, or can't be
// read (they have nothing to save then, but they're still the session's).
/** @type {Record<string, any> | null} */
let keptStems = null;
let lastWritten = "";
// The write of `lastWritten`: whether it landed (a skipped write, the same
// again, waits for it before saying it's kept).
let lastLanded = Promise.resolve(false);
// Writes sent and not answered yet: while there are, the page going writes
// its final copy even if it's the same (the main process may not have got
// to write it before the app quits).
let inFlight = 0;
let copying = false;
let sessions = 0; // counts the sessions started: a copy for an earlier one stops
// Don't save, as something else opens: what was thrown away (its media and
// its dirtying state). Not kept again while it's still what is open, as
// it is while the next file downloads or loads; kept as usual once it
// changes (the next file never came, and it's being worked on) or another
// session starts.
/** @type {{ mediaUrl: string | null, state: string | null } | null} */
let thrownAway = null;
const isThrownAway = (/** @type {{ request: SessionRequest, state: string | null }} */ now) =>
  thrownAway !== null && thrownAway.mediaUrl === now.request.mediaUrl && thrownAway.state === now.state;

/* ---------- What is kept ---------- */

/**
 * The stems there are to save now: their revision and how much they cover
 * (null: none). Taken with what a project saves, it says which stems it saved.
 * @returns {StemsMark | null}
 */
export function stemsMark() {
  const saved = stemsToSave();
  return saved ? { revision: saved.revision, covered: coveredLength(saved.covered ?? []) } : null;
}

// Whether `named` names the stems there are now (all of them).
function namesStemsNow() {
  if (!named || named.revision !== stemsRevision().revision) return false;
  return named.covered === null || named.covered === stemsMark()?.covered;
}

// The stems section with its audio named by `from` (or none, if it can't
// be); `complete` is false if the stems there are aren't all named.
/** @returns {{ section: Record<string, any>, complete: boolean } | null} */
function stemsSectionNow() {
  const section = SECTIONS.find((each) => each.id === "stems");
  if (!section) return null;
  if ((stemsStage() === "load" || stemsUnread()) && keptStems) return { section: keptStems, complete: true };
  const data = { ...section.capture(), version: section.version };
  if (!data.stems) return { section: data, complete: true };
  if (named && namesStemsNow())
    return { section: { ...data, stems: { ...data.stems, audio: named.from } }, complete: true };
  // More separated since the project was saved: the stems as saved, until the rest are copied.
  if (named?.section?.stems && named.revision === stemsRevision().revision)
    return { section: { ...named.section, stems: { ...named.section.stems, audio: named.from } }, complete: false };
  return { section: { ...data, stems: null }, complete: false }; // new stems, not copied yet
}

// Every section's saved form; `complete` is false if the stems that are
// open were left out (new ones: not copied yet).
function capture() {
  /** @type {Record<string, any>} */
  const sections = {};
  for (const section of SECTIONS) {
    if (section.id === "stems") continue;
    sections[section.id] = { ...section.capture(), version: section.version };
  }
  const stems = stemsSectionNow();
  if (stems) sections.stems = stems.section;
  // (Stems there are, but not all named here: new ones, being prepared or
  // not copied yet. `mix` is null without stems.)
  const hasStems = stemsRevision().mix !== null;
  const complete = !hasStems || Boolean(stems?.complete && stems.section.stems);
  return { sections, complete };
}

/** @returns {{ request: SessionRequest, state: string | null, complete: boolean } | null} */
function snapshot() {
  const { mediaUrl, unsaved, state } = current();
  if (!bridge || !mediaUrl || !hasAudio()) return null;
  const { sections, complete } = capture();
  return { request: { mediaUrl, sections, unsaved }, state, complete };
}

// Keeps the session now, if anything changed since the last time; then,
// once it's on disk, says so ("kept").
async function write() {
  const now = snapshot();
  if (!now || !bridge) return;
  if (isThrownAway(now)) return;
  thrownAway = null; // changed since (the next file didn't come): kept again
  copyStemsSoon();
  const text = JSON.stringify(now.request);
  if (text !== lastWritten) {
    lastWritten = text;
    inFlight++;
    lastLanded = bridge
      .write(now.request)
      .catch(() => false)
      .then((landed) => {
        if (!landed && lastWritten === text) lastWritten = ""; // again, next time
        return landed;
      })
      .finally(() => inFlight--);
  }
  if (await lastLanded) journalEvents.emit("kept", { state: now.state, complete: now.complete });
}

/** Keeps the session now, if anything changed (for the tests: how long it takes). */
export const keepNow = () => write();

let timer = 0;
/** Keeps the session in a moment (several changes in a row: once). */
export function scheduleWrite(delay = CONFIG.session.autosaveDelay) {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = 0;
    write().catch((error) => console.warn("Couldn't keep the session:", error));
  }, delay);
}

/**
 * Don't save, as something else opens: what is open now isn't kept any more
 * (a project goes back to as last saved there), so it isn't offered back,
 * nor brought back when the project opens again. Resolves once it's done.
 */
export async function changesThrownAway() {
  clearTimeout(timer); // a write of what was thrown away, still to come
  timer = 0;
  lastWritten = "";
  const { mediaUrl, state } = current();
  thrownAway = { mediaUrl, state };
  await bridge?.dropChanges().catch((error) => console.warn("Couldn't drop the session's changes:", error));
}

/* ---------- The stems' copy ---------- */

const idle = () =>
  new Promise((resolve) =>
    "requestIdleCallback" in window ? window.requestIdleCallback(resolve, { timeout: 2000 }) : setTimeout(resolve, 50),
  );

// While it plays: until it pauses.
async function untilPaused() {
  while (player.transport.playing) await new Promise((resolve) => setTimeout(resolve, 500));
}

// New stems, ready: copied once, while nothing plays, a stem at a time.
function copyStemsSoon() {
  if (copying || !bridge || stemsStage() !== "ready") return;
  const { revision } = stemsRevision();
  if (namesStemsNow() || player.transport.playing) return;
  copying = true;
  copyStems(revision, sessions)
    .catch((error) => console.warn("Couldn't keep the stems for the last session:", error))
    .finally(() => {
      copying = false;
    });
}

// The stems of `revision`, in session number `session`. Stops (and throws
// away what it wrote) if newer stems come or another session starts
// meanwhile: those are copied instead, or have stems of their own.
async function copyStems(revision, session) {
  // (Nor once the project has them all: saved meanwhile, it names its own.)
  const wanted = () => sessions === session && stemsRevision().revision === revision && !namesStemsNow();
  await whenPrepared();
  const saved = stemsToSave();
  if (!saved || saved.revision !== revision || !bridge || !wanted()) return;
  const covered = coveredLength(saved.covered ?? []);
  const stems = Object.entries(saved.audio ?? {}).filter(([, bytes]) => ArrayBuffer.isView(bytes));
  if (stems.length !== saved.ids.length) return; // not bytes (a project's, as they came): nothing to copy
  const begun = await bridge.beginStems();
  if (!begun.ok || !begun.token) return;
  let ended = false;
  try {
    for (const [id, bytes] of stems) {
      await idle();
      await untilPaused();
      if (!wanted()) return;
      const added = await bridge.addStem(begun.token, id, /** @type {Uint8Array} */ (bytes));
      if (!added.ok) return;
    }
    if (!wanted()) return;
    ended = (await bridge.endStems(begun.token)).ok;
  } finally {
    if (!ended) await bridge.abortStems(begun.token).catch(() => {});
  }
  if (!ended || !wanted()) return;
  named = { revision, covered, from: "file" };
  scheduleWrite(0);
}

/* ---------- Sessions starting ---------- */

/**
 * A session has started (a file or project opened, or the last session
 * reopened): it's the last session from now on. `stems` is the stems
 * section it brought, and where their bytes are (null: none).
 * @param {{ stems?: Record<string, any> | null, stemsFrom?: StemsFrom | null }} [brought]
 */
export function sessionStarted({ stems = null, stemsFrom = null } = {}) {
  sessions++;
  thrownAway = null;
  named = stemsFrom && stems?.stems ? { revision: stemsRevision().revision, covered: null, from: stemsFrom } : null;
  keptStems = named && stems ? { ...stems, stems: { ...stems.stems, audio: stemsFrom } } : null;
  lastWritten = "";
  scheduleWrite(0);
}

/**
 * The project was saved: the stems it saved are in it now (`saved`: which
 * ones, stemsMark() and the stems section, taken as it was written; more
 * may have been separated while it was). Kept again even if nothing else
 * changed: the session records when the project was saved, and a project
 * saved since it was kept opens as saved.
 * @param {{ mark: StemsMark | null, section: Record<string, any> | null }} saved
 */
export function projectSaved({ mark, section }) {
  // (Kept without the bytes, which the project has: the session names them "project".)
  const stems = section?.stems;
  if (mark)
    named = { ...mark, from: "project", section: section && { ...section, stems: stems && { ...stems, audio: null } } };
  lastWritten = "";
  scheduleWrite(0);
}

/* ---------- The offer on the welcome screen ---------- */

/** @param {SessionSummary} summary @param {() => Promise<unknown>} open */
function renderOffer(summary, open) {
  const label = `Reopen “${summary.name}”`;
  const choose = element(
    "button",
    { type: "button", className: "recent-open", title: label },
    element("span", { className: "recent-icon" }),
    element(
      "span",
      { className: "recent-text" },
      element("span", { className: "recent-name" }, summary.name),
      element(
        "span",
        { className: "recent-folder" },
        [formatWhen(summary.savedAt, Date.now()), summary.unsaved ? "unsaved changes" : ""].filter(Boolean).join(" · "),
      ),
    ),
  );
  /** @type {HTMLElement} */ (choose.firstChild).innerHTML =
    `<svg class="icon" aria-hidden="true"><use href="#${summary.project ? "i-project" : "i-note"}" /></svg>`;
  onClick(choose, async () => {
    try {
      await open();
    } finally {
      if (!dom.welcome.hidden && !dom.welcome.contains(document.activeElement)) dom.welcomeOpen.focus();
    }
  });
  const forgetLabel = "Forget the last session";
  const forget = element("button", {
    type: "button",
    className: "recent-remove",
    title: forgetLabel,
    ariaLabel: forgetLabel,
  });
  forget.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-close" /></svg>`;
  onClick(forget, async () => {
    await bridge?.forget();
    dom.welcomeSession.hidden = true;
    dom.welcomeOpen.focus();
  });
  dom.welcomeSessionList.replaceChildren(element("li", {}, choose, forget));
  dom.welcomeSession.hidden = false;
}

/**
 * Starts keeping the session, and offers the last one on the welcome
 * screen; resolves once the offer is in place (the window shows with it).
 * @param {object} options
 * @param {() => OpenNow} options.session What is open.
 * @param {() => Promise<unknown>} options.open Reopens the last session.
 */
export async function bindLastSession({ session, open }) {
  if (!bridge) return;
  current = session;
  // Another window's session is the last one now: this one's is written
  // again at its next change.
  bridge.onDisplaced(() => {
    lastWritten = "";
    journalEvents.emit("displaced");
  });
  for (const type of ["input", "change", "click", "pointerup", "keyup"])
    window.addEventListener(type, () => scheduleWrite(), { capture: true });
  marks.on("change", () => scheduleWrite());
  beatEvents.on("found", () => scheduleWrite());
  tuningEvents.on("applied", () => scheduleWrite()); // Tuning (src/features/tuning.js)
  player.transport.on("state", () => scheduleWrite());
  player.transport.on("jump", () => scheduleWrite());
  // While playing, the place now and then (nothing else changes it);
  // otherwise, stems that have become ready since.
  window.setInterval(() => {
    if (player.transport.playing) write().catch(() => {});
    else if (hasAudio()) copyStemsSoon();
  }, CONFIG.session.playingInterval);
  window.addEventListener("pagehide", () => {
    const now = snapshot();
    if (!now || isThrownAway(now)) return;
    if (JSON.stringify(now.request) !== lastWritten || inFlight > 0) bridge.writeFinal(now.request);
  });

  const summary = await bridge.summary().catch(() => null);
  if (summary) renderOffer(summary, open);
}
