// Tuning (src/features/tuning.js): how far a song's notes sit from the
// equal-tempered notes at A = 440 Hz, in cents, and the Fine setting that
// brings it to another A. Pure: the worker (audio/tuning-worker.js) feeds
// it the song's samples, and the numbers come from CONFIG.tuning.
//
// How it measures:
//   1. The samples, mono, in frames of about `frameSeconds` (a power of
//      two), every half frame, with a Hann window; each frame's spectrum
//      (core/fft.js).
//   2. In each frame, its strongest few peaks between `band.low` and
//      `band.high`: those well above the frame's quiet parts, in a frame
//      that isn't silent. Each peak's frequency is refined between the
//      FFT's bins (from the bins next to it).
//   3. Each peak's distance from its nearest note at A = 440 Hz, in cents
//      (−50 … 50, a circle: −50 and 50 are the same distance), goes into a
//      histogram of `BINS` per cent, weighted by how loud the peak is
//      (its square root, so a loud bass doesn't drown everything else).
//   4. At the end, the histogram is smoothed (± `smoothCents`, around the
//      circle) and its highest point taken: the notes' tuning. Then the
//      mean of what's within `refineCents` of it, around the circle, gives
//      it to a fraction of a cent. Taking the highest point rather than
//      the mean of everything keeps the harmonics that aren't in tune with
//      equal temperament (the 5th is 14 cents flat, the 7th 31) from
//      pulling it.
//   5. How clear it was (`strength`, 0 … 1): how much of the weight sits
//      together around the circle. Drums, speech or noise spread it all
//      round; then, or with too few peaks, there's no answer (null).

import { createSpectrum } from "./fft.js";

const BINS = 10; // per cent, in the histogram
const CIRCLE = 100 * BINS;

/**
 * @typedef {{
 *   frameSeconds: number,
 *   band: { low: number, high: number },
 *   peaksPerFrame: number,
 *   peakFloor: number,
 *   silence: number,
 *   smoothCents: number,
 *   refineCents: number,
 *   minStrength: number,
 *   minPeaks: number,
 * }} TuningOptions
 */

/**
 * The distance of `frequency` from its nearest note at A = 440 Hz, in
 * cents: −50 … 50.
 * @param {number} frequency
 */
export function centsFromNote(frequency) {
  const cents = 1200 * Math.log2(frequency / 440);
  return cents - 100 * Math.round(cents / 100);
}

/**
 * A meter for one song at `sampleRate`: push() its mono samples in
 * order, in chunks of any size, then finish().
 * @param {number} sampleRate
 * @param {TuningOptions} options
 */
