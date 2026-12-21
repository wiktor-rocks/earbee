// @ts-check
/* =====================================================================
 * EarBee: the page's entry point. Read this first.
 *
 * A music-transcription player: open a song or a video, slow it down,
 * shift its pitch, EQ it, mark points and regions on it, and step through
 * it with the keyboard.
 *
 * HOW IT FITS TOGETHER
 *
 *   user input ─► bindings ─► actions ─► transport ─► engine ─► speakers
 *                                │                      ▲
 *                                └─► setSetting() ──────┘
 *   transport.on("position" | "state" | "jump") ─► waveform, video, UI
 *
 *   engine     Web Audio graph: Signalsmith (speed + pitch) → EQ (the
 *              Focus's high- and low-pass, then the bands) → volume → balance
 *              → limiter, in a context at the open track's sample rate; it
 *              plays the track from several pieces, one after the other.
 *              Knows nothing about the UI or `settings`.
 *   decoder    A file's audio, decoded in chunks in Workers (Mediabunny +
 *              WebCodecs) straight into Float32Arrays, with the waveform
 *              peaks; progress and Cancel. A long track is split into parts
 *              decoded at once (one per spare core, up to 4), joined where
 *              their samples match. Never the whole file in memory, so
 *              hour-long files open (see docs/diagnostics/long-file-loading.md).
 *   transport  Playback state and position. Mirrors Signalsmith's timeline,
 *              so the position of what is being heard is computed exactly.
 *   waveform   WaveSurfer drawing, zoom, minimap and the A–B loop region.
 *              Never plays audio. Publishes its view (zoom, scroll) for
 *              the timeline.
 *   timeline   The lanes above the waveform, where the markers live: a time
 *              ruler with the start ▶ and stop ■ points, and the marks lane;
 *              faint guide lines over the waveform, ticks on the minimap.
 *              Follows the waveform's view, so it never drifts from it.
 *   video      Frame-exact picture for video files: decodes frames itself
 *              (Mediabunny + WebCodecs) and draws the frame at the transport
 *              position. No second clock, so it can't drift from the audio.
 *   settings   The player's controls (speed, pitch, volume, balance, EQ, step):
 *              plain values in context.js, saved in project files (the
 *              "sound" section).
 *   marks      Points and regions on the open track, with a label and a
 *              colour: the store (src/marks, kept in context.js) is changed
 *              by features/marks.js, which redraws the timeline and the
 *              marks list. Versioned, and saved in project files.
 *   project    A project file (.ebee) saves the session: the marks, the
 *              sound settings, the loop, where you were and the zoom, and
 *              links to the song or video (or has it inside). One section
 *              per part (features/project/sections.js); the file's frame
 *              in src/project; reading and writing in the main process
 *              (electron/project-files.js). Unsaved changes show a • in the
 *              title and are asked about before they'd be lost. The
 *              session is also kept as you go, as the last session
 *              (features/project/last-session.js, electron/session-store.js),
 *              which the welcome screen offers back on the next start; for
 *              a project it is also its journal: opening the project in any
 *              way after a crash brings its kept changes back. With
 *              Settings › General › Save projects automatically, an open
 *              project saves itself; its file waits while playing, but its
 *              changes are kept in the last session meanwhile, and then
 *              the • goes (the rule: src/project/unsaved.js).
 *   stems      The song split into its instruments on demand, by the stem
 *              model in the main process (electron/stems/), then mixed
 *              into Signalsmith's input with a volume, solo and mute each
 *              (features/stems/); a project keeps them (as Opus, after its
 *              header). Off with CONFIG.stems.enabled.
 *   prefs      The user's Settings (general, theme, waveform, downloads),
 *              kept between runs by
 *              the main process (electron/prefs-store.js) and changed in the
 *              Settings dialog. Declared per section in src/prefs; the
 *              dialog and every check are generated from the declarations.
 *
 *   Until the first file loads, a welcome screen (#welcome) stands in for
 *   the player (#app); showPlayer() swaps them once. The first load shows a
 *   loading screen (#loadingScreen) in their place; later loads an overlay
 *   over the player (setLoading in ui/dom.js).
 *
 *   Links (YouTube) are downloaded by the main process
 *   (electron/downloader.js), reached through window.earbee
 *   (electron/preload.js). The page shows the progress, then opens the
 *   downloaded file like any other (features/download.js), reading it from
 *   disk by a private URL (electron/media-files.js), never whole. Words
 *   instead of a link search YouTube or SoundCloud (features/download.js; the
 *   sites in src/search/sources.js), also through yt-dlp in the main
 *   process, which fetches the results' pictures too: the page never
 *   touches the network. With Settings › Downloads › Keep every download
 *   off, a download no saved project links to is deleted at the next start
 *   (electron/unsaved-downloads.js).
 *
 * FILES (src/), in layers: a file imports only from layers above it in
 * this list, never below (enforced by `npm run lint`)
 *   core/          Pure helpers, no DOM: format, waveshape (scaling the
 *                  waveform), ruler, beats (the simple beat finder,
 *                  stepping by beats), beat-this (around the beat model:
 *                  its windows, picking beats from its answers),
 *                  beat-edits (a project's edits to the beats), focus (the
 *                  EQ's Focus: notes, cutoffs, presets), melspec
 *                  and resample (the model's input), fft, timeline (and the
 *                  Segment / Loop / LoopRegion types), emitter, errors,
 *                  media (the Media type, the memory check, waveform
 *                  levels, splitting and joining a parallel decode),
 *                  notification-log (the log's entries and its copied
 *                  text), bug-report (where Report a bug sends: the
 *                  email and GitHub links; the main process opens them),
 *                  whats-new (What's new in this version: its lines, the
 *                  owner's note, the release notes' link; filled in at
 *                  each release), about (Settings › About's credits and
 *                  the app's links, which the main process opens by name),
 *                  tuning (measuring a song's tuning, and the Fine that
 *                  brings it to another A), search-history (the From
 *                  YouTube dialog's past searches), undo (the history
 *                  of undoable changes, for features/undo.js),
 *                  shortcut-match (which shortcut a key press is, for
 *                  ui/shortcuts.js), key-bindings (what a shortcut's
 *                  key is on any layout: matching by letter or place,
 *                  and its label)
 *   themes/        Colour themes: palettes.js (every theme) and index.js
 *                  (the pure logic, the marks' colours); independent of
 *                  everything else (the main process uses it too)
 *   search/        Where the download dialog searches (sources.js) and what
 *                  a result is; pure, shared with the main process
 *   prefs/         Settings sections (index.js: general, playback, theme,
 *                  waveform, layout, downloads, shortcuts, advanced)
 *                  and the field types (fields.js); pure, shared with the
 *                  main process
 *   marks/         What a mark is, its saved form, and the store
 *                  (index.js); pure
 *   project/       What a project file is (format.js): its header, version
 *                  and media; pure, shared with the main process. And
 *                  whether the • shows (unsaved.js; pure)
 *   config.js      CONFIG: every tunable number
 *   audio/         engine.js, transport.js, decoder.js (+ decode-worker.js),
 *                  beat-input.js (+ beat-worker.js: the beat model's input,
 *                  window by window, and the simple beat finder's answer),
 *                  tuning-worker.js (measuring a song's tuning, for
 *                  features/tuning.js), open-track.js (opening a file's
 *                  audio track and reading it as mono, for the workers)
 *   video/         view.js (the picture, the page side), video-worker.js (its
 *                  decoding and drawing, off the page's thread), proxy.js
 *                  (low-res copy for seeking), proxy-plan.js (where that
 *                  copy is built next)
 *   waveform.js    The waveform, zoom, minimap, loop; its view for the lanes.
 *                  waveform-draw.js draws it (bars, continuous, two-tone)
 *   timeline.js    The lanes: ruler, start/stop points, marks; guide lines
 *                  (and the beats' lines)
 *   context.js     `settings`, `marks` and `beats` (the open track's), and `player`: the
 *                  components above, once created
 *   ui/            dom.js (elements, messages, rendering, loading screens),
 *                  controls.js (settings' knobs, chips, EQ), knob.js (a
 *                  knob over a slider: drag, wheel), shortcuts.js (key
 *                  handling, giving focus back), key-layout.js (keys
 *                  named as the user's keyboard prints them, in every
 *                  label), theme.js (applying a
 *                  theme), prefs.js (the settings: values, changes,
 *                  listeners), pref-fields.js (one Settings control per
 *                  field type), shortcut-editor.js (Settings ›
 *                  Shortcuts: the user's own keys), menu.js (popover menus),
 *                  context-menu.js (the right-click menu, its items
 *                  added by each feature: addContextMenu), storage.js
 *                  (browser storage that never throws), toast.js
 *                  (notifications: every message, in one stack above the
 *                  transport, and their log), problems.js (problems
 *                  behind the scenes into that log: console warnings,
 *                  uncaught errors, the main process's)
 *   features/      playback.js (and the A–B loop), beats.js (finding the
 *                  beats on demand: the worker, then the beat model window
 *                  by window; the ♩ chip and its menu of edits; the
 *                  beat click), marks.js (actions,
 *                  selection, the marks list), open-file.js, download.js
 *                  (and searching in the download dialog), settings.js
 *                  (the Settings dialog, where the theme is chosen),
 *                  notification-log.js (Settings › Notifications, Copy),
 *                  report-bug.js ("Report a bug…" on the welcome screen
 *                  and in Settings › Notifications: copies the log, then
 *                  an email or a GitHub issue), file-menu.js
 *                  (the File menu), recent.js (the recent files, on the
 *                  welcome screen and in that menu), whats-new.js (What's
 *                  new in this version, a card on the welcome screen),
 *                  about.js (Settings › About: version, links, credits), app-menu.js (a
 *                  Mac's menu bar: its commands, sent by
 *                  electron/app-menu.js), undo.js (undo and redo:
 *                  the one history, which features join with
 *                  addUndoable), custom-shortcuts.js (Settings ›
 *                  Shortcuts: the user's own keys, applied to SHORTCUTS;
 *                  wiring marked "Custom shortcuts ("), layout.js
 *                  (the shortcuts dialog, the sidebar toggle), project/
 *                  (saving and opening project files: index.js; what
 *                  they save: sections.js; the last session, kept as you
 *                  go and offered back: last-session.js),
 *                  video-window/ (the video in a window of its own, with
 *                  its own video-window.css; self-contained, its wiring
 *                  marked "Video window ("),
 *                  big-video.js (the picture large, the rest put away;
 *                  its wiring marked "Big video ("), stage-split.js (the
 *                  handle between the picture and the timeline; its
 *                  wiring marked "Stage split ("), video-zoom.js
 *                  (zooming into the picture: the wheel, dragging, its
 *                  controls; wiring marked "Video zoom ("),
 *                  panel-order.js (the side panel's sections dragged
 *                  into any order; wiring marked "Panel order ("),
 *                  panel-sections.js (Settings › Layout: the side
 *                  panel's sections hidden; wiring marked "Panel
 *                  sections ("), panel-side.js (Settings › Layout: the
 *                  panel on the right, the left, or a bar at the top or
 *                  the bottom; wiring marked "Panel side ("),
 *                  panel-fold.js (in a bar, the sections that don't fit
 *                  folded into pills, with panel-fit.js; wiring marked
 *                  "Panel fold ("), updates.js (the pill that says an
 *                  update is ready or out, from electron/updates.js;
 *                  wiring marked "Updates ("),
 *                  video-buttons.js (Settings › Layout: the video's
 *                  buttons always shown or on hover; wiring marked
 *                  "Video buttons ("), topbar-autohide.js (Settings ›
 *                  Layout: the top bar hides until the pointer reaches
 *                  it; wiring marked "Top bar autohide ("), stems/ (the
 *                  song split into its instruments by the stem model in
 *                  the main process, electron/stems/: index.js, its
 *                  worker.js and stems.css; self-contained, its wiring
 *                  marked "Stems (", off with CONFIG.stems.enabled),
 *                  tuning.js (the Pitch section's Tune button and T:
 *                  the song's tuning measured, Fine set to the A beside
 *                  it; wiring marked "Tuning (", off with
 *                  CONFIG.tuning.enabled)
 *   app.js         This file: creates and wires the components, the
 *                  SHORTCUTS table, start()
 *   vendor/        Signalsmith Stretch, patched to read across several
 *                  buffers (see its README.md); imported by audio/engine.js
 *
 * COMMON CHANGES
 *   Speed preset or EQ band   Edit CONFIG.speed.presets / CONFIG.eq.bands.
 *                             The buttons and knobs are generated.
 *   Focus preset              Edit CONFIG.eq.focus.presets (notes such as
 *                             "B0"); its chip is generated.
 *   Step sizes (← / →)        Edit CONFIG.step.sizes (↑ / ↓ cycle through them).
 *   Slider range or default   Edit CONFIG. Sliders and their knobs get
 *                             min/max/step from it.
 *   New slider setting        Add a range to CONFIG, a value to `settings`
 *                             (context.js), an entry to SLIDERS
 *                             (ui/controls.js), a .knob-cell (an <input
 *                             type="range"> plus readout) to index.html, and its key to
 *                             SOUND_SLIDERS (features/project/sections.js)
 *                             so project files save it.
 *   New keyboard shortcut     Add an entry to SHORTCUTS (below), with its
 *                             id and group; the shortcuts dialog (?) lists
 *                             it. A tooltip or text naming its key writes
 *                             "{key:<id>}" (ui/key-layout.js), never the
 *                             key itself.
 *   New right-click item      addContextMenu(provider) in the feature it
 *                             belongs to (ui/context-menu.js says how);
 *                             e.g. bindContextItems in features/marks.js.
 *   Make something undoable   addUndoable({ id, label, capture, restore,
 *                             describe }) in its feature (features/undo.js),
 *                             then its changed() after each edit and
 *                             reset() when it starts over; e.g. bindUndo in
 *                             features/marks.js. Ctrl+Z and the rest come
 *                             with it.
 *   Layout and look           style.css: the tokens at the top (colours,
 *                             radii, shadows, --sidebar-width) and section 5
 *                             (the page's grid, the bars and the side panel,
 *                             the dock, and the media queries for narrow
 *                             and short windows);
 *                             icons are <symbol>s in index.html's sprite.
 *   Colours and fonts         Tokens at the top of style.css (the waveform
 *                             reads its colours from there too). Colours
 *                             come from the theme (src/themes); the :root
 *                             values are the default theme's.
 *   New setting               Add a field to its section in src/prefs/index.js
 *                             (type, label, default; see src/prefs/fields.js).
 *                             The dialog shows it and the main process checks
 *                             and saves it; read it with getPrefs(section)
 *                             and follow it with onPrefsChange (ui/prefs.js),
 *                             or in the main process with store.get /
 *                             store.onChange (electron/prefs-store.js).
 *   New settings section      A defineSection() in src/prefs/index.js,
 *                             listed in SECTIONS there; the dialog gets a
 *                             tab for it.
 *   A new notification        notify(text, detail?) from ui/toast.js, to
 *                             confirm something worked (it may be turned off
 *                             in Settings › General); problems go to
 *                             showNotice / reportError (ui/dom.js), which
 *                             stay until closed. All of them land in the
 *                             same stack and in Settings › Notifications.
 *                             A problem behind the scenes, no card:
 *                             console.warn (ui/problems.js logs it) or
 *                             logProblem(text, detail?) from ui/toast.js.
 *   New kind of setting       An entry in TYPES (src/prefs/fields.js) and a
 *                             renderer in ui/pref-fields.js.
 *   New colour theme          Add one to src/themes/palettes.js and list it
 *                             in THEMES there; the unit tests
 *                             check it's complete and readable.
 *   Video file types          CONFIG.video.extensions (also anything with a
 *                             video/* type). Codecs are whatever WebCodecs
 *                             decodes: H.264, VP8/VP9, AV1; not HEVC here.
 *   A new view that follows   Subscribe to transport.on("position"/"state"/
 *   playback                  "jump"/"loop") below, like the waveform and video.
 *   Where Space plays from    returnPoint and the start point (the green
 *                             line, its handle, the ▶ readout and S) in
 *                             features/playback.js; after the end,
 *                             transport.playStartFor starts from the top,
 *                             and from outside the loop at its start with
 *                             Settings › Playback's "Play from the loop's
 *                             start" (setLoopStartsPlay).
 *                             The red stop point (where playback last
 *                             stopped) is set there too, in stop() and on
 *                             the "paused"/"ended" states.
 *   A–B loop                  State and actions in features/playback.js; audio
 *                             looping in audio/transport.js, drawing and
 *                             dragging in waveform.js.
 *   Marks                     The data in src/marks (a field: index.js's
 *                             normalizeMark and serializeMarks; bump
 *                             MARKS_VERSION if old saves read differently);
 *                             actions, keys and the list in features/marks.js;
 *                             drawing and dragging in timeline.js (renderMarks,
 *                             the marks lane's drags); sizes in CONFIG.marks.
 *   A new lane / marker       In timeline.js: a track element per lane
 *                             (moved by applyView), markers placed in
 *                             percent of it; a .timeline row in index.html.
 *   Mark colours              MARK_COLORS (src/themes/index.js), and the
 *                             --mark-* defaults in style.css; the unit tests
 *                             check each is visible on every theme and
 *                             apart from the others. A new mark's colour
 *                             is picked in nextColor() (src/marks).
 *   Saving something new in   Add a section to SECTIONS (features/project/
 *   project files (.ebee)     sections.js): capture() and restore(), its own
 *                             version, and whether changing it is an unsaved
 *                             change. When its saved form changes, bump its
 *                             version and teach restore() the old one. The
 *                             file's frame (src/project/format.js) changes
 *                             rarely: then PROJECT_VERSION.
 *   A site to search          An entry in SEARCH_SOURCES (src/search/
 *                             sources.js): its yt-dlp search prefix and
 *                             hosts; check what its flat results hold first.
 *                             Settings › Downloads and the dialog list it.
 *   Opening files             features/open-file.js (loadMediaFile: the order
 *                             of a load, the memory check, error wording);
 *                             decoding in audio/decoder.js; how many parts
 *                             and how they join in CONFIG.audio.parallel.
 *                             Measure long files with `npm run
 *                             diagnose:loading` (its "seams" runs compare a
 *                             parallel decode with a one-part one).
 *   Stems                     Their names and order: CONFIG.stems.list (ids
 *                             are the model's). The mixer: features/stems/
 *                             dock.js; the gains: mix.js. A new model:
 *                             scripts/export-stem-model.py, then upload it
 *                             to a release and change SOURCE in
 *                             electron/stems/model-file.js. Turn them off:
 *                             CONFIG.stems.enabled (everything marked
 *                             "Stems (" goes quiet).
 *   Tuning                    The A's range and how it measures: CONFIG.tuning
 *                             (core/tuning.js explains each number). Turn
 *                             it off: CONFIG.tuning.enabled (everything
 *                             marked "Tuning (" goes quiet).
 *   A new feature             A file in features/ with a bind…() function,
 *                             called from start() below.
 *   Any change                Run `npm run check` and `npm test` (unit tests
 *                             alone: `npm run test:unit`), and record it in
 *                             CHANGELOG.md (what, why, how, where), so the
 *                             next person or LLM can follow.
 *
 * READ ALSO
 *   docs/glossary.md   The app's words (start point, region, Peak +
 *                      loudness, the dock…) and their names in the code.
 *   AGENTS.md          Commands, which checks for which change, the
 *                      conventions and the known pitfalls.
 * ===================================================================== */

