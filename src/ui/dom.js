/* =====================================================================
 * UI: ELEMENTS, MESSAGES, RENDERING
 * Element lookups, generated markup, and render functions. Rendering
 * only reads state; it never changes it.
 * ===================================================================== */

import { CONFIG } from "../config.js";
import { beats, hasAudio, player, settings, totalSemitones } from "../context.js";
import { AppError } from "../core/errors.js";
import { focusPresetFor } from "../core/focus.js";
import { formatPitchTotal, formatSpeed, formatStepSize, formatTrackTime, noteName } from "../core/format.js";
import { describe } from "../core/notification-log.js";
import { keyTitle } from "./key-layout.js";
import { quietly } from "./problems.js";
import { showMessage } from "./toast.js";

/** @param {string} id */
export const $ = (id) => document.getElementById(id);

export const dom = {
  welcome: $("welcome"),
  welcomeOpen: $("welcomeOpen"),
  welcomeDownload: $("welcomeDownload"),
  welcomeProjectFormat: $("welcomeProjectFormat"),
  welcomeSession: $("welcomeSession"),
  welcomeSessionList: $("welcomeSessionList"),
  welcomeRecent: $("welcomeRecent"),
  welcomeRecentLists: $("welcomeRecentLists"),
  welcomeRecentClear: $("welcomeRecentClear"),
  recentMenuButton: $("recentMenuButton"),
  fileMenuRecent: $("fileMenuRecent"),
  welcomeDropText: $("welcomeDropText"),
  dropOverlayText: $("dropOverlayText"),
  loadingScreen: $("loadingScreen"),
  loadingStatus: $("loadingStatus"),
  loadingFileName: $("loadingFileName"),
  loadingCancel: $("loadingCancel"),
  app: $("app"),
  loadingOverlay: $("loadingOverlay"),
  overlayStatus: $("overlayStatus"),
  overlayTitle: $("overlayTitle"),
  overlayCancel: $("overlayCancel"),
  fileMenuButton: $("fileMenuButton"),
  fileMenu: $("fileMenu"),
  openButton: $("openButton"),
  downloadButton: $("downloadButton"),
  saveButton: $("saveButton"),
  saveAsButton: $("saveAsButton"),
  saveDialog: /** @type {HTMLDialogElement} */ ($("saveDialog")),
  saveForm: /** @type {HTMLFormElement} */ ($("saveForm")),
  saveModeLink: /** @type {HTMLInputElement} */ ($("saveModeLink")),
  saveModeEmbed: /** @type {HTMLInputElement} */ ($("saveModeEmbed")),
  saveMediaName: $("saveMediaName"),
  saveLinkNote: $("saveLinkNote"),
  saveCancel: $("saveCancel"),
  downloadDialog: /** @type {HTMLDialogElement} */ ($("downloadDialog")),
  downloadForm: /** @type {HTMLFormElement} */ ($("downloadForm")),
  downloadUrl: /** @type {HTMLInputElement} */ ($("downloadUrl")),
  downloadClose: $("downloadClose"),
  downloadVideoLabel: $("downloadVideoLabel"),
  downloadQuality: /** @type {HTMLSelectElement} */ ($("downloadQuality")),
  downloadFolder: $("downloadFolder"),
  downloadSubmit: $("downloadSubmit"),
  downloadChapters: /** @type {HTMLInputElement} */ ($("downloadChapters")),
  searchSource: /** @type {HTMLSelectElement} */ ($("searchSource")),
  searchStatus: $("searchStatus"),
  searchHistory: $("searchHistory"),
  searchHistoryList: $("searchHistoryList"),
  searchHistoryClear: /** @type {HTMLButtonElement} */ ($("searchHistoryClear")),
  searchResults: $("searchResults"),
  searchMore: /** @type {HTMLButtonElement} */ ($("searchMore")),
  fileInput: /** @type {HTMLInputElement} */ ($("file")),
  fileInfo: $("fileInfo"),
  fileName: $("fileName"),
  fileMeta: $("fileMeta"),
  trackTime: $("trackTime"),
  loopInfo: $("loopInfo"),
  loopClear: /** @type {HTMLButtonElement} */ ($("loopClear")),
  playButton: /** @type {HTMLButtonElement} */ ($("play")),
  playLabel: $("playLabel"),
  stopButton: /** @type {HTMLButtonElement} */ ($("stop")),
  stepBackButton: /** @type {HTMLButtonElement} */ ($("stepBack")),
  stepForwardButton: /** @type {HTMLButtonElement} */ ($("stepForward")),
  stepSize: $("stepSize"),
  beatInfo: $("beatInfo"),
  beatMenu: $("beatMenu"),
  startPointButton: $("startPoint"),
  stopPointButton: $("stopPoint"),
  speedChips: $("speedChips"),
  speedChipsAll: $("speedChipsAll"),
  pitchValue: $("pitchValue"),
  resetPitchButton: $("resetPitch"),
  eqSection: $("eqSection"),
  eqKnobs: $("eqKnobs"),
  eqFocusChips: $("eqFocusChips"),
  eqFocusKnobs: $("eqFocusKnobs"),
  eqFocusSummary: $("eqFocusSummary"),
  eqToggle: $("eqToggle"),
  resetEqButton: $("resetEq"),
  shortcutList: $("shortcutList"),
  shortcutsDialog: /** @type {HTMLDialogElement} */ ($("shortcutsDialog")),
  shortcutsClose: $("shortcutsClose"),
  helpButton: $("helpButton"),
  sidebarToggle: $("sidebarToggle"),
  sidebar: $("sidebar"),
  panel: $("panel"),
  workspace: $("workspace"),
  marksList: $("marksList"),
  marksEmpty: $("marksEmpty"),
  marksCount: $("marksCount"),
  addPointButton: $("addPoint"),
  addRegionButton: $("addRegion"),
};

