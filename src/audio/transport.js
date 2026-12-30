import { clamp } from "../core/format.js";
import { createEmitter } from "../core/emitter.js";
import { timelinePositionAt } from "../core/timeline.js";

/** @typedef {import("../core/timeline.js").Segment} Segment */
/** @typedef {import("../core/timeline.js").Loop} Loop */
/** @typedef {import("./engine.js").AudioEngine} AudioEngine */

/* =====================================================================
 * TRANSPORT
 * Playback state and position. Every change becomes a segment that
 * starts "now" on the AudioContext clock; the same segment is sent to
 * Signalsmith, so this copy of the timeline matches what the audio
 * thread plays.
 *
 * Signalsmith limitation: its schedule() treats each new segment as
 * the present and discards every segment that starts before it. So
 * never send a segment in the future (e.g. a stop at the track end);
 * future events are timers here instead.
 *
 * A–B loop: Signalsmith loops by itself (gapless). Each segment carries
 * loopStart/loopEnd; once the position reaches loopEnd it moves back by
 * the loop length. Two rules follow from its code:
 *   - a segment copies the previous one's loop fields, so they are always
 *     sent explicitly (0, 0 = no loop);
 *   - a segment starting at or after loopEnd would be dragged back one
 *     loop length per audio block, so a segment starting there carries
 *     no loop: past the loop, playback runs on to the end of the track.
 * Before the loop, playback runs normally until it reaches loopEnd; then
 * it wraps to loopStart and stays in the loop ("caught" by it). With
 * setLoopStartsPlay(true) (Settings › Playback), play() from outside
 * the loop starts at its start instead (GitHub #4).
 *
 * Exposes: play, pause, stop, seek, retune, load, setLoop, on,
 *          setLoopStartsPlay, playStartFor, positionAt, positionAtOutput, state, playing,
 *          position, duration, loop
 *   positionAtOutput(time) is the position the graph plays at `time` on
 *   the AudioContext clock (before the output delay), for sounds
 *   scheduled to go with the track (the beat click).
 *   playStartFor(from) is where play() would start with the cursor at
 *   `from` (the start of the track after its end; the loop's start from
 *   outside it, with setLoopStartsPlay), so a view can show where
 *   playback will start. playStartFor(from, { loop: false }) leaves the
 *   loop out: the point the user chose, for `[`.
 *   pause(eventTime) pauses at what was being heard at `eventTime` (a
 *   performance.now()-style timestamp, e.g. event.timeStamp), not where
 *   the audio engine already is: that runs ahead of the speakers by the
 *   output delay, so pausing there made the cursor jump forward.
 * States:  "empty" (no track) | "ready" | "playing" | "paused"
 *          | "stopped" | "ended"
 * Events:  on("position", t)  every frame while playing, and after changes
 *          on("state", s)     whenever the state changes
 *          on("jump", t, w)   after a seek or a loop wrap-around (position
 *                             moved discontinuously); w is { wrapped: true }
 *                             for a wrap-around, undefined otherwise
 *          on("loop", loop)   after setLoop (the active loop, or null)
 * ===================================================================== */

/** @typedef {"empty" | "ready" | "playing" | "paused" | "stopped" | "ended"} TransportState */

/**
 * @param {object} deps
 * @param {AudioEngine} deps.engine
 * @param {() => number} deps.getRate Current speed setting.
 * @param {() => number} deps.getSemitones Current total pitch shift.
 */
