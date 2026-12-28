// Every settings section, in the order the Settings dialog lists them.
// A new section: a defineSection() below (see fields.js for the format),
// listed in SECTIONS. The unit tests check every section's declaration.
import { DEFAULT_SOURCE, SEARCH_SOURCES } from "../search/sources.js";
import { DEFAULT_PREFS, THEMES } from "../themes/index.js";
import { defineSection, normalizeAll } from "./fields.js";

// Settings › General: app-wide choices. `notifications` turns the small
// confirmations (ui/toast.js) on and off; problems always show, and
// all of them are kept in Settings › Notifications. `beatClick` plays a click on each found beat
// (features/beats.js), to hear whether the beat lines sit on the beat;
// it's set in the beats menu (the ♩ chip) or with Shift+B, not here.
// A help that names a key writes "{key:<id>}" (ui/key-layout.js): the
// Settings dialog shows it as the user's keyboard prints it.
// `knobSensitivity` is how far a drag turns the dock's knobs
// (ui/knob.js): 100 % is CONFIG.knob.travel, 200 % twice as far.
// `checkUpdates`: a packaged EarBee asks GitHub for a newer version now
// and then (electron/updates.js; the pill: features/updates.js).
const generalSection = defineSection({
  id: "general",
  title: "General",
  icon: "sliders",
  fields: [
    {
      key: "notifications",
      type: "boolean",
      label: "Show notifications",
      help: "Short messages that confirm something worked, such as where a file was saved. Problems always show; Notifications lists them all.",
      default: true,
    },
    {
      key: "autosave",
      type: "boolean",
      label: "Save projects automatically",
      help: "An open project saves itself a moment after each change, or once playback stops, so it never stutters. Closing saves it without asking. A song becomes a project with Save the first time.",
      default: false,
    },
    {
      key: "beatClick",
      type: "boolean",
      label: "Click on each beat",
      help: "Once the beats are found ({key:beats.find}), a click plays on each one, to hear whether they're right. {key:beats.click} turns it on and off.",
      default: false,
      inDialog: false,
    },
    {
      key: "knobSensitivity",
      type: "number",
      label: "Knob sensitivity",
      help: "How far a knob turns as you drag it. Lower is finer; Shift makes any drag finer still.",
      default: 100,
      min: 25,
      max: 400,
      step: 25,
      unit: "%",
    },
    {
      key: "checkUpdates",
      type: "boolean",
      label: "Check for updates",
      help: "EarBee asks GitHub once in a while whether there's a new version. On Windows and Linux it downloads it and installs it when you quit; on a Mac it tells you.",
      default: true,
    },
  ],
});

// Settings › Playback: how playback starts. `loopStart` (GitHub #4): with
// the loop on, playback started outside it starts at the loop's start
// (the transport's setLoopStartsPlay, applied by features/playback.js);
// off at first, where playback starts where it is and the loop catches it.
const playbackSection = defineSection({
  id: "playback",
  title: "Playback",
  icon: "play",
  fields: [
    {
      key: "loopStart",
      type: "boolean",
      label: "Play from the loop's start",
      help: "With the loop on, playback started outside it ({key:play.replay}, Play and the rest) starts at the loop's start. Off, it starts where it is, and the loop catches it once it gets there. {key:loop.toggle} turns the loop off to listen elsewhere.",
      default: false,
    },
  ],
});

// Settings › Theme: the colour theme, and for Automatic which theme each
// system mode uses. The values are the themes' ThemePrefs
// ({ choice, dark, light }); ui/theme.js applies them. They're chosen only
// here (there's no other theme picker).
/** @param {import("../themes/index.js").Theme} theme */
const option = (theme) => ({
  value: theme.id,
  label: theme.name,
  detail: theme.scheme === "light" ? "light" : "",
  swatch: ["bg", "surface", "accent", "loop"].map((role) => theme.colors[role]),
});
const ofScheme = (scheme) => THEMES.filter((theme) => theme.scheme === scheme).map(option);
const isAuto = (values) => values.choice === "auto";

const themeSection = defineSection({
  id: "theme",
  title: "Theme",
  icon: "palette",
  fields: [
    {
      key: "choice",
      type: "choice",
      label: "Colour theme",
      default: DEFAULT_PREFS.choice,
      options: [{ value: "auto", label: "Automatic", detail: "follows the system's dark or light mode" }].concat(
        THEMES.map(option),
      ),
    },
    {
      key: "dark",
      type: "choice",
      label: "In dark mode",
      help: "The theme Automatic uses while the system is in dark mode.",
      default: DEFAULT_PREFS.dark,
      options: ofScheme("dark"),
      visibleWhen: isAuto,
    },
    {
      key: "light",
      type: "choice",
      label: "In light mode",
      help: "The theme Automatic uses while the system is in light mode.",
      default: DEFAULT_PREFS.light,
      options: ofScheme("light"),
      visibleWhen: isAuto,
    },
  ],
  // Choosing a theme also makes it Automatic's pick for its scheme.
  onSet(values, key) {
    if (key !== "choice") return;
    const theme = THEMES.find((candidate) => candidate.id === values.choice);
    if (theme) values[theme.scheme] = theme.id;
  },
});

