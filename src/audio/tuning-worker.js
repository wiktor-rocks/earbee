// Tuning (src/features/tuning.js): measures one file's tuning, off the
// page's main thread (a module Worker, one per measurement). It decodes the
// file again rather than use the player's samples: those were handed to
// the audio thread when the file opened (audio/engine.js). The whole track
// goes through core/tuning.js's meter, as mono, once.
//
// Messages:
//   page → { type: "measure", media, options }  (media: a File, or
//          { name, url }: core/media.js; options: CONFIG.tuning)
//   ←      { type: "progress", fraction } …  (at most every 100 ms)
//   ←      { type: "result", offsetCents, strength, peaks }  offsetCents
//          null if it couldn't tell (core/tuning.js)
// or ← { type: "error", kind, message }, kind as in decode-worker.js
import { createTuningMeter } from "../core/tuning.js";
import { DecodeError, eachMono, openTrack } from "./open-track.js";

const scope = /** @type {any} */ (self);

async function measure(media, options) {
  const opened = await openTrack(media);
  const { sampleRate, duration } = opened;
  const meter = createTuningMeter(sampleRate, options);
  let reportedAt = -Infinity;
  await eachMono(opened, 0, Infinity, 0, (mono, at) => {
    meter.push(mono);
    const now = performance.now();
    if (now - reportedAt > 100 && duration > 0) {
      reportedAt = now;
      scope.postMessage({ type: "progress", fraction: Math.min(1, at / sampleRate / duration) });
    }
  });
  return meter.finish();
}

scope.onmessage = async ({ data }) => {
  if (data.type !== "measure") return;
  try {
    scope.postMessage({ type: "result", ...(await measure(data.media, data.options)) });
  } catch (error) {
    const kind = error instanceof DecodeError ? error.kind : error instanceof RangeError ? "out-of-memory" : "failed";
    scope.postMessage({ type: "error", kind, message: String(error?.message ?? error) });
  }
};
