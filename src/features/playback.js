/* =====================================================================
 * PLAYBACK ACTIONS
 * What buttons and shortcuts call, and the A–B loop. Each is synchronous:
 * playback is scheduled on the audio clock, so nothing needs to be awaited.
 * ===================================================================== */

import { CONFIG } from "../config.js";
import { barLength, beatLength, beats, hasAudio, player, settings } from "../context.js";
import { beatStep, moveLoop, resizeLoop, spanAt } from "../core/beats.js";
import { formatTrackTime } from "../core/format.js";
import { cycleStepSize } from "../ui/controls.js";
import { dom, guarded, onClick, renderLoopInfo, reportError } from "../ui/dom.js";
import { fillKeys } from "../ui/key-layout.js";
import { getPrefs, onPrefsChange } from "../ui/prefs.js";
import { notify } from "../ui/toast.js";
import { beatGrids, snapToBeat } from "./beats.js";

function play() {
  // Only needed if the system suspended the audio; scheduled playback
  // simply waits on the audio clock until it runs.
  player.engine.resume()?.catch(reportError);
  player.transport.play();
}

// `event` (optional) is the key or click that asked for it: pausing uses its
// timestamp to stop exactly at what was being heard at that moment.
const pause = (event) => player.transport.pause(event?.timeStamp);
// Stop also marks where it was stopped (the stop point), from what was
// being heard at the key press, before the cursor goes back to 0.
export function stop(event) {
  const { transport } = player;
  if (transport.playing) setStopPoint(transport.positionAt(event?.timeStamp ?? performance.now()));
  transport.stop();
}
// Pause, or resume from where playback is now (comma).
export const togglePlay = (event) => (player.transport.playing ? pause(event) : play());
// Moves the cursor one step (settings.stepSize) back or forward: by
// seconds, or to the previous or next beat or downbeat.
//
// While playing, beat or bar steps back in a row (each within
// CONFIG.step.chainMs of the one before) go back from the beat the one
// before landed on, not from where playback has carried the cursor since:
// from there, the previous beat would be that same one again. Anything else
// that moves the cursor (a click, a loop wrapping round), or a pause, ends
// the run. (Steps in seconds go back from where the cursor is.)
/** @type {{ landed: number, at: number } | null} */
let stepsBack = null;
let stepping = false; // the jump the step's own seek makes doesn't end the run

function step(direction) {
  const { transport } = player;
  const { stepSize } = settings;
  const byBeats = stepSize === "beat" || stepSize === "bar";
  const inRun =
    byBeats &&
    direction < 0 &&
    transport.playing &&
    stepsBack &&
    performance.now() - stepsBack.at < CONFIG.step.chainMs;
  const from = inRun ? stepsBack.landed : transport.position;
  const to =
    stepSize === "beat"
      ? beatStep(beats.times, from, direction, beatLength())
      : stepSize === "bar"
        ? beatStep(beats.bars, from, direction, barLength())
        : from + direction * stepSize;
  stepping = true;
  try {
    transport.seek(to);
  } finally {
    stepping = false;
  }
  stepsBack =
    byBeats && direction < 0 && transport.playing ? { landed: transport.position, at: performance.now() } : null;
}
export const stepBack = () => step(-1);
export const stepForward = () => step(1);

// Where you last started listening: where playback last started, or where
// it was last moved to (click, step; not a loop wrap-around) or set to (S,
// dragging the green start point); 0 after Stop. Kept up to date by the transport
// listeners in bindPlayback().
let returnPoint = null;

// The start point: where Space plays from next. The transport has the
// last word (from the top after the end; the loop's start from outside
// it, with Settings › Playback's "Play from the loop's start"), so this
// is always where playback really starts. `loop: false` leaves the loop
// out: the point you chose, which `[` puts the loop's start on.
const startPoint = ({ loop = true } = {}) =>
  player.transport.playStartFor(returnPoint ?? player.transport.position, { loop });

// Shows the start point: the green line on the waveform and the minimap,
// and the readout in the transport bar.
function showStartPoint() {
  const loaded = hasAudio();
  const time = loaded ? startPoint() : null;
  player.timeline.setStartPoint(time);
  player.videoView.setReadyPoints("start", [time]); // the video is sharp there at once
  dom.startPointButton.hidden = !loaded;
  if (loaded) dom.startPointButton.textContent = `▶ ${formatTrackTime(time)}`;
}

