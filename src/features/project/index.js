// Project files (.ebee): saving the session (the open song or video's
// marks, sound settings, loop and place) and opening it back. What is
// saved is the list in sections.js; the file itself is src/project/format.js;
// reading and writing it, in the main process (electron/project-files.js),
// reached through window.earbee.project (electron/preload.js).
//
// Every file opened here (media or project) starts a session: untitled
// for a media file, named after the project for a project. It has
// unsaved changes when a section that `dirties` differs from what was last
// saved (or opened): compared after each input, click and key, so a new
// section needs no wiring of its own. The title then ends in •, and
// opening something else or closing the window asks first.
//
// With Settings › General › Save projects automatically, an open project
// also saves itself a moment after a change: see "Saving by itself", below.
// While playing, its file waits for a pause, but its changes are kept in
// the last session meanwhile, and once they are, the • goes
// (src/project/unsaved.js decides).
//
// Every session is also kept as you go, as the last session
// (last-session.js), which the welcome screen offers back on the next
// start; reopening it is openLastSession, below. For a project it is also
// its journal: opening the project in any way after a crash brings its kept
// changes back (openProjectWith, below).
//
// Outside Electron (no bridge) media files still open; there is no saving.
import { CONFIG } from "../../config.js";
import { hasAudio, marks, player } from "../../context.js";
import { AppError } from "../../core/errors.js";
import { isProjectName } from "../../project/format.js";
import { showsUnsaved } from "../../project/unsaved.js";
import { dom, onClick, reportError, showNotice } from "../../ui/dom.js";
import { getPrefs, onPrefsChange } from "../../ui/prefs.js";
import { isTextField } from "../../ui/shortcuts.js";
import { notify } from "../../ui/toast.js";
import { beatEvents } from "../beats.js";
import { importChapters } from "../marks.js";
import { stemsStage } from "../stems/index.js";
import { tuningEvents } from "../tuning.js"; // Tuning (src/features/tuning.js)
import { isLoading, loadMediaFile, stopLoading, withLoading } from "../open-file.js";
import {
  bindLastSession,
  changesThrownAway,
  journalEvents,
  bridge as lastSession,
  projectSaved,
  sessionStarted,
  stemsMark,
} from "./last-session.js";
import { SECTIONS } from "./sections.js";

/**
 * @typedef {object} OpenedProject
 * @property {string} path
 * @property {string} name
 * @property {Record<string, any>} sections
 * @property {{ name: string, url: string }} media
 * @property {boolean} embedded
 * @property {boolean} linkable
 * @property {boolean} relinked
 *
 * @typedef {object} ProjectBridge
 * @property {(file: File) => Promise<{ ok: boolean, url?: string, error?: string }>} registerMedia
 * @property {(file: File) => Promise<{ ok: boolean, canceled?: boolean, error?: string } & Partial<OpenedProject>>} open
 * @property {() => Promise<any>} [choose] File › Open in a Mac's menu bar: the native dialog; { ok, name } or canceled
 * @property {() => Promise<any>} [openChosen] Then opening what it chose: what open answers, or a song or video's { media }
 * @property {(request: object) => Promise<{ ok: boolean, canceled?: boolean, error?: string, path?: string,
 *   name?: string, embedded?: boolean, linkable?: boolean }>} save
 * @property {(name: string) => Promise<"save" | "discard" | "cancel">} confirm
 * @property {(dirty: boolean, name: string) => void} setDirty
 * @property {(callback: () => void) => () => void} onSaveThenClose
 * @property {() => void} close
 * @property {() => void} saveFailed
 * @property {() => void} stay
 */
const bridge = /** @type {ProjectBridge | undefined} */ (/** @type {any} */ (window).earbee?.project);

/**
 * Recent files (src/features/recent.js): only what opening needs.
 * @typedef {object} RecentBridge
 * @property {(id: string) => Promise<any>} open
 * @property {(url: string) => Promise<void>} note
 */
const recent = /** @type {RecentBridge | undefined} */ (/** @type {any} */ (window).earbee?.recent);

