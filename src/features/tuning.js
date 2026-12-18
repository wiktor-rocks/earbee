/* =====================================================================
 * TUNING
 * Tuning the song to your instrument, on demand: the Pitch section's Tune
 * button (or T) measures how far the song's notes sit from A = 440 Hz,
 * then sets Fine so that it plays at the A on the "Tune to" knob beside
 * the button (440 Hz at first; 432, 442, whatever your instrument is
 * tuned to). The knob works like the others: drag, the wheel, the arrow
 * keys, or a double-click on its value to type one.
 *
 *   1. A worker (audio/tuning-worker.js) decodes the whole song again and
 *      measures it (core/tuning.js): a few seconds, off the page's main
 *      thread, one worker, so playback carries on as it was. The button
 *      shows how far it's got; a second click (or T) stops it.
 *   2. Fine (the cents, −50 … 50) is set to bring the song to that A;
 *      Semitones isn't touched, so a shift you've set stays. A
 *      notification says where the song was and what Fine is now.
 *   3. What was measured is kept for the open song, so changing the A
 *      and tuning again is instant. A new file forgets it.
 * If the song has too few clear notes (drums, speech, noise), it says it
 * couldn't tell and changes nothing.
 *
 * The A is your instrument's, not the song's: it's remembered between
 * runs (src/ui/storage.js), not saved in projects. Fine itself is saved
 * with the other sound settings, as always.
 *
 * Self-contained: this file, core/tuning.js, audio/tuning-worker.js, and
 * the lines marked "Tuning (" (app.js, open-file.js, project/index.js,
 * project/last-session.js, index.html, config.js, style.css). With CONFIG.tuning.enabled off, the button and
 * the knob are removed and nothing else happens.
 *
 *   bindTuning()       wires the button and the knob (once, at startup)
 *   resetTuning(media) a new file is open: a measurement stops, and what
 *                      was measured is forgotten
 *   tune()             the button and T: measure (or use what was), then
 *                      set Fine; while measuring, stop
 * ===================================================================== */

import { CONFIG } from "../config.js";
import { createEmitter } from "../core/emitter.js";
import { formatSigned } from "../core/format.js";
import { correctionCents, trackReference } from "../core/tuning.js";
import { bindTypedReadout, setSetting } from "../ui/controls.js";
import { $, guarded, onClick, showNotice } from "../ui/dom.js";
import { keyTitle } from "../ui/key-layout.js";
import { buildKnob, snapToStep } from "../ui/knob.js";
import { readStored, store } from "../ui/storage.js";
import { notify } from "../ui/toast.js";

const REFERENCE_KEY = "earbee.tuningReference";

// "applied": Fine was set, maybe a while after the click (once measured),
// so the project and the last session check for changes
// (features/project/index.js, last-session.js).
export const tuningEvents = createEmitter();

// Why measuring failed, by the worker's error kind (decode-worker.js).
const FAILURES = {
  "cannot-decode": "its format can't be read for that",
  "no-audio": "it has no sound",
  "out-of-memory": "there isn't enough memory",
};

/** @type {import("../core/media.js").Media | null} */
let media = null; // the open song's, to read again
/** @type {{ offsetCents: number, name: string } | null} */
let measured = null; // the open song's tuning, once measured
/** @type {Worker | null} */
let worker = null; // while measuring
let run = 0; // counts measurements; one that's no longer the latest is ignored

const button = () => /** @type {HTMLButtonElement} */ ($("tune"));

let reference = CONFIG.tuning.reference.initial; // Hz, the A on the knob
/** @type {{ render: (value: number) => void } | null} */
let knob = null;

const hertz = (value) => `${Math.round(value * 10) / 10}`;
const formatReference = (value) => `A = ${hertz(value)} Hz`;

// A new A on the knob: within its range, on its step; shown, and
// remembered between runs.
function setReference(value) {
  reference = snapToStep(Number(value), CONFIG.tuning.reference);
  const input = /** @type {HTMLInputElement} */ ($("tuneReference"));
  input.value = String(reference);
  knob?.render(reference);
  $("tuneReferenceValue").textContent = formatReference(reference);
  store(REFERENCE_KEY, String(reference));
}

/** @param {number | null} fraction How far a measurement has got; null: none running. */
function render(fraction) {
  const tuneButton = button();
  const busy = fraction !== null;
  tuneButton.classList.toggle("loading", busy);
  tuneButton.textContent = busy ? `Tuning ${Math.floor(fraction * 100)} %` : "Tune";
  keyTitle(
    tuneButton,
    busy
      ? "Measuring the song's tuning: click to stop ({key:tune})"
      : "Measure the song's tuning and set Fine so it plays at this A ({key:tune})",
  );
}