// The stop point: where playback last stopped (paused, stopped or reached
// the end), shown as the red ■ on the ruler and line, and as the red
// readout next to the start point's; null before the first stop.
let stopPoint = null;

/** @param {number | null} time */
function setStopPoint(time) {
  stopPoint = time;
  player.timeline.setStopPoint(time);
  dom.stopPointButton.hidden = time === null;
  if (time !== null) dom.stopPointButton.textContent = `■ ${formatTrackTime(time)}`;
}

/** Where Space plays from next, as set (before "from the top after the end"). */
export const getStartPoint = () => returnPoint ?? player.transport.position;

/** Space plays from `time` next (dragging the start point). @param {number} time */
export function setStartPoint(time) {
  returnPoint = time;
  showStartPoint();
}

// S: Space plays from here next time: what is being heard while playing
// (without stopping), or the cursor while paused.
/** @param {KeyboardEvent} event */
export const startHere = (event) => setStartPoint(player.transport.positionAt(event.timeStamp));

// Pause, or play again from where you started listening (Space and the
// Play button, like Transcribe!). The cursor stays where it paused, so
// the spot stays visible; a click or step while paused moves the start.
export function replayOrPause(event) {
  if (player.transport.playing) return pause(event);
  // Read first: the seek below moves returnPoint itself.
  const from = returnPoint;
  if (from !== null && from !== player.transport.position) player.transport.seek(from);
  play();
}

// Enter: pause, or play again from where playback last stopped (the red
// stop point), where Space plays from where it last started. Before the
// first stop, from the cursor.
export function replayFromStopOrPause(event) {
  if (player.transport.playing) return pause(event);
  if (stopPoint !== null && stopPoint !== player.transport.position) player.transport.seek(stopPoint);
  play();
}

// Play-while-held: keys currently held, and whether playback was already
// running when the first one went down (then releasing keeps it running).
const heldKeys = new Set();
let playingBeforeHold = false;

export function holdToPlay(event) {
  if (heldKeys.size === 0) playingBeforeHold = player.transport.playing;
  heldKeys.add(event.code);
  play();
}

export function releaseHold(event) {
  if (!heldKeys.delete(event.code)) return;
  if (heldKeys.size === 0 && !playingBeforeHold) pause(event);
}

// The transport buttons.
export function bindTransportButtons() {
  onClick(dom.playButton, replayOrPause);
  onClick(dom.stopButton, stop);
  onClick(dom.stepBackButton, stepBack);
  onClick(dom.stepForwardButton, stepForward);
  onClick(dom.stepSize, (event) => cycleStepSize(event.shiftKey ? -1 : 1));
  onClick(dom.startPointButton, () => player.transport.seek(startPoint()));
  onClick(dom.stopPointButton, () => stopPoint !== null && player.transport.seek(stopPoint));
  // The loop's time, on or off: to its start, as a region's time in the marks list.
  onClick(dom.loopInfo, () => loopRegion && player.transport.seek(loopRegion.start));
  onClick(dom.loopClear, clearLoop);
}

// Keeps returnPoint up to date, and releases held keys when the window
// loses focus (their key-up would be missed).
export function bindPlayback() {
  // Where Space plays from next (see replayOrPause): where playback
  // last started, or where it was last moved to.
  player.transport.on("state", (state) => {
    stepsBack = null; // a run of steps back is while playing, without a break
    if (state === "playing") returnPoint = player.transport.position;
    else if (state === "stopped" || state === "ready") returnPoint = 0;
    showStartPoint();
    // Where it stopped (Stop marks it itself, before going back to 0).
    if (state === "paused" || state === "ended") setStopPoint(player.transport.position);
    else if (state === "ready") setStopPoint(null);
  });
  // A loop wrap-around isn't a move of yours: the start point stays where
  // you started (it used to creep by a few ms on every wrap).
  player.transport.on("jump", (time, { wrapped = false } = {}) => {
    if (!stepping) stepsBack = null; // moved by something else: a new run
    if (wrapped) return;
    returnPoint = time;
    showStartPoint();
  });
  // A loop drawn, moved or turned on or off can change where playback
  // starts (with "Play from the loop's start"), and so can the setting.
  player.transport.on("loop", showStartPoint);
  const applyPrefs = () => {
    player.transport.setLoopStartsPlay(getPrefs("playback").loopStart);
    showStartPoint();
  };
  onPrefsChange("playback", applyPrefs);
  applyPrefs();

  window.addEventListener("blur", () => {
    for (const code of [...heldKeys]) guarded(releaseHold)({ code, timeStamp: performance.now() });
  });
}