import { createAudioEngine } from "./audio/engine.js";
import { CONFIG } from "./config.js";
import { createTransport } from "./audio/transport.js";
import { player, settings, totalSemitones } from "./context.js";
import { bindDownloads } from "./features/download.js";
import {
  bindMarks,
  cancelMarking,
  deleteSelectedMark,
  isMarkingRegion,
  markPoint,
  markRegion,
  moveMark,
  nextMark,
  previousMark,
  renameMark,
  selectMark,
} from "./features/marks.js";
import { bigVideoPictureChanged, bindBigVideo, leaveBigVideo, toggleBigVideo } from "./features/big-video.js"; // Big video (src/features/big-video.js)
import { bindLayout, openShortcuts } from "./features/layout.js";
import { bindStageSplit } from "./features/stage-split.js"; // Stage split (src/features/stage-split.js)
import { bindPanelOrder } from "./features/panel-order.js"; // Panel order (src/features/panel-order.js)
import { bindPanelSections } from "./features/panel-sections.js"; // Panel sections (src/features/panel-sections.js)
import { bindVideoButtons } from "./features/video-buttons.js"; // Video buttons (src/features/video-buttons.js)
import { bindPanelSide } from "./features/panel-side.js"; // Panel side (src/features/panel-side.js)
import { bindPanelFold } from "./features/panel-fold.js"; // Panel fold (src/features/panel-fold.js)
import { bindUpdates } from "./features/updates.js"; // Updates (src/features/updates.js)
import { bindTopbarAutohide } from "./features/topbar-autohide.js"; // Top bar autohide (src/features/topbar-autohide.js)
import { bindVideoZoom, resetVideoZoom, videoZoomChanged, zoomVideoIn, zoomVideoOut } from "./features/video-zoom.js"; // Video zoom (src/features/video-zoom.js)
import { beatsAction, bindBeats, isBeatMenuOpen, snapForDrag, toggleBeatClick } from "./features/beats.js";
import { bindVideoWindow, toggleVideoWindow, videoPictureChanged } from "./features/video-window/index.js"; // Video window (src/features/video-window/)
import { bindStems } from "./features/stems/index.js"; // Stems (src/features/stems/)
import { bindTuning, tune } from "./features/tuning.js"; // Tuning (src/features/tuning.js)
import { bindFileDrop, bindFileInput, bindLoadCancel, chooseFile, isLoading } from "./features/open-file.js";
import { bindProject, isSaveDialogOpen, openFile, saveProject, saveProjectAs } from "./features/project/index.js";
import { bindCustomShortcuts } from "./features/custom-shortcuts.js"; // Custom shortcuts (src/features/custom-shortcuts.js)
import { bindSettings, isSettingsOpen } from "./features/settings.js";
import { bindReportBug, isReportOpen } from "./features/report-bug.js";
import { bindFileMenu, isFileMenuOpen } from "./features/file-menu.js";
import { bindRecent } from "./features/recent.js";
import { bindWhatsNew } from "./features/whats-new.js";
import { bindAppMenu } from "./features/app-menu.js";
import { redo, undo } from "./features/undo.js";
import {
  bindPlayback,
  bindTransportButtons,
  clearLoop,
  holdToPlay,
  loopThisBar,
  moveLoopBy,
  releaseHold,
  resizeLoopBy,
  replayFromStopOrPause,
  replayOrPause,
  setLoopEnd,
  setLoopRegion,
  setLoopStart,
  setStartPoint,
  startHere,
  stepBack,
  stepForward,
  stop,
  toggleLoop,
  togglePlay,
} from "./features/playback.js";
import {
  bindSettingControls,
  buildEqKnobs,
  buildSpeedChips,
  changeStepSize,
  initSliders,
  nudgeSpeed,
  setEqEnabled,
} from "./ui/controls.js";
import { bindContextMenu, isContextMenuOpen } from "./ui/context-menu.js";
import { $, dom, renderStepSize, renderTrackTime, renderTransportState, reportError, showNotice } from "./ui/dom.js";
import { captureProblems } from "./ui/problems.js";
import { watchKeys } from "./ui/key-layout.js";
import { bindFocus, bindShortcuts, renderShortcutLegend } from "./ui/shortcuts.js";
import { getPrefs, onPrefsChange } from "./ui/prefs.js";
import { followThemePrefs, onThemeChange } from "./ui/theme.js";
import { createVideoView } from "./video/view.js";
import { createTimeline } from "./timeline.js";
import { createWaveform } from "./waveform.js";