// The session: what is open, and what was last saved.
const session = {
  mediaName: "",
  mediaUrl: null, // the media's URL in the main process, which a project names it by
  path: null, // the project file, once saved or opened
  name: null, // its file name
  embedded: false, // whether the media is inside it
  linkable: true, // false while the media is only inside a project
  saved: null, // the dirtying sections as last saved or opened (JSON); null: never
  dirty: false,
};

/* ---------- Capturing and restoring ---------- */

/** Every section's saved form, versioned. */
const captureProject = () =>
  Object.fromEntries(SECTIONS.map((section) => [section.id, { ...section.capture(), version: section.version }]));

// What counts for unsaved changes: the sections that dirty (by their
// dirtyKey, if they have a cheaper one than all they save).
const dirtyingState = () =>
  JSON.stringify(
    SECTIONS.filter((section) => section.dirties).map((section) => (section.dirtyKey ?? section.capture)()),
  );

/**
 * Brings back saved sections; returns notices about the ones that couldn't be.
 * @param {Record<string, any>} saved
 * @param {number} duration
 */
function restoreProject(saved, duration) {
  const notices = [];
  for (const section of SECTIONS) {
    const data = saved[section.id];
    if (!data || typeof data !== "object") continue;
    try {
      if (Number.isInteger(data.version) && data.version > section.version)
        throw new AppError(`${section.label} were saved by a newer EarBee`);
      section.restore(data, { duration });
    } catch (error) {
      console.warn(`Couldn't restore the project's "${section.id}":`, error);
      notices.push(`Couldn't bring back ${section.label}.`);
    }
  }
  return notices;
}

/* ---------- Unsaved changes ---------- */

function renderTitle() {
  const name = session.name ?? session.mediaName;
  const unsaved = showsUnsaved({
    dirty: session.dirty,
    savesItself: autosaveOn() && Boolean(session.path),
    // Only the sections can be kept: not a song found somewhere else.
    keepable: session.saved !== null,
    failed: autosaveError !== "",
    kept: keptState,
    now: seenState,
  });
  document.title = name ? `EarBee — ${name}${unsaved ? " •" : ""}` : "EarBee";
  dom.saveButton.classList.toggle("unsaved", unsaved);
  dom.fileMenuButton.classList.toggle("unsaved", unsaved);
}

// What the last check saw: only a change restarts the autosave's wait (a
// click or key that changes nothing, stepping, moving the cursor, doesn't
// put it off). Null after a save or a new session: the next check counts.
let seenState = null;

// The dirtying state the last session holds in full (last-session.js,
// "kept"); null: not known to hold what is open. Cleared by a save or a new
// session, and when another window's session takes its place.
/** @type {string | null} */
let keptState = null;

function checkDirty() {
  const state = bridge && hasAudio() ? dirtyingState() : null;
  const dirty = state !== null && (session.saved === null || state !== session.saved);
  const changed = state !== seenState;
  seenState = state;
  if (dirty === session.dirty) {
    if (dirty && changed) {
      scheduleAutosave(); // a change more: the wait starts again
      renderTitle(); // and it isn't kept yet
    }
    return;
  }
  session.dirty = dirty;
  renderTitle();
  bridge?.setDirty(dirty, session.name ?? "");
  if (dirty) scheduleAutosave();
}

let checkPending = false;
function scheduleDirtyCheck() {
  if (checkPending) return;
  checkPending = true;
  requestAnimationFrame(() => {
    checkPending = false;
    checkDirty();
  });
}

// What is open now counts as saved (or `state`, what a save wrote: a
// change made while it was writing is still unsaved).
function markSaved(state = dirtyingState()) {
  session.saved = state;
  seenState = null;
  keptState = null;
  checkDirty();
  renderTitle();
}

// A name still being typed (Ctrl+S works in text fields; a file can be
// dropped meanwhile) counts: its field only commits on "change", which
// hasn't fired yet.
function commitTyping() {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && isTextField(focused)) focused.dispatchEvent(new Event("change"));
}

/* ---------- Saving by itself ---------- */

