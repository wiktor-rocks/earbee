// Every tunable number lives here. Sliders, presets, EQ bands and step
// sizes are generated from it (see the header of app.js).
export const CONFIG = {
  speed: {
    min: 0.05,
    max: 3,
    step: 0.01,
    initial: 1,
    nudge: 0.01, // Shift+, / Shift+. slow down / speed up by this much
    presets: [0.1, 0.25, 0.35, 0.4, 0.45, 0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1],
    // The presets next to the speed knob; the rest are behind its "…".
    dockPresets: [0.5, 0.75, 1],
  },
  volume: { min: 0, max: 200, step: 1, initial: 100 }, // percent
  // The Mixer's Balance: percent, -100 (only the left) … 100 (only the right).
  balance: { min: -100, max: 100, step: 1, initial: 0 },
  semitones: { min: -12, max: 12, step: 1, initial: 0 },
  cents: { min: -50, max: 50, step: 1, initial: 0 },

  // Tuning (src/features/tuning.js): the Pitch section's Tune button
  // measures the song's tuning (core/tuning.js, which explains each
  // number) and sets Fine so it plays at the reference A next to it.
  // Off: the button and the box are removed.
  tuning: {
    enabled: true,
    reference: { min: 400, max: 480, step: 0.1, initial: 440 }, // Hz, the A tuned to
    frameSeconds: 0.186, // each spectrum's length: 8192 samples at 44.1 and 48 kHz
    band: { low: 100, high: 2500 }, // Hz, where the peaks are looked for
    peaksPerFrame: 8,
    peakFloor: 0.05, // a peak counts from this share of the frame's loudest (−26 dB)
    silence: 0.001, // a frame whose loudest peak is quieter (−60 dB) is skipped
    smoothCents: 3,
    refineCents: 8,
    // Clear enough to answer: this much of the weight together (0 … 1),
    // from at least this many peaks (about 10 s of a single clear note).
    minStrength: 0.2,
    minPeaks: 100,
    startTimeoutMs: 30_000, // a worker that hasn't opened the file by then has failed
  },

  // The knobs in the dock (ui/knob.js), for every setting above and the
  // EQ bands. `travel`: pixels of drag from one end of the range to the
  // other at the Knob sensitivity setting's 100 % (speed: about 0.004× a
  // pixel); `fine`: how many times slower
  // with Shift; `wheelPixels`: how far one wheel notch turns it, as
  // pixels of drag (with Shift, a notch is one step).
  knob: { travel: 800, fine: 5, wheelPixels: 40 },

  eq: {
    gain: { min: -24, max: 24, step: 0.1, initial: 0 }, // dB, per band
    enabledInitially: false,
    // `id` is also the knob's element id; its readout is `${id}Value`.
    bands: [
      { id: "eqLow", label: "Low", type: "lowshelf", frequency: 120 },
      { id: "eqLowMid", label: "Lo-mid", type: "peaking", frequency: 400, Q: 1 },
      { id: "eqMid", label: "Mid", type: "peaking", frequency: 1000, Q: 1 },
      { id: "eqHighMid", label: "Hi-mid", type: "peaking", frequency: 3000, Q: 1 },
      { id: "eqHigh", label: "High", type: "highshelf", frequency: 6000 },
    ],
    // Focus: keeps a range of notes and cuts everything outside it, to hear
    // one instrument or voice. `range`: its lowest and highest note as MIDI
    // numbers (A0 to C8); an end left at its limit cuts nothing on that side,
    // so the whole range is "off". Each cut is a Butterworth filter of
    // 2 × `stages` poles (4: 48 dB an octave), at the edge note's frequency,
    // moved with the pitch shift so a preset still finds its instrument.
    // `presets`: the chips in the EQ popover; their ranges cover the
    // instrument's notes and its lowest overtones, which make a note easy to
    // name (fundamentals alone sound muffled).
    focus: {
      range: { min: 21, max: 108, step: 1 },
      stages: 4,
      presets: [
        { id: "bass", label: "Bass guitar", low: "B0", high: "C5" },
        { id: "guitar", label: "Guitar", low: "D2", high: "C7" },
        { id: "soprano", label: "Soprano", low: "A3", high: "F6" },
        { id: "alto", label: "Alto", low: "D3", high: "C6" },
        { id: "tenor", label: "Tenor", low: "A2", high: "G5" },
        { id: "bassVoice", label: "Bass voice", low: "C2", high: "C5" },
        { id: "pianoLeft", label: "Piano, left hand", low: "A0", high: "F4" },
        { id: "pianoRight", label: "Piano, right hand", low: "B3", high: "C8" },
      ],
    },
  },

  // Step sizes (seconds) for ← / → and the step buttons; ↑ / ↓ pick one.
  // Holding ← / → repeats the step, which makes it a rewind / fast-forward.
  // While playing, a beat or bar step back within `chainMs` of the one
  // before goes back from the beat that one landed on, so they add up
  // (features/playback.js).
  step: { sizes: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10], initial: 1, chainMs: 1000 },

  loop: {
    // Shortest A–B loop; a Shift+drag shorter than this is a plain click.
    minSeconds: 0.05,
    // Pointer distance (CSS px) from a loop edge that grabs the edge (with
    // Shift); without Shift, a click this close seeks exactly to it.
    edgeGrabPx: 6,
  },

  marks: {
    // Shortest region; R pressed twice closer together than this cancels it.
    minSeconds: 0.05,
    // Shift+← skips a mark the cursor is less than this past, so pressing
    // it again while playing keeps going back instead of returning to the
    // mark just jumped to.
    jumpBackSeconds: 0.5,
  },

  // Undo and redo (src/features/undo.js): the most steps kept back; older
  // ones go.
  undo: { limit: 200 },

  audio: {
    // Smoothing for volume and EQ changes, so they don't click.
    paramRampSeconds: 0.015,
    // How large a buffer the sound goes out through: "playback" asks for
    // one that rides out a busy computer (about 23 ms here, against 11 for
    // the browser's default, "interactive"), so playback doesn't drop out
    // while other programs work; a key press is heard that much later, and
    // the time shown allows for it (audio/engine.js outputDelay). Measured
    // in docs/diagnostics/audio-dropouts.md.
    latencyHint: /** @type {AudioContextLatencyCategory} */ ("playback"),
    // Brick-wall limiter that stops volume > 100% and EQ boosts clipping.
    limiter: { threshold: -1, knee: 0, ratio: 20, attack: 0.002, release: 0.1 },
    // Rate for files the chunked decoder can't read, which decodeAudioData
    // resamples to (see audio/decoder.js).
    fallbackSampleRate: 48000,
    // A track may use at most this share of the memory the system has
    // available; a longer one is refused instead of crashing the app.
    maxMemoryShare: 0.8,
    // Decoding in parallel: a track of at least `minDuration` seconds is
    // split into one part per spare core, at most `maxWorkers` (4 decode an
    // hour of MP3 3× faster than 1; 7 are no faster than 4). Each part but
    // the first starts decoding `preRoll` seconds early, so its decoder has
    // warmed up (MP3, AAC and Opus are then sample-exact), and the parts
    // are joined where their samples match: within `maxLag` seconds of
    // where the timestamps say, over `joinWindow` frames, to `joinTolerance`
    // (see core/media.js findJoins and docs/diagnostics/long-file-loading.md).
    // AAC's noisy bands never decode the same twice, so the match is looked
    // for in the first `overlap` seconds of a part, which both parts decode.
    parallel: {
      minDuration: 60,
      maxWorkers: 4,
      preRoll: 1,
      maxLag: 0.05,
      overlap: 1,
      joinWindow: 2048,
      joinTolerance: 1e-4,
    },
  },

  video: {
    // Files treated as video (also anything with a video/* type).
    extensions: ["mp4", "m4v", "mov", "webm", "mkv", "ogv"],
    // If decoding falls this far behind playback (heavy file at high
    // speed), restart decoding at the current position instead of lagging.
    maxLagSeconds: 0.5,
    // A paused picture whose canvas was resized is shown scaled at once,
    // then drawn again, sharp, this long after the last resize (the stage
    // split handle resizes it every frame while dragged).
    resizeRedrawMs: 150,
    // Zooming into the picture (features/video-zoom.js): up to `max` times
    // the whole frame; the wheel zooms by e^(`wheelSpeed` × its pixels), a
    // notch (100 px) about 16 %; Ctrl+= / Ctrl+- by `keyFactor`. The worker
    // keeps a copy of the frame on screen, at most `stillMaxPixels` (4K),
    // to redraw it at once when the view moves: paused, and playing zoomed
    // in while frames come more than `copyApartSeconds` apart.
    zoom: { max: 8, wheelSpeed: 0.0015, keyFactor: 1.25, stillMaxPixels: 3840 * 2160, copyApartSeconds: 0.08 },
    // Ready points (video/view.js): the loop start, the start point and the
    // nearest marks each get a decoder waiting there, so a jump there is
    // sharp at once. At most `max` of them; one gets ready while the sharp
    // decoding is idle and playback isn't behind by `pauseWhenBehindSeconds`,
    // looking again every `waitMs` meanwhile.
    // Points closer than `sameSeconds` share a decoder (a jump that far past
    // its frame shows it, then decodes on to the exact one).
    // Each waiting decoder holds about `heldFrames` decoded frames (measured
    // 2026-10-27: ~50 at 1080p, ~31 at 4K, H.264), so together they get at
    // most `maxBytes`, and at most `maxMemoryShare` of the memory free when
    // the video opens (video/ready-budget.js). Both come from the level
    // chosen in Settings › Advanced ("Memory for sharp video jumps"); at
    // Normal: 4 at 1080p, 1 at 4K when memory allows, none at 8K.
    readyPoints: {
      max: 4,
      heldFrames: 48,
      levels: {
        off: { maxBytes: 0, maxMemoryShare: 0 }, // none
        low: { maxBytes: 320e6, maxMemoryShare: 0.05 }, // HD only, one or two
        normal: { maxBytes: 640e6, maxMemoryShare: 0.15 }, // 4K gets one when memory allows
        high: { maxBytes: 1280e6, maxMemoryShare: 0.3 }, // 4K gets two
      },
      sameSeconds: 0.05,
      pauseWhenBehindSeconds: 0.1,
      waitMs: 20,
    },
    // The video worker's clock (video/video-worker.js): between the page's
    // positions it moves on by itself, at the rate measured over at least
    // rateWindowMs, for at most maxAheadMs past the latest (if the page
    // stops sending them, the picture stops there).
    clock: { rateWindowMs: 100, maxAheadMs: 250 },
    // Low-resolution proxy: a small copy of the video, encoded in the
    // background after it loads. Its frames are cheap to decode anywhere,
    // so it fills in at full frame rate (blurry) wherever the sharp frame
    // still needs decoding: distant seeks, dragging, catching up after a
    // jump during playback.
    proxy: {
      width: 320, // px; height follows the video's aspect ratio
      maxFps: 30, // higher frame rates are thinned to this
      keyframeInterval: 15, // frames; seeking decodes at most this many
      bitrate: 400_000, // bits/s; ≈ 3 MB per minute of video
      // The proxy is only used when the sharp picture is at least this far
      // from where it should be, so normal playback never shows it.
      useWhenOffBySeconds: 0.15,
      // After a seek, sharp decoding waits this long (or until the proxy
      // frame is on screen) so the proxy, not the busy sharp decoder, gets
      // the CPU first and the picture responds at once.
      headStartMs: 60,
      // A frame asked for where the proxy isn't built yet moves the building
      // there, starting this many seconds before it, so small steps back
      // are covered too (see video/proxy.js).
      leadSeconds: 5,
      // Builders at once (at most half the CPU threads): each re-encodes
      // its own part of the video, so the whole of it is ready sooner.
      builders: 3,
    },
  },

  waveform: {
    // How far the mouse wheel can zoom in, relative to fit-to-width.
    maxZoomMultiplier: 48,
    // A newly opened file starts zoomed in to show this many seconds from
    // its start (or the whole track, if shorter), within the zoom limits.
    initialViewSeconds: 15,
    // Peaks per second of audio in the drawing: enough for 2 per pixel at
    // maximum zoom on the widest possible window, within these limits.
    minPeaksPerSecond: 50,
    maxPeaksPerSecond: 8000,
  },

  // With a video, the handle between the picture and the timeline
  // (features/stage-split.js). `timelineShare`: the timeline's part of the
  // stage's height at first (and for each new file). A drag keeps the
  // timeline at least `minTimeline` px (style.css's --timeline-min is the
  // same) and the picture at least `minVideo` px; a share read from a
  // project file is kept within `minShare`–`maxShare`.
  stage: { timelineShare: 0.23, minTimeline: 110, minVideo: 120, minShare: 0.1, maxShare: 0.9 },

  // Settings › Layout › Hide the top bar (features/topbar-autohide.js): it
  // comes back when the pointer is within `topbarRevealPx` of the window's
  // top, and goes `topbarHideMs` after the pointer leaves it.
  layout: { topbarRevealPx: 4, topbarHideMs: 600 },

  beats: {
    // The beat lines over the waveform (B; features/beats.js) are hidden
    // when zoomed out so far that beats are closer than this.
    minSpacingPx: 5,
    // The click on each beat (Settings › General): a short decaying sine,
    // higher on the first beat of each bar.
    click: { frequency: 1500, accentFrequency: 2200, level: 0.5, seconds: 0.04 },
    // Clicks are put on the audio clock this far ahead, topped up this often.
    clickLookaheadSeconds: 0.12,
    clickTickMs: 25,
    // While the beat lines show, loop edges and marks snap to a beat this
    // close: dragged, within this many pixels; set by a key ([ ] M R),
    // within this share of a beat.
    snapPx: 8,
    snapKeyFraction: 0.25,
    // A project's edits to the beats found (core/beat-edits.js, the ♩ menu),
    // as they start for a new track: bars and the steady grid on, nothing else.
    edits: { bars: true, steady: true, tempo: 1, subdivide: 1, barShift: 0 },
    // The steady grid: the local beat is the median gap over `periodBeats`
    // beats; a beat closer than `dropBelow` of it to the one before is a
    // stray; a gap within `fillTolerance` of a whole number of beats (up to
    // `maxFill`) is filled; a bar start closer than `barDropBelow` of the
    // median bar to the one before isn't one.
    steady: { periodBeats: 32, dropBelow: 0.6, fillTolerance: 0.2, maxFill: 16, barDropBelow: 0.6 },
    // Subdivision lines (the ♩ menu) are hidden when closer than this.
    minSubdivisionSpacingPx: 7,
    // How far "Move bar start" can go, in beats, either way.
    maxBarShift: 16,
    // Finding the beats: this many workers prepare the model's input
    // (audio/beat-worker.js), a window each, keeping ahead of the model.
    // More prepare faster, but share the CPU with the model, which uses 4
    // threads itself.
    prepareWorkers: 2,
    // A worker that hasn't opened the file by then counts as failed, so a
    // search never hangs at 0 % (audio/beat-input.js).
    startTimeoutMs: 30_000,
  },

  // The notifications (ui/toast.js): how long a confirmation shows, how
  // many at once (a new one pushes out the oldest). Their log (Settings ›
  // Notifications, the master log): how many entries it keeps (the oldest
  // go), how long an entry's text and its detail (a stack) may be, how
  // much of the browser's storage it may take (in characters: the oldest
  // details go first), and how long anything but an error waits to be
  // stored (a burst is one write). Its list: a detail longer than
  // `foldedLines` shows folded; Copy reads "Copied" for `copiedMs`. The
  // main process's entries (electron/main-log.js): how many wait while no
  // page can take them (the newest), and how close together a utility
  // process's stderr lines come to be one entry (ms).
  notifications: {
    showMs: 4000,
    max: 3,
    logMax: 500,
    textMax: 500,
    detailMax: 3000,
    storeMax: 1_000_000,
    saveAfterMs: 1000,
    foldedLines: 3,
    copiedMs: 2000,
    mainWaitingMax: 100,
    stderrGapMs: 500,
  },

  // Searching by words in the From YouTube dialog (features/download.js):
  // how many past searches it keeps (the oldest go).
  search: { historyMax: 20 },

  // Keyboard shortcuts (ui/shortcuts.js).
  shortcuts: {
    // Keys a user's own shortcut may not take (Settings › Shortcuts,
    // ui/shortcut-editor.js), as the system, a text field or a Mac's menu
    // bar has them. `ctrl`: only with Ctrl (Cmd on a Mac) held; left out,
    // with or without. Shift doesn't matter.
    reserved: [
      { code: "Tab" }, // moving between the controls
      { code: "KeyA", ctrl: true }, // select all
      { code: "KeyC", ctrl: true }, // copy
      { code: "KeyV", ctrl: true }, // paste
      { code: "KeyX", ctrl: true }, // cut
      { code: "KeyN", ctrl: true }, // a Mac's File › New Window
      { code: "KeyW", ctrl: true }, // close the window
      { code: "KeyQ", ctrl: true }, // quit
      { code: "KeyH", ctrl: true }, // a Mac: hide EarBee
      { code: "KeyM", ctrl: true }, // a Mac: minimise
      { code: "Comma", ctrl: true }, // a Mac's Settings…
      { code: "Backquote", ctrl: true }, // a Mac: the next window
    ],
    // Keys a text field keeps while it's being typed in, with Ctrl (Cmd)
    // or Shift too: they move or delete in the text (Ctrl+← a word back).
    // A user's own shortcut on one of them works everywhere else
    // (ui/shortcuts.js). By `event.key`, so the number pad's count too.
    textKeys: [
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "Home",
      "End",
      "PageUp",
      "PageDown",
      "Backspace",
      "Delete",
    ],
  },

  // Stems (src/features/stems/): the open song split into its instruments
  // by the stem model (electron/stems/). Off, none of it loads: no section
  // in the panel, nothing asked of the main process.
  stems: {
    enabled: true,
    // In the panel's order; `id` is the model's name for it. "other" is
    // whatever the model didn't put in the rest.
    list: [
      { id: "vocals", label: "Vocals" },
      { id: "drums", label: "Drums" },
      { id: "bass", label: "Bass" },
      { id: "guitar", label: "Guitar" },
      { id: "piano", label: "Piano" },
      { id: "other", label: "Other" },
    ],
    // Each stem's volume knob: 1 is the stem as separated, 2 twice as loud
    // (as the Mixer's own Volume goes to 200 %).
    volume: { min: 0, max: 2, step: 0.01, initial: 1 },
    // Each stem's pan knob: percent, -100 (all left) … 100 (all right).
    pan: { min: -100, max: 100, step: 1, initial: 0 },
    // A project keeps the stems as Opus at this bitrate (stems/opus.js):
    // about 6 MB a stem for a 4-minute song.
    bitrate: 192_000,
    // The model hears 44.1 kHz; a song at another rate is resampled for it.
    sampleRate: 44100,
    // The stems' resampling (to and from Opus's 48 kHz, and to the song's
    // rate) uses a shorter filter than the beat model's (core/resample.js):
    // as accurate up to 19 kHz, 2.2× faster (measured: 48.3 dB against
    // 48.6 for a round trip; 16 lost the top, at 41 dB).
    resampleZeroCrossings: 24,
    // This many workers encode new stems for saving, or decode a project's,
    // at once (at most half the cores), so playback keeps its share of the CPU.
    workers: 3,
    // Samples per message to and from the stem process (4 MB), so no
    // message holds a whole song.
    chunk: 1 << 20,
    // The stems are kept in 16 bits from -headroom to +headroom: one scale
    // for every stem and song, known before any of it is separated (a stem
    // can be louder than the song where others cancel it out).
    headroom: 2,
    // Separating starts with the loop; without one, with this much of the
    // song around the playhead (seconds before and after it).
    firstPart: { before: 5, after: 20 },
    // The loop alone holds its stems in a window this many seconds wider
    // on each side (every segment touching it, 7.8 s, ends within it).
    window: 8,
    // A song is separated, or a project's stems brought back, only if what
    // they'd take (stems/memory.js) fits in `share` of the memory available
    // (as a track: CONFIG.audio.maxMemoryShare), or where that can't be
    // told (macOS), in `totalShare` of all of it. `model`: the stem
    // model's working memory for a segment (about 2 GB: electron/stems/process.js).
    // `blend`: the stem process's blend around the segments still to do
    // (electron/stems/separate.js, keepFor): about 3.4 MB a block, a few
    // blocks at each edge of what's done, a little more if the loop moved
    // to another part meanwhile.
    memory: { model: 2e9, blend: 100e6, share: 0.8, totalShare: 0.5 },
  },

  // Recent files (electron/recent-files.js, src/features/recent.js): how
  // many are kept per list (projects, files), all shown on the welcome
  // screen, and how many of each the File menu shows.
  recent: { max: 8, inMenu: 5 },

  // The last session (src/features/project/last-session.js): kept this
  // long after a change (ms; several in a row, once), and while playing,
  // this often for the place (ms). A stems file another EarBee made, that
  // nothing here names, is left alone this long (electron/session-store.js).
  session: { autosaveDelay: 2000, playingInterval: 30000, othersKeptMs: 24 * 60 * 60 * 1000 },

  // Downloads not saved in a project (electron/unsaved-downloads.js): how
  // many files projects linked to are remembered (the newest), how often a
  // running EarBee says so (ms), and how long one that hasn't is taken for
  // gone (ms).
  downloads: { keptMax: 500, beatMs: 5 * 60 * 1000, staleMs: 15 * 60 * 1000 },

  // Save projects automatically (Settings › General, features/project/):
  // how long after a change a project saves itself (ms; several in a row,
  // once).
  project: { autosaveDelay: 2000 },
};
