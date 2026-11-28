// Tuning (src/core/tuning.js): measuring a song's tuning, and the Fine
// setting that brings it to another A. The songs are made here: notes with
// harmonics, a whole tune sharp or flat by a known amount.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CONFIG } from "../../src/config.js";
import { centsFromNote, correctionCents, createTuningMeter, trackReference } from "../../src/core/tuning.js";

const RATE = 44100;

/**
 * Notes (MIDI numbers) one after the other, `offset` cents from A = 440 Hz,
 * each with six harmonics (1/h loud); `vibrato` cents up and down, 5.13
 * times a second.
 */
function notes(offset, midi, { seconds = 8, vibrato = 0, level = 0.3, rate = RATE } = {}) {
  const out = new Float32Array(Math.round(rate * seconds));
  const each = Math.floor(out.length / midi.length);
  midi.forEach((note, n) => {
    const f0 = 440 * 2 ** ((note - 69 + offset / 100) / 12);
    const phase = new Float64Array(7);
    for (let i = 0; i < each; i++) {
      const bend = vibrato ? 2 ** ((vibrato * Math.sin((2 * Math.PI * 5.13 * i) / rate)) / 1200) : 1;
      let sample = 0;
      for (let h = 1; h <= 6; h++) {
        phase[h] += (2 * Math.PI * f0 * h * bend) / rate;
        sample += Math.sin(phase[h]) / h;
      }
      out[n * each + i] = level * sample;
    }
  });
  return out;
}

const TUNE = [57, 60, 64, 67, 69, 72, 45, 52]; // A minor, up and down
const BASS = [45, 48, 52, 50, 45, 43, 41, 40];
const VOICE = [69, 72, 76, 74, 69, 67, 65, 64];

// Pushed in chunks of an odd size, as a decoder gives them.
function measure(samples, rate = RATE) {
  const meter = createTuningMeter(rate, CONFIG.tuning);
  for (let i = 0; i < samples.length; i += 1153) meter.push(samples.subarray(i, i + 1153));
  return meter.finish();
}

const mix = (a, b) => a.map((value, i) => value + b[i]);

// Within a cent, around the circle (49.8 and −49.9 are close).
function near(actual, expected, within = 1) {
  const distance = Math.abs(((actual - expected + 150) % 100) - 50);
  assert.ok(distance <= within, `${actual} is not within ${within} ct of ${expected}`);
}

describe("measuring a song's tuning", () => {
  for (const offset of [0, 23, -37, 12.5, 49, -49]) {
    test(`notes ${offset} cents from A = 440 Hz`, () => {
      const found = measure(notes(offset, TUNE));
      near(found.offsetCents, offset);
      assert.ok(found.strength > 0.8);
    });
  }

  test("a singer's vibrato over steady instruments", () => {
    for (const offset of [0, 23, -37]) {
      near(measure(mix(notes(offset, BASS), notes(offset, VOICE, { vibrato: 40 }))).offsetCents, offset);
    }
  });

  test("at 48 kHz too", () => {
    near(measure(notes(-15, TUNE, { rate: 48000 }), 48000).offsetCents, -15);
  });

  test("quiet notes are measured as well as loud ones", () => {
    near(measure(notes(31, TUNE, { level: 0.01 })).offsetCents, 31);
  });

  test("noise and silence: it can't tell", () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const noise = Float32Array.from({ length: RATE * 8 }, () => 0.3 * random());
    assert.equal(measure(noise).offsetCents, null);
    assert.equal(measure(new Float32Array(RATE * 8)).offsetCents, null);
  });

  test("a few seconds aren't enough to tell", () => {
    assert.equal(measure(notes(0, [69], { seconds: 0.5 })).offsetCents, null);
  });
});

describe("the Fine setting", () => {
  test("from a song's tuning to A = 440 Hz", () => {
    assert.equal(correctionCents(0, 440), 0);
    assert.equal(correctionCents(23.4, 440), -23);
    assert.equal(correctionCents(-37, 440), 37);
    assert.equal(correctionCents(49.6, 440), -50);
  });

  test("to another A", () => {
    // A song at A = 440 Hz, for an instrument at 432: 31.8 cents lower.
    assert.equal(correctionCents(0, 432), -32);
    assert.equal(correctionCents(0, 442), 8);
    // A song at 432, for an instrument at 440.
    assert.equal(correctionCents(1200 * Math.log2(432 / 440), 440), 32);
    // A song at 446, for an instrument at 442.
    assert.equal(correctionCents(1200 * Math.log2(446 / 440), 442), -16);
  });

  test("never more than half a semitone: further away, to the nearest notes", () => {
    // 415 Hz is 101 cents below 440: a semitone, and one cent more.
    assert.equal(correctionCents(0, 415), -1);
    for (let offset = -50; offset <= 50; offset += 0.7) {
      for (const a of [400, 415, 432, 440, 442, 466, 480]) {
        const cents = correctionCents(offset, a);
        assert.ok(cents >= -50 && cents <= 50 && Number.isInteger(cents));
        assert.ok(!Object.is(cents, -0));
      }
    }
  });

  test("the A a song is at, and a note's distance from its nearest", () => {
    assert.equal(trackReference(0), 440);
    assert.equal(trackReference(1200 * Math.log2(432 / 440)).toFixed(6), (432).toFixed(6));
    assert.equal(centsFromNote(440).toFixed(6), (0).toFixed(6));
    assert.equal(centsFromNote(880 * 2 ** (10 / 1200)).toFixed(6), (10).toFixed(6));
    assert.equal(centsFromNote(440 * 2 ** (-60 / 1200)).toFixed(6), (40).toFixed(6));
  });
});
