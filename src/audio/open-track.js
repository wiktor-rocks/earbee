// Opening a file's audio track with Mediabunny, for the Workers that read
// it: decode-worker.js (the sound to play), beat-worker.js (the beats) and
// tuning-worker.js (the tuning); and reading it as mono (eachMono).
import {
  ALL_FORMATS,
  AudioSampleSink,
  BlobSource,
  HLS,
  Input,
  UrlSource,
} from "../../node_modules/mediabunny/dist/bundles/mediabunny.mjs";
import { mediaSource, singleFileFormats } from "../core/media.js";

// A failure the page can explain; `kind` is one of decode-worker.js's.
export class DecodeError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

/**
 * The primary audio track of `media` (a File, or { name, url }: core/media.js),
 * with when it starts and how long it is. Throws a DecodeError if it can't
 * be read ("cannot-decode" or "no-audio") or is FLAC ("failed").
 * @param {import("../core/media.js").Media} media
 */
export async function openTrack(media) {
  const input = new Input({
    formats: singleFileFormats({ ALL_FORMATS, HLS }),
    source: mediaSource(media, { BlobSource, UrlSource }),
  });
  let track;
  try {
    track = await input.getPrimaryAudioTrack();
  } catch (error) {
    throw new DecodeError("cannot-decode", String(error?.message ?? error));
  }
  if (!track) throw new DecodeError("no-audio", "no audio track");
  // FLAC isn't supported, whatever the file is called or whatever holds it.
  // "failed", because "cannot-decode" would make decoder.js try again with
  // decodeAudioData. ALAC needs no check: neither Mediabunny nor Chromium
  // reads it (e2e/07-errors.cjs).
  if (track.codec === "flac") throw new DecodeError("failed", "FLAC isn't supported");
  if (!(await track.canDecode())) throw new DecodeError("cannot-decode", `can't decode ${track.codec ?? "its codec"}`);

  const [end, first] = await Promise.all([track.computeDuration(), track.getFirstTimestamp()]);
  return {
    input,
    track,
    first,
    duration: end - first,
    sampleRate: track.sampleRate,
    channels: track.numberOfChannels,
  };
}

// Calls `each(mono, at)` with the track's samples mixed to mono, in
// chunks, from input sample `from` (by the timestamps; decoding starts
// `preRoll` seconds earlier, so the decoder has warmed up) until at least
// `to` (Infinity: the end); `at` is the chunk's first sample. Mixed as the
// beat finders always have: each channel / channels.
export async function eachMono({ track, first, sampleRate }, from, to, preRoll, each) {
  const start = from === 0 ? first : Math.max(first, first + from / sampleRate - preRoll);
  const end = Number.isFinite(to) ? first + to / sampleRate + 0.1 : undefined; // a little past: whole chunks
  let plane = new Float32Array(0);
  let mono = new Float32Array(0);
  let at = -1; // the input sample the next chunk starts with, once started
  for await (const sample of new AudioSampleSink(track).samples(start, end)) {
    try {
      const frames = sample.numberOfFrames;
      let skip = 0;
      if (at < 0) {
        // Warming up: drop what comes before `from`.
        const position = Math.round((sample.timestamp - first) * sampleRate);
        if (position + frames <= from) continue;
        skip = Math.max(0, from - position);
        at = position + skip;
      }
      const count = frames - skip;
      if (plane.length < count) [plane, mono] = [new Float32Array(count), new Float32Array(count)];
      const channels = sample.numberOfChannels;
      mono.fill(0, 0, count);
      for (let c = 0; c < channels; c++) {
        sample.copyTo(plane, { planeIndex: c, format: "f32-planar", frameOffset: skip, frameCount: count });
        for (let i = 0; i < count; i++) mono[i] += plane[i] / channels;
      }
      each(mono.subarray(0, count), at);
      at += count;
    } finally {
      sample.close();
    }
    if (at >= to) break; // also stops the decoder
  }
}