function stop() {
  run++;
  worker?.terminate();
  worker = null;
  render(null);
}

// Where the song is: "is at A = 440 Hz", or "is at about A = 446.1 Hz,
// 24 cents sharp".
function whereItIs(offsetCents) {
  const cents = Math.round(offsetCents);
  if (cents === 0) return "is at A = 440 Hz";
  const amount = `${Math.abs(cents)} ${Math.abs(cents) === 1 ? "cent" : "cents"} ${cents > 0 ? "sharp" : "flat"}`;
  return `is at about A = ${hertz(trackReference(offsetCents))} Hz, ${amount}`;
}

/** @param {{ offsetCents: number, name: string }} found */
function apply({ offsetCents, name }) {
  const a = reference;
  const cents = correctionCents(offsetCents, a);
  setSetting("cents", cents);
  tuningEvents.emit("applied");
  notify(
    `“${name}” ${whereItIs(offsetCents)}. Tuned to A = ${hertz(a)} Hz: Fine is now ${formatSigned(cents, " ct")}.`,
  );
}

function measure() {
  const id = ++run;
  const name = media.name;
  const measuring = new Worker(new URL("../audio/tuning-worker.js", import.meta.url), { type: "module" });
  worker = measuring;
  render(0);

  const finish = () => {
    clearTimeout(timer);
    measuring.terminate();
    if (id !== run) return false;
    worker = null;
    render(null);
    return true;
  };
  /** @param {{ kind?: string, message?: string }} failure */
  const fail = (failure) => {
    if (finish()) {
      const why = FAILURES[failure.kind] ?? failure.message ?? "something went wrong";
      showNotice(`Couldn't measure the tuning of “${name}”: ${why}.`);
    }
  };
  // A worker that never answers would leave the button at 0 %.
  let timer = setTimeout(() => fail({ message: "it didn't start" }), CONFIG.tuning.startTimeoutMs);

  measuring.addEventListener("error", (event) => {
    event.preventDefault();
    fail({ message: event.message || "the tuning meter stopped" });
  });
  measuring.addEventListener("message", ({ data }) => {
    if (id !== run) return;
    clearTimeout(timer); // it has started
    if (data.type === "progress") render(data.fraction);
    else if (data.type === "error") fail(data);
    else if (data.type === "result" && finish()) {
      if (data.offsetCents === null) {
        showNotice(`Couldn't tell the tuning of “${name}”: it has too few clear notes. Fine is as it was.`);
        return;
      }
      measured = { offsetCents: data.offsetCents, name };
      apply(measured);
    }
  });
  measuring.postMessage({ type: "measure", media, options: CONFIG.tuning });
}

export function tune() {
  if (!CONFIG.tuning.enabled || !media) return;
  if (worker) stop();
  else if (measured) apply(measured);
  else measure();
}

/**
 * A new song (or none): stops a measurement, forgets what was measured,
 * and remembers `next` to measure.
 * @param {import("../core/media.js").Media | null} next
 */
export function resetTuning(next) {
  if (!CONFIG.tuning.enabled) return;
  stop();
  media = next;
  measured = null;
}

export function bindTuning() {
  if (!CONFIG.tuning.enabled) {
    $("tuneRow")?.remove();
    return;
  }
  const range = CONFIG.tuning.reference;
  const input = /** @type {HTMLInputElement} */ ($("tuneReference"));
  Object.assign(input, { min: String(range.min), max: String(range.max), step: String(range.step) });
  // The arc starts from 440 Hz, as the pitch knobs' start from 0.
  knob = buildKnob(input, { range, centred: true, onInput: guarded(setReference) });
  input.addEventListener(
    "input",
    guarded(() => setReference(input.value)),
  );
  // Typed: "432", "432.5 Hz", "A = 442" (the text before the number is
  // left out).
  bindTypedReadout($("tuneReferenceValue"), {
    value: () => reference,
    set: setReference,
    parse: (text) => Number.parseFloat(text.replace(",", ".").replace(/^[^\d.]*/, "")),
  });
  const stored = Number.parseFloat(readStored(REFERENCE_KEY) ?? "");
  setReference(Number.isFinite(stored) ? stored : range.initial);
  render(null);
  onClick(button(), tune);
}