// Settings › General › Save projects automatically: a project (not a song
// that has never been saved: that takes Save As) saves itself, as Ctrl+S
// would, CONFIG.project.autosaveDelay after the last change. Its file not
// while playing: a save copies the stems (and the media, if it's inside), so
// it waits for a pause; meanwhile the last session keeps the changes (its
// journal), and once it has, the • goes (renderTitle). Nor while a name is
// being typed, while the stems are being separated (each new part would mean
// another save) or a project's are loading, or while any save or the Save As
// dialog is going: it tries again a moment later.
// Quietly: the • going away says it's saved. A failure is shown once,
// not again for each change after it; so is a project changed since by
// another window or program, which only Save, asking, replaces. Opening something else or closing
// saves without asking; if that save fails, they ask after all, so a
// project that can't be saved (a full disk, an unplugged stick) can still
// be left.
const autosaveOn = () => getPrefs("general")?.autosave === true;
const STEMS_BUSY = new Set(["download", "decode", "separate", "rest", "load"]);
let autosaveTimer = 0;
let autosaveError = "";
let failedState = null; // what a save by itself failed on: not tried again until it changes

function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = 0;
  if (!autosaveOn() || !session.path || !session.dirty) return;
  if (failedState !== null && failedState === dirtyingState()) return;
  autosaveTimer = window.setTimeout(autosaveNow, CONFIG.project.autosaveDelay);
}

function autosaveWaits() {
  const focused = document.activeElement;
  return (
    player.transport.playing ||
    savesGoing > 0 ||
    dom.saveDialog.open ||
    (focused instanceof HTMLElement && isTextField(focused)) ||
    STEMS_BUSY.has(stemsStage())
  );
}

async function autosaveNow() {
  autosaveTimer = 0;
  if (!autosaveOn() || !session.path || !session.dirty) return;
  if (autosaveWaits()) return scheduleAutosave();
  try {
    await writeProject(OPEN_PROJECT, { quiet: true });
    autosaveError = "";
    failedState = null;
  } catch (error) {
    const message = String(error?.message ?? error);
    if (message !== autosaveError) reportError(error);
    autosaveError = message;
    failedState = dirtyingState();
    renderTitle(); // the file isn't being kept up: the • again
  } finally {
    checkDirty(); // changed meanwhile: again, in a moment
  }
}

// Whether there are unsaved changes, looked at now. (A name still being
// typed is one too.)
function hasUnsaved() {
  commitTyping();
  checkDirty();
  return session.dirty;
}

/**
 * Before what is open is replaced: if it has unsaved changes, Save / Don't
 * save / Cancel (a project that saves itself: saved, without asking,
 * unless that save fails). Resolves true to go ahead.
 *   The page can be used while a save is writing, which takes a while with
 * stems or a video inside: what was changed meanwhile is saved too, until
 * nothing is unsaved. Save, once chosen, isn't asked again.
 */
async function confirmUnsaved() {
  let saving = false; // Save was chosen
  while (bridge && hasUnsaved()) {
    if (autosaveOn() && session.path && !saving) {
      clearTimeout(autosaveTimer);
      autosaveTimer = 0;
      const saved = await writeProject(OPEN_PROJECT, { quiet: true }).catch((error) => {
        reportError(error);
        return false;
      });
      if (saved) continue;
    }
    const choice = saving ? "save" : await bridge.confirm(session.name ?? "");
    if (choice === "discard") {
      await changesThrownAway(); // not brought back later either
      return true;
    }
    if (choice !== "save" || !(await saveProject())) return false;
    saving = true;
  }
  return true;
}

let opening = false; // from the question about unsaved changes until the file has loaded

/**
 * Opens something in place of what is open: asks about unsaved changes,
 * then runs `open`. One at a time: while the first waits for a save, a
 * second would mix its file with it.
 * @param {() => unknown} open
 */
export async function openInstead(open) {
  if (isLoading()) return;
  if (opening) return notify("Already opening another file", "It opens once your changes are saved.");
  opening = true;
  try {
    if (await confirmUnsaved()) await open();
  } finally {
    opening = false;
  }
}

/* ---------- Sessions ---------- */

// Counts the sessions started, from the moment a load begins (before
// anything of the old one is reset): a save of the old one that is still
// preparing gives up, and one that ends after another file has opened
// (Don't save, while it was still writing) leaves that one alone.
let sessionNumber = 0;