export function createTransport({ engine, getRate, getSemitones }) {
  const events = createEmitter();
  const onPosition = (time) => events.emit("position", time);

  /** @type {TransportState} */
  let state = "empty";
  let duration = 0;
  /** @type {Segment[]} */
  let segments = []; // oldest first
  // A jump (seek, restart) that isn't audible yet; shown immediately so the
  // cursor doesn't flick back while the audio catches up.
  /** @type {{ outputTime: number, input: number } | null} */
  let pendingJump = null;
  // Until when (AudioContext clock) what's heard may still be past the end of
  // a loop set just before it: the engine, ahead by the output delay, had
  // gone past it and was sent back (setLoop). Shown in the loop meanwhile.
  let wrappedUntil = -Infinity;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let endTimer = null;
  /** @type {number | null} */
  let rafId = null;
  /** @type {Loop | null} */
  let loop = null; // while looping
  // Whether play() from outside the loop starts at its start (the setting).
  let loopStartsPlay = false;
  // Last position drawn while playing; a smaller one means the loop wrapped.
  let lastDrawn = null;

  const isPlaying = () => state === "playing";
  const inLoop = (position) => loop !== null && position >= loop.start && position < loop.end;
  // A position past the loop's end, where the loop would have taken it.
  const wrapped = (position) => loop.start + ((position - loop.start) % (loop.end - loop.start));

  function setState(next) {
    if (state === next) return;
    state = next;
    events.emit("state", next);
  }

  function currentPosition() {
    if (!segments.length) return 0;
    // When not playing, the latest segment is inactive: playback rests there.
    if (!isPlaying()) return segments.at(-1).input;
    return positionHeardAt(performance.now());
  }

  // Position that was reaching the speakers at `eventTime` (performance
  // clock), while playing.
  function positionHeardAt(eventTime) {
    const sinceEvent = Math.max(0, (performance.now() - eventTime) / 1000);
    const heardAt = engine.now() - engine.outputDelay() - sinceEvent;
    if (pendingJump) {
      if (heardAt < pendingJump.outputTime) return pendingJump.input;
      if (sinceEvent === 0) pendingJump = null; // audible now, no longer needed
    }
    const position = timelinePositionAt(segments, heardAt, duration);
    return heardAt < wrappedUntil && loop && position >= loop.end ? wrapped(position) : position;
  }

  /**
   * Starts a new segment now. Without `input` it continues seamlessly from
   * the current position. `wraps`: `input` is where the loop takes playback
   * from past its end, so it's no jump: it shows once it's heard.
   * @param {{ input?: number, active: boolean, wraps?: boolean }} change
   * @returns {boolean} Whether the position jumped.
   */
  function apply({ input, active, wraps = false }) {
    const at = engine.now();
    const continuation = timelinePositionAt(segments, at, duration);
    const start = clamp(input ?? continuation, 0, duration);
    // Up to the loop's end, the loop catches playback; past it, none.
    const looping = loop !== null && start < loop.end;
    const rate = getRate();
    const loopStart = looping ? loop.start : 0;
    const loopEnd = looping ? loop.end : 0;

    // Drop the local end-of-track marker (and anything else not yet reached).
    while (segments.length && segments.at(-1).outputTime >= at) segments.pop();
    // Keep a little history for positions still on their way to the speakers.
    const horizon = at - engine.outputDelay() - 1;
    while (segments.length > 1 && segments[1].outputTime <= horizon) segments.shift();

    segments.push({ outputTime: at, input: start, rate, active, loopStart, loopEnd });
    // Send `input` explicitly so the audio thread and this copy agree exactly.
    engine.schedule({ outputTime: at, input: start, rate, active, loopStart, loopEnd, semitones: getSemitones() });

    // A seamless segment keeps an earlier jump that isn't audible yet (e.g.
    // Play right after Stop must still report the stop position).
    const jumped = !wraps && Math.abs(start - continuation) > 0.001;
    if (jumped) pendingJump = { outputTime: at, input: start };
    if (wraps) wrappedUntil = at;
    lastDrawn = null;

    clearTimeout(endTimer);
    endTimer = null;
    // A loop ahead catches playback, so it never reaches the track's end.
    if (active && !looping) planEnd(at, start, rate);
    return jumped;
  }

  // Marks the end of the track locally (so the position stops at the end)
  // and sets a timer for it, which keeps working while the window is
  // hidden, unlike requestAnimationFrame. Past the last sample Signalsmith
  // plays silence, so the stop sent by finish() may arrive a little late.
  function planEnd(at, start, rate) {
    const endAt = at + (duration - start) / rate;
    segments.push({ outputTime: endAt, input: duration, rate, active: false, loopStart: 0, loopEnd: 0 });

    const delaySeconds = endAt + engine.outputDelay() - engine.now();
    endTimer = setTimeout(finish, Math.max(0, delaySeconds * 1000));
  }

  function finish() {
    apply({ input: duration, active: false });
    stopDrawing();
    setState("ended");
    onPosition(duration);
  }

  // The animation frame loop only draws; it never decides anything. The
  // next frame is requested first, so the loop survives any listener error.
  // A position smaller than the last one drawn means the loop wrapped
  // around (seeks reset lastDrawn), which views see as a jump, marked as a
  // wrap: it lands a few ms past the loop start, a little differently each
  // time, so it mustn't move the start point.
  function draw() {
    rafId = requestAnimationFrame(draw);
    const position = currentPosition();
    const hasWrapped = lastDrawn !== null && position < lastDrawn - 0.001;
    lastDrawn = position;
    onPosition(position);
    if (hasWrapped) events.emit("jump", position, { wrapped: true });
  }

  function stopDrawing() {
    if (rafId === null) return;
    cancelAnimationFrame(rafId);
    rafId = null;
  }

  // Where playback starts with the cursor at `from`: past the end, from
  // the top. Outside a loop it starts where it is, and the loop catches
  // it when it gets there; with loopStartsPlay, at the loop's start
  // (unless `loop: false`).
  /** @param {number} from @param {{ loop?: boolean }} [options] */
  function playStartFor(from, { loop: withLoop = true } = {}) {
    const start = from >= duration ? 0 : from;
    return withLoop && loopStartsPlay && loop && !inLoop(start) ? loop.start : start;
  }

  function play() {
    if (!duration || isPlaying()) return;

    apply({ input: playStartFor(currentPosition()), active: true });
    setState("playing");
    stopDrawing();
    draw();
  }

  function pause(eventTime = performance.now()) {
    if (!isPlaying()) return;

    // The audio already on its way to the speakers still plays out; resuming
    // replays it from this point, so nothing is skipped.
    apply({ input: positionHeardAt(eventTime), active: false });
    stopDrawing();
    setState("paused");
    onPosition(currentPosition());
  }

  function stop() {
    if (!duration) return;

    apply({ input: 0, active: false });
    stopDrawing();
    setState("stopped");
    onPosition(0);
  }

  function seek(time) {
    if (!duration) return;

    apply({ input: clamp(Number(time), 0, duration), active: isPlaying() });
    if (state === "ended") setState("paused");
    const position = currentPosition();
    onPosition(position);
    events.emit("jump", position);
  }

  // Speed or pitch changed: continue from the same spot with new settings.
  function retune() {
    if (duration) apply({ active: isPlaying() });
  }

  // Sets the A–B loop ({ start, end } in seconds) or removes it (null).
  // While playing outside the new loop, playback moves to its start, so
  // a loop you just drew or turned on is what you hear.
  // Inside it by what's heard, the engine may be past its end already (by
  // the output delay; ] snapped to the coming beat does this): it goes back
  // by the loop's length, in time, as if the loop had been there.
  /** @param {Loop | null} next */
  function setLoop(next) {
    loop = next && duration ? { start: clamp(next.start, 0, duration), end: clamp(next.end, 0, duration) } : null;
    if (loop && loop.end <= loop.start) loop = null;

    let input;
    let wraps = false;
    const heard = currentPosition();
    if (isPlaying() && loop) {
      const ahead = timelinePositionAt(segments, engine.now(), duration);
      wraps = inLoop(heard) && ahead >= loop.end;
      if (wraps) input = wrapped(ahead);
      else if (!inLoop(heard) || ahead < loop.start) input = loop.start;
    }
    if (duration && apply({ input, active: isPlaying(), wraps })) {
      const position = currentPosition();
      onPosition(position);
      events.emit("jump", position);
    }
    if (wraps) lastDrawn = heard; // so the next frames see the wrap
    events.emit("loop", loop);
  }

  // Resets for a new track (or none, with a duration of 0).
  function load(newDuration) {
    stopDrawing();
    clearTimeout(endTimer);
    endTimer = null;
    pendingJump = null;
    wrappedUntil = -Infinity;
    segments = [];
    duration = newDuration;
    loop = null;

    if (duration) apply({ input: 0, active: false });
    // Always announced, even if the state is the same ("ready" before and
    // after): views reset what belonged to the old track on it.
    state = duration ? "ready" : "empty";
    events.emit("state", state);
    onPosition(0);
  }

  return {
    play,
    pause,
    stop,
    seek,
    retune,
    load,
    setLoop,
    /** Play from outside the loop starts at its start (on) or where it is (off). @param {boolean} on */
    setLoopStartsPlay(on) {
      loopStartsPlay = on;
    },
    playStartFor,
    on: events.on,
    get state() {
      return state;
    },
    get playing() {
      return isPlaying();
    },
    get position() {
      return currentPosition();
    },
    /**
     * The position that was being heard at `eventTime` (the performance
     * clock, e.g. a key press's timeStamp) while playing, so something
     * marked "now" lands where it was heard; the resting position otherwise.
     * @param {number} eventTime
     */
    positionAt: (eventTime) => (isPlaying() ? positionHeardAt(eventTime) : currentPosition()),
    /** @param {number} time On the AudioContext clock. */
    positionAtOutput: (time) => timelinePositionAt(segments, time, duration),
    get duration() {
      return duration;
    },
    /** The active A–B loop, or null. */
    get loop() {
      return loop;
    },
  };
}

/** @typedef {ReturnType<typeof createTransport>} Transport */
