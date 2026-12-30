// src/features/stems/worker.js, separating: the song it sends the stem
// process lines up with what the player plays, and what comes while it's
// still reading the song (the loop moved, Stop) counts at once. The real
// worker, with small files made here and a stand-in for the port.
//
// Samples are compared with assert.ok(a === b), never assert.equal or
// deepEqual: a failing one prints every sample to show the difference,
// which takes gigabytes for a second of stems.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacket,
  MkvOutputFormat,
  Output,
} from "../../node_modules/mediabunny/dist/bundles/mediabunny.mjs";
import { CONFIG } from "../../src/config.js";

const RATE = CONFIG.stems.sampleRate; // the model's: nothing to resample
const BLOCK = RATE / 10; // 0.1 s
const IDS = CONFIG.stems.list.map(({ id }) => id);

// `seconds` of silence with a click at `click` seconds of it, and a gap of
// `gap` seconds in its timestamps halfway.
async function song(seconds, { click = 0, gap = 0 } = {}) {
  const output = new Output({ format: new MkvOutputFormat(), target: new BufferTarget() });
  const source = new EncodedAudioPacketSource("pcm-s16");
  output.addAudioTrack(source);
  await output.start();
  const blocks = seconds * 10;
  const decoderConfig = { codec: "pcm-s16", numberOfChannels: 2, sampleRate: RATE };
  for (let block = 0; block < blocks; block++) {
    const samples = new Int16Array(2 * BLOCK);
    if (block === click * 10) samples.fill(29000, 0, 2);
    const at = block / 10 + (block >= blocks / 2 ? gap : 0);
    await source.add(new EncodedPacket(new Uint8Array(samples.buffer), "key", at, 0.1), { decoderConfig });
  }
  await output.finalize();
  return new File([/** @type {ArrayBuffer} */ (output.target.buffer)], "song.mkv");
}

let workers = 0;
/**
 * A worker of its own; `separate(message)` runs it, `onChunk` hears each
 * chunk of the song it sends the process.
 */
async function startWorker() {
  const posted = []; // to the page
  const sent = []; // to the process
  /** @type {(message: { data: object }) => Promise<void>} */
  let handler = async () => {};
  globalThis.self = /** @type {any} */ ({
    postMessage: (message) => posted.push(message),
    addEventListener: (_type, listener) => (handler = listener),
  });
  await import(`../../src/features/stems/worker.js?${workers++}`);
  const worker = { posted, sent, onChunk: () => {}, tell: (data) => handler({ data }) };
  const port = {
    close() {},
    postMessage(message) {
      sent.push(message);
      if (message.type === "audio") worker.onChunk();
    },
  };
  const separate = (message) =>
    worker.tell({ type: "separate", port, want: { from: 1, to: 2 }, covered: [], stems: null, ...message });
  return Object.assign(worker, { port, separate });
}
const chunksOf = ({ sent }) => sent.filter(({ type, channel }) => type === "audio" && channel === 0);

const earlier = (seconds) =>
  Object.fromEntries(IDS.map((id) => [id, [new Int16Array(seconds * RATE), new Int16Array(seconds * RATE)]]));

test("a gap in the file's sound is closed up, as the player does: the stems stay in step", async () => {
  const worker = await startWorker();
  await worker.separate({ media: await song(4, { click: 3, gap: 0.5 }) });
  const whole = chunksOf(worker).flatMap(({ samples }) => Array.from(samples));
  assert.equal(whole.length, 4 * RATE);
  assert.equal(
    whole.findIndex((value) => value > 0.5),
    3 * RATE,
  );
});

test("the loop moved while the song is still being read: that part first", async () => {
  const worker = await startWorker();
  worker.onChunk = () => {
    worker.onChunk = () => {};
    worker.tell({ type: "want", from: 20, to: 22 });
  };
  await worker.separate({ media: await song(30) });
  const { want } = worker.sent.find(({ type }) => type === "separate");
  assert.deepEqual(want, { from: 20 * RATE, to: 22 * RATE });
});

test("Stop while the song is still being read ends it there, the earlier stems handed back", async () => {
  const media = await song(60);
  const all = await startWorker();
  await all.separate({ media });
  const worker = await startWorker();
  worker.onChunk = () => worker.tell({ type: "stop" });
  const stems = earlier(60);
  await worker.separate({ media, covered: [[0, RATE]], stems });
  assert.ok(chunksOf(worker).length < chunksOf(all).length / 2, `${chunksOf(worker).length} chunks were still read`);
  const done = worker.posted.at(-1);
  assert.equal(done.type, "done");
  assert.ok(done.stems === stems);
  assert.deepEqual(done.covered, [[0, RATE]]);
  assert.equal(
    worker.sent.some(({ type }) => type === "separate"),
    false,
  );
});

test("Stop while the song is still being read, with no stems yet: none are done", async () => {
  const worker = await startWorker();
  worker.onChunk = () => worker.tell({ type: "stop" });
  await worker.separate({ media: await song(30) });
  assert.equal(worker.posted.at(-1).type, "done");
  assert.deepEqual(worker.posted.at(-1).covered, []);
});

test("a song that can't be read any more hands the earlier stems back with the error", async () => {
  const worker = await startWorker();
  const stems = earlier(1);
  await worker.separate({ media: new File([new Uint8Array(10)], "gone.mkv"), covered: [[0, RATE]], stems });
  assert.equal(worker.posted.at(-1).type, "error");
  assert.ok(worker.posted.at(-1).stems === stems);
});

test("a piece that can't be used ends the separation with what's done", async () => {
  const worker = await startWorker();
  await worker.separate({ media: await song(2) });
  const send = (data) => /** @type {any} */ (worker.port).onmessage({ data });
  const half = (from, to) => ({
    type: "piece",
    from,
    to,
    start: from,
    names: IDS,
    samples: IDS.flatMap(() => [new Float32Array(to - from), new Float32Array(to - from)]),
  });
  send(half(0, RATE));
  send({ ...half(RATE, 2 * RATE), samples: [] });
  const done = worker.posted.at(-1);
  assert.equal(done.type, "done");
  assert.ok(done.error);
  assert.deepEqual(done.covered, [[0, RATE]]);
});
