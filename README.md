<p align="center"><img src="assets/logo.webp" width="140" alt="" /></p>

# EarBee

A desktop player for transcribing music by ear. Open a song or a video, slow it down without changing the pitch (or shift the pitch without changing the speed), loop a passage, and step through it with the keyboard.

EarBee finds the beats and bars for you, so a loop can be exactly one bar and moving on goes bar by bar. It can also split a song into its instruments (vocals, drums, bass, guitar, piano and the rest), so you can hear one part on its own, or turn one down and play it yourself. Both run on your computer, with machine-learning models (Beat This! and Demucs): nothing is uploaded, and there's no account.

For Windows, macOS and Linux; free and open source (MIT).

![EarBee playing a live video at 0.75×, with the beats on the waveform and one bar of a marked riff looping](assets/screenshot.webp)

## Download

Get the latest version from the [releases page](https://github.com/wiktor-rocks/earbee/releases/latest), or from [the website](https://earbee.org/) (its own repository: [EarBee/earbee.org](https://github.com/EarBee/earbee.org)).

- **Windows:** `EarBee-…-win-x64-setup.exe`, an installer (no admin rights needed). Windows may warn about an unrecognised app the first time; choose **More info**, then **Run anyway**. After that, EarBee updates itself.
- **macOS:** `EarBee-…-mac-arm64.dmg` for Apple Silicon (M1 or later), `EarBee-…-mac-x64.dmg` for Intel Macs (it finds the beats a simpler way, and has no stem separation: ONNX Runtime, which runs those models, has no Intel Mac build). Both need macOS 13 (Ventura) or later. Drag it to Applications. It isn't signed by Apple, so the first time, right-click it and choose **Open**. On recent macOS: try to open it, then go to System Settings › Privacy & Security and choose **Open Anyway**.
- **Linux:** `EarBee-…-linux-x86_64.AppImage`. Make it executable (`chmod +x EarBee-*.AppImage`) and run it. It updates itself.

On a Mac, EarBee tells you when there's a new version. Settings › General › Check for updates turns the checking off.

## What it does

- **Slow it down, or shift the pitch,** without the other changing: speed from 0.05× to 3×, pitch in semitones and cents.
- **Loop the hard part:** Shift+drag across the waveform (Shift+drag an edge, or the loop itself, to move it), or, once the beats are found, loop the bar you're in (`\`), double or halve it (`=` / `-`), and move it on phrase by phrase (Shift+`]` / Shift+`[`). Loop edges and marks snap to the beats.
- **Mark it:** points and named regions on the track, with a list beside it.
- **Step through it from the keyboard:** short steps back and forward, Space replays from where you started listening, and Enter from where it last stopped. Press **?** in the app for every key.
- **Find the beats** (B): a beat-tracking model marks every beat and the first of each bar on the waveform, shows the tempo, and lets ← / → step by beat or by bar. A click on the tempo opens the beats menu: a click on each beat (also Shift+B) to check them by ear, and fixes for the song: a steady grid, half or double time, no strong first beat, bars starting a beat earlier or later, and lines between the beats (halves, triplets, quarters). Projects keep the beats and the edits.
- **Split it into stems:** vocals, drums, bass, guitar, piano and the rest, on your own computer, in about as long as the song plays. Solo the guitar or mute it, at any speed, and a project keeps them. The model (Demucs, by Meta) is a separate download, and its licence is likely non-commercial: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Videos too,** in sync at any speed; in their own window if you like.
- **Save your session** (marks, loop, speed and EQ) in a `.ebee` project file, which can save itself as you go (Settings › General). And if you don't save, or EarBee is closed or crashes before you do: the next start offers to pick up where you left off.
- **Open from YouTube:** paste a link or search, and it opens once downloaded (only download what you have the rights to).
- **EQ, volume up to 200 %, a balance between left and right** (for the old stereo recordings with an instrument on one side), **17 colour themes,** and long files (an hour or two) open in seconds.
- **Works offline;** only downloading (from YouTube, and the stem model once) and checking for updates need the internet.

## Build from source

With [Node.js](https://nodejs.org) 22 or newer:

```sh
npm install
npm start            # run it
npm run build:linux  # or build:win, build:mac: the app for your system, in dist/
```

## Contact

Questions, ideas or a bug: email [contact@earbee.org](mailto:contact@earbee.org). Bugs and feature requests can also go in [the issues](https://github.com/wiktor-rocks/earbee/issues/new/choose).

## Licence

MIT: see [LICENSE](LICENSE). EarBee is built on Signalsmith Stretch, Mediabunny, wavesurfer.js, the Beat This! beat tracker, ONNX Runtime, Electron and the Righteous and Nunito fonts, each under its own licence, and downloads the Demucs stem model when it's first used: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

# Development

**Maintaining it** (the branches, trying an idea on its own `exp/` branch, pulling and pushing, putting out a new version, when CI fails): see [docs/maintaining.md](docs/maintaining.md). AI assistants: [AGENTS.md](AGENTS.md) has the short version, and points to the exact procedures there.

## Requirements

- **Node.js** 22 or newer, and npm.
- **For the tests:** `ffmpeg` with libvpx and libopus (to generate the test media), and a display server. The test windows are invisible, but Electron still needs X11 or Wayland.
- **For `scripts/make-images.py`:** Python 3 with Pillow.
- **For `scripts/export-beat-model.py`** (only to export the beat model again): Python 3 with PyTorch and Beat This!; the script lists the packages.

## Commands

| Command                                           | What it does                                                                                                                                                                                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install`                                     | Install dependencies                                                                                                                                                                                        |
| `npm start`                                       | Run the app (reloads on file changes)                                                                                                                                                                       |
| `npm run start:gpu-info` / `start:no-gpu`         | Run with GPU diagnostics / with software rendering                                                                                                                                                          |
| `npm test`                                        | Unit tests, then end-to-end tests (`tests/run.cjs`), then a smoke test of the real app (`tests/smoke.cjs`)                                                                                                  |
| `npm run test:unit`                               | Unit tests only: plain Node, about a second                                                                                                                                                                 |
| `TB_TOPICS=02,10 npx electron tests/run.cjs`      | Only some end-to-end topics (by number); later topics may need what earlier ones loaded                                                                                                                     |
| `npm run check`                                   | Formatting (Prettier), lint (ESLint, including the import layering in `src/`) and type check (TypeScript on JSDoc)                                                                                          |
| `npm run diagnose:loading`                        | Linux: measure loading of long files (10 min – 2 h) and write raw results to `tests/output/diagnostics/`; see `docs/diagnostics/long-file-loading.md`                                                       |
| `npm run diagnose:dropouts -- <project.ebee>`     | Linux: count audio dropouts while a project with stems plays and the computer is kept busy (10 min, plays quietly through the speakers); see `docs/diagnostics/audio-dropouts.md`                           |
| `npm run format`                                  | Format all files                                                                                                                                                                                            |
| `npm run build:dir`                               | Unpacked Linux build in `dist/linux-unpacked`                                                                                                                                                               |
| `npm run build:linux` / `build:win` / `build:mac` | Linux AppImage / Windows installer (`-setup.exe`) / macOS `.dmg`s for Apple Silicon and Intel (on a Mac; signed ad hoc), in `dist/`. Releases are built by `.github/workflows/release.yml` on a version tag |

To test a packaged build:

```sh
npm run build:dir
TB_APP_PATH=$PWD/dist/linux-unpacked/resources/app.asar \
TB_APP_BINARY=$PWD/dist/linux-unpacked/earbee npm test
```

## Files

```
electron/          The main process (CommonJS, Node)
  main.js            window, security, wiring
  windows.js         remembers a window's size and position; the splash shown
                     while the app starts; allows the video window (the one
                     other window)
  splash.*           the splash window's page
  prefs-store.js     keeps the settings (prefs.json): checks, saves, the folder
                     picker; the colour theme, applied before the page shows
  downloader.js      downloading links, and searching by keywords, with yt-dlp
  fetch-file.js      fetches yt-dlp and the stem model onto the disk; words for a full disk
  media-files.js     serves downloaded files (or a slice of one) to the page by private URL
  project-files.js   reads and writes project files (.ebee); the close guard
  session-store.js   keeps the last session as you go (last-session/), to offer it back
  updates.js         looks for a newer EarBee; appimage.js puts a new AppImage in place
  leaving.js         what happens once the last window has closed: quitting, updating
  system.js          available memory; recovering from a crashed page
  beat-model.js      runs the beat model for the page, in a utility process
                     (beat-model-process.js) on the native ONNX Runtime
  stems/             separating a song into stems: the model's file (downloaded
                     on first use), and a utility process per song that the
                     page's stems worker talks to over a port
  preload.js         the page's bridge to the main process (window.earbee)
src/               The page (ES modules, no build step), in layers:
  core/              pure helpers, no DOM (unit-tested); media.js: media files,
                     the memory check, waveform levels, decoding in parts;
                     beats.js, beat-this.js, melspec.js, resample.js, fft.js:
                     finding the beats; beat-edits.js: editing them
  themes/            colour themes: palettes.js (every theme) and the logic
  search/            searching: the sites (sources.js) and what a result is
  prefs/             settings: the sections (index.js) and the field types
  marks/             marks: what one is, the saved form, the store
  project/           project files: the header, its version, the media, blobs
  config.js          every tunable number
  audio/             engine.js (Web Audio + Signalsmith), transport.js,
                     decoder.js + decode-worker.js (parallel decoding),
                     beat-worker.js (the beat model's input, and the simple
                     beat finder), open-track.js (shared by the workers)
  video/             view.js (the picture), proxy.js (its low-res copy for
                     dragging), proxy-plan.js (where the proxy builds next)
  waveform.js        WaveSurfer: zoom, the loop region; its view (zoom,
                     scroll) for the lanes. waveform-draw.js draws it
                     (shaped by core/waveshape.js)
  timeline.js        the lanes above the waveform: ruler (start/stop points),
                     marks lane, guide lines; follows the waveform's view
  context.js         settings, the track's marks, the shared components (`player`)
  ui/                dom.js, controls.js, shortcuts.js, key-layout.js (keys
                     named as the user's keyboard prints them), theme.js,
                     prefs.js, pref-fields.js, shortcut-editor.js (Settings ›
                     Shortcuts), menu.js (popover menus), storage.js
                     (browser storage), toast.js (notifications and their log)
  features/          playback.js (and the A–B loop), beats.js (finding the
                     beats, the beat click), marks.js, open-file.js,
                     download.js (and search), settings.js (and the theme
                     menu), file-menu.js, layout.js, big-video.js,
                     custom-shortcuts.js (your own keys, applied),
                     project/ (index.js: save and open; sections.js: what is saved;
                     last-session.js: the last session, kept as you go),
                     video-window/ (the video in its own window; self-contained),
                     stems/ (separating, the mixer, the stems in projects;
                     self-contained)
  app.js             entry point: creates and wires everything
  vendor/            Signalsmith Stretch, patched (see its README.md)
  package.json       just "type": "module", so the main process can require()
                     the shared modules (search/, prefs/, project/)
index.html         The page: welcome screen, loading screen, player
style.css          All styles; colour and font tokens at the top
assets/            Logo and icons (generated from earbee-source.png
                   by scripts/make-images.py)
models/            beat-this-small.onnx: the beat model (Beat This!, MIT); the
                   stem model, htdemucs-6s.onnx, is exported here but not in
                   git (it's downloaded on first use)
scripts/           make-images.py; export-beat-model.py (the beat model and
                   its test data, from the Python original); export-stem-model.py
                   (the stem model, from Demucs) and make-fake-stem-model.py
                   (its stand-in for the tests)
docs/              maintaining.md: day-to-day git, releases, CI;
                   diagnostics/: how long files load, measured
.github/           workflows/: CI, and the release builds
tests/
  unit/              node:test unit tests (core, transport, decoding parts,
                     downloader, media files, system, themes, prefs, marks,
                     project files, search, the waveform's drawing and
                     shaping, the video proxy's plan)
  run.cjs            end-to-end runner: e2e/harness.cjs plus topic files
  e2e/               01-static-ui.cjs … 19-big-video.cjs
  smoke.cjs          the real app: security, window state, the bridge
  preload.cjs        page instrumentation for the e2e tests
  fake-yt-dlp.cjs    stands in for yt-dlp, so downloads test offline
  launch.cjs, make-fixtures.sh
  diagnostics/       measuring long-file loading (npm run diagnose:loading)
                     and audio dropouts (npm run diagnose:dropouts)
CHANGELOG.md       What changed, why, how and where, newest first
```

**Start with the comment at the top of `src/app.js`.** It maps how the parts fit together (engine, transport, waveform, video, UI), lists the files and their layers, and says where to make common changes: speed presets, EQ bands, step sizes, shortcuts, colours, new features.

**Layers.** In `src/`, a file only imports from the layers above it: `core`, `themes`, `search` → `prefs`, `marks`, `project` → `config` → `audio` / `video` / `waveform` / `timeline` → `context` → `ui` → `features` → `app.js` (the zones are in `eslint.config.js`). `npm run lint` fails on an import that goes the other way, or on an import cycle. So `core/`, `audio/transport.js` and the rest of the lower layers stay free of the UI, and can be unit-tested in plain Node.

**Adding a setting.** Settings are declared in `src/prefs/index.js`, one `defineSection()` per section (a tab in the dialog). Add a field to its section: its `key`, `type` (`choice`, `boolean`, `number` or `folder`), `label`, optional `help` and `default`. The Settings dialog shows it, and the main process checks and saves it in `prefs.json`. The page reads it with `getPrefs("section")` and follows changes with `onPrefsChange` (`src/ui/prefs.js`); the main process uses `store.get` and `store.onChange` (`electron/prefs-store.js`). A new section is another `defineSection()` there, listed in `SECTIONS`. The formats are described at the top of `src/prefs/fields.js`.

**Marks.** A mark is `{ id, start, end, label, color }` (`end: null` for a point), described in `src/marks/index.js` along with its saved form, `{ version: 1, marks: [...] }`. The store (`createMarks`, same file) lives in `context.js` and is changed through the actions in `src/features/marks.js`.

**Project files (.ebee).** A project is a JSON header, optionally followed by a NUL byte and the media's bytes (when the media is inside). The header is `{ format, version, savedWith, media, sections }`, described in `src/project/format.js`. **To save something new, add a section** to `SECTIONS` in `src/features/project/sections.js`. A section has an `id`, its own `version`, `capture()` (its saved form), `restore(data, { duration })` (check and clamp: the data comes from a file), and `dirties` (whether changing it counts as an unsaved change). Nothing else needs to change: saving, opening and spotting unsaved changes all go through the list. When a section's form changes, bump its `version` and teach `restore()` to read the old one. Older apps skip a section they don't know, and a section saved by a newer app is skipped with a notice. The main process (`electron/project-files.js`) writes the file to a temporary file and renames it into place, and serves media that's inside a project as a slice of it (`media-files.js`). The page names its media only by the private URL it was given, never by a path.

**Adding a colour theme.** In `src/themes/palettes.js`, copy a theme (for example `nord`), give it a new `id`, `name`, `scheme` (`"dark"` or `"light"`) and colours for each role, then add it to `THEMES` at the bottom of that file. The roles are listed, with what each colours, in `ROLES` in `src/themes/index.js`. `npm run test:unit` checks that the theme defines every role and that its text, accent, loop and error colours have enough contrast. It names any pair that fails.

**Record every change in [CHANGELOG.md](CHANGELOG.md):** what, why, how and where.
