/* =====================================================================
 * SETTING CONTROLS
 * Every slider-backed setting is one entry in SLIDERS, shown as a knob
 * (ui/knob.js) over its range input. setSetting() clamps the value,
 * stores it, updates the slider, knob and readout, then runs the entry's
 * onChange to apply it.
 * ===================================================================== */

import { CONFIG } from "../config.js";
import { barLength, beatLength, eqGains, player, settings, totalSemitones } from "../context.js";
import { formatBalance } from "../core/balance.js";
import { stepSizes } from "../core/beats.js";
import { focusCutoffs, noteNumber } from "../core/focus.js";
import {
  clamp,
  formatFrequency,
  formatGain,
  formatPercent,
  formatSigned,
  formatSpeed,
  noteName,
} from "../core/format.js";
import {
  $,
  dom,
  renderBeatInfo,
  element,
  focusChips,
  guarded,
  onClick,
  renderEqEnabled,
  renderFocus,
  renderPitchTotal,
  renderSpeedChips,
  renderStepSize,
  speedChips,
} from "./dom.js";
import { buildKnob, snapToStep } from "./knob.js";

/* ---------- Generated controls ---------- */

// The dock's few next to the speed knob, and every preset in its "…"
// popover.
export function buildSpeedChips() {
  const chip = (speed) => {
    const button = element("button", { type: "button", className: "chip" }, `${speed}×`);
    button.dataset.speed = speed;
    return button;
  };
  dom.speedChips.append(...CONFIG.speed.dockPresets.map(chip));
  dom.speedChipsAll.append(...CONFIG.speed.presets.map(chip));
}

// A knob cell: the knob over its name (and `detail`, e.g. its frequency)
// and its value.
const knobCell = (id, label, detail) =>
  element(
    "div",
    { className: "knob-cell" },
    element("input", { id, type: "range" }),
    element(
      "div",
      { className: "knob-text" },
      element("label", { htmlFor: id }, label, ...(detail ? [element("small", {}, detail)] : [])),
      element("output", { id: `${id}Value`, className: "knob-value" }),
    ),
  );

// The EQ popover's controls: the Focus's chips ("Off" and one per preset)
// and its two knobs, then a knob per band.
export function buildEqKnobs() {
  const chip = (id, label) => {
    const button = element("button", { type: "button", className: "chip" }, label);
    button.dataset.focus = id;
    return button;
  };
  dom.eqFocusChips.append(
    chip("off", "Off"),
    ...CONFIG.eq.focus.presets.map((preset) => chip(preset.id, preset.label)),
  );
  dom.eqFocusKnobs.append(knobCell("eqFocusLow", "Lowest"), knobCell("eqFocusHigh", "Highest"));
  for (const band of CONFIG.eq.bands) {
    dom.eqKnobs.append(knobCell(band.id, band.label, formatFrequency(band.frequency)));
  }
}

/* ---------- Sliders and settings ---------- */

function applyEq() {
  player.engine.setEq(eqGains(), settings.eqEnabled);
}

// The Focus's cutoffs follow the pitch shift, so it keeps the same notes
// of the original (core/focus.js).
function applyFocus() {
  const { eqFocusLow: low, eqFocusHigh: high } = settings;
  player.engine.setFocus(focusCutoffs({ low, high, range: CONFIG.eq.focus.range, semitones: totalSemitones() }));
  renderFocus();
}

function applyPitch() {
  renderPitchTotal();
  player.transport.retune();
  applyFocus();
}

// A note typed as "E2", "f#3" or "Bb1" (or its MIDI number); NaN if neither.
function parseNote(text) {
  const name = text.trim().replace(/^[a-g]/, (letter) => letter.toUpperCase());
  try {
    return noteNumber(name);
  } catch {
    return Number.parseFloat(text);
  }
}

/**
 * A setting controlled by a range input (see SLIDERS).
 * @typedef {object} SliderSpec
 * @property {string} inputId The <input type="range">.
 * @property {string} readoutId The element showing the formatted value.
 * @property {{ min: number, max: number, step: number, initial: number }} range From CONFIG.
 * @property {(value: number) => string} format
 * @property {() => void} onChange Applies the new value (audio, other UI).
 * @property {boolean} [centred] Its knob's arc starts from the default, not the minimum.
 * @property {{ text: (value: number) => string, parse: (text: string) => number }} [typed]
 *   How its value is shown and read when typed (default: the number itself).
 */