// A load begins: the next session. What a save by itself failed on was the
// old one's: the new one starts with no failure, so its own is shown (even
// the same message) and its • means what it says.
function newSession() {
  sessionNumber++;
  clearTimeout(autosaveTimer);
  autosaveTimer = 0;
  autosaveError = "";
  failedState = null;
}

// A media file opened on its own: a new, untitled session. Its URL in the
// main process is what a project will name it by (a download already has one).
/** @param {import("../../core/media.js").Media} media */
async function startMediaSession(media) {
  Object.assign(session, { mediaName: media.name, path: null, name: null, embedded: false, linkable: true });
  session.mediaUrl = "url" in media ? media.url : null;
  if (!session.mediaUrl && bridge && media instanceof File) {
    const registered = await bridge.registerMedia(media).catch(() => null);
    session.mediaUrl = registered?.ok ? registered.url : null;
  }
  markSaved();
  // It opened, and has a place on this computer (a file dropped from
  // another program may not): it goes on the recent list.
  if (session.mediaUrl) recent?.note(session.mediaUrl);
  sessionStarted();
}

/**
 * Loads a media file as a new session (also for downloads); returns the
 * notices to show. See loadMediaFile. A download's `chapters` become
 * regions, as part of what was opened (not an unsaved change).
 * @param {import("../../core/media.js").Media} media
 * @param {AbortSignal} signal
 * @param {{ chapters?: { start: number, end: number, title: string }[] }} [options]
 */
export async function loadMedia(media, signal, { chapters = [] } = {}) {
  newSession();
  const notices = await loadMediaFile(media, signal);
  const added = importChapters(chapters);
  if (added) notify(`Added ${added} chapter${added === 1 ? "" : "s"} as marks`);
  await startMediaSession(media);
  return notices;
}

/** @param {OpenedProject} opened @param {AbortSignal} signal */
async function loadProject(opened, signal) {
  newSession();
  const notices = await loadMediaFile(opened.media, signal);
  notices.push(...restoreProject(opened.sections, player.transport.duration));
  Object.assign(session, {
    mediaName: opened.media.name,
    mediaUrl: opened.media.url,
    path: opened.path,
    name: opened.name,
    embedded: opened.embedded,
    linkable: opened.linkable,
  });
  markSaved();
  // Found somewhere else: saving it again remembers where.
  if (opened.relinked) {
    session.saved = null;
    checkDirty();
    notices.push(`Found “${opened.media.name}”; save the project to remember where it is now.`);
  }
  recent?.note(opened.media.url);
  sessionStarted({ stems: opened.sections.stems, stemsFrom: "project" });
  return notices;
}

/**
 * The last session's sections over the project just loaded: only those
 * that differ from the project's own (bringing back the same beats or
 * stems again would count as a change, or load them twice).
 * @param {Record<string, any>} projectSections
 * @param {Record<string, any>} sessionSections
 */
function restoreChanges(projectSections, sessionSections) {
  const changed = Object.fromEntries(
    Object.entries(sessionSections).filter(
      ([id, data]) => JSON.stringify(data) !== JSON.stringify(projectSections[id]),
    ),
  );
  // Changes, as unsaved changes count them (where you were isn't one).
  const restored = SECTIONS.filter((section) => section.dirties && section.id in changed).length;
  return { notices: restoreProject(changed, player.transport.duration), restored };
}

/**
 * Reopens the last session (the welcome screen's offer): the song or video
 * as it was, or the project with its unsaved changes over it (the • shows
 * if there are any). If the project was saved since, as saved.
 */
export async function openLastSession() {
  if (lastSession) await openInstead(reopenLastSession);
}

