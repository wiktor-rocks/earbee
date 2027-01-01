// An audio file: seeking, the A–B loop (drawing, dragging, looping audio).
// Part of the end-to-end run (see run.cjs); `h` is the harness.
const path = require("path");

module.exports = async function (h) {
  const {
    blocked,
    wc,
    js,
    rect,
    duration,
    openFile,
    key,
    xAt,
    click,
    drag,
    shot,
    pos,
    loopInfo,
    loopRange,
    sample,
    ensurePaused,
    check,
    near,
    sleep,
    FIXTURES,
  } = h;

  await openFile(path.join(FIXTURES, "tone.wav"));
  check("audio engine works offline", await js(`__nodes.length > 0`), `blocked: ${JSON.stringify(blocked)}`);
  check("no network requests", blocked.length === 0, JSON.stringify(blocked));

  // The EQ's Focus, measured on the filters of an engine of its own: flat
  // inside its range, 3 dB down at its ends, 48 dB an octave outside.
  const focus = await js(`(async () => {
    const { createAudioEngine } = await import("./src/audio/engine.js");
    const filters = [];
    const create = BaseAudioContext.prototype.createBiquadFilter;
    BaseAudioContext.prototype.createBiquadFilter = function () {
      const filter = create.call(this);
      filters.push(filter);
      return filter;
    };
    const engine = createAudioEngine({ onError: () => {} });
    try {
      await engine.init();
    } finally {
      BaseAudioContext.prototype.createBiquadFilter = create;
    }
    engine.setEq({}, true);
    engine.setFocus({ highpass: 200, lowpass: 1600 });
    await new Promise((done) => setTimeout(done, 500)); // the ramp to them
    const hz = new Float32Array([100, 200, 252, 400, 800, 1270, 1600, 3200]);
    const total = new Array(hz.length).fill(0);
    for (const filter of filters) {
      const gains = new Float32Array(hz.length);
      filter.getFrequencyResponse(hz, gains, new Float32Array(hz.length));
      gains.forEach((gain, i) => (total[i] += 20 * Math.log10(gain)));
    }
    await filters[0].context.close();
    __nodes.pop(); // __sample reads the newest engine: the app's again
    __contexts.pop();
    return total.map((dB) => Number(dB.toFixed(1)));
  })()`);
  const about = (dB, wanted, margin = 0.3) => Math.abs(dB - wanted) <= margin;
  check(
    "the Focus is flat inside its range, 3 dB down at its ends and cuts the rest",
    about(focus[1], -3) &&
      about(focus[6], -3) &&
      focus.slice(2, 6).every((dB) => about(dB, 0)) &&
      focus[0] < -45 &&
      focus[7] < -45,
    JSON.stringify(focus),
  );

  // Shift+drag creates a loop
  await drag(1, 2, ["shift"]);
  let loop = await loopRange();
  check(
    "shift+drag draws loop",
    loop && Math.abs(loop.start - 1) < 0.05 && Math.abs(loop.end - 2) < 0.05 && loop.enabled,
    JSON.stringify(loop),
  );
  const region = await js(
    `(() => { const e = document.querySelector("#waveform > div").shadowRoot.querySelector('[part~="loop-region"]'); return e && !e.hidden && getComputedStyle(e).backgroundColor; })()`,
  );
  check("loop region drawn and styled", region && region !== "rgba(0, 0, 0, 0)", region);
  // Each 2px edge line is centred on its time: the box reaches 1px past A
  // and past B (B's line used to sit left of B).
  const edges = await js(
    `(() => { const root = document.querySelector("#waveform > div").shadowRoot; const track = root.querySelector(".wrapper").getBoundingClientRect(); const box = root.querySelector('[part~="loop-region"]').getBoundingClientRect(); const x = (t) => track.left + (t / ${await duration()}) * track.width; return { start: box.left - x(${loop.start}), end: box.right - x(${loop.end}) }; })()`,
  );
  check(
    "loop edges centred on A and B",
    edges && Math.abs(edges.start + 1) < 1.5 && Math.abs(edges.end - 1) < 1.5,
    JSON.stringify(edges),
  );
  await shot("loop-early.png");

  // Plain click still seeks
  await click(5);
  check("plain click seeks", Math.abs((await pos()) - 5) < 0.05, await pos());
  check("plain click keeps loop", (await loopRange())?.end > 1.9);

  // Play inside the loop: wraps, stays inside
  async function loopRun(label, ms, minWraps) {
    key("Space");
    const s = await sample(ms);
    await ensurePaused();
    const inside = s.slice(20);
    const out = inside.filter((p) => p.pos < loop.start - 0.002 || p.pos > loop.end + 0.002);
    let wraps = 0;
    for (let i = 1; i < s.length; i++) if (s[i].pos < s[i - 1].pos - 0.01) wraps++;
    check(
      `${label}: cursor stays inside loop`,
      out.length === 0,
      `${out.length} outside, e.g. ${JSON.stringify(out[0])}`,
    );
    check(`${label}: wraps ≥ ${minWraps}`, wraps >= minWraps, `wraps=${wraps}`);
    const inputs = s
      .map((p) => p.input)
      .filter((v) => v !== undefined)
      .slice(20);
    const badInput = inputs.filter((v) => v < loop.start - 0.1 || v > loop.end + 0.25);
    check(
      `${label}: audio thread loops too`,
      badInput.length === 0,
      `min ${Math.min(...inputs).toFixed(3)} max ${Math.max(...inputs).toFixed(3)}`,
    );
    const jumps = [];
    for (let i = 21; i < s.length; i++) {
      const d = s[i].pos - s[i - 1].pos;
      if (d > 0.1) jumps.push(d);
    }
    check(`${label}: no forward jumps (smooth)`, jumps.length === 0, JSON.stringify(jumps.slice(0, 3)));
    return s;
  }
  await click(1.2);
  let s = await loopRun("1x loop", 3500, 2);
  check("play started where clicked, inside the loop", Math.abs(s[2].pos - 1.2) < 0.1, s[2].pos);
  await js(`document.querySelector('#speedChips [data-speed="0.5"]').click()`);
  await loopRun("0.5x loop", 3500, 1);
  await js(`document.querySelector('#speedChips [data-speed="1"]').click()`);

  // Outside the loop, playback runs normally: from before it, into it,
  // where it then stays; from after it, on toward the end.
  await click(0.4);
  key("Space");
  s = await sample(2500);
  await ensurePaused();
  const caught = s.findIndex((q) => q.pos >= loop.start);
  const afterCaught = caught < 0 ? [] : s.slice(caught + 5);
  check(
    "from a click before the loop: plays from there, runs into the loop and stays in it",
    Math.abs(s[2].pos - 0.4) < 0.1 &&
      caught > 0 &&
      afterCaught.length > 0 &&
      afterCaught.every((q) => q.pos >= loop.start - 0.002 && q.pos <= loop.end + 0.002) &&
      afterCaught.some((q, i) => i > 0 && q.pos < afterCaught[i - 1].pos - 0.01),
    `from ${s[2].pos}, caught at sample ${caught}, then ${Math.min(...afterCaught.map((q) => q.pos)).toFixed(3)}–${Math.max(...afterCaught.map((q) => q.pos)).toFixed(3)}`,
  );
  await click(5);
  key("Space");
  s = await sample(1000);
  await ensurePaused();
  check(
    "from a click after the loop: plays on from there",
    Math.abs(s[2].pos - 5) < 0.1 && s.at(-1).pos > 5.6 && s.every((q) => q.pos >= 4.99),
    `${s[2].pos} → ${s.at(-1).pos}`,
  );

  // Shift+, / Shift+.: the speed by 1 %, landing exactly on the presets.
  const speedNow = () =>
    js(`({ text: speedValue.textContent, chip: document.querySelector(".chip.active")?.dataset.speed ?? null })`);
  key(".", ["shift"]);
  await sleep(100);
  check("Shift+. speeds up by 1 %", (await speedNow()).text === "1.01×", JSON.stringify(await speedNow()));
  key(",", ["shift"]);
  key(",", ["shift"]);
  await sleep(100);
  check("Shift+, twice slows down by 2 %", (await speedNow()).text === "0.99×", JSON.stringify(await speedNow()));
  await js(`document.querySelector('#speedChips [data-speed="0.5"]').click()`);
  key(",", ["shift"]);
  await sleep(100);
  const below = await speedNow();
  key(".", ["shift"]);
  await sleep(100);
  check(
    "from 0.5×: 0.49× with no preset lit, then back on the 0.5× preset",
    below.text === "0.49×" && below.chip === null && (await speedNow()).chip === "0.5",
    `${JSON.stringify(below)} ${JSON.stringify(await speedNow())}`,
  );
  await js(`document.querySelector('#speedChips [data-speed="1"]').click()`);

  // Edge drag, with Shift: B from 2 to 4
  await drag(null, 4, ["shift"], await xAt(loop.end), undefined);
  loop = await loopRange();
  check(
    "shift+drag edge moves B",
    loop && Math.abs(loop.end - 4) < 0.06 && Math.abs(loop.start - 1) < 0.05,
    JSON.stringify(loop),
  );
  await drag(null, 0.5, ["shift"], await xAt(loop.start), undefined);
  loop = await loopRange();
  check(
    "shift+drag edge moves A",
    loop && Math.abs(loop.start - 0.5) < 0.06 && Math.abs(loop.end - 4) < 0.06,
    JSON.stringify(loop),
  );

  // Without Shift the edges don't get in the way: a click a few pixels
  // from one puts the cursor exactly on it, and the loop stays.
  {
    const y = Math.round((await rect()).y);
    const clickAt = async (x) => {
      wc.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1 });
      wc.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1 });
      await sleep(120);
    };
    await clickAt((await xAt(loop.start)) + 4);
    const onA = await pos();
    await clickAt((await xAt(loop.end)) - 4);
    const onB = await pos();
    check(
      "a plain click near an edge seeks exactly to it",
      Math.abs(onA - loop.start) < 0.002 && Math.abs(onB - loop.end) < 0.002,
      `A ${loop.start} → ${onA}, B ${loop.end} → ${onB}`,
    );
    check("…and leaves the loop as it was", JSON.stringify(await loopRange()) === JSON.stringify(loop));
  }
  await drag(null, 3, [], await xAt(loop.end), undefined);
  check(
    "a plain drag from an edge scrubs, the edge stays",
    Math.abs((await pos()) - 3) < 0.06 && JSON.stringify(await loopRange()) === JSON.stringify(loop),
    `${await pos()} ${JSON.stringify(await loopRange())}`,
  );

  // Shift+drag inside the loop moves the whole loop, as long as it was,
  // and never past the track's end; Shift+click there without moving
  // seeks, and leaves the loop alone.
  {
    const same = (a, b) => a && b && Math.abs(a.start - b.start) < 0.06 && Math.abs(a.end - b.end) < 0.06;
    const length = loop.end - loop.start;
    await drag(2, 3, ["shift"]);
    const moved = await loopRange();
    check("shift+drag inside the loop moves it", same(moved, { start: 1.5, end: 5 }), JSON.stringify(moved));
    const end = await duration();
    await drag(3, end - 0.1, ["shift"]);
    const atEnd = await loopRange();
    check(
      "…it stops at the track's end, as long as before",
      atEnd && Math.abs(atEnd.end - end) < 0.01 && Math.abs(atEnd.end - atEnd.start - length) < 0.01,
      JSON.stringify(atEnd),
    );
    await drag(end - 1, end - 1 - (atEnd.start - loop.start), ["shift"]);
    check("…and back", same(await loopRange(), loop), JSON.stringify(await loopRange()));
    await click(3, ["shift"]);
    check(
      "a Shift+click inside the loop seeks there, the loop stays",
      Math.abs((await pos()) - 3) < 0.05 && same(await loopRange(), loop),
      `${await pos()} ${JSON.stringify(await loopRange())}`,
    );
  }

  // A drag takes effect as it goes: while playing, Shift+drag B in from 4 to 2
  // with the mouse still held, and playback already wraps at 2.
  key("Space");
  await sleep(300);
  {
    const y = Math.round((await rect()).y);
    const [from, to] = [await xAt(4), await xAt(2)];
    wc.sendInputEvent({ type: "mouseDown", x: from, y, button: "left", clickCount: 1, modifiers: ["shift"] });
    for (let i = 1; i <= 6; i++) {
      wc.sendInputEvent({
        type: "mouseMove",
        x: Math.round(from + ((to - from) * i) / 6),
        y,
        button: "left",
        modifiers: ["shift"],
      });
      await sleep(20);
    }
    await sleep(150);
    const held = await loopRange();
    check(
      "while dragging, the loop is already the dragged one",
      held && Math.abs(held.end - 2) < 0.06,
      JSON.stringify(held),
    );
    const during = (await sample(1500)).slice(10);
    let wraps = 0;
    for (let i = 1; i < during.length; i++) if (during[i].pos < during[i - 1].pos - 0.01) wraps++;
    check(
      "…and playback wraps at the pointer before the mouse is released",
      wraps >= 1 && during.every((p) => p.pos <= held.end + 0.01),
      `wraps=${wraps}, max ${Math.max(...during.map((p) => p.pos)).toFixed(3)}`,
    );
    wc.sendInputEvent({ type: "mouseUp", x: to, y, button: "left", clickCount: 1, modifiers: ["shift"] });
    await sleep(150);
    check("releasing keeps it", Math.abs((await loopRange()).end - 2) < 0.06, JSON.stringify(await loopRange()));
  }
  await ensurePaused();
  await drag(null, 4, ["shift"], await xAt(2), undefined); // back to 0.5–4 for what follows
  loop = await loopRange();

  // Short shift+drag acts as a click
  const xs = await xAt(10);
  await drag(null, null, ["shift"], xs, xs + 1);
  check(
    "tiny shift+drag is a click (seek, loop kept)",
    Math.abs((await pos()) - 10) < 0.06 && (await loopRange())?.end > 3.9,
    `${await pos()} ${JSON.stringify(await loopRange())}`,
  );

  // A click after B while looping: playback goes on from there
  key("Space");
  await sleep(400);
  await click(12);
  await sleep(200);
  let p = await pos();
  check("a click after B while looping plays on from there", p > 12 && p < 12.5, `${p} ${JSON.stringify(loop)}`);
  // Set loop B before cursor while playing -> jumps to A
  await drag(13, 14, ["shift"]);
  await sleep(400);
  loop = await loopRange();
  p = await pos();
  check(
    "new loop drawn while playing elsewhere: jumps to it",
    p >= loop.start - 0.01 && p <= loop.end + 0.01,
    `${p} ${JSON.stringify(loop)}`,
  );
  await ensurePaused();

  // Keys [ ] L Shift+L
  await click(5);
  key("[");
  await sleep(100);
  loop = await loopRange();
  check(
    "[ sets A at cursor (B kept)",
    loop && Math.abs(loop.start - 5) < 0.05 && Math.abs(loop.end - 14) < 0.06,
    JSON.stringify(loop),
  );
  await click(7);
  key("]");
  await sleep(100);
  loop = await loopRange();
  check(
    "] sets B at cursor",
    loop && Math.abs(loop.start - 5) < 0.05 && Math.abs(loop.end - 7) < 0.05,
    JSON.stringify(loop),
  );
  await click(3);
  key("]");
  await sleep(100);
  loop = await loopRange();
  check("] before A resets A to 0", loop && loop.start === 0 && Math.abs(loop.end - 3) < 0.05, JSON.stringify(loop));
  await click(5);
  key("[");
  await sleep(100);
  await click(7);
  key("]");
  await sleep(100);
  key("L");
  await sleep(100);
  loop = await loopRange();
  check("L disables loop (still shown)", loop && !loop.enabled, JSON.stringify(loop));
  const dashed = await js(
    `(() => { const e = document.querySelector("#waveform > div").shadowRoot.querySelector('[part~="loop-region"]'); return getComputedStyle(e).borderLeftStyle; })()`,
  );
  check("disabled region drawn dashed", dashed === "dashed", dashed);
  await click(6.5);
  key("Space");
  await sleep(1200);
  p = await pos();
  await ensurePaused();
  check("disabled loop doesn't loop", p > 7.3, p);
  key("L");
  await sleep(100);
  check("L enables again", (await loopRange())?.enabled === true);

  // Settings › Playback › Play from the loop's start (GitHub #4): off, Play
  // from outside the loop starts where it is; on, at the loop's start, which
  // the ▶ readout shows. `[` still puts the loop's start where you chose.
  {
    const setLoopStart = (on) => js(`earbee.prefs.set("playback", "loopStart", ${on})`);
    const startShown = () =>
      js(`__parseTime(document.getElementById("startPoint").textContent.replace("▶", "").trim())`);
    const loopStart = (await loopRange()).start;
    await click(9);
    const offShown = await startShown();
    key("Space");
    await sleep(300);
    const offPlayed = await pos();
    await ensurePaused();
    await setLoopStart(true);
    await sleep(200);
    await click(9);
    const onShown = await startShown();
    key("Space");
    await sleep(300);
    const onPlayed = await pos();
    await ensurePaused();
    check(
      "Play from the loop's start: off, Play outside the loop starts where it is",
      Math.abs(offShown - 9) < 0.05 && offPlayed > 9 && offPlayed < 9.6,
      JSON.stringify({ offShown, offPlayed }),
    );
    check(
      "…on, at the loop's start, which ▶ shows",
      Math.abs(onShown - loopStart) < 0.01 && onPlayed > loopStart && onPlayed < loopStart + 0.6,
      JSON.stringify({ loopStart, onShown, onPlayed }),
    );
    await click(3);
    key("[");
    await sleep(100);
    const moved = await loopRange();
    check(
      "…and [ outside the loop still moves its start there",
      Math.abs(moved.start - 3) < 0.05,
      JSON.stringify(moved),
    );
    await setLoopStart(false);
    await sleep(200);
  }

  key("L", ["shift"]);
  await sleep(100);
  check("Shift+L clears", (await loopInfo()).hidden);
  const regionHidden = await js(
    `(() => { const e = document.querySelector("#waveform > div").shadowRoot.querySelector('[part~="loop-region"]'); return !e || e.hidden; })()`,
  );
  check("region removed from waveform", regionHidden);

  // The ✕ beside the loop's chip removes the loop too, on or off (GitHub
  // #4), clicked as a user would; then keys go to the shortcuts again.
  const clearButton = () =>
    js(
      `(() => { const b = document.getElementById("loopClear"); b.scrollIntoView({ block: "nearest" }); const r = b.getBoundingClientRect(); return { hidden: b.hidden, title: b.title, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), hint: getComputedStyle(document.querySelector(".loop-hint")).display }; })()`,
    );
  let clear = await clearButton();
  check("no loop: no ✕, the hint instead", clear.hidden && clear.hint !== "none", JSON.stringify(clear));
  await drag(5, 7, ["shift"]);
  key("L"); // off: the ✕ still shows
  await sleep(100);
  clear = await clearButton();
  check(
    "✕ shows with the loop, on or off, and names its key",
    !clear.hidden && clear.hint === "none" && clear.title === "Remove the loop (Shift+L)",
    JSON.stringify(clear),
  );
  await shot("loop-clear.png");

  // The loop's time goes to the loop's start, as a mark's time does, on or
  // off, paused or playing; keys go to the shortcuts after it.
  const clickLoopTime = async () => {
    const at = await js(
      `(() => { const r = loopInfo.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`,
    );
    wc.sendInputEvent({ type: "mouseDown", ...at, button: "left", clickCount: 1 });
    wc.sendInputEvent({ type: "mouseUp", ...at, button: "left", clickCount: 1 });
    await sleep(150);
  };
  const loopStart = () => js("(async () => (await import('./src/features/playback.js')).getLoopRegion().start)()");
  await click(12);
  await clickLoopTime();
  const offAt = await pos();
  key("L"); // on
  await click(12);
  await clickLoopTime();
  const onAt = await pos();
  const startsAt = await loopStart();
  check(
    "a click on the loop's time goes to its start, with the loop off and on, and gives its focus back",
    near(offAt, startsAt, 0.01) && near(onAt, startsAt, 0.01) && (await js("document.activeElement === document.body")),
    JSON.stringify({ offAt, onAt, startsAt }),
  );
  await click(12);
  key("Space");
  await sleep(300);
  await clickLoopTime();
  const playedTo = await pos();
  const stillPlaying = await js("(async () => (await import('./src/context.js')).player.transport.playing)()");
  await ensurePaused();
  check(
    "…and while playing, it plays on from there",
    stillPlaying && playedTo >= startsAt && playedTo < startsAt + 1,
    JSON.stringify({ playedTo, startsAt, stillPlaying }),
  );
  key("L"); // off again, for the ✕ below
  await sleep(100);
  wc.sendInputEvent({ type: "mouseDown", x: clear.x, y: clear.y, button: "left", clickCount: 1 });
  wc.sendInputEvent({ type: "mouseUp", x: clear.x, y: clear.y, button: "left", clickCount: 1 });
  await sleep(150);
  const afterClear = await js(
    `(() => { const e = document.querySelector("#waveform > div").shadowRoot.querySelector('[part~="loop-region"]'); return { region: !e || e.hidden, button: loopClear.hidden, focus: document.activeElement === document.body }; })()`,
  );
  check(
    "✕ removes the loop (chip, waveform, ✕), and gives its focus back",
    (await loopInfo()).hidden && afterClear.region && afterClear.button && afterClear.focus,
    JSON.stringify(afterClear),
  );

  // A loop doesn't change the waveform's size: its chip shows in the side
  // panel (so the waveform keeps its height), and a loop
  // reaching the end stays inside the track (whose scrollWidth the ruler,
  // the lanes and zooming go by).
  const sizes = () =>
    js(
      `(() => { const wrapper = document.querySelector("#waveform > div").shadowRoot.querySelector(".wrapper"); return { wave: waveform.clientHeight, track: wrapper.scrollWidth, transport: document.querySelector(".transport").offsetHeight, chips: [...document.querySelectorAll(".dock :is(#startPoint, #stopPoint, #loopInfo):not([hidden])")].map((e) => e.id) }; })()`,
    );
  const sameSize = (a, b) => a.wave === b.wave && a.track === b.track && a.transport === b.transport;
  const noLoop = await sizes();
  await drag(13, 14, ["shift"]);
  const withLoop = await sizes();
  check(
    "a loop doesn't change the waveform's size",
    withLoop.chips.includes("loopInfo") && sameSize(noLoop, withLoop),
    JSON.stringify({ noLoop, withLoop }),
  );
  await click(15);
  key("["); // A here, B at the end
  await sleep(100);
  const toEnd = await sizes();
  check("…nor does one reaching the end", sameSize(noLoop, toEnd), JSON.stringify({ noLoop, toEnd }));
  key("L", ["shift"]);
  await sleep(100);

  // A slim playback cursor, and a hover line where a click would land.
  const shadow = `document.querySelector("#waveform > div").shadowRoot`;
  check(
    "the playback cursor is 1 px wide",
    (await js(`${shadow}.querySelector('[part~="cursor"]').style.width`)) === "1px",
  );
  const hover = () =>
    js(`(() => { const line = ${shadow}.querySelector('[part~="hover-line"]');
      return line && !line.hidden ? { x: line.getBoundingClientRect().left, time: line.textContent } : null; })()`);
  const y = Math.round((await rect()).y);
  const x = await xAt(5);
  wc.sendInputEvent({ type: "mouseMove", x, y });
  await sleep(150);
  const shown = await hover();
  check(
    "the hover line follows the mouse, with its time",
    shown && Math.abs(shown.x - x) <= 1 && shown.time.startsWith("0:05."),
    JSON.stringify(shown),
  );
  await shot("hover-line.png");
  await click(5);
  check(
    "a click goes to the time the hover line showed",
    Math.abs((await pos()) - parseTime(shown.time)) <= 0.01,
    await pos(),
  );
  await sleep(150);
  check("the hover line is back after the click, without moving the mouse", (await hover())?.time === shown.time);

  // The view moving under a still mouse (a sideways scroll, once zoomed
  // in) changes the line's time, not its place.
  const wheel = (deltaX, deltaY) => wc.sendInputEvent({ type: "mouseWheel", x, y, deltaX, deltaY });
  const trackWidth = () => js(`${shadow}.querySelector(".wrapper").getBoundingClientRect().width`);
  const fitWidth = await trackWidth();
  for (const deltaY of [-600, 600]) {
    wheel(0, deltaY);
    await sleep(150);
    if ((await trackWidth()) > fitWidth * 1.5) break;
  }
  let moved = await hover();
  for (const deltaX of [-200, 200]) {
    wheel(deltaX, 0);
    await sleep(150);
    moved = await hover();
    if (moved && moved.time !== shown.time) break;
  }
  check(
    "the hover line stays under the mouse when the view moves",
    moved && Math.abs(moved.x - x) <= 1 && moved.time !== shown.time,
    JSON.stringify({ shown, moved }),
  );
  // Back to fit to width, as the next topics expect.
  for (const deltaY of [-600, 600]) {
    for (let i = 0; i < 20; i++) wheel(0, deltaY);
    await sleep(150);
    if ((await trackWidth()) <= fitWidth + 1) break;
  }
  wc.sendInputEvent({ type: "mouseMove", x, y: 2 });
  await sleep(150);
  check("the hover line goes when the mouse leaves", (await hover()) === null);
};

// "0:05.012" → 5.012
function parseTime(text) {
  const [minutes, seconds] = text.split(":");
  return Number(minutes) * 60 + Number(seconds);
}