/** @type {Record<string, SliderSpec>} */
const SLIDERS = {
  speed: {
    inputId: "speed",
    readoutId: "speedValue",
    range: CONFIG.speed,
    format: formatSpeed,
    onChange: () => {
      renderSpeedChips();
      renderBeatInfo(); // the tempo heard
      player.transport.retune();
    },
  },
  volume: {
    inputId: "volume",
    readoutId: "volumeValue",
    range: CONFIG.volume,
    format: formatPercent,
    onChange: () => player.engine.setVolume(settings.volume / 100),
  },
  balance: {
    inputId: "balance",
    readoutId: "balanceValue",
    range: CONFIG.balance,
    format: formatBalance,
    onChange: () => player.engine.setBalance(settings.balance),
    centred: true,
  },
  semitones: {
    inputId: "semitoneShift",
    readoutId: "semitoneValue",
    range: CONFIG.semitones,
    format: (value) => formatSigned(value, " st"),
    onChange: applyPitch,
    centred: true,
  },
  cents: {
    inputId: "centShift",
    readoutId: "centValue",
    range: CONFIG.cents,
    format: (value) => formatSigned(value, " ct"),
    onChange: applyPitch,
    centred: true,
  },
  // One per EQ band; their knob cells are generated by buildEqKnobs().
  ...Object.fromEntries(
    CONFIG.eq.bands.map((band) => [
      band.id,
      {
        inputId: band.id,
        readoutId: `${band.id}Value`,
        range: CONFIG.eq.gain,
        format: formatGain,
        onChange: applyEq,
        centred: true,
      },
    ]),
  ),
  // The Focus's two ends, as notes. One end pushes the other along rather
  // than pass it.
  eqFocusLow: {
    inputId: "eqFocusLow",
    readoutId: "eqFocusLowValue",
    range: { ...CONFIG.eq.focus.range, initial: CONFIG.eq.focus.range.min },
    format: noteName,
    typed: { text: noteName, parse: parseNote },
    onChange: () => {
      if (settings.eqFocusHigh < settings.eqFocusLow) setSetting("eqFocusHigh", settings.eqFocusLow);
      applyFocus();
    },
  },
  eqFocusHigh: {
    inputId: "eqFocusHigh",
    readoutId: "eqFocusHighValue",
    range: { ...CONFIG.eq.focus.range, initial: CONFIG.eq.focus.range.max },
    format: noteName,
    typed: { text: noteName, parse: parseNote },
    onChange: () => {
      if (settings.eqFocusLow > settings.eqFocusHigh) setSetting("eqFocusLow", settings.eqFocusHigh);
      applyFocus();
    },
  },
};

const sliderInput = (slider) => /** @type {HTMLInputElement} */ ($(slider.inputId));

// Each setting's knob (by SLIDERS key), made by initSliders.
/** @type {Map<string, { render: (value: number) => void }>} */
const knobs = new Map();

/**
 * @param {string} key A key of SLIDERS (and of `settings`).
 * @param {number | string} value Clamped to the slider's range.
 */
export function setSetting(key, value) {
  const slider = SLIDERS[key];
  const { min, max } = slider.range;

  settings[key] = clamp(Number(value), min, max);
  sliderInput(slider).value = String(settings[key]);
  knobs.get(key)?.render(settings[key]);
  $(slider.readoutId).textContent = slider.format(settings[key]);
  slider.onChange();
}

export function setEqEnabled(enabled) {
  settings.eqEnabled = enabled;
  renderEqEnabled();
  applyEq();
}

function resetPitch() {
  setSetting("semitones", CONFIG.semitones.initial);
  setSetting("cents", CONFIG.cents.initial);
}

// Back to the defaults for everything that shapes the sound: speed, pitch,
// volume and EQ (gains and on/off). The step size is how you move around,
// not how it sounds, so it stays.
export function resetSoundSettings() {
  for (const [key, slider] of Object.entries(SLIDERS)) setSetting(key, slider.range.initial);
  setEqEnabled(CONFIG.eq.enabledInitially);
}

// The bands' Reset; the Focus has its own "Off".
function resetEq() {
  for (const band of CONFIG.eq.bands) setSetting(band.id, CONFIG.eq.gain.initial);
}

/**
 * A Focus chip: its preset's range, with the EQ turned on so it's heard;
 * "off" (or an unknown id), the whole range, which cuts nothing.
 * @param {string} id
 */
export function setFocusPreset(id) {
  const { range, presets } = CONFIG.eq.focus;
  const preset = presets.find((candidate) => candidate.id === id);
  setSetting("eqFocusLow", preset ? noteNumber(preset.low) : range.min);
  setSetting("eqFocusHigh", preset ? noteNumber(preset.high) : range.max);
  if (preset) setEqEnabled(true);
}

// The step sizes in order: CONFIG.step.sizes, and "beat" and "bar" among
// them by their lengths while the track's beats (and downbeats) are known.
const currentStepSizes = () => stepSizes(CONFIG.step.sizes, { beat: beatLength(), bar: barLength() });

