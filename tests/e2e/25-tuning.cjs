// Tuning (src/features/tuning.js): the Pitch section's Tune button and T
// measure the song's tuning and set Fine so it plays at the A in the box
// beside it; Semitones stays; a second A is instant; a new file forgets
// what was measured, and stops a measurement. Opens its own files, so it
// also runs alone.
// Part of the end-to-end run (see run.cjs); `h` is the harness.
const path = require("path");

module.exports = async function (h) {
  const { js, key, check, sleep, openFile, ensurePaused, toasts, clearToasts, shot, FIXTURES } = h;

  const state = () =>
    js(`(() => {
      const button = document.getElementById("tune");
      return {
        text: button.textContent,
        busy: button.classList.contains("loading"),
        fine: Number(document.getElementById("centShift").value),
        semitones: Number(document.getElementById("semitoneShift").value),
        reference: document.getElementById("tuneReference").value,
        readout: document.getElementById("tuneReferenceValue")?.textContent ?? "",
      };
    })()`);
  const busy = async () => (await state()).busy;
  // Waits for a measurement to end (at most 15 s).
  async function measured() {
    for (let i = 0; i < 300 && (await busy()); i++) await sleep(50);
    return state();
  }
  // Turns the A's knob, as dragging it would.
  const setReference = (hz) =>
    js(`(() => {
      const knob = document.getElementById("tuneReference");
      knob.value = "${hz}";
      knob.dispatchEvent(new Event("input"));
    })()`);
  const setSemitones = (value) =>
    js(`(() => {
      const knob = document.getElementById("semitoneShift");
      knob.value = "${value}";
      knob.dispatchEvent(new Event("input"));
    })()`);
  const lastToast = async () => (await toasts()).at(-1)?.text ?? "";
  const near = (value, target, within = 1) => Math.abs(value - target) <= within;

  /* ---------- A song in tune ---------- */

  await openFile(path.join(FIXTURES, "tone.wav"));
  await ensurePaused();
  let s = await state();
  check(
    "tuning: Tune and its A, a knob, are in the Pitch section, 440 Hz at first",
    s.text === "Tune" &&
      !s.busy &&
      s.reference === "440" &&
      s.readout === "A = 440 Hz" &&
      (await js(`!!document.querySelector(".pitch-group #tune")`)) &&
      (await js(`!!document.querySelector(".pitch-group .knob #tuneReference")`)),
    JSON.stringify(s),
  );

  await clearToasts();
  await js(`document.getElementById("tune").click()`);
  s = await measured();
  check(
    "tuning: a song at A = 440 Hz leaves Fine at 0",
    s.fine === 0 &&
      s.text === "Tune" &&
      /is at A = 440 Hz\. Tuned to A = 440 Hz: Fine is now \+0 ct/.test(await lastToast()),
    JSON.stringify({ ...s, toast: await lastToast() }),
  );

  /* ---------- A sharp song ---------- */

  await openFile(path.join(FIXTURES, "sharp-tune.wav"));
  await ensurePaused();
  await setSemitones(2);
  await clearToasts();
  key("T");
  await sleep(50);
  s = await measured();
  const toast = await lastToast();
  check(
    "tuning: T measures a song at A = 446 Hz and sets Fine about −24 ct",
    near(s.fine, -24) && /is at about A = 446\.\d Hz, 2\d cents sharp/.test(toast) && /Fine is now -2\d ct/.test(toast),
    JSON.stringify({ ...s, toast }),
  );
  check("tuning: Semitones stays as it was", s.semitones === 2, JSON.stringify(s));
  await shot("tuning.png");

  // Another A is applied at once, from what was measured.
  await setReference(450);
  await js(`document.getElementById("tune").click()`);
  s = await state();
  check(
    "tuning: another A (450 Hz) is applied at once, without measuring again",
    !s.busy && near(s.fine, 15) && s.reference === "450" && s.readout === "A = 450 Hz",
    JSON.stringify(s),
  );

  // Typed, as the other knobs' values are: double-click, a number, Enter.
  // Kept to its range; Tune then applies it.
  await js(
    `document.getElementById("tuneReferenceValue").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))`,
  );
  await sleep(50);
  const field = await js(`document.activeElement.matches(".knob-value-field") ? document.activeElement.value : null`);
  await js(`document.activeElement.value = "999"`);
  key("Return");
  await sleep(100);
  await js(`document.getElementById("tune").click()`);
  s = await state();
  check(
    "tuning: the A is typed like the other knobs' values, and kept to 400 … 480 Hz",
    // 480 Hz is 151 cents above 440: the song (24 sharp) goes up 27, to its nearest notes.
    field === "450" && s.reference === "480" && s.readout === "A = 480 Hz" && !s.busy && near(s.fine, 27),
    JSON.stringify({ field, ...s }),
  );
  await setReference(440);

  /* ---------- A new file ---------- */

  // A new file forgets what was measured: Tune measures again.
  await openFile(path.join(FIXTURES, "sharp-tune.wav"));
  await ensurePaused();
  // (Clicked and looked at straight after: measuring a short file is quick.
  // A click's handler runs a moment later: ui/dom.js guarded.)
  const clickBusy = () =>
    js(
      `(async () => { const tune = document.getElementById("tune"); tune.click(); await new Promise((r) => setTimeout(r)); return tune.classList.contains("loading"); })()`,
    );
  const again = await clickBusy();
  await measured();
  check("tuning: a new file is measured again", again, JSON.stringify(await state()));
  // Fine was set once measured, a while after the click, and nothing else
  // changed: still unsaved (the title's •), as any change.
  await sleep(100);
  const title = await js(`document.title`);
  check("tuning: Fine set by Tune counts as an unsaved change", title.endsWith(" •"), title);

  // A second click stops a measurement: Fine stays as it was.
  await openFile(path.join(FIXTURES, "tone.wav"));
  await ensurePaused();
  await clearToasts();
  const running = await js(
    `(async () => { const tune = document.getElementById("tune"); tune.click(); await new Promise((r) => setTimeout(r)); const was = tune.classList.contains("loading"); tune.click(); return was; })()`,
  );
  await sleep(1500);
  s = await state();
  check(
    "tuning: a second click stops it, and nothing changes",
    running && !s.busy && s.text === "Tune" && s.fine === 0 && (await toasts()).length === 0,
    JSON.stringify({ running, ...s, toasts: await toasts() }),
  );
};