// Settings › Waveform: how the waveform is drawn (its shape, what it
// measures, the scale, stereo, the height), and `centerPlayhead`: while
// playing, the view keeps the play head in the middle instead of paging.
// The drawing values are an Appearance (core/waveshape.js); app.js hands
// them all to the waveform's setAppearance().
export const waveformSection = defineSection({
  id: "waveform",
  title: "Waveform",
  icon: "wave",
  fields: [
    {
      key: "style",
      type: "choice",
      label: "Shape",
      default: "continuous",
      options: [
        { value: "bars", label: "Bars" },
        { value: "continuous", label: "Continuous", detail: "one filled shape" },
        { value: "twoTone", label: "Peak + loudness", detail: "pale peaks around solid loudness" },
      ],
    },
    {
      key: "measure",
      type: "choice",
      label: "Show",
      help: "Loudness tells beats and notes apart even in a loud, mastered song; peaks show every transient.",
      default: "loudness",
      options: [
        { value: "loudness", label: "Loudness", detail: "RMS" },
        { value: "peaks", label: "Peaks" },
      ],
      visibleWhen: (values) => values.style !== "twoTone",
    },
    {
      key: "scale",
      type: "choice",
      label: "Scale",
      help: "Logarithmic brings out quiet parts: intros, fades, soft notes.",
      default: "linear",
      options: [
        { value: "linear", label: "Linear" },
        { value: "log", label: "Logarithmic", detail: "dB" },
      ],
    },
    {
      key: "stereo",
      type: "choice",
      label: "Stereo",
      default: "combined",
      options: [
        { value: "combined", label: "Combined", detail: "the louder channel, mirrored" },
        { value: "split", label: "Left above, right below" },
      ],
    },
    {
      key: "height",
      type: "number",
      label: "Height",
      help: "Above 100 %, the loudest parts are clipped to the full height.",
      default: 100,
      min: 50,
      max: 300,
      step: 10,
      unit: "%",
    },
    {
      key: "centerPlayhead",
      type: "boolean",
      label: "Keep the play head in the middle",
      help: "While playing, the waveform moves under it.",
      default: false,
    },
  ],
});

// Settings › Layout: how the player's window is laid out. `panelSide`: the
// panel on the right or the left of the stage, or a bar at the top or the
// bottom of it (features/panel-side.js).
// `autohideTopBar`:
// the top bar slides away and comes back when the pointer reaches the top
// edge (features/topbar-autohide.js). `videoButtons`: the video's buttons
// (the zoom, its own window, big video) always shown, or only while the
// pointer is on the picture (features/video-buttons.js). `hiddenSections`:
// the side panel's sections put away (features/panel-sections.js), by
// their keys in features/panel-order.js; kept as the hidden ones, so a
// section added later shows, but shown in the dialog as the ones shown
// ("Show in the panel", all ticked at first; `inverted`).
const layoutSection = defineSection({
  id: "layout",
  title: "Layout",
  icon: "sidebar",
  fields: [
    {
      key: "panelSide",
      type: "choice",
      label: "The panel",
      help: "The sound and the marks: beside the picture and the waveform, or in a bar above or below them.",
      default: "right",
      options: [
        // Left first and right last, so the buttons go round the window
        // as the panel would.
        { value: "left", label: "On the left" },
        { value: "top", label: "At the top" },
        { value: "bottom", label: "At the bottom" },
        { value: "right", label: "On the right" },
      ],
    },
    {
      key: "autohideTopBar",
      type: "boolean",
      label: "Hide the top bar",
      help: "It slides back in when the pointer reaches the top of the window, and stays while you use it.",
      default: false,
    },
    {
      key: "videoButtons",
      type: "choice",
      label: "The video's buttons",
      help: "The zoom, the video in its own window and big video, in the picture's corner.",
      default: "always",
      options: [
        { value: "always", label: "Always" },
        { value: "hover", label: "On hover", detail: "while the pointer is on the picture" },
      ],
    },
    {
      key: "hiddenSections",
      type: "set",
      inverted: true,
      label: "Show in the panel",
      help: "Untick a section to put it away. Its shortcuts still work.",
      default: [],
      options: [
        { value: "speed", label: "Speed" },
        { value: "pitch", label: "Pitch" },
        { value: "mixer", label: "Mixer" },
        { value: "eq", label: "EQ" },
        { value: "beats", label: "Beats" },
        { value: "points", label: "Points" },
        { value: "loop", label: "Loop" },
        { value: "marks", label: "Marks" },
      ],
    },
  ],
});

