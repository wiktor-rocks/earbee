// The transport (src/audio/transport.js) against a fake audio engine and a
// fake clock: positions, pausing at what was heard, seeking, speed changes,
// the A–B loop and the end of the track.
import assert from "node:assert/strict";
import { beforeEach, describe, mock, test } from "node:test";
import { createTransport } from "../../src/audio/transport.js";

// One clock (seconds) drives both the engine's AudioContext time and
// performance.now(), as in the browser.
let clock = 0;
let outputDelay = 0;
let frames = [];
let rate = 1;
let scheduled = [];

Object.defineProperty(globalThis, "performance", { value: { now: () => clock * 1000 }, configurable: true });
globalThis.requestAnimationFrame = (callback) => frames.push(callback);
globalThis.cancelAnimationFrame = () => {
  frames = [];
};

const engine = {
  now: () => clock,
  outputDelay: () => outputDelay,
  schedule: (segment) => scheduled.push(segment),
};

// Runs the pending animation frame (the transport requests the next one itself).
function frame() {
  const pending = frames;
  frames = [];
  for (const callback of pending) callback();
}

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message ?? ""} expected ${expected}, got ${actual}`);

function setup(duration = 10) {
  const transport = createTransport({ engine, getRate: () => rate, getSemitones: () => 0 });
  const events = [];
  for (const name of ["state", "jump"]) transport.on(name, (value) => events.push([name, value]));
  transport.load(duration);
  events.length = 0;
  scheduled = [];
  return { transport, events };
}

beforeEach(() => {
  clock = 0;
  outputDelay = 0;
  frames = [];
  rate = 1;
  scheduled = [];
});

describe("loading", () => {
  test("a track makes it ready at 0; no track makes it empty", () => {
    const transport = createTransport({ engine, getRate: () => rate, getSemitones: () => 0 });
    assert.equal(transport.state, "empty");
    transport.load(10);
    assert.equal(transport.state, "ready");
    assert.equal(transport.position, 0);
    assert.equal(transport.duration, 10);
    transport.load(0);
    assert.equal(transport.state, "empty");
  });

  test("a new track is announced even when the old one was still ready", () => {
    const { transport, events } = setup();
    transport.seek(4); // no state change: still "ready"
    events.length = 0;
    transport.load(20);
    assert.deepEqual(
      events.filter(([name]) => name === "state"),
      [["state", "ready"]],
    );
  });
});

describe("playing", () => {
  test("the position follows the clock at the current speed", () => {
    const { transport } = setup();
    rate = 0.5;
    transport.play();
    assert.equal(transport.state, "playing");
    clock = 4;
    near(transport.position, 2);
    assert.deepEqual(
      { input: scheduled[0].input, rate: scheduled[0].rate, active: scheduled[0].active },
      { input: 0, rate: 0.5, active: true },
    );
  });

  test("a speed change continues from the same spot, without a jump", () => {
    const { transport, events } = setup();
    transport.play();
    clock = 2;
    rate = 2;
    transport.retune();
    near(transport.position, 2);
    clock = 3;
    near(transport.position, 4);
    assert.ok(!events.some(([name]) => name === "jump"));
  });

  test("pause stops at what was being heard, not where the engine is", () => {
    const { transport } = setup();
    outputDelay = 0.1;
    transport.play();
    clock = 2;
    transport.pause(performance.now());
    assert.equal(transport.state, "paused");
    near(transport.position, 1.9);
    near(scheduled.at(-1).input, 1.9);
    assert.equal(scheduled.at(-1).active, false);
  });

  test("a pause asked for earlier (an older event) stops earlier", () => {
    const { transport } = setup();
    transport.play();
    clock = 3;
    transport.pause(2500); // the key went down 0.5 s ago
    near(transport.position, 2.5);
  });

  test("stop returns to 0", () => {
    const { transport } = setup();
    transport.play();
    clock = 3;
    transport.stop();
    assert.equal(transport.state, "stopped");
    assert.equal(transport.position, 0);
  });
});

describe("seeking", () => {
  test("while paused: moves there and reports a jump", () => {
    const { transport, events } = setup();
    transport.seek(4);
    assert.equal(transport.position, 4);
    assert.deepEqual(events.at(-1), ["jump", 4]);
    assert.equal(transport.state, "ready");
  });

  test("while playing: keeps playing from there; clamped to the track", () => {
    const { transport } = setup();
    transport.play();
    clock = 1;
    transport.seek(7);
    clock = 2;
    near(transport.position, 8);
    transport.seek(99);
    near(scheduled.at(-1).input, 10);
  });
});

describe("end of the track", () => {
  test("playing to the end stops there and ends; Play starts again from 0", () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const { transport } = setup(3);
      transport.play();
      clock = 3;
      mock.timers.tick(3000);
      assert.equal(transport.state, "ended");
      assert.equal(transport.position, 3);
      transport.play();
      near(scheduled.at(-1).input, 0);
    } finally {
      mock.timers.reset();
    }
  });

  test("a looping track never ends", () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const { transport } = setup(3);
      transport.setLoop({ start: 1, end: 2 });
      transport.play();
      clock = 100;
      mock.timers.tick(100_000);
      assert.equal(transport.state, "playing");
    } finally {
      mock.timers.reset();
    }
  });
});

describe("A–B loop", () => {
  test("segments always carry the loop (0, 0 when there is none)", () => {
    const { transport } = setup();
    transport.play();
    assert.deepEqual([scheduled.at(-1).loopStart, scheduled.at(-1).loopEnd], [0, 0]);
    transport.setLoop({ start: 1, end: 3 });
    assert.deepEqual([scheduled.at(-1).loopStart, scheduled.at(-1).loopEnd], [1, 3]);
  });

  test("the position wraps back to the start, and the wrap is a jump marked as one", () => {
    const { transport, events } = setup();
    const marks = [];
    transport.on("jump", (time, info) => marks.push(info));
    transport.setLoop({ start: 1, end: 3 });
    transport.seek(1);
    events.length = marks.length = 0;
    transport.play(); // starts inside the loop
    near(transport.position, 1);
    clock = 1.5;
    frame();
    near(transport.position, 2.5);
    clock = 2.5; // 1 + 2.5 = 3.5 → wraps to 1.5
    frame();
    near(transport.position, 1.5);
    assert.equal(events.filter(([name]) => name === "jump").length, 1);
    assert.deepEqual(marks, [{ wrapped: true }]);
    // A seek is a jump of its own, not a wrap.
    transport.seek(2);
    assert.equal(marks.at(-1), undefined);
  });

  test("turning a loop on while playing outside it moves to its start", () => {
    const { transport, events } = setup();
    transport.play();
    clock = 5;
    transport.setLoop({ start: 1, end: 3 });
    near(transport.position, 1);
    assert.equal(events.at(-1)[0], "jump");
  });

  // The engine is ahead of what's heard by the output delay, so a loop's end
  // set just ahead of the ear (] snapped to the coming beat) is behind it.
  for (const early of [0.02, 0.05, 0.08]) {
    test(`a loop's end set ${early * 1000} ms before it's heard is looped, in time`, () => {
      const { transport, events } = setup(60);
      outputDelay = 0.085;
      transport.play();
      clock = 10 - early + outputDelay;
      frame();
      near(transport.position, 10 - early);
      const marks = [];
      transport.on("jump", (time, info) => marks.push(info));
      events.length = 0;
      transport.setLoop({ start: 6, end: 10 });

      const { input, loopStart, loopEnd } = scheduled.at(-1);
      assert.deepEqual([loopStart, loopEnd], [6, 10]);
      near(input, 6 + outputDelay - early, "as far into the loop as it was past its end:");
      // The cursor shows what's heard: up to the end, then from the start,
      // never past the end, so a pause there stays in the loop.
      near(transport.position, 10 - early);
      assert.deepEqual(events, [], "not a move of yours");
      clock += early + 0.001;
      near(transport.position, 6.001);
      frame();
      assert.deepEqual(marks, [{ wrapped: true }], "a wrap like any other");
      clock += 3;
      near(transport.position, 9.001);
      clock += 1;
      near(transport.position, 6.001);
    });
  }

  test("a pause just after such a wrap rests in the loop, and Play goes on in it", () => {
    const { transport } = setup(60);
    outputDelay = 0.085;
    transport.play();
    clock = 10.065; // 9.98 heard
    transport.setLoop({ start: 6, end: 10 });
    clock += 0.04;
    transport.pause();
    near(transport.position, 6.02);
    transport.play();
    assert.deepEqual([scheduled.at(-1).loopStart, scheduled.at(-1).loopEnd], [6, 10]);
  });

  test("a loop's end set at the track's end just before it's heard is looped too", () => {
    const { transport } = setup();
    outputDelay = 0.085;
    transport.play();
    clock = 10.065;
    transport.setLoop({ start: 6, end: 10 });
    assert.deepEqual([scheduled.at(-1).input, scheduled.at(-1).loopStart, scheduled.at(-1).loopEnd], [6, 6, 10]);
    clock += 3;
    assert.equal(transport.state, "playing");
    near(transport.position, 6 + 3 - outputDelay);
  });

  test("the loop's start moved up while the engine has wrapped already: from the new start", () => {
    const { transport } = setup();
    outputDelay = 0.085;
    transport.setLoop({ start: 1, end: 3 });
    transport.seek(1);
    transport.play();
    clock = 2.05; // 2.965 heard, the engine at 1.05
    near(transport.position, 2.965);
    transport.setLoop({ start: 2, end: 3 });
    assert.deepEqual([scheduled.at(-1).input, scheduled.at(-1).loopStart, scheduled.at(-1).loopEnd], [2, 2, 3]);
  });

  test("from before the loop, playback runs into it and is caught there", () => {
    const { transport } = setup();
    transport.setLoop({ start: 2, end: 4 });
    transport.play(); // from 0, outside the loop
    near(transport.position, 0);
    assert.deepEqual([scheduled.at(-1).loopStart, scheduled.at(-1).loopEnd], [2, 4]);
    clock = 3;
    near(transport.position, 3); // played on into the loop
    clock = 4.5; // 4.5 → wraps to 2.5
    near(transport.position, 2.5);
  });

  test("past the loop, a segment carries no loop and playback runs on to the end", () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const { transport, events } = setup();
      transport.setLoop({ start: 1, end: 3 });
      transport.play();
      transport.seek(5); // a click after the loop while playing
      near(transport.position, 5);
      assert.deepEqual([scheduled.at(-1).input, scheduled.at(-1).loopStart, scheduled.at(-1).loopEnd], [5, 0, 0]);
      clock = 5;
      near(transport.position, 10);
      mock.timers.tick(10_000);
      assert.equal(transport.state, "ended");
      assert.ok(!events.some(([name, value]) => name === "jump" && value < 5));
    } finally {
      mock.timers.reset();
    }
  });

  test("playStartFor says where play() would start, and setLoop reports the loop", () => {
    const { transport } = setup();
    const loops = [];
    transport.on("loop", (loop) => loops.push(loop));
    near(transport.playStartFor(4), 4);
    near(transport.playStartFor(10), 0); // after the end: from the top
    transport.setLoop({ start: 1, end: 3 });
    assert.deepEqual(loops, [{ start: 1, end: 3 }]);
    near(transport.playStartFor(2), 2); // inside the loop
    near(transport.playStartFor(5), 5); // outside it too: the loop catches it later, if ahead
    near(transport.playStartFor(0.5), 0.5);
    transport.seek(5);
    transport.play();
    near(transport.position, transport.playStartFor(5));
  });

  test("with setLoopStartsPlay, play from outside the loop starts at its start", () => {
    const { transport } = setup();
    transport.setLoopStartsPlay(true);
    near(transport.playStartFor(5), 5); // no loop: where it is
    near(transport.playStartFor(10), 0); // after the end: from the top
    transport.setLoop({ start: 1, end: 3 });
    near(transport.playStartFor(0.5), 1); // before the loop
    near(transport.playStartFor(5), 1); // after it
    near(transport.playStartFor(10), 1); // after the end: the top is outside it too
    near(transport.playStartFor(2), 2); // inside: where it is
    near(transport.playStartFor(5, { loop: false }), 5); // the loop left out
    near(transport.playStartFor(10, { loop: false }), 0);
    transport.seek(5);
    transport.play();
    near(transport.position, 1);
    transport.pause();
    transport.seek(2.5); // inside: from there
    transport.play();
    near(transport.position, 2.5);
    transport.pause();
    transport.setLoopStartsPlay(false);
    transport.seek(5);
    transport.play();
    near(transport.position, 5); // off again: where it is
  });

  test("an empty or reversed loop is no loop", () => {
    const { transport } = setup();
    transport.setLoop({ start: 3, end: 3 });
    assert.deepEqual([scheduled.at(-1).loopStart, scheduled.at(-1).loopEnd], [0, 0]);
  });
});