// The few next to the speed knob, and all of them in its "…" popover.
// "Off" and a chip per Focus preset, in the EQ popover.
export const focusChips = () => /** @type {HTMLButtonElement[]} */ ([...dom.eqFocusChips.children]);
export const speedChips = () =>
  /** @type {HTMLButtonElement[]} */ ([...dom.speedChips.children, ...dom.speedChipsAll.children]);
const transportButtons = () => [dom.playButton, dom.stopButton, dom.stepBackButton, dom.stepForwardButton];

/* ---------- Errors and notices ---------- */

// Problems, in the notifications' stack (ui/toast.js): an error means
// something failed; a notice means something works only partly. Either
// stays until it's closed or the next one replaces it. Confirmations that
// something worked are notify() there.
export const showNotice = (text) => showMessage(text, "notice");
export const clearMessage = () => showMessage("", "notice");

// The card has the short text; the log (Settings › Notifications) also
// the stack and causes, for a bug report. Its console.error is quiet, so
// the log doesn't have it twice (ui/problems.js).
export function reportError(error) {
  quietly(() => console.error(error));
  const text = error instanceof AppError ? error.message : `Something went wrong: ${error?.message ?? error}`;
  showMessage(text, "error", describe(error));
}

// Wraps an event handler so its failures are shown instead of dropped.
export const guarded =
  (handler) =>
  (...args) =>
    Promise.resolve()
      .then(() => handler(...args))
      .catch(reportError);

/* ---------- Renderers ---------- */

// The one place that turns the transport state into UI.
export function renderTransportState(state) {
  dom.playLabel.textContent = state === "playing" ? "Pause" : "Play";
  dom.playButton.classList.toggle("playing", state === "playing");
  for (const button of transportButtons()) button.disabled = state === "empty";
}

// The position large, its milliseconds dimmer, the duration after it
// smaller ("1:05" ".250" " / 3:41.000").
const timeParts = {
  position: element("span", { className: "time-position" }),
  fraction: element("span", { className: "time-fraction" }),
  total: element("span", { className: "time-total" }),
};
export function renderTrackTime(position) {
  if (!timeParts.position.isConnected)
    dom.trackTime.replaceChildren(timeParts.position, timeParts.fraction, timeParts.total);
  const shown = formatTrackTime(position);
  const dot = shown.lastIndexOf(".");
  const [whole, fraction] = [shown.slice(0, dot), shown.slice(dot)];
  if (timeParts.position.textContent !== whole) timeParts.position.textContent = whole;
  if (timeParts.fraction.textContent !== fraction) timeParts.fraction.textContent = fraction;
  const total = ` / ${formatTrackTime(player.transport.duration)}`;
  if (timeParts.total.textContent !== total) timeParts.total.textContent = total;
}

// The step readout in the transport bar (the step buttons show arrows).
export function renderStepSize() {
  const { stepSize } = settings;
  dom.stepSize.textContent = typeof stepSize === "string" ? `Step 1 ${stepSize}` : `Step ${formatStepSize(stepSize)} s`;
}

// The beats button in the side panel: it finds them, then shows their
// progress, then the tempo (and the tempo heard, at another speed, and
// the progress while the model fills in the rest); dimmed while their
// lines are hidden. Its tooltip says which finder found them.
export function renderBeatInfo() {
  const chip = dom.beatInfo;
  chip.hidden = !hasAudio();
  chip.classList.toggle("disabled", beats.status === "found" && !beats.shown);
  if (beats.status === "finding") {
    chip.textContent = `♩ Finding the beats ${Math.floor(beats.progress * 100)} %`;
    keyTitle(chip, "Finding the beats ({key:beats.find} to stop)");
  } else if (beats.status === "found") {
    const bpm = Math.round(beats.bpm);
    const heard =
      settings.speed === 1 ? "" : `${Math.round(beats.bpm * settings.speed)} at ${formatSpeed(settings.speed)}`;
    const filling = beats.complete ? "" : ` · ${Math.floor(beats.progress * 100)} %`;
    chip.textContent = `♩ ${bpm} BPM${heard && ` · ${heard}`}${filling}`;
    const by =
      beats.method === "model"
        ? beats.complete
          ? "Found by the beat model"
          : "Found so far by the beat model, which is still going through the rest of the track"
        : "Found by the simple beat finder (no bars)";
    keyTitle(
      chip,
      `About ${bpm} beats per minute${heard && ` (${heard})`}. ${by}. Click for the beats menu; {key:beats.find} ${beats.shown ? "hides" : "shows"} the beat lines.`,
    );
  } else if (beats.status === "none") {
    chip.textContent = "♩ No steady beat";
    keyTitle(chip, "No steady beat was found in this track");
  } else {
    chip.textContent = "♩ Find the beats";
    keyTitle(
      chip,
      "Find the beats: lines on the waveform, the tempo, and {key:step.back} / {key:step.forward} stepping by beats ({key:beats.find})",
    );
  }
}