async function reopenLastSession() {
  const opened = await lastSession.open();
  if (!opened.ok) {
    if (opened.error) throw new AppError(opened.error);
    return;
  }
  if (opened.kind === "media") {
    return withLoading(opened.media.name, async (signal) => {
      newSession();
      const notices = await loadMediaFile(opened.media, signal);
      await startMediaSession(opened.media);
      notices.push(...restoreProject(opened.sections, player.transport.duration));
      checkDirty();
      sessionStarted({ stems: opened.sections.stems, stemsFrom: opened.stemsFrom });
      showNotice(notices.join(" "));
      notify(`Reopened “${opened.media.name}”`);
    });
  }
  const project = /** @type {OpenedProject & KeptChanges & { changedSince: boolean }} */ (opened);
  return withLoading(project.name, async (signal) => {
    const { notices } = await openProjectWith(project, signal, project.changedSince ? null : project);
    if (project.changedSince) notices.push(`“${project.name}” was saved since, so it opened as saved.`);
    showNotice(notices.join(" "));
    notify(`Reopened “${project.name}”`);
  });
}

/**
 * A project's changes kept in the last session, put back over it
 * (electron/session-store.js): its sections, and where its stems' bytes are.
 * @typedef {{ session: Record<string, any>, stemsFrom: "project" | "file" | null }} KeptChanges
 */

/**
 * Loads a project, then its kept changes over it, if there are any (null:
 * none): the one way a project opens, whether reopened from the welcome
 * screen or opened any other way. Answers the notices to show, and how
 * many changes it put back.
 * @param {OpenedProject} project
 * @param {AbortSignal} signal
 * @param {KeptChanges | null} kept
 */
async function openProjectWith(project, signal, kept) {
  const notices = await loadProject(project, signal);
  let restored = 0;
  if (kept) {
    const changes = restoreChanges(project.sections, kept.session);
    notices.push(...changes.notices);
    restored = changes.restored;
    const stems = kept.session.stems ?? project.sections.stems;
    sessionStarted({ stems, stemsFrom: kept.stemsFrom ?? (project.sections.stems?.stems ? "project" : null) });
  }
  checkDirty();
  return { notices, restored };
}

/**
 * Opens a file the user chose or dropped: a project, or a song or video.
 * @param {File | undefined} file
 */
export async function openFile(file) {
  if (!file) return;
  await openInstead(async () => {
    if (!isProjectName(file.name)) return openMedia(file);
    if (!bridge) throw new AppError("Projects can only be opened in the EarBee app.");
    return showOpenedProject(await bridge.open(file));
  });
}

/**
 * Opens an entry of the recent list (src/features/recent.js): the main
 * process finds it by its id, and answers a project (with its sections) or a
 * song or video to read by URL.
 * @param {string} id
 */
export async function openRecent(id) {
  if (!recent) return;
  await openInstead(async () => showOpened(await recent.open(id)));
}

/**
 * File › Open in a Mac's menu bar (src/features/app-menu.js): the main
 * process shows the Open dialog, then opens what was chosen and answers as
 * for a recent file. Unsaved changes are asked about in between, as the
 * page's own Open does it: cancelling the dialog loses nothing. (The page's
 * own Open uses its file input; a click sent from the menu doesn't count
 * as the user's, so that input wouldn't open.)
 */
export async function openChosen() {
  if (!bridge?.choose || !bridge.openChosen) return;
  const chosen = await bridge.choose();
  if (!chosen.ok) return showOpenedProject(chosen);
  await openInstead(async () => showOpened(await bridge.openChosen?.()));
}

/** What the main process opened: a project, or a song or video. */
const showOpened = (opened) => (opened.ok && !opened.sections ? openMedia(opened.media) : showOpenedProject(opened));

/** @param {import("../../core/media.js").Media} media */
const openMedia = (media) =>
  withLoading(media.name, async (signal) => {
    showNotice((await loadMedia(media, signal)).join(" "));
    notify(`Opened “${media.name}”`);
  });

/** What opening a project answered: loads it, or says why it couldn't be opened (nothing, if the user canceled). */
async function showOpenedProject(opened) {
  if (!opened.ok) {
    if (opened.error) throw new AppError(opened.error);
    return;
  }
  // With its changes from the last session, if EarBee closed without
  // saving them (a crash, a kill) and the file hasn't changed since.
  const project = /** @type {OpenedProject & Partial<KeptChanges>} */ (opened);
  const kept = project.session ? { session: project.session, stemsFrom: project.stemsFrom ?? null } : null;
  return withLoading(project.name, async (signal) => {
    const { notices, restored } = await openProjectWith(project, signal, kept);
    if (restored > 0) notices.push("Brought back the changes from your last session.");
    showNotice(notices.join(" "));
    notify(`Opened “${project.name}”`);
  });
}