/** @typedef {import("./ui/shortcuts.js").Shortcut} Shortcut */

// The colour theme first, before anything is drawn (the preload has
// normally applied it already; see ui/theme.js).
followThemePrefs();

/* =====================================================================
 * COMPONENTS
 * Created here, wired to each other and to the UI. Their callbacks only
 * run after startup, when everything is ready.
 * ===================================================================== */

const engine = createAudioEngine({ onError: reportError });

const transport = createTransport({
  engine,
  getRate: () => settings.speed,
  getSemitones: totalSemitones,
});

const waveform = createWaveform({
  container: $("waveform"),
  minimapContainer: $("waveform-minimap"),
  onSeek: (time) => transport.seek(time),
  onLoopChange: (loop) => setLoopRegion({ ...loop, enabled: true }),
  snap: snapForDrag,
});

// The markers' lanes above the waveform, following its zoom and scroll.
const timeline = createTimeline({
  ruler: $("ruler"),
  marksLane: $("marksLane"),
  guides: $("timelineGuides"),
  minimapContainer: $("waveform-minimap"),
  waveform,
  onSeek: (time) => transport.seek(time),
  onMarkSelect: selectMark,
  onMarkChange: moveMark,
  onMarkRename: renameMark,
  onStartPointChange: setStartPoint,
  snap: snapForDrag,
});