// ↑ / ↓: the next larger (+1) or smaller (−1) step size; stops at either end.
export function changeStepSize(direction) {
  const sizes = currentStepSizes();
  const index = sizes.indexOf(settings.stepSize);
  setStepSize(sizes[clamp(index + direction, 0, sizes.length - 1)]);
}

// Shift+, / Shift+.: the speed down (−1) or up (+1) by CONFIG.speed.nudge.
// Rounded to it, so steps land exactly on the presets (renderSpeedChips
// compares with ===).
export function nudgeSpeed(direction) {
  const { nudge } = CONFIG.speed;
  const steps = Math.round(settings.speed / nudge) + direction;
  setSetting("speed", Number((steps * nudge).toFixed(10)));
}

// A click on the step size: the next larger (+1) or smaller (−1) one,
// going round from either end.
export function cycleStepSize(direction) {
  const sizes = currentStepSizes();
  const index = sizes.indexOf(settings.stepSize);
  setStepSize(sizes[(index + direction + sizes.length) % sizes.length]);
}

/**
 * One of CONFIG.step.sizes, or "beat" / "bar" while there are beats /
 * downbeats (anything else is ignored).
 * @param {number | "beat" | "bar"} size
 */
export function setStepSize(size) {
  const allowed =
    size === "beat" ? beatLength() !== null : size === "bar" ? barLength() !== null : CONFIG.step.sizes.includes(size);
  if (!allowed) return;
  settings.stepSize = size;
  renderStepSize();
}

// Gives each slider its range from CONFIG and its knob, shows the
// current value and listens for input (the slider's keys, the knob, a
// typed value).
export function initSliders() {
  for (const [key, slider] of Object.entries(SLIDERS)) {
    const input = sliderInput(slider);
    const { min, max, step } = slider.range;
    Object.assign(input, { min: String(min), max: String(max), step: String(step) });
    knobs.set(
      key,
      buildKnob(input, {
        range: slider.range,
        centred: slider.centred,
        onInput: guarded((value) => setSetting(key, value)),
      }),
    );

    setSetting(key, settings[key]);
    input.addEventListener(
      "input",
      guarded(() => setSetting(key, input.value)),
    );
    bindTypedValue(key, slider);
  }
}

/* ---------- Typing a value ---------- */

// A number as shown or typed: "−3 st", "+4.5 dB", "0,75×" → -3, 4.5, 0.75.
const parseTyped = (text) => Number.parseFloat(text.replace("−", "-").replace(",", "."));

// Double-clicking a knob's value swaps in a text field holding just the
// number. Enter (or clicking away) sets it, snapped to the slider's step;
// Escape, or something that isn't a number, leaves the value as it was.
function bindTypedValue(key, slider) {
  bindTypedReadout($(slider.readoutId), {
    value: () => settings[key],
    set: (value) => setSetting(key, snapToStep(value, slider.range)),
    ...slider.typed,
  });
}

/**
 * The same for any knob's value, `readout`, also one that isn't a sound
 * setting (Tuning's A, src/features/tuning.js): set(number) gets what was
 * typed, not yet snapped. `text` turns the value into the field's text and
 * `parse` the text back (by default the number alone, and parseTyped).
 * @param {HTMLElement} readout
 * @param {{ value: () => number, set: (value: number) => void, text?: (value: number) => string, parse?: (text: string) => number }} how
 */
export function bindTypedReadout(readout, { value, set, text = String, parse = parseTyped }) {
  readout.title = "Double-click to type a value";

  readout.addEventListener("dblclick", () => {
    const field = element("input", {
      type: "text",
      className: "knob-value-field",
      value: text(value()),
      ariaLabel: readout.title,
    });
    let done = false;
    const finish = (apply) => {
      if (done) return;
      done = true;
      const typed = parse(field.value);
      field.replaceWith(readout);
      if (apply && Number.isFinite(typed)) set(typed);
    };
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") finish(true);
      else if (event.key === "Escape") finish(false);
      else return;
      event.preventDefault();
      event.stopPropagation();
    });
    field.addEventListener("blur", () => finish(true));
    readout.replaceWith(field);
    field.focus();
    field.select();
  });
}

// The speed and Focus chips, Reset buttons and EQ on/off.
export function bindSettingControls() {
  for (const chip of focusChips()) onClick(chip, () => setFocusPreset(chip.dataset.focus));
  for (const chip of speedChips()) {
    onClick(chip, () => {
      setSetting("speed", chip.dataset.speed);
      /** @type {HTMLElement | null} */ (chip.closest("[popover]"))?.hidePopover();
    });
  }

  onClick(dom.resetPitchButton, resetPitch);
  onClick(dom.resetEqButton, resetEq);
  onClick(dom.eqToggle, () => setEqEnabled(!settings.eqEnabled));
}