/* ---------- Saving ---------- */

// Saves go one at a time: a second one (Ctrl+S during a save by itself,
// opening another file, closing) waits for the one going, so two never
// write the same file at once (with the media inside, the second would
// copy it from where the first had just moved it).
const OPEN_PROJECT = "open project";
let saveQueue = /** @type {Promise<unknown>} */ (Promise.resolve());
let savesGoing = 0;

/**
 * Writes the project, after any save still going. `where`: OPEN_PROJECT
 * (where it is, as it is, when this save's turn comes) or a new place
 * (`file` null: the user picks it). Resolves true once it's saved, null if
 * the user canceled, false if there was nothing to save.
 * `quiet` (saving by itself, or before something else opens): no
 * notification.
 * @param {typeof OPEN_PROJECT | { file: string | null, embed: boolean }} where
 * @param {{ quiet?: boolean }} [options]
 */
function writeProject(where, options = {}) {
  savesGoing++;
  const turn = saveQueue.then(() => writeNow(where, options));
  saveQueue = turn.catch(() => {});
  return turn.finally(() => savesGoing--);
}

/** @param {typeof OPEN_PROJECT | { file: string | null, embed: boolean }} where @param {{ quiet?: boolean }} options */
async function writeNow(where, { quiet = false }) {
  if (!bridge || !hasAudio()) return false;
  const { file, embed } = where === OPEN_PROJECT ? { file: session.path, embed: session.embedded } : where;
  if (where === OPEN_PROJECT && !file) return false; // not a project (any more)
  if (!session.mediaUrl)
    throw new AppError(`“${session.mediaName}” isn't a file on this computer, so a project can't name it.`);
  commitTyping(); // (a save by itself never starts while a name is being typed)
  const mine = sessionNumber;
  // What a section is still making, first (sections.js, prepare).
  await Promise.all(SECTIONS.map((section) => section.prepare?.()));
  // Something else began to open meanwhile, or is opening (Unsaved changes
  // were asked about first, so a save by itself, or one a pause set off,
  // has no business now): what is there isn't this project's, or is half
  // replaced.
  if (mine !== sessionNumber || isLoading()) return false;
  // What is written, and so what counts as saved once it is: a change
  // made while it's being written stays unsaved.
  const sections = captureProject();
  const state = dirtyingState();
  const stemsSaved = { mark: stemsMark(), section: sections.stems ?? null }; // which stems it saves
  const result = await bridge.save({
    file,
    mediaUrl: session.mediaUrl,
    embed,
    duration: player.transport.duration,
    sections,
    quiet, // changed since by another window or program: an error, not a question
  });
  if (!result.ok) {
    if (result.canceled) return null;
    throw new AppError(`Couldn't save the project: ${result.error}`);
  }
  if (mine !== sessionNumber) return true; // saved; but something else is open now
  Object.assign(session, {
    path: result.path,
    name: result.name,
    embedded: result.embedded,
    linkable: result.linkable,
  });
  // Saved: a failure from before would be news again (cleared first:
  // markSaved draws the title).
  autosaveError = "";
  failedState = null;
  markSaved(state);
  projectSaved(stemsSaved);
  if (!quiet) notify("Project saved", result.path);
  return true;
}

// The Save As dialog: link to the media, or put it inside; then the
// native Save dialog. Resolves true once it's saved.
export const saveProjectAs = () => askSaveAs().then((outcome) => outcome === "saved");

/**
 * Save As, saying how it ended: "saved", "canceled" (either dialog), or
 * "failed" (shown).
 * @returns {Promise<"saved" | "canceled" | "failed">}
 */