const videoView = createVideoView({
  pane: $("videoPane"),
  canvas: /** @type {HTMLCanvasElement} */ ($("videoCanvas")),
  onVisibilityChange: (visible) => {
    $("stage").classList.toggle("has-video", visible);
    videoPictureChanged(visible); // Video window (src/features/video-window/)
    bigVideoPictureChanged(visible); // Big video (src/features/big-video.js)
  },
  onProblem: (message) => showNotice(message),
  onZoomChange: videoZoomChanged, // Video zoom (src/features/video-zoom.js)
});

Object.assign(player, { engine, transport, waveform, timeline, videoView });

// The waveform draws on canvases, which don't follow the CSS colours.
onThemeChange(() => waveform.refreshColors());
// Its look, and whether the play head stays in the middle while playing,
// follow Settings › Waveform.
waveform.setAppearance(getPrefs("waveform"));
onPrefsChange("waveform", (values) => waveform.setAppearance(values));
// How much memory sharp video jumps may use: Settings › Advanced.
videoView.setReadyLevel(getPrefs("advanced").sharpJumps);
onPrefsChange("advanced", (values) => videoView.setReadyLevel(values.sharpJumps));

// Everything that follows playback subscribes here.
transport.on("position", (time) => {
  waveform.setTime(time);
  if (transport.playing) {
    waveform.follow(time, { playing: true });
    videoView.advance(time);
  }
  renderTrackTime(time);
});