// Settings › Downloads: where downloaded files go, whether they're kept
// when not saved in a project, and what the From YouTube dialog downloads,
// and where it searches. electron/downloader.js reads them for each
// download; features/download.js starts the dialog on `kind`.
// The video qualities offered (Settings › Downloads, the From YouTube
// dialog); the main process accepts only these (electron/downloader.js).
export const VIDEO_HEIGHTS = [480, 720, 1080, 1440, 2160];

const downloadsSection = defineSection({
  id: "downloads",
  title: "Downloads",
  icon: "download",
  electronOnly: true,
  fields: [
    {
      key: "folder",
      type: "folder",
      label: "Save downloads in",
      help: "Downloaded songs and videos are saved here, then opened.",
      default: null, // ~/Downloads/EarBee (the main process knows where that is)
    },
    {
      // Off: electron/unsaved-downloads.js lists each download, and deletes
      // it at the next start unless a saved project links to it.
      key: "keep",
      type: "boolean",
      label: "Keep every download",
      help: "Off: a song or video you download and don't save in a project is deleted the next time EarBee starts (the one you were last working on stays, for Pick up where you left off). Save a project with it to keep it. Turning this off doesn't touch earlier downloads, and turning it back on keeps the ones waiting to go.",
      default: true,
    },
    {
      key: "kind",
      type: "choice",
      label: "Download",
      help: "What the From YouTube dialog starts on; you can still pick the other there.",
      default: "audio",
      options: [
        { value: "audio", label: "Audio" },
        { value: "video", label: "Video" },
      ],
    },
    {
      key: "chapters",
      type: "boolean",
      label: "Add a video's chapters as marks",
      help: "When the uploader split the video into chapters, each becomes a region named after it.",
      default: true,
    },
    {
      key: "searchSource",
      type: "choice",
      label: "Search on",
      help: "Where the From YouTube dialog searches when you type words instead of a link; it remembers the last one you used.",
      default: DEFAULT_SOURCE,
      options: SEARCH_SOURCES.map((source) => ({ value: source.id, label: source.name })),
    },
    {
      key: "maxHeight",
      type: "choice",
      label: "Best video quality",
      help: "What the From YouTube dialog starts on; you can pick another there. Above 1080p, YouTube's videos are VP9 or AV1, which take more of the computer to play.",
      default: 1080,
      options: VIDEO_HEIGHTS.map((height) => ({ value: height, label: `${height}p` })),
    },
  ],
});

// Settings › Advanced: choices most people never need. `sharpJumps` is how
// much memory the video's ready points may use (decoders waiting at the
// loop start, the start point and the nearest marks, so a jump there is
// sharp at once); app.js hands the choice to the video view's
// setReadyLevel(). The numbers in its options are those of
// CONFIG.video.readyPoints.levels (which this layer can't import): change
// them together; tests/unit/ready-budget.test.mjs checks they agree.
const advancedSection = defineSection({
  id: "advanced",
  title: "Advanced",
  icon: "gear",
  fields: [
    {
      key: "sharpJumps",
      type: "choice",
      label: "Memory for sharp video jumps",
      help: "Right after a jump in a video (a loop going round, {key:play.replay}, a jump to a mark), the picture can be blurry for a moment while the full-quality one is decoded. This keeps memory set aside to have it ready at the loop start, the start point and the nearest marks, so those jumps are sharp at once. More memory covers more of them; 4K videos need the most.",
      default: "normal",
      options: [
        { value: "off", label: "Off", detail: "no decoders wait" },
        { value: "low", label: "Low", detail: "up to 320 MB, 5 % of free" },
        { value: "normal", label: "Normal", detail: "up to 640 MB, 15 % of free" },
        { value: "high", label: "High", detail: "up to 1.28 GB, 30 % of free" },
      ],
    },
  ],
});

// Settings › Shortcuts: the user's own keys for the shortcuts (GitHub #6).
// Its one field is the whole list (ui/shortcut-editor.js), applied by
// features/custom-shortcuts.js; its "Reset to default" (in the list's bar,
// asking first) puts every shortcut back.
const shortcutsSection = defineSection({
  id: "shortcuts",
  title: "Shortcuts",
  icon: "keyboard",
  fields: [
    {
      key: "keys",
      type: "keys",
      label: "Keyboard shortcuts",
      help: "Click a key to change it, then press the new one (Esc stops). Each shortcut can have two keys. The standard ones, the same in every app, stay as they are.",
      default: {},
    },
  ],
});

/** @type {import("./fields.js").Section[]} */
export const SECTIONS = [
  generalSection,
  playbackSection,
  themeSection,
  waveformSection,
  layoutSection,
  downloadsSection,
  shortcutsSection,
  advancedSection,
];

/** @param {string} id */
export const getSection = (id) => SECTIONS.find((section) => section.id === id);

/** Every section's values from what was stored (anything; invalid parts become defaults). */
export const normalizePrefsFile = (stored) => normalizeAll(SECTIONS, stored);

export { PrefsError, defaultsOf, isDefault, isVisible, resetValue, setValue } from "./fields.js";