/* ---------- The A–B loop ---------- */

// The A–B loop: its state and the actions on it. The transport loops the
// audio (audio/transport.js); the waveform draws it and lets it be dragged
// (waveform.js).

/** @typedef {import("../core/timeline.js").LoopRegion} LoopRegion */
/** @type {LoopRegion | null} */
let loopRegion = null;

/** @param {LoopRegion | null} region Too short (or null) removes the loop. */
export function setLoopRegion(region) {
  const valid = region && region.end - region.start >= CONFIG.loop.minSeconds;
  loopRegion = valid ? { start: region.start, end: region.end, enabled: region.enabled } : null;
  player.transport.setLoop(loopRegion?.enabled ? loopRegion : null);
  player.waveform.setLoop(loopRegion);
  player.videoView.setReadyPoints("loop", [loopRegion?.enabled ? loopRegion.start : null]); // sharp there at once
  renderLoopInfo(loopRegion);
}

// [ and ]: move one end of the loop (onto a beat close by), keeping the
// other end if it still makes a loop, and turn the loop on. [ puts the
// start at the start point (where you started listening, the green line),
// ] the end at the cursor: together they loop what you just heard.
// The start point as you chose it, not the loop's start it may show.
export function setLoopStart() {
  const start = snapToBeat(startPoint({ loop: false }));
  const end = loopRegion && loopRegion.end > start ? loopRegion.end : player.transport.duration;
  setLoopRegion({ start, end, enabled: true });
}

export function setLoopEnd() {
  const end = snapToBeat(player.transport.position);
  const start = loopRegion && loopRegion.start < end ? loopRegion.start : 0;
  setLoopRegion({ start, end, enabled: true });
}

/** The loop as it is now, or null. @returns {LoopRegion | null} */
export const getLoopRegion = () => loopRegion && { ...loopRegion };

export const toggleLoop = () => loopRegion && setLoopRegion({ ...loopRegion, enabled: !loopRegion.enabled });
export const clearLoop = () => setLoopRegion(null);

// Looping by the music's bars and beats (core/beats.js; the beats come
// from features/beats.js). Without them, = - and the phrase keys work by time.
const NO_GRIDS = { beats: null, beatLength: null, bars: null, barLength: null };
const loopLimits = () => ({ duration: player.transport.duration, minSeconds: CONFIG.loop.minSeconds });

// \: loop the bar the cursor is in (what's heard, while playing), or
// the beat when there are no bars (the simple beat finder).
/** @param {KeyboardEvent} event */
export function loopThisBar(event) {
  const grids = beatGrids();
  if (!grids) return notify(fillKeys("Find the beats first ({key:beats.find})."));
  const [times, length] = grids.bars ? [grids.bars, grids.barLength] : [grids.beats, grids.beatLength];
  const time = player.transport.positionAt(event.timeStamp);
  setLoopRegion({ ...spanAt(times, time, length, player.transport.duration), enabled: true });
}

// = and -: the loop twice or half as long, from the same start.
/** @param {2 | 0.5} factor */
export function resizeLoopBy(factor) {
  if (!loopRegion) return;
  const next = resizeLoop(beatGrids() ?? NO_GRIDS, loopRegion, factor, loopLimits());
  if (next) setLoopRegion({ ...next, enabled: true });
}

// Shift+] and Shift+[: the next or previous phrase, the loop moved by its
// own length. Playing, the transport jumps into it by itself; paused, the
// cursor goes to its start.
/** @param {1 | -1} direction */
export function moveLoopBy(direction) {
  if (!loopRegion) return;
  const next = moveLoop(beatGrids() ?? NO_GRIDS, loopRegion, direction, loopLimits());
  if (!next) return;
  setLoopRegion({ ...next, enabled: true });
  if (!player.transport.playing) player.transport.seek(next.start);
}