transport.on("state", (state) => {
  renderTransportState(state);
  if (state === "playing") videoView.start(transport.position);
  else videoView.showFrameAt(transport.position);
});

transport.on("jump", (time) => {
  waveform.resumeFollow(); // a deliberate move brings the view back to the cursor
  waveform.follow(time, { backward: !transport.playing, playing: transport.playing });
  if (transport.playing) videoView.start(time);
  else videoView.showFrameAt(time);
});

/* =====================================================================
 * KEYBOARD SHORTCUTS
 * Modelled on the defaults of Seventh String's Transcribe!. The shortcuts
 * dialog (the ? button or key) is rendered from this table; how keys reach
 * it is in ui/shortcuts.js. Letters go by the letter printed on the key,
 * other keys by their place (core/key-bindings.js); every label names them
 * as the user's keyboard prints them (ui/key-layout.js), found by `id`.
 * ===================================================================== */

// Esc undoes one thing at a time: a region being marked, then big video,
// then the selected mark.
function escape() {
  // An open popover (the EQ's, the speeds', a folded section's from
  // panel-fold.js) closes first, the innermost one: this key's
  // preventDefault (ui/shortcuts.js) keeps the page from closing it.
  const popover = [...document.querySelectorAll('[popover]:not([popover="manual"]):popover-open')].at(-1);
  if (popover) return /** @type {HTMLElement} */ (popover).hidePopover();
  if (!isMarkingRegion() && leaveBigVideo()) return; // Big video (src/features/big-video.js)
  cancelMarking();
}