// The loop readout, in the side panel's Loop section; dimmed while the
// loop is off. Kept short (↻, like the ▶ and ■ chips); the tooltip has it
// in full in case the chip is cut off. Its ✕ shows with it, on or off.
export function renderLoopInfo(region) {
  dom.loopInfo.hidden = !region;
  dom.loopClear.hidden = !region;
  if (!region) return;
  const start = formatTrackTime(region.start);
  const end = formatTrackTime(region.end);
  dom.loopInfo.textContent = `↻ ${start}–${end}`;
  const name = `Loop ${start} – ${end}${region.enabled ? "" : " (off)"}`;
  dom.loopInfo.title = `${name}: click to go to its start`;
  dom.loopInfo.setAttribute("aria-label", name); // without the ↻
  dom.loopInfo.classList.toggle("disabled", !region.enabled);
}

export function renderSpeedChips() {
  for (const chip of speedChips()) {
    chip.classList.toggle("active", Number(chip.dataset.speed) === settings.speed);
  }
}

export function renderPitchTotal() {
  dom.pitchValue.textContent = formatPitchTotal(totalSemitones());
}

export function renderEqEnabled() {
  dom.eqToggle.textContent = settings.eqEnabled ? "On" : "Off";
  dom.eqToggle.setAttribute("aria-pressed", String(settings.eqEnabled));
  dom.eqSection.classList.toggle("bypassed", !settings.eqEnabled);
}

// The Focus's chip (its preset, "Off", or none for a custom range) and,
// under the EQ's title in the side panel, its name and notes while it cuts.
export function renderFocus() {
  const { range, presets } = CONFIG.eq.focus;
  const { eqFocusLow: low, eqFocusHigh: high } = settings;
  const off = low === range.min && high === range.max;
  const preset = focusPresetFor(low, high, presets);
  for (const chip of focusChips()) {
    chip.classList.toggle("active", chip.dataset.focus === (off ? "off" : preset?.id));
  }
  dom.eqFocusSummary.hidden = off;
  dom.eqFocusSummary.textContent = `${preset?.label ?? "Custom"} · ${noteName(low)}–${noteName(high)}`;
}

// Shows that `name` (a file, or a link being downloaded) is loading, or
// (null) that loading is over.
//   First file: the loading screen replaces the welcome screen. The player
//     may be shown underneath during the load (showPlayer() runs before the
//     waveform draws, so it can measure itself); the opaque screen hides it.
//   Later files: a translucent overlay over the player.
// Whatever is underneath is inert, so it can't be clicked, focused or typed into.
export function setLoading(name) {
  const busy = name !== null;
  dom.app.inert = busy;
  setLoadingStatus("Loading");
  dom.overlayTitle.textContent = "";

  if (busy && dom.app.hidden) {
    dom.loadingFileName.textContent = name;
    dom.welcome.hidden = true;
    dom.loadingScreen.hidden = false;
    return;
  }
  dom.loadingOverlay.hidden = !busy;
  if (busy) return;

  dom.loadingScreen.hidden = true;
  // The first file failed: back to the welcome screen, which shows the error.
  if (dom.app.hidden && dom.welcome.hidden) {
    dom.welcome.hidden = false;
    dom.welcomeOpen.focus();
  }
}

// What the loading screen and overlay say ("Downloading… 42 %"), and
// whether they offer Cancel (only while downloading).
export function setLoadingStatus(text, cancelable = false) {
  dom.loadingStatus.textContent = text;
  dom.overlayStatus.textContent = text;
  dom.loadingCancel.hidden = !cancelable;
  dom.overlayCancel.hidden = !cancelable;
}

// Swaps the welcome screen for the player, once, when the first file loads
// (under the loading screen, which setLoading(null) then removes).
export function showPlayer() {
  dom.welcome.hidden = true;
  dom.app.hidden = false;
}

/* ---------- Generated markup and handlers ---------- */

export function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// A click handler whose failures are shown to the user (see guarded).
export const onClick = (target, handler) => target.addEventListener("click", guarded(handler));
