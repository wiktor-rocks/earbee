/* =====================================================================
 * NOTIFICATIONS
 * Every message the app shows, in one place with one look: a stack of
 * cards in the bottom-right corner, just above the transport (the
 * window's corner on the welcome screen). Three kinds:
 *   done    a confirmation: a project saved, a file opened (notify()).
 *           Fades after CONFIG.notifications.showMs. Settings › General ›
 *           Show notifications turns these off.
 *   notice  something works only partly (showNotice in ui/dom.js).
 *   error   something failed (reportError in ui/dom.js).
 * A notice or an error stays until it's closed or the next one replaces
 * it: there's only ever one. A click on any card removes it at once.
 *
 * Every message is also logged, kept between runs in the browser's
 * storage, for Settings › Notifications (features/notification-log.js).
 * So are problems behind the scenes, which never get a card (logProblem;
 * ui/problems.js catches them): the log is the master log a bug report
 * copies. Nothing here throws: a message that can't be shown is only
 * logged to the console.
 * ===================================================================== */

import { CONFIG } from "../config.js";
import { player } from "../context.js";
import { createEmitter } from "../core/emitter.js";
import { appendEntry, mergeEntries, parseLog, storedLog } from "../core/notification-log.js";
import { getPrefs } from "./prefs.js";
import { readStored, store } from "./storage.js";

/** @typedef {import("../core/notification-log.js").NoticeKind} NoticeKind */
/** @typedef {import("../core/notification-log.js").LogKind} LogKind */
/** @typedef {import("../core/notification-log.js").LogEntry} LogEntry */

const LOG_KEY = "earbee.notificationLog";
const MARKS = { done: "✓", notice: "i", error: "!" };

/** @type {HTMLElement | null} */
let host = null;
/** The notice or error showing, if any. @type {HTMLElement | null} */
let standing = null;

function stack() {
  if (host?.isConnected) return host;
  host = document.getElementById("notices");
  if (!host) {
    host = document.createElement("div");
    host.id = "notices";
    host.className = "notices";
    host.setAttribute("aria-live", "polite");
    document.body.append(host);
  }
  return host;
}

/** @param {string} tag @param {string} className @param {string} [text] */
function make(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * A card: the kind's mark, the text, and `detail` (e.g. a file's path) on
 * a second line. A click anywhere on it removes it.
 * @param {NoticeKind} kind @param {string} text @param {string} [detail]
 */
function card(kind, text, detail) {
  const toast = make("div", `toast toast-${kind}`);
  toast.dataset.kind = kind;
  if (kind === "error") toast.setAttribute("role", "alert");
  const body = make("div", "toast-body");
  body.append(make("span", "toast-text", text));
  if (detail) body.append(make("small", "toast-detail", detail));
  toast.append(make("span", "toast-mark", MARKS[kind]), body);
  if (kind !== "done") {
    const close = make("button", "toast-close icon-button", "×");
    close.setAttribute("type", "button");
    close.setAttribute("aria-label", "Close");
    toast.append(close);
  }
  toast.addEventListener("click", () => remove(toast));
  return toast;
}

/** At once: a click shouldn't wait for an animation. @param {HTMLElement} toast */
function remove(toast) {
  toast.remove();
  if (toast === standing) standing = null;
}

/** With a short fade, when its time is up. @param {HTMLElement} toast */
function fadeOut(toast) {
  if (!toast.isConnected || toast.classList.contains("leaving")) return;
  toast.classList.add("leaving");
  // After the fade (none with reduced motion, so also on a timer).
  toast.addEventListener("transitionend", () => remove(toast), { once: true });
  setTimeout(() => remove(toast), 400);
}

// At most CONFIG.notifications.max cards: the oldest confirmations give
// way (never the notice or error).
function trim() {
  const shown = [...stack().querySelectorAll(".toast:not(.leaving)")];
  let extra = shown.length - CONFIG.notifications.max;
  for (const old of shown) {
    if (extra <= 0) break;
    if (old === standing) continue;
    remove(/** @type {HTMLElement} */ (old));
    extra--;
  }
}

/* ---------- The log ---------- */

// One log for every window, in the browser's storage: each page adds its
// own new entries to it (`pending`, as they came) when it stores, reading
// it again first, and never writes back a copy of its own, which would
// take out what another window had stored meanwhile. `log` is what this
// page shows: the stored log as last read, with `pending` in it; read
// again when another window stores (the storage event).
const changes = createEmitter();
/** @type {LogEntry[] | null} */
let log = null;
/** @type {LogEntry[]} */
let pending = [];

const readLog = () => parseLog(readStored(LOG_KEY), CONFIG.notifications.logMax);
const loadLog = () => (log ??= mergeEntries(readLog(), pending, CONFIG.notifications.logMax));