// menuBar: on a Mac, EarBee's menu bar has the key too and runs it instead
// (electron/app-menu.js), so it runs once. fixed: the standard keys, the
// same in every app, which Settings › Shortcuts doesn't change (Custom
// shortcuts, src/features/custom-shortcuts.js).
/** @type {Shortcut[]} */
const SHORTCUTS = [
  {
    id: "file.open",
    fixed: true,
    group: "File",
    codes: ["KeyO"],
    ctrl: true,
    anytime: true,
    menuBar: true,
    description: "Open a song, video or project",
    down: chooseFile,
  },
  {
    id: "file.save",
    fixed: true,
    group: "File",
    codes: ["KeyS"],
    ctrl: true,
    menuBar: true,
    description: "Save the project",
    down: saveProject,
  },
  {
    id: "file.save-as",
    fixed: true,
    group: "File",
    codes: ["KeyS"],
    ctrl: true,
    shift: true,
    menuBar: true,
    description: "Save the project as…",
    down: saveProjectAs,
  },
  // Undo and redo (features/undo.js). In a text field (a mark's name), the
  // field's own undo. Like every letter, they go by the letter printed on
  // the key: Ctrl+Z is the key printed Z on a German or French keyboard too
  // (core/key-bindings.js).
  {
    id: "edit.undo",
    fixed: true,
    group: "Edit",
    codes: ["KeyZ"],
    ctrl: true,
    inTextFields: false,
    menuBar: true,
    description: "Undo (marks and regions)",
    down: undo,
  },
  {
    id: "edit.redo",
    fixed: true,
    group: "Edit",
    codes: ["KeyZ"],
    ctrl: true,
    shift: true,
    inTextFields: false,
    menuBar: true,
    description: "Redo",
    down: redo,
  },
  // Ctrl+Y isn't in the Mac's menu, so it's always the page's.
  {
    id: "edit.redo-y",
    fixed: true,
    group: "Edit",
    codes: ["KeyY"],
    ctrl: true,
    inTextFields: false,
    description: "Redo",
    down: redo,
  },
  {
    id: "play.replay",
    group: "Playback",
    codes: ["Space"],
    description: "Play / pause (replays from where you started)",
    down: replayOrPause,
  },
  {
    id: "play.replay-stopped",
    group: "Playback",
    codes: ["Enter", "NumpadEnter"],
    description: "Play / pause (replays from where it last stopped)",
    down: replayFromStopOrPause,
  },
  { id: "play.toggle", group: "Playback", codes: ["Comma"], description: "Pause / resume here", down: togglePlay },
  {
    id: "play.start-here",
    group: "Playback",
    codes: ["KeyS"],
    description: "{key:play.replay} plays from here next time",
    down: startHere,
  },
  { id: "play.stop", group: "Playback", codes: ["Period"], description: "Stop", down: stop },
  {
    id: "play.hold",
    group: "Playback",
    codes: ["KeyZ", "Semicolon"],
    description: "Play while held",
    down: holdToPlay,
    up: releaseHold,
  },
  {
    id: "speed.slower",
    group: "Playback",
    codes: ["Comma"],
    shift: true,
    description: "Slower (1 %)",
    repeat: true,
    down: () => nudgeSpeed(-1),
  },
  {
    id: "speed.faster",
    group: "Playback",
    codes: ["Period"],
    shift: true,
    description: "Faster (1 %)",
    repeat: true,
    down: () => nudgeSpeed(1),
  },
  // Tuning (src/features/tuning.js)
  ...(CONFIG.tuning.enabled
    ? [
        {
          id: "tune",
          group: "Playback",
          codes: ["KeyT"],
          description: "Tune to the A beside Tune (sets Fine); while measuring: stop",
          down: tune,
        },
      ]
    : []),
  {
    id: "step.back",
    group: "Moving around",
    codes: ["ArrowLeft"],
    description: "Step back (hold to rewind)",
    repeat: true,
    down: stepBack,
  },
  {
    id: "step.forward",
    group: "Moving around",
    codes: ["ArrowRight"],
    description: "Step forward (hold to fast-forward)",
    repeat: true,
    down: stepForward,
  },
  {
    id: "step.larger",
    group: "Moving around",
    codes: ["ArrowUp"],
    description: "Larger step",
    down: () => changeStepSize(1),
  },
  {
    id: "step.smaller",
    group: "Moving around",
    codes: ["ArrowDown"],
    description: "Smaller step",
    down: () => changeStepSize(-1),
  },
  {
    id: "beats.find",
    group: "Moving around",
    codes: ["KeyB"],
    description: "Find the beats ({key:step.back} / {key:step.forward} then step by beats); again: show / hide them",
    down: beatsAction,
  },
  {
    id: "beats.click",
    group: "Moving around",
    codes: ["KeyB"],
    shift: true,
    description: "A click on each beat, on / off",
    down: toggleBeatClick,
  },
  {
    id: "loop.start",
    group: "A–B loop",
    codes: ["BracketLeft"],
    description: "Loop start, at the start point",
    down: setLoopStart,
  },
  { id: "loop.end", group: "A–B loop", codes: ["BracketRight"], description: "Loop end", down: setLoopEnd },
  {
    id: "loop.bar",
    group: "A–B loop",
    codes: ["Backslash", "IntlBackslash"],
    description: "Loop the bar you're in (with the beats found: {key:beats.find})",
    down: loopThisBar,
  },
  {
    id: "loop.next",
    group: "A–B loop",
    codes: ["BracketRight"],
    shift: true,
    description: "Next phrase: the loop moved on by its length",
    down: () => moveLoopBy(1),
  },
  {
    id: "loop.previous",
    group: "A–B loop",
    codes: ["BracketLeft"],
    shift: true,
    description: "Previous phrase",
    down: () => moveLoopBy(-1),
  },
  {
    id: "loop.double",
    group: "A–B loop",
    codes: ["Equal", "NumpadAdd"],
    description: "Double the loop",
    down: () => resizeLoopBy(2),
  },
  {
    id: "loop.halve",
    group: "A–B loop",
    codes: ["Minus", "NumpadSubtract"],
    description: "Halve the loop",
    down: () => resizeLoopBy(0.5),
  },
  { id: "loop.toggle", group: "A–B loop", codes: ["KeyL"], description: "Loop on / off", down: toggleLoop },
  { id: "loop.clear", group: "A–B loop", codes: ["KeyL"], shift: true, description: "Clear loop", down: clearLoop },
  { id: "marks.point", group: "Marks", codes: ["KeyM"], description: "Mark a point", down: markPoint },
  {
    id: "marks.region",
    group: "Marks",
    codes: ["KeyR"],
    description: "Mark a region (press at its start, then its end)",
    down: markRegion,
  },
  {
    id: "marks.previous",
    group: "Marks",
    codes: ["ArrowLeft"],
    shift: true,
    description: "Previous mark",
    repeat: true,
    down: previousMark,
  },
  {
    id: "marks.next",
    group: "Marks",
    codes: ["ArrowRight"],
    shift: true,
    description: "Next mark",
    repeat: true,
    down: nextMark,
  },
  {
    id: "marks.delete",
    group: "Marks",
    codes: ["Delete", "Backspace"],
    description: "Delete the selected mark",
    down: deleteSelectedMark,
  },
  {
    id: "escape",
    fixed: true,
    group: "Marks",
    codes: ["Escape"],
    description: "Stop marking a region / leave big video / deselect the mark",
    down: escape,
  },
  // Video window (src/features/video-window/)
  {
    id: "video.window",
    group: "Video",
    codes: ["KeyV"],
    description: "Video in its own window / back",
    down: toggleVideoWindow,
  },
  // Big video (src/features/big-video.js)
  { id: "video.big", group: "Video", codes: ["KeyF"], description: "Big video on / off", down: toggleBigVideo },
  // Video zoom (src/features/video-zoom.js); also the wheel over the picture
  {
    id: "video.zoom-in",
    group: "Video",
    codes: ["Equal", "NumpadAdd"],
    ctrl: true,
    description: "Zoom into the picture (or scroll over it; drag to move)",
    repeat: true,
    down: zoomVideoIn,
  },
  {
    id: "video.zoom-out",
    group: "Video",
    codes: ["Minus", "NumpadSubtract"],
    ctrl: true,
    description: "Zoom out of the picture",
    repeat: true,
    down: zoomVideoOut,
  },
  {
    id: "video.zoom-all",
    group: "Video",
    codes: ["Digit0", "Numpad0"],
    ctrl: true,
    description: "All of the picture",
    down: resetVideoZoom,
  },
  {
    id: "help",
    group: "Help",
    codes: ["Slash"],
    char: "?",
    shift: true,
    description: "Show these shortcuts",
    down: openShortcuts,
  },
];