function askSaveAs() {
  if (!bridge || !hasAudio()) return Promise.resolve("canceled");
  const { saveModeLink: link, saveModeEmbed: inside } = dom;
  link.disabled = !session.linkable;
  (session.embedded || !session.linkable ? inside : link).checked = true;
  dom.saveMediaName.textContent = session.mediaName;
  dom.saveLinkNote.hidden = session.linkable;

  return new Promise((resolve) => {
    dom.saveDialog.returnValue = "";
    dom.saveDialog.addEventListener(
      "close",
      () => {
        if (dom.saveDialog.returnValue !== "save") return resolve("canceled");
        writeProject({ file: null, embed: inside.checked }).then(
          (saved) => resolve(saved ? "saved" : "canceled"),
          (error) => {
            reportError(error);
            resolve("failed");
          },
        );
      },
      { once: true },
    );
    dom.saveDialog.showModal();
    (inside.checked ? inside : link).focus();
  });
}

/** Saves where it was saved before, as it was; the first time, Save As. */
export function saveProject() {
  if (!session.path) return saveProjectAs();
  return writeProject(OPEN_PROJECT).catch((error) => {
    reportError(error);
    return false;
  });
}

export const isSaveDialogOpen = () => dom.saveDialog.open;

/**
 * Saves before the window closes, and says how it ended: "saved" (or there
 * was nothing to save: it can close), "failed" (shown; the main process then
 * asks Save / Don't save / Cancel, so it can still be left) or "canceled"
 * (it stays). What's changed while it's being written is saved too, as in
 * confirmUnsaved.
 *   A file still loading stops first: a save waits for nothing to be
 * loading, and closing means the new file isn't wanted. What's open then is
 * the file from before it (saved as asked), or the new one, which has
 * nothing unsaved.
 * @returns {Promise<"saved" | "canceled" | "failed">}
 */
async function saveToLeave() {
  await stopLoading();
  while (hasUnsaved()) {
    if (!session.path) {
      const outcome = await askSaveAs();
      if (outcome !== "saved") return outcome;
      continue;
    }
    const saved = await writeProject(OPEN_PROJECT);
    if (saved === null) return "canceled";
    if (!saved) return hasAudio() && hasUnsaved() ? "failed" : "saved"; // or nothing to save (any more)
  }
  return "saved";
}

/**
 * Binds saving and opening; resolves once the welcome screen's offer of the
 * last session is in place.
 */
export function bindProject() {
  if (!bridge) return Promise.resolve(); // not in Electron: no saving
  dom.saveButton.hidden = false;
  dom.saveAsButton.hidden = false;
  dom.welcomeProjectFormat.hidden = false;
  onClick(dom.saveButton, saveProject);
  onClick(dom.saveAsButton, saveProjectAs);
  onClick(dom.saveCancel, () => dom.saveDialog.close(""));
  dom.saveForm.addEventListener("submit", (event) => {
    event.preventDefault();
    dom.saveDialog.close("save");
  });

  // Anything the user does may change a section; check afterwards.
  for (const type of ["input", "change", "click", "pointerup", "keyup"])
    window.addEventListener(type, scheduleDirtyCheck, { capture: true });
  marks.on("change", scheduleDirtyCheck);
  beatEvents.on("found", scheduleDirtyCheck);
  tuningEvents.on("applied", scheduleDirtyCheck); // Tuning (src/features/tuning.js)
  // Saving by itself: turned on (with unsaved changes), or playback stopped.
  onPrefsChange("general", () => {
    scheduleAutosave();
    renderTitle(); // saving itself or not: whether being kept is enough
  });
  // The last session holds what is open (or doesn't any more).
  journalEvents.on("kept", ({ state, complete }) => {
    keptState = complete ? state : null;
    renderTitle();
  });
  journalEvents.on("displaced", () => {
    keptState = null;
    renderTitle();
  });
  player.transport.on("state", () => scheduleAutosave());

  // The window is closing, and Save was chosen (or the project saves
  // itself).
  bridge.onSaveThenClose(async () => {
    const end = await saveToLeave().catch((error) => {
      reportError(error);
      return "failed";
    });
    if (end === "saved") bridge.close();
    else if (end === "failed") bridge.saveFailed();
    else bridge.stay();
  });

  return bindLastSession({
    session: () => ({
      mediaUrl: session.mediaUrl,
      unsaved: session.dirty,
      state: bridge && hasAudio() ? dirtyingState() : null,
    }),
    open: openLastSession,
  });
}