// Written to storage at once for an error (the page may be about to
// crash), but once a second at most: errors that keep coming wait like
// anything else. Anything else waits a moment, so a burst is one write,
// and while playing waits for a pause, errors too: storing the log (up to
// a megabyte of text, on the page's main thread) would take its time from
// playback, and a warning that keeps coming would do it every second. (A
// page that crashes while playing loses what waits, but the main process's
// log, electron/main-log.js, still says why it crashed.) Leaving the page
// writes what's waiting. What's stored is at most
// CONFIG.notifications.storeMax characters (storedLog): a full storage
// would keep nothing new.
let storeTimer = 0;
let errorSaved = -Infinity; // when an error was last written at once
function save() {
  clearTimeout(storeTimer);
  storeTimer = 0;
  log = mergeEntries(readLog(), pending, CONFIG.notifications.logMax);
  pending = [];
  store(LOG_KEY, storedLog(log, CONFIG.notifications.storeMax));
}
function saveWhenPaused() {
  storeTimer = 0;
  if (player.transport?.playing) saveSoon();
  else save();
}
function saveSoon() {
  storeTimer ||= setTimeout(saveWhenPaused, CONFIG.notifications.saveAfterMs);
}
window.addEventListener("pagehide", () => pending.length && save());
// Another window stored the log (or cleared it): read again when next shown.
window.addEventListener("storage", (event) => {
  if (event.key !== LOG_KEY && event.key !== null) return; // (null: all storage cleared)
  log = null;
  changes.emit("change");
});

/** @param {string} text @param {number} max */
const clip = (text, max) => (text.length > max ? `${text.slice(0, max)}…` : text);

/**
 * Adds an entry to the log (no card).
 * @param {{ kind: LogKind, text: string, detail?: string, time?: number }} entry
 */
export function logEntry({ kind, text, detail, time = Date.now() }) {
  try {
    /** @type {LogEntry} */
    const next = { time, kind, text: clip(String(text), CONFIG.notifications.textMax) };
    if (detail) next.detail = clip(String(detail), CONFIG.notifications.detailMax);
    log = appendEntry(loadLog(), next, CONFIG.notifications.logMax);
    pending = [...pending, next].slice(-CONFIG.notifications.logMax);
    const atOnce = kind === "error" && !player.transport?.playing;
    if (atOnce && Date.now() - errorSaved >= CONFIG.notifications.saveAfterMs) {
      errorSaved = Date.now();
      save();
    } else saveSoon();
    changes.emit("change");
  } catch (error) {
    console.warn("Couldn't log a notification:", error);
  }
}

/** @param {LogKind} kind @param {string} text @param {string} [detail] */
const record = (kind, text, detail) => logEntry({ kind, text, detail });

/**
 * A problem behind the scenes: logged for Settings › Notifications, never
 * shown as a card.
 * @param {string} text
 * @param {string} [detail]
 */
export const logProblem = (text, detail) => record("warning", text, detail);

/**
 * Oldest first. `fresh`: read from storage again first (Copy, a bug
 * report: what the other windows have stored too, even if this page
 * missed their storage event).
 * @param {{ fresh?: boolean }} [options]
 * @returns {readonly LogEntry[]}
 */
export function notificationLog({ fresh = false } = {}) {
  if (fresh) log = null;
  return loadLog();
}

/** Empties the log, every window's (they hear of it through the storage event). */
export function clearNotificationLog() {
  clearTimeout(storeTimer);
  storeTimer = 0;
  log = [];
  pending = [];
  store(LOG_KEY, storedLog(log, CONFIG.notifications.storeMax));
  changes.emit("change");
}

/** @param {() => void} listener @returns {() => void} unsubscribe */
export const onLogChange = (listener) => changes.on("change", listener);

/* ---------- Showing them ---------- */

/**
 * A confirmation that something worked, with `detail` (e.g. a file's
 * path) on a second line.
 * @param {string} text
 * @param {string} [detail]
 */
export function notify(text, detail) {
  record("done", text, detail);
  try {
    if (getPrefs("general")?.notifications === false) return;
    const toast = card("done", text, detail);
    // Above the notice or error, which stays at the bottom.
    if (standing?.isConnected) stack().insertBefore(toast, standing);
    else stack().append(toast);
    trim();
    setTimeout(() => fadeOut(toast), CONFIG.notifications.showMs);
  } catch (error) {
    console.warn("Couldn't show a notification:", error);
  }
}

/**
 * The notice or error, in place of the one showing; empty `text` only
 * removes that one (a load that went fine clears an earlier problem).
 * `detail` goes only to the log (an error's stack), not on the card.
 * @param {string} text
 * @param {"notice" | "error"} kind
 * @param {string} [detail]
 */
export function showMessage(text, kind, detail) {
  try {
    if (standing) remove(standing);
    if (!text) return;
    record(kind, text, detail);
    standing = card(kind, text);
    stack().append(standing);
    trim();
  } catch (error) {
    console.warn("Couldn't show a message:", error, text);
  }
}