/* =====================================================================
 * STARTUP
 * ===================================================================== */

function start() {
  // First: from here on every problem, behind the scenes too, goes into
  // the log (Settings › Notifications; ui/problems.js).
  captureProblems();
  // Warm up so the first file opens faster: start the audio engine (which
  // compiles the Signalsmith worklet) and fetch the waveform and video code
  // now. Failures are reported when a file is opened, which retries them.
  engine.init().catch((error) => console.warn("Audio engine warm-up failed:", error));
  waveform.preload().catch((error) => console.warn("Waveform warm-up failed:", error));
  videoView.preload().catch((error) => console.warn("Video warm-up failed:", error));

  buildSpeedChips();
  buildEqKnobs();
  // The shortcuts' keys, the user's own applied, and their labels in the
  // user's keyboard layout (ui/key-layout.js): before anything names a key.
  bindCustomShortcuts(SHORTCUTS); // Custom shortcuts (src/features/custom-shortcuts.js)
  watchKeys();
  renderShortcutLegend();

  initSliders();
  setEqEnabled(settings.eqEnabled);
  renderTransportState(transport.state);
  renderTrackTime(0);
  renderStepSize();

  bindTransportButtons();
  bindSettingControls();
  bindPlayback();
  bindLoadCancel();
  bindFileInput(openFile);
  bindFileDrop(openFile);
  const lastSessionShown = bindProject(); // and the last session's offer
  bindDownloads();
  bindFileMenu();
  const recentShown = bindRecent();
  bindSettings();
  bindReportBug();
  bindWhatsNew(); // What's new, on the welcome screen
  bindMarks();
  bindBeats();
  bindTuning(); // Tuning (src/features/tuning.js)
  bindContextMenu(); // the right-click menu; each feature adds its items (addContextMenu)
  bindLayout();
  bindBigVideo(); // Big video (src/features/big-video.js)
  bindStageSplit(); // Stage split (src/features/stage-split.js)
  bindStems(); // Stems (src/features/stems/): before the panel order, which finds its section
  bindPanelOrder(); // Panel order (src/features/panel-order.js)
  bindPanelSections(); // Panel sections (src/features/panel-sections.js)
  bindVideoZoom($("videoPane")); // Video zoom (src/features/video-zoom.js)
  bindVideoButtons(); // Video buttons (src/features/video-buttons.js)
  bindPanelSide(); // Panel side (src/features/panel-side.js)
  bindPanelFold(); // Panel fold (src/features/panel-fold.js): after the order and the side
  bindUpdates(); // Updates (src/features/updates.js)
  bindTopbarAutohide(); // Top bar autohide (src/features/topbar-autohide.js)
  bindFocus();
  const keysBlocked = () =>
    isLoading() ||
    dom.downloadDialog.open ||
    isSaveDialogOpen() ||
    isFileMenuOpen() ||
    isBeatMenuOpen() ||
    isContextMenuOpen() ||
    isSettingsOpen() ||
    isReportOpen() ||
    dom.shortcutsDialog.open;
  bindShortcuts(keysBlocked);
  // Video window (src/features/video-window/): the same keys there.
  bindVideoWindow({
    bindKeys: (win) => (bindShortcuts(keysBlocked, win), bindFocus(win), watchKeys(win)),
  });
  dom.welcomeOpen.focus();
  // The welcome screen's entrance plays once (style.css), not again when a
  // failed first file brings the screen back.
  setTimeout(() => dom.welcome.classList.add("settled"), 1000);
  // The window stays hidden behind a splash until now (electron/windows.js),
  // and until the recent files are in place, so the screen doesn't jump.
  // A Mac's menu bar (electron/app-menu.js) gets the page then too: a
  // command chosen with no window open waits for this new one to be built.
  Promise.allSettled([recentShown, lastSessionShown]).finally(() => {
    /** @type {any} */ (window).earbee?.ready?.();
    bindAppMenu();
  });
}

start();