export function createTuningMeter(sampleRate, options) {
  const size = 2 ** Math.round(Math.log2(sampleRate * options.frameSeconds));
  const hop = size / 2;
  const binHz = sampleRate / size;
  const low = Math.max(2, Math.ceil(options.band.low / binHz));
  const high = Math.min(size / 2 - 1, Math.floor(options.band.high / binHz));
  const magnitudes = createSpectrum(size, high + 2);
  const spectrum = new Float64Array(high + 2);
  const window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  // A sine of amplitude 1 peaks at this magnitude, with this window.
  const fullScale = window.reduce((sum, value) => sum + value, 0) / 2;
  const frame = new Float64Array(size);
  const windowed = new Float64Array(size);
  const histogram = new Float64Array(CIRCLE);
  let filled = 0;
  let peaks = 0;

  /** @type {{ bin: number, magnitude: number }[]} */
  const found = [];

  function measureFrame() {
    for (let i = 0; i < size; i++) windowed[i] = frame[i] * window[i];
    magnitudes(windowed, spectrum);

    let loudest = 0;
    for (let k = low; k <= high; k++) if (spectrum[k] > loudest) loudest = spectrum[k];
    if (loudest / fullScale < options.silence) return;

    found.length = 0;
    const floor = loudest * options.peakFloor;
    for (let k = low; k <= high; k++) {
      const m = spectrum[k];
      if (m > floor && m > spectrum[k - 1] && m >= spectrum[k + 1]) found.push({ bin: k, magnitude: m });
    }
    found.sort((a, b) => b.magnitude - a.magnitude);
    for (const { bin, magnitude } of found.slice(0, options.peaksPerFrame)) {
      // Between the bins: with a Hann window, a sine's two biggest bins
      // give its exact place (Grandke's formula).
      const left = spectrum[bin - 1];
      const right = spectrum[bin + 1];
      const ratio = Math.max(left, right) / magnitude;
      const offset = (right > left ? 1 : -1) * ((2 * ratio - 1) / (ratio + 1));
      const cents = centsFromNote((bin + offset) * binHz);
      const at = (Math.floor((cents + 50) * BINS) + CIRCLE) % CIRCLE;
      histogram[at] += Math.sqrt(magnitude / fullScale);
      peaks++;
    }
  }

  return {
    /** @param {ArrayLike<number>} mono */
    push(mono) {
      let i = 0;
      while (i < mono.length) {
        const take = Math.min(size - filled, mono.length - i);
        for (let j = 0; j < take; j++) frame[filled + j] = mono[i + j];
        filled += take;
        i += take;
        if (filled === size) {
          measureFrame();
          frame.copyWithin(0, hop);
          filled = size - hop;
        }
      }
    },

    /** @returns {{ offsetCents: number | null, strength: number, peaks: number }} */
    finish() {
      const angle = (at) => (2 * Math.PI * (at + 0.5)) / CIRCLE;
      let total = 0;
      let x = 0;
      let y = 0;
      for (let at = 0; at < CIRCLE; at++) {
        total += histogram[at];
        x += histogram[at] * Math.cos(angle(at));
        y += histogram[at] * Math.sin(angle(at));
      }
      const strength = total > 0 ? Math.hypot(x, y) / total : 0;
      if (peaks < options.minPeaks || strength < options.minStrength) return { offsetCents: null, strength, peaks };

      // The smoothed histogram's highest point…
      const reach = Math.round(options.smoothCents * BINS);
      let best = 0;
      let bestSum = -1;
      for (let at = 0; at < CIRCLE; at++) {
        let sum = 0;
        for (let d = -reach; d <= reach; d++) sum += histogram[(at + d + CIRCLE) % CIRCLE] * (reach + 1 - Math.abs(d));
        if (sum > bestSum) [best, bestSum] = [at, sum];
      }
      // …then the mean of what's near it, around the circle.
      const near = Math.round(options.refineCents * BINS);
      x = 0;
      y = 0;
      for (let d = -near; d <= near; d++) {
        const at = (best + d + CIRCLE) % CIRCLE;
        x += histogram[at] * Math.cos(angle(at));
        y += histogram[at] * Math.sin(angle(at));
      }
      const turn = Math.atan2(y, x) / (2 * Math.PI); // −0.5 … 0.5 of the circle
      const cents = (((turn * CIRCLE) / BINS + 100) % 100) - 50;
      return { offsetCents: cents, strength, peaks };
    },
  };
}

/**
 * The Fine setting (whole cents, −50 … 50) that brings a song whose notes
 * sit `offsetCents` from A = 440 Hz to A = `reference` Hz. The semitones
 * aren't touched: a reference more than half a semitone from 440 tunes to
 * its nearest notes.
 * @param {number} offsetCents
 * @param {number} reference
 */
export function correctionCents(offsetCents, reference) {
  const cents = 1200 * Math.log2(reference / 440) - offsetCents;
  const wrapped = Math.round(cents - 100 * Math.round(cents / 100));
  return wrapped === 0 ? 0 : wrapped; // never −0
}

/**
 * The A a song is tuned to, from its notes' distance from A = 440 Hz.
 * @param {number} offsetCents
 */
export const trackReference = (offsetCents) => 440 * 2 ** (offsetCents / 1200);
