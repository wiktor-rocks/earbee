# EarBee: change log

EarBee is an Electron app for transcribing music. You open a song or a video, slow it down, shift its pitch, EQ it, loop a passage, and step through it with the keyboard.

**Files**

- `electron/`: the Electron main process: `main.js` (window, security), `windows.js` (window state, the splash, the video window), `prefs-store.js` (settings and the colour theme), `downloader.js` (yt-dlp), `fetch-file.js` (fetching it and the stem model), `media-files.js` (serving downloads to the page), `project-files.js` (.ebee files), `session-store.js` (the last session), `unsaved-downloads.js` (downloads not kept), `paths.js` (comparing paths), `page-guard.js` (what the page may do), `app-menu.js` (a Mac's menu bar), `updates.js` and `appimage.js` (updates), `leaving.js` (quitting), `system.js` and `preload.js` (the page's bridge to them).
- `src/`: the page, as ES modules in layers. `core/`, `themes/`, `search/` → `prefs/`, `marks/`, `project/` → `config.js` → `audio/`, `video/`, `waveform.js`, `timeline.js` → `context.js` → `ui/` → `features/` → `app.js`.
- `index.html` and `style.css`: the page and its look.
- `assets/`: the logo and icons; `scripts/make-images.py` makes them from the source image.
- `tests/`: unit tests (`unit/`), end-to-end tests (`run.cjs` + `e2e/`) and the smoke test; all run with `npm test`.

The architecture overview, the file map and a list of where to make common changes are in the comment at the top of `src/app.js`. Read that first. `README.md` covers running, testing and building.

**How to read an entry.** Newest first, one entry per round of work. Each change records:

- **What:** the behaviour, as the user sees it.
- **Why:** the request or problem behind it.
- **How:** the mechanism, and any constraint that isn't obvious from the code.
- **Where:** files and function names, rather than line numbers, which drift.
- **Verified by:** how it was tested.

**Older entries** (before "Modules") refer to `script.js` and its numbered sections, and to `main.js`, `downloader.js` and `preload.js` at the top level. Here is where each now lives:

| Then                                     | Now                                                                                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| §1 Config                                | `src/config.js`                                                                          |
| §2 Pure helpers                          | `src/core/` (`format.js`, `media.js`, `timeline.js`, `emitter.js`, `errors.js`)          |
| §3 Settings                              | `src/context.js`                                                                         |
| §4 Audio engine                          | `src/audio/engine.js`                                                                    |
| §5 Transport                             | `src/audio/transport.js`                                                                 |
| §6 Waveform                              | `src/waveform.js`                                                                        |
| §7 Video                                 | `src/video/view.js`, `src/video/proxy.js`                                                |
| §8 Instances                             | `src/app.js`; the `returnPoint` listeners are in `features/playback.js` (`bindPlayback`) |
| §9 UI                                    | `src/ui/dom.js`; the generated controls are in `src/ui/controls.js`                      |
| §10 Setting controls                     | `src/ui/controls.js`                                                                     |
| §11 File loading                         | `src/features/open-file.js`, `src/features/download.js`                                  |
| §12 Playback actions                     | `src/features/playback.js` (the A–B loop too)                                            |
| §13 Keyboard shortcuts                   | `src/ui/shortcuts.js`; the `SHORTCUTS` table is in `src/app.js`                          |
| §14 Startup                              | `src/app.js` (`start`)                                                                   |
| `main.js`, `downloader.js`, `preload.js` | `electron/`                                                                              |
| `tests/run.cjs` (one sequence)           | `tests/run.cjs` + `tests/e2e/`                                                           |

---

## 2027-01-02: The two-colour waveform's seam check passes without a graphics card

- **What:** only a test changed. The end-to-end check that no strip shows where two canvases of the two-colour waveform meet failed on GitHub, at all four display scalings; now it passes there too.
- **Why:** it failed the CI run of `main` for 0.5.0 (#341). The check is from 2026-12-30, and GitHub runs the end-to-end tests only on `main`, so this was its first run there.
- **How:** it wanted one exact colour along the row. Without a graphics card, Chromium rounds the 4 to 9 pixels at the waveform's left edge 1 of 255 differently, which can't be seen and isn't at a seam. A colour within 1 of the main one now passes; a real seam is about 15 away.
- **Where:** `tests/e2e/17-waveform.cjs` (`mainColour`, `apart`, `hasStrip`).
- **Verified by:** `npm run check`; topic 17 with the graphics card and without it (`--disable-gpu`, which gave GitHub's failures exactly before the change): 33 pass in both. With the seams' fix taken out of a copy of the app, the four checks fail in both.

## 2027-01-02: Version 0.5.0

- **What:** EarBee 0.5.0: the panel at the top or the bottom, undo and redo, your own keyboard shortcuts, Play from the loop's start, recent files in a panel of their own, What's new, Settings › About, the Mac's menu bar, safer projects, security fixes and Electron 44.13.4. The entries below, down to "Version 0.4.1", have the details.
- **Why:** what users asked for since 0.4.0, and the fixes from the code review of 2026-12-30. Tabs, stems per region, a count-in and the rest of the first plan moved to 0.6.0 (the owner's call, 2027-01-01).
- **How:** `npm version 0.5.0 --no-git-tag-version`; `testing` and `main` moved up; the tag `v0.5.0` builds the draft release.
- **Where:** `package.json`, `package-lock.json`. `src/core/whats-new.js` was filled in before.
- **Verified by:** the full test suite on `dev`, with the sound on the computer's own output (`PULSE_SINK`), before `testing` and `main` moved up. The draft's files are checked before publishing.

## 2027-01-02: The panel's scrollbar at the top or the bottom follows the theme

- **What:** with the panel at the top or the bottom, its scrollbar is the app's own, as in the side panel: a slim rounded thumb in the theme's colours, with no track and no arrows. It was the browser's grey one.
- **Why:** the owner's request: it should follow the theme and look simpler, like the rest of the app.
- **How:** `scrollbar-width: thin` on the bar's row turned the app's scrollbar styles off for it (Chromium ignores `::-webkit-scrollbar` on an element that has it), so it's gone. The thumb also has a smallest width now, as it had a smallest height. The bar is as tall as before.
- **Where:** `style.css` ("Scrollbars", "The panel as a bar").
- **Verified by:** `npm run check`; screenshots of the panel on the right, at the bottom and at the top, in EarBee and EarBee Light.

## 2027-01-01: What's New: a line about safer projects

- **What:** the welcome screen's What's New card starts with "Projects are safer: saving never loses the stems or the song inside."
- **Why:** it's probably the most important fix in 0.5.0, and the card didn't mention it. The owner approved the words.
- **Where:** `src/core/whats-new.js` (`WHATS_NEW.items`).
- **Verified by:** `npm run check`; 813 unit; `TB_TOPICS=02 npm test` (the welcome screen), with its smoke test.

## 2027-01-01: What's New: the owner's note for 0.5.0

- **What:** the note on the welcome screen's What's New card thanks people for the downloads and leads into the list. The sentence about the next releases being mostly polishing is gone.
- **Why:** the owner's own words for the release.
- **Where:** `src/core/whats-new.js` (`WHATS_NEW.note`).
- **Verified by:** `npm run check`; 813 unit.

## 2027-01-01: A click on the loop's time goes to its start

- **What:** the loop's time in the side panel (↻ start–end) is a button: a click goes to the loop's start, as a click on a mark's time goes to the mark. It works with the loop on or off, and while playing it plays on from there. It lights up under the pointer, and its tooltip says so.
- **Why:** the owner: "just like a mark has a timestamp which can be clicked on, I want the loop to have the same". The start and stop points' times were buttons already; the loop's was the only one that wasn't.
- **How:** `#loopInfo` is a `<button>` instead of an `<output>`, and a click seeks to `loopRegion.start`, so the start point moves there too, as with a mark. It's as wide as its text now, so only that lights up; the ✕ keeps its place, and a time too long for the line ends in "…".
- **Where:** `index.html` (the Loop section), `src/features/playback.js` (`bindTransportButtons`), `src/ui/dom.js` (`renderLoopInfo`), `style.css` ("Sound dock", "The panel as a bar"), `docs/glossary.md` (Loop), `tests/e2e/03-audio-and-loop.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=03,14 npm test`: 813 unit, 130 e2e (new in 03: a real click with the loop off, on, and while playing), 48 smoke. Its look checked on screenshots: the side panel, a time too long for it, the panel at the bottom. Not checked: by hand in `npm start`.

## 2027-01-01: Electron 44.13.4

- **What:** EarBee runs on Electron 44.13.4 (was 44.12.1), with the security and stability fixes of the 44 line since.
- **Why:** they include fixes to Chromium, V8 and libvpx, which decodes WebM video, and EarBee opens files from other people. It's done before the release is built, so the release has them. It stays on 44: a new major version (45) is for after the release.
- **How:** `npm install --save-dev electron@^44.13.4`. Only Electron's own entry in the lock file changes, and no code.
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** `npm run check`; 813 unit; all 26 e2e topics, run in parts; 48 smoke, from the source and on an AppImage. Topic 03's "no forward jumps (smooth)" fails now and then while the computer is busy (load 9 to 18 on 8 cores), on 44.12.1 as well; with nothing beside it, it passes. Not checked: Windows, a Mac, smoothness in a real window.

## 2026-12-31: The licence texts are inside the app

- **What:** every release now has EarBee's own `LICENSE` and `THIRD_PARTY_NOTICES.md` in it. The notices also give the copyright lines and the licence text of Signalsmith Stretch, Beat This! and ONNX Runtime.
- **Why:** the MIT License asks for its text to come with every copy. Those three don't bring theirs: Signalsmith Stretch and the beat model are copied into EarBee, and ONNX Runtime's npm package has none. The other packages' texts were already in the app.
- **How:** two names in `package.json`'s `build.files`. The texts are from each project's own repository; they're word for word the same, so the text is there once, under all their copyright lines.
- **Where:** `THIRD_PARTY_NOTICES.md` ("The licence texts"), `package.json`, `tests/unit/about.test.mjs`.
- **Verified by:** a new unit test (the names in `files`, the copyright lines, the text as in `LICENSE`), and a packaged Linux build with both files in its `app.asar`. `npm run check`; 813 unit.

## 2026-12-31: Updates never leave you without EarBee; changes made while it saves are kept; quitting on a Mac

- **What:**
  1. On Linux, an update that can't be installed leaves the EarBee you have as it was. Before, the AppImage was deleted first, so if the downloaded one had gone or the disk was full, neither was left.
  2. "Restart and update now" with the downloaded update gone closes nothing: it says so and downloads it again. If installing fails after the windows have closed, a window opens again and says why. Before, EarBee went on running without one.
  3. Cancel at "Restart and update now" is remembered: closing EarBee later just closes it. The video window stays open too.
  4. An AppImage in a folder EarBee can't write to (such as `/opt`) says that a new version is out, with the link, instead of "Update ready".
  5. Marks and other changes made while a project is being saved, before another file opens or the window closes, are saved too. Save, once chosen, isn't asked again. A second file opened meanwhile is refused with a message, not mixed in.
  6. On a Mac, ⌘Q (or logging out) with unsaved changes quits once you've chosen Save or Don't save. Before, only the window closed. Cancel forgets the quit.
- **Why:** findings of the full code review, fixed before the release. The changes lost while the window closes were found on the way.
- **How:**
  - `electron/appimage.js` takes the place of electron-updater's `doInstall`: a rename over the old file, or, from another disk, a copy next to it first and then a rename. The old file is deleted last, and only if the new one has another name. The names are chosen as before.
  - The update's size is noted once electron-updater has checked it, and looked at again before anything closes.
  - `confirmUnsaved` and `saveToLeave` look again after each save, until nothing is unsaved. `openInstead` lets one file open at a time, from the question to the end of the load.
  - `electron/leaving.js` remembers the quit that a window's question stopped. Every Cancel, also in the page's Save as (`project:stay`), forgets it and the restart.
- **Where:** new `electron/appimage.js`, `electron/leaving.js`; `electron/updates.js`, `electron/project-files.js` (`guardClose`), `electron/main.js`, `electron/preload.js`, `src/features/project/index.js`, `src/features/download.js`, `src/features/updates.js`; tests in `tests/unit/` (`updates`, `leaving`, `close-guard`), `tests/e2e/` (13, 24).
- **Verified by:** the new tests, which failed on the old code first. Real updates between two AppImages from a local server: on quitting, with Restart and update now, from another disk, with a name of its own, with the downloaded file deleted, and in a locked folder; and a really full (small) disk. The quit order in real Electron, taking the Mac's path on Linux. `npm run check`, then the full `npm test`: 813 unit, 1,032 e2e, 48 smoke. (It first failed in 13: the harness's stand-in for "Restart and update now" gave no answer. It does now, and 13 also checks the message when the update has gone.) Not checked: a real Mac, updating on Windows.

## 2026-12-31: Saving never replaces the wrong file, or a newer version without asking

- **What:**
  1. A project with its song inside, open in two windows, keeps its song when both save. Before, the second save wrote parts of the project's own text over it. The same went for a project replaced by a sync program while it was open.
  2. A project that was changed since you opened it, in another window or by another program, isn't replaced without a word: EarBee asks (Save as…, Replace, Cancel). A project that saves itself doesn't ask; it says so once and waits for you to save.
  3. Save as, with the name of a project typed without ".ebee", asks before replacing that project.
  4. When the song's file was moved, renamed or unplugged while it was open, a project that links to it still saves. "Pick up where you left off" asks where the song, or the project, is now, and brings the work back.
  5. When a project can't be saved because its folder has gone or the disk is full, the message says so.
- **Why:** findings of the full code review of `dev`.
- **How:**
  - The song and stems inside a project are served as slices of its file. Each slice now remembers which version of the file it's from (time and size), with samples of what it holds. Before each read, with the file already open, a changed file is searched for the same song by its header; if it isn't there, nothing is read. A save copies the song the same way.
  - A window remembers the version of each project it opened or saved. A file with another time but the same size and header counts as the same (a sync program may only have copied it back). It's looked at when a save starts and again just before the file is replaced.
  - The Save dialog asks about replacing the name as typed, and EarBee adds ".ebee" after it, so EarBee asks about that one itself.
- **Where:** `electron/media-files.js` (`open`, `sliceCheck`), `electron/project-files.js` (`save`, `saveNow`, `askWhere`, `changedSince`, `partsOf`), `electron/session-store.js` (`openSaved`), `electron/main.js` (`projectDialogs`), `src/features/project/index.js` (`writeNow`); tests in `tests/unit/` (`project`, `media-files`, `session-store`), `tests/e2e/` (16, 23, 24).
- **Verified by:** the new tests, which failed on the old code first. The real Save dialog (Linux) gives back the name as typed and asks nothing about the .ebee. `npm run check`; 791 unit, topics 03, 08, 16, 21, 22, 23 and 24 (401 e2e), 48 smoke. Not checked: Windows, a Mac, a real sync program, a network drive.

## 2026-12-31: Downloads: long titles, a full disk, updates on a slow connection, accents in errors on Windows

- **What:**
  1. A song with a long title in Japanese, Chinese, Hindi or Cyrillic is saved, under a shorter name. On Linux it failed at the very end of the download. So did a title cut in the middle of an emoji.
  2. When the disk is full while the downloader or the stem model is being fetched, EarBee says so, and the next try starts afresh. Before, an error window came up, and every search, download or separation waited until a restart. A full disk during the download itself is said in plain words too.
  3. The downloader (yt-dlp) updates itself on a slow connection too, with a percentage. A search or a download waits for it for a minute at most, then goes on with the version there is, and the new one is used from the next time. An update that failed is tried again after an hour, not a day.
  4. On Windows, letters with accents in the downloader's error messages should no longer come out garbled.
- **Why:** findings of the full code review of `dev`. They're in 0.4.1 too. The update was stopped after 60 seconds and counted as done, so on a slow connection it never came, and YouTube would have stopped working in time.
- **How:**
  - Both files are fetched by `fetchFile`, with `stream.pipeline`: when the disk fails, all of it ends. `diskProblem` has the words for a disk error; a folder that can't be written is named.
  - EarBee fetches the update itself instead of running `yt-dlp --update`, which says nothing until it's done. Once a day it compares the installed file's SHA-256 with the release's list, and fetches the new one only if they differ. This also stops the update from reading the user's own yt-dlp settings.
  - The new yt-dlp waits beside the old one (`yt-dlp.new`) while one is running: Windows can't replace a running program.
  - A name is at most 150 characters and 220 bytes, cut at a whole character (`Intl.Segmenter`). Linux allows 255 bytes; the rest is for what's added while saving. "CON." and the like, which Windows keeps for itself, lose the dot.
  - yt-dlp prints in UTF-8 (`--encoding utf-8`), whatever the system uses.
  - A temporary folder that can't be made no longer leaves "A download is already running" behind.
- **Where:** `electron/fetch-file.js` (new), `electron/downloader.js` (`setUp`, `update`, `fetchYtDlp`, `putInPlace`, `fileNameFor`, `cutText`, `explainFailure`), `electron/stems/model-file.js`, `electron/media-files.js` (`share`), `src/features/download.js` (`describeDownload`); tests in `tests/unit/` (`yt-dlp-setup`, new; `downloader`, `search`, `stems-model-file`, `media-files`), `tests/e2e/09-downloads.cjs`.
- **Verified by:** the new tests, which failed on the old code first (a full disk is `/dev/full`; a slow, dead or damaged update comes from a stand-in GitHub). The real one too, in a temporary folder: a first setup, 2026.11.23 updated to 2026.12.12, also in the background, a search, and an error with accents. `npm run check`; 779 unit, topics 03, 09 and 21 (208 e2e), 48 smoke. Not checked: Windows, a Mac, a really full disk or slow connection.

## 2026-12-30: Fixes from a code review: choosing your own keys, Arabic keyboards, "&" in a Mac's menu, links that don't open

- **What:**
  1. Settings › Shortcuts: ↺ on "Show these shortcuts" asks before taking "?" back from another shortcut. Before, both ended up with it.
  2. Holding Enter down while choosing a key no longer records Enter by itself, nor answers "Use it here instead?". A key held down counts once.
  3. On an Arabic keyboard, Shift+L (clear the loop) and Ctrl+Shift+Z (redo) work.
  4. A Mac's File › Open Recent shows the "&" in a name ("Simon & Garfunkel").
  5. On Dvorak, Ctrl+' can be chosen; it was refused as the system's Ctrl+Q.
  6. A key that only adds an accent to the next letter, at a letter's place (^ on bépo), is refused with a message. Before, it was saved as another key, and didn't work.
  7. A link in Settings › About, or "All changes…" in What's new, that can't be opened says so, with the address. Before, nothing happened.
- **Why:** findings of a code review. None of them is in a release: these parts are new since 0.4.1.
- **How:**
  - A press that types a character shortcuts go by ("?") is saved by that character, so it's plainly the same key as theirs. ↺ also compares a key saved by its character with the place that types it on this layout (`sameKeyHere`: Dvorak's `,`).
  - Shift+L types `/` on an Arabic keyboard, and the press alone doesn't say whether that's a Latin layout's sign. So the page remembers which script the last letter was typed in, and reads the press as the letter only on another script. "?" stays "?" (a Thai keyboard has it on Shift+M).
  - About's message is under the link, in the dialog: one in the window's corner would be behind it.
- **Where:** `src/core/key-bindings.js` (`bindingFromPress`, `sameKeyHere`, `scriptOf`, `asLetter`, `isReserved`), `src/ui/key-layout.js` (`readPress`), `src/ui/shortcuts.js`, `src/ui/shortcut-editor.js`, `electron/app-menu.js`, `src/features/open-link.js` (new), `src/features/about.js`, `src/features/whats-new.js`, `style.css` (`.about-link-failed`); tests in `tests/unit/` (`key-bindings`, `shortcut-match`, `app-menu`), `tests/e2e/` (02, 13, 26).
- **Verified by:** the new tests, which failed on the old code first; a screenshot of About's message. `npm run check`; 763 unit, topics 01, 02, 03, 05, 13, 14 and 26 (339 e2e), 48 smoke. Not checked: a Mac's menu, real Arabic, Dvorak or bépo keyboards (the tests send their key presses), Windows.

## 2026-12-30: Security: projects and links from other people stay out of your files

- **What:** opening a project somebody sent you, or downloading from a link somebody gave you, can't make EarBee open other files on your computer any more:
  1. A project's stems are only read from inside the project.
  2. On Windows, a project whose song is on another computer (`\\nas\music\…`) than the project itself doesn't make EarBee look there by itself. It looks beside the project first, then asks: Choose the file, Look there or Cancel. Drives with a letter (`Z:`) are as before.
  3. A download only ever opens the files it has just downloaded itself, whatever the video's title says.
  4. Playlists (HLS) aren't read as songs or videos. They never worked in EarBee.
- **Why:** findings of the full code review of `dev`, and one more found while fixing them. They're in 0.4.1 too.
- **How:**
  - `attachBlobs` drops every address a project brings itself, so only the main process's own are left; the stems section takes no other kind.
  - On Windows, only looking at a path on another computer already offers it the user's sign-in. So `mediaCandidates` keeps those places apart, and `findLinkedMedia` asks about each computer once.
  - yt-dlp prints the id, the title and the file's path as JSON in plain ASCII, each on its own line. This should also mend accents in titles on Windows (not tried there yet).
  - Mediabunny gets all its formats but the playlists (`singleFileFormats`), in the player, the video, the stems and the downloader.
  - The tests' stand-in yt-dlp fills in what `--print` asks for as the real one does (`tests/yt-dlp-print.cjs`).
- **Where:** `src/project/format.js` (`attachBlobs`), `src/features/stems/project.js`, `src/core/media.js` (`singleFileFormats`), `src/audio/open-track.js`, `src/video/video-worker.js`, `src/features/stems/opus.js`, `electron/paths.js` (`networkHost`), `electron/project-files.js` (`mediaCandidates`, `findLinkedMedia`), `electron/main.js` (`projectDialogs.network`), `electron/downloader.js` (`parsePrinted`, `fetchParts`, `join`); tests in `tests/unit/` (`project`, `paths`, `stems-page`, `downloader`), `tests/e2e/15-security.cjs`.
- **Verified by:** the new tests, which failed on the old code first, made-up projects in the real app among them; the real yt-dlp (2026.12.12) with a page made for it on this computer. `npm run check`; 753 unit, topics 03, 08, 09, 15, 16, 21, 22 and 23 (438 e2e), 48 smoke. `stems-page.test.mjs` waited by the clock and could fail on a busy computer; it no longer does. Not checked: Windows (the question, and that nothing is asked of the other computer before it), a Mac.

## 2026-12-30: The Focus is flat inside its range, and a loop's end set just before the beat loops

- **What:** two sound faults, both in 0.4.1 already:
  1. The EQ's Focus made the notes near the ends of its range louder, by up to 8 dB. It now leaves everything inside the range as it is, so the notes near its ends are quieter than before.
  2. While playing, a loop's end set just before it was heard didn't loop: playback ran on to the end of the track, with the loop shown as on. It happened with `]` just before a beat (the end snaps to it), and with `\`, `-`, L or a dragged end. It now loops, in time.
- **Why:** H4 and H3 of the full code review of `dev`.
- **How:**
  - **Focus:** Web Audio reads the Q of a low-pass and a high-pass in decibels, and it was given the plain Butterworth numbers. It gets `20 * Math.log10(q)` now. The bands' Q ("peaking") isn't in decibels and stays. The entry of 2026-10-30 says the Focus was flat; it wasn't. The presets' ranges are the same.
  - **Loop:** the engine runs ahead of what's heard by the output delay (about 85 ms, more on Bluetooth). `setLoop` looked only at what's heard, so an engine already past the new end was sent on without the loop. It's now sent back by the loop's length, as if the loop had been there. That counts as the loop's own wrap, so the start point stays, and the cursor goes back when the end is heard (`wrappedUntil`).
  - If the loop's start is moved up while the engine has wrapped already, playback goes to the new start.
- **Where:** `src/audio/engine.js` (`buildGraph`), `src/audio/transport.js` (`setLoop`, `apply`, `positionHeardAt`); tests in `tests/unit/transport.test.mjs`, `tests/e2e/03-audio-and-loop.cjs` (the response of the real filters).
- **Verified by:** the new loop tests, which failed on the old code first; the Focus from 200 to 1600 Hz, measured in the app: −3.0 dB at both ends, within 0.1 dB of flat between them, −48 dB an octave outside (the old numbers gave +4.6 dB at an end). `npm run check`; 741 unit, topics 03, 04, 05 and 20, 48 smoke. Topic 20's "← ← ← go back a beat each" failed in one run and passed in the other three: it leaves playback about 55 ms to start in. Not checked: by ear, Bluetooth, Windows, a Mac.

## 2026-12-30: Fixes from a code review: stems that can't be loaded, or whose copy was lost; letters on Arabic, Thai and Hindi keyboards

- **What:** three findings of a code review of `dev`, none of them released:
  1. A project's stems that couldn't be loaded could only be tried again, so a damaged one kept the song from ever being separated again. "Leave them out" is now there whenever they don't play: after Cancel, a failure, too little memory, or another file in the song's place.
  2. Separating stems again after their copy was lost threw the old ones away first, so Cancel or a failure left none to play or save. They now play on, and are saved as they were, until the new ones' first part is done. The loop alone isn't offered in place of more of the song.
  3. B (find the beats) did nothing on Arabic and Thai keyboards, nor S and Ctrl+S on Hindi ones, and Shift+/ didn't open the shortcuts on an Arabic one.
- **Why:** the review; the first two came with "A project never loses its stems" (below), the third with "Shortcuts on other layouts".
- **How:**
  - `job.afresh` marks a separation that starts over while the old stems still play. Its pieces wait on the page, and `startAfresh` puts them in the player at once, with no gap. Until then a save doesn't ask the worker for a copy.
  - A letter goes by its key's place if the key types another script: one letter, a vowel sign, a digit of its own, or two letters at once (Arabic's لا). Only single letters counted. Signs any script shares don't count, so a German AltGr+M (µ) on Linux no longer marks. Arabic's ؟ counts as "?".
- **Where:** `src/features/stems/index.js` (`separate`, `copiesLost`, `stops`, `prepare`, `leaveOut`, `render`), `src/core/key-bindings.js` (`OTHER_SCRIPT`, `SAME_CHAR`, `onKey`, `bindingFromPress`); tests in `tests/unit/stems-page.test.mjs`, `tests/unit/shortcut-match.test.mjs`, `tests/unit/key-bindings.test.mjs`, `tests/e2e/21-stems.cjs`.
- **Verified by:** the new unit tests, which failed on the old code first; `npm run check`; 735 unit, topics 03, 14, 16, 21, 23, 24 and 26 (345 e2e), 48 smoke. Not checked: a real Arabic, Thai or Hindi keyboard, a real worker crash, Windows, a Mac.

## 2026-12-30: A project never loses its stems

- **What:**
  1. **Saving a project while its stems load keeps them.** It wrote the project without them, and nothing said so. With "Save projects automatically" on, it could happen by itself; that now waits until they've loaded.
  2. **After Cancel, or a load that failed, they stay in the project too.** The Stems section says so, and has a new button, "Load the stems". It's also there when they didn't fit in memory.
  3. **Stems that can't be read from the project stop a save,** instead of being left out. The section then offers "Try again" and "Leave them out".
  4. **A separation that fails before anything is done leaves no stems.** It left empty ones, and then every save failed, marks included.
  5. **Stems that can't be saved any more don't stop a save.** If a worker crashes with the page's only copy of them, they play on, the project is saved with the ones it had before, and the section says to separate them again.
  6. "Separate the rest" of a song that can't be read any more, and a stem process that ends badly just after its work, no longer lose that copy.
  7. **The stems stay in step after a gap in a file's sound.** They played late by the gap.
  8. While the song is being read, moving the loop counts, and Stop stops at once.
  9. One save while separating makes one round of copies for saving, not one after another until the end.
  10. "Separate the whole song" after the loop alone no longer holds up the picture (measured in Node for a 4-minute song: 270 ms before, 50 ms now).
- **Why:** 1 to 4 are from the code review of 2026-12-30, 5 to 10 from leads it left open. The first loses hours of separating. All of it is in 0.4.1.
- **How:**
  - `held`, which kept only the stems that didn't fit in memory or didn't match the file, now keeps a project's stems from when they start loading until they play, with the reason they don't. A save takes them from there. It first waits until their bytes are read, because it replaces the file they're read from; a Cancel doesn't stop that reading.
  - The last session keeps stems that aren't read yet as they were, as it does while they load.
  - An earlier run's stems come back with a separation's error. `copiesLost` tells when they can't: then a save goes on, and separating starts afresh.
  - Only the separation's own worker hears that the stem process stopped; the workers that encode the copies did too, and gave up.
  - The stems' worker filled gaps in the timestamps with silence, but the player closes them up. It now does the same.
- **Where:** `src/features/stems/index.js` (`Held`, `loadStems`, `readHeld`, `playHeld`, `leaveOut`, `copiesLost`, `whenPrepared`, `separate`, `prepare`, `widen`), `src/features/stems/worker.js` (`sendTrack`, `separateTrack`), `src/features/project/index.js` (`STEMS_BUSY`), `src/features/project/last-session.js` (`stemsSectionNow`); new tests `tests/unit/stems-page.test.mjs` and `tests/unit/stems-worker.test.mjs`, and `tests/e2e/21-stems.cjs`.
- **Verified by:** the new unit tests failed on the old code first, except two that check what already worked. `npm run check`, 722 unit, topics 03, 16, 21, 23 and 24 (252 e2e), 48 smoke. In the app: a project saved while its stems load, after Cancel, and by itself keeps the same six stems, byte for byte; the note and the button looked at in the side panel and in the bar. Not checked: a real crash of a worker or of the stem process (stand-ins only), the picture while a real song is widened, Windows, a Mac.

## 2026-12-30: Fixes from a code review: keys in Settings › Shortcuts, a held Ctrl key, the marks' place, silent joins, download names

- **What:** seven bugs a code review of `dev` found, none of them released:
  1. Settings › Shortcuts: pressing the key a shortcut already has left its button on "Press a key…". It stops waiting now.
  2. ↺ could put a key on two shortcuts, when another one had it by then, and only one of them worked. It asks first: "M is “Loop on / off” now. Take it back?"
  3. With a question open in a row, typing in the search moved the focus to the question's button after each letter. The button gets the focus once, when the question appears.
  4. A play-while-held shortcut on a Ctrl key went on playing when Ctrl was let go before the key in a text field, or when a dialog opened meanwhile. Letting go always ends it now.
  5. Moving a section in the panel as a bar could move it past the marks in the side panel, or the marks with it. The marks keep their place.
  6. A looped or edited file with silence where one of its decoded parts starts could be joined up to 50 ms off. (New with "Looped and edited files open without being decoded twice", below.)
  7. Two downloads with the same title from a site other than YouTube could get the same file name, so the second replaced the first.
- **Why:** the owner asked for a review before `testing` moves up, and for all of it to be fixed.
- **How:**
  - `choose` returns early for the key that's there; `putBack` finds who has the usual keys; both questions are one `Question` (two answers, and what yes saves);
  - a release whose press started a shortcut goes straight to that shortcut's `up`, before the checks for dialogs and text fields;
  - in a bar, `moveTo` moves the sound sections among themselves, then puts the marks back at their index;
  - `findJoins` passes over silent windows, which match anywhere, and trusts the timestamps only when the whole overlap is silent;
  - an id that had to be cleaned or cut ends in 8 digits of its SHA-256. YouTube's ids never are, so their names stay; another site's item downloaded again may get a new name beside the old file.
- **Where:** `src/ui/shortcut-editor.js` (`choose`, `ask`, `putBack`, `noteOf`), `src/ui/shortcuts.js` (`handleShortcutKey`), `src/features/panel-order.js` (`moveTo`), `src/core/media.js` (`isSilent`, `findJoins`), `electron/downloader.js` (`fileNameFor`); tests in `tests/unit/media.test.mjs`, `tests/unit/downloader.test.mjs`, `tests/e2e/14-marks.cjs`, `tests/e2e/26-custom-shortcuts.cjs`.
- **Verified by:** each new check failed on the old code first (the drop in place in the bar wasn't seen failing: only → was). `npm run check`, 701 unit, topics 03, 09, 11, 14 and 26 (222 e2e), 48 smoke. Three looped or re-encoded files decoded in four parts and in one: the same length, no step at any join. Not checked: other keyboards, Windows, a Mac.

## 2026-12-30: Looped and edited files open without being decoded twice

- **What:** some long files opened slower than they should: their parts, decoded at the same time, didn't join, so EarBee decoded them again in one part ("The 4 parts of … don't join" in the log). The two files known to do it now join. An hour of looped Opus decodes in 11 s; in one part alone it takes 32 s, and that came after the failed try.
- **Why:** seen on 2026-10-18 and 2026-10-25 with files made by ffmpeg. The YouTube downloads and recordings measured (18 files) all joined before, too, so this is for looped, cut or re-encoded files.
- **How:** two causes.
  - **The drifts added up.** Such a file's timestamps drift from its samples, 40 ms per part in that hour, within the 50 ms allowed. But each join was expected at a place that carried the drift of the joins before it, so the second one looked 80 ms off. It's now expected from the two parts' own starts.
  - **Some AAC never decodes the same twice.** AAC fills noisy bands at random, depending on where decoding started. Only a part's first 2,048 samples were compared; now the parts overlap by a second (`CONFIG.audio.parallel.overlap`), and the first stretch that matches exactly is the join (20 to 85 ms in, in those files). With no match, the file is still decoded in one part: slower, never wrong.
- **Where:** `src/core/media.js` (`findJoins`, moved from the decoder; `joinParts` takes where each part starts and ends), `src/audio/decoder.js` (`decodeInWorkers`), `src/config.js`; `tests/unit/media.test.mjs`; `docs/diagnostics/long-file-loading.md`; a comment in `tests/diagnostics/profile-load.cjs`.
- **Verified by:** `npm run check`, 697 unit, topics 03 and 11. In the app, three such files in four parts and in one: the same length, no step at any join, the Opus one with the same samples (every 997th compared, and all near the joins). The AAC ones differ by the noise alone (41 and 48 dB below the sound), as after any seek.

## 2026-12-30: No more seams in the two-colour waveform

- **What:** with Settings › Waveform › Peak + loudness, a zoomed-in waveform had a brighter strip, 2 or 3 pixels wide, wherever two of its canvases meet. It's gone, at every display scaling, played or not.
- **Why:** on the owner's list since 0.4.0. It came with the fix for the gaps at 90 % scaling (2026-10-30): each canvas reaches 2 px over the next, which can't be seen with solid colours, but the peaks' colour is see-through and was painted twice there.
- **How:** in that style the canvases don't overlap. Their edges are moved to whole screen pixels instead, so neighbours round the same seam to the same place, and each canvas takes its values from where it really starts and ends in the track. Bars and the continuous shape keep the overlap.
- **Where:** `src/waveform-draw.js` (`alignToScreen`, `drawWaveform`), `src/waveform.js` (`renderWaveform`: `screenRatio`); `tests/unit/waveform-draw.test.mjs`, `tests/e2e/17-waveform.cjs`.
- **Verified by:** `npm run check`, 697 unit, topic 17. Read off the screen along the peaks' colour at 100, 125, 150 and 90 %: before, one brighter strip at every seam in view; after, one colour. The screenshots looked at.

## 2026-12-30: Marks: long names end in "…", the colour dot and the × are easier to hit

- **What:** in the marks list:
  - a name too long for its place ends in "…", and its tooltip has the whole name;
  - the colour dot looks the same, but takes clicks 7 px around it too (28 px across instead of 14);
  - in the panel as a bar, a mark's × is 26 px instead of 22, the chip's full height.
- **Why:** left over from the panel at the top or the bottom (2026-12-29): names were cut without a sign of it, and the targets were small.
- **How:** `text-overflow` on the name's field, and a `::before` around the dot. Its inset counts from inside the dot's 2 px border, so it's 9 px.
- **Where:** `style.css` ("Marks sidebar", "The panel as a bar"), `src/features/marks.js` (`renderList`); `tests/e2e/14-marks.cjs`.
- **Verified by:** `npm run check`, 697 unit, topic 14 (a real click beside the dot changes the colour); the bar's screenshot looked at.

## 2026-12-30: YouTube's "confirm you're not a bot" is explained

- **What:** when YouTube asks to confirm you're not a bot, EarBee says so in plain words and what to try: later, or from another network. It used to show yt-dlp's own message, with advice for its command line (`--cookies-from-browser`). That advice is cut from its other messages too, such as the one for an age-restricted video.
- **Why:** seen on the owner's Windows computer (2026-12-05); nobody can follow that advice in EarBee.
- **How:** `explainFailure` knows the message (with either apostrophe) and drops everything from "Use --cookies" on in any other. Downloads and searches both use it.
- **Where:** `electron/downloader.js` (`explainFailure`); `tests/unit/downloader.test.mjs`, `tests/fake-yt-dlp.cjs` (`/bot`), `tests/e2e/09-downloads.cjs`.
- **Verified by:** `npm run check`, 697 unit, topic 09 with the stand-in yt-dlp. Not with YouTube's real check.

## 2026-12-30: What's new: the owner's note, and one line less

- **What:** the welcome screen's What's new in 0.5.0 has the owner's note above its list, and eight lines instead of nine: "Settings › Shortcuts has a search, and Reset to default asks first" is gone.
- **Why:** the note was still to be written. Setting your own shortcuts is new in this release, so nobody has seen that list without its search.
- **How:** data only. With the note, the welcome screen is taller than a small window and scrolls, so topic 02 measures the card's place in the width left beside the scrollbar.
- **Where:** `src/core/whats-new.js` (`WHATS_NEW`); `tests/e2e/02-welcome.cjs`.
- **Verified by:** `npm run check`, the unit tests, topic 02, and the card's screenshot: in the tests' 1200 × 800 window the note fills what shows, and the list is below it, a scroll away.

## 2026-12-29: What's new names the panel at the top or the bottom

- **What:** the welcome screen's What's new in 0.5.0 has a ninth line, its first: "The panel can go at the top or the bottom, for more room for the waveform (Settings › Layout)."
- **Why:** the list was written before the panel was merged. The owner approved the line.
- **How:** one more item in the data; nothing else changes.
- **Where:** `src/core/whats-new.js` (`WHATS_NEW.items`).
- **Verified by:** `npm run check`; 688 unit, 48 smoke; the welcome screen's screenshot looked at (`welcome-news.png`). Not yet a full `npm test` with nothing failing: two whole runs, with another EarBee open, each had one failure out of 990 e2e (pasting a link; "← ← ← go back a beat each"), and both checks passed with their topics run alone.

## 2026-12-29: The panel at the top or the bottom, as a bar

- **What:** Settings › Layout › **The panel** has two more places, **At the top** and **At the bottom**, beside the left and the right. There the panel is a bar across the window, and the waveform and the picture get the whole width:
  - at the bottom it's between the waveform and the transport; at the top, between the top bar and the picture;
  - the same sections side by side, each with its title on top: Pitch's knobs next to each other, the stems as strips (knob, S and M, name) beside Volume and Balance;
  - the marks are a lane of chips on the waveform's side of the bar, in one line that scrolls sideways; the selected one is brought into view;
  - wider than the window, the row scrolls sideways: the wheel, a sideways wheel or its scrollbar. The wheel over a knob turns the knob, but while the row scrolls it goes on scrolling until the pointer moves, so a knob that passes under the pointer isn't turned;
  - sections are moved along the row by dragging their grip, or with ← and → on it;
  - Tab brings the control it lands on all into view;
  - popovers and menus open away from the window's edge, and the notifications show above a bar at the bottom.

  Also, anywhere: Esc closes an open popover first (the EQ's and the speeds' didn't close with it).

- **Why:** a user asked for it twice: "i would prefer the side panel to top or bottom, gives more space to waveform". The owner chose this design (D1) from a canvas of several, and sideways scrolling over folding sections that don't fit (built, then removed).
- **How:**
  - `features/panel-side.js` marks `<html>` with `data-panel-side` and `data-panel-axis` ("row" for a bar); the rest is CSS on those, with nothing in `index.html` changed but two labels;
  - in a bar, `panel-order.js` puts every sound section in the first dock, in the saved order; the marks' place in that order is kept for the side panel;
  - the wheel's hold remembers where the pointer was when the row last scrolled, and compares: the browser sends a pointermove of its own when the page scrolls under a still pointer, so that can't end it. A press ends it too;
  - every cell is `--bar-height` tall and what's past it can't be reached, so the stems' buttons, progress and notes are in a box of their own (`.stems-side`), beside the strips once there are any. In a side panel the box is `display: contents`, and nothing changes;
  - a stem's panel is anchored to its whole strip in a bar, to its name in a side panel.
- **Where:** `src/features/panel-side.js`, `src/features/panel-order.js`, `src/features/stems/dock.js`, `src/features/stems/index.js` (`build`), `src/features/stems/stems.css`, `src/features/layout.js`, `src/prefs/index.js` (`panelSide`), `src/app.js` (`escape`), `index.html`, `style.css` ("The panel as a bar", and the workspace's grid), `docs/glossary.md`; tests in `tests/e2e/13-settings.cjs`, `14-marks.cjs`, `20-beats.cjs`, `21-stems.cjs` and `tests/unit/prefs.test.mjs`.
- **Verified by:** the full `npm test` on the merge: 688 unit (2 skipped), 990 e2e, 48 smoke.
  - Used by script with real mouse and key events, at the top and the bottom: every control, Tab both ways, every cell from 900 to 1920 px wide with stems not separated, partly separated, ready and folded, up to 33 marks, a video, light and dark themes. It found four faults, all fixed: the button that separates the rest of the song was under the bar's edge, Show (for folded stems) was under the EQ, scrolling past Volume turned it, and Tab left controls half out of view.
  - In a real window with a 5-minute video, before those fixes: no gap between frames over 50 ms while scrolling, turning knobs or resizing.
  - Not checked: sound dropouts, a real touchpad, Windows, a Mac. Known: EQ, Beats, Points and Loop leave space unused, while the row needs about 1460 px (1640 with stems).

## 2026-12-21: A Mac's menu brings a minimised window back before sending it a command

- **What:** on a Mac, a command from the menu bar always goes to a window you can see. When no EarBee window is in front (EarBee's only window minimised with ⌘M, say), the newest window is restored and brought to the front first, then gets the command. A video window's own app window is only restored if it's minimised, so the video window stays in front. A dialog already left up on a minimised window comes back into view when any menu item is chosen. The command itself is still dropped, as before.
- **Why:** `/code-review` found it. With the only window minimised, File › Open… opened its sheet on that window, off screen, so nothing seemed to happen. While the sheet waited, every later menu command (Open, Save, Open Recent) was dropped for that window, until it was restored by hand.
- **How:** `target()` also says whether the window must come forward (only when it was picked because no EarBee window is in front). `run()` restores a minimised target and focuses it if asked, before the dialog check.
- **Where:** `electron/app-menu.js` (`createMenuCommands`: `target`, `show`, `run`, and the comment above it); `tests/unit/app-menu.test.mjs` (the fake window can be minimised and records `restore` and `focus`).
- **Verified by:** `npm run check`; `TB_TOPICS=16 npm test`: 690 unit (2 skipped), 44 e2e, 48 smoke.
  - New (unit): with nothing in front, the newest window is focused; minimised, it's restored, focused, then sent the command; a window in front is left as it is; a video window in front: its app window isn't focused, only restored if minimised; a dialog up on a minimised window: restored and focused, and the command is still dropped.
  - Not tried on a Mac (none here): ⌘M, then File › Open… showing the window and its sheet.

## 2026-12-20: Settings › About

- **What:** a last tab in Settings, **About** (an ⓘ icon), with no settings in it:
  - the bee, "EarBee", "A free, open-source player for transcribing music." and the version;
  - **Version and system:** EarBee's version, the system, Electron and Chromium, with **Copy** (one line, as a copied log starts);
  - **Links:** earbee.org, the source code on GitHub, the release notes What's new names, contact@earbee.org, and Report a bug…;
  - **Built with:** the eleven things EarBee is built on, as THIRD_PARTY_NOTICES.md lists them, each with what it's for and its licence, its name a link to its site; then "All the notices";
  - **Licence:** MIT, © 2026 Wiktor Wieczorkiewicz, and "Read the licence".
- **Why:** the owner asked for an About section in Settings with EarBee's information, and chose all four parts (version and system, links, credits, licence) on 2026-12-20.
- **How:**
  - the text and the credits are data in `src/core/about.js` (`TAGLINE`, `LICENCE`, `CREDITS`);
  - every link is opened by the main process by its name (`app:open-link`, `linkFor`: "website", "email", "source", "licence", "notices", "release-notes", "credit:<id>"), so the page never names a URL. This replaces What's new's own `app:open-release-notes`; its All changes… now asks for "release-notes";
  - the version and system come from `app:info`, as a copied log's first line does (`appInfoLine`, now shared from `features/notification-log.js`, with `copyText`);
  - outside Electron the links are plain text, and the system's card is hidden.
  - Also: THIRD_PARTY_NOTICES.md says ONNX Runtime runs the beat **and stem** models (`electron/stems/process.js` uses it too).
- **Where:** `src/core/about.js` (new), `src/features/about.js` (new, `buildAbout`), `src/features/settings.js` (the tab), `src/features/notification-log.js` (`appInfoLine`, `copyText`), `src/features/whats-new.js`, `electron/main-log.js` (`app:open-link`), `electron/preload.js` (`openLink`), `index.html` (`#i-info`), `style.css` ("Settings dialog": Settings › About; the link buttons' comment), `src/app.js` (its file map), `docs/glossary.md`, THIRD_PARTY_NOTICES.md; `tests/unit/about.test.mjs` (new), `tests/e2e/13-settings.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=02,13 npm test`: 684 unit (2 skipped), 75 e2e, 48 smoke.
  - New: the links by name, unknown names opening nothing, the credits complete and each one in THIRD_PARTY_NOTICES.md (unit); in 13, the About tab last, its name, tagline, version, system lines, every credit and the licence, four links asking the main process for their pages, and Copy putting the version and system on the clipboard; in 02, All changes… through the new link.
  - Screenshot looked at: `settings-about.png` (dark).
  - Not tried by hand in `npm start`.

## 2026-12-20: Fixes from a code review: All changes… opens the card's version, an edited shortcut stays in a search, Not here shows

- **What:** three things `/code-review` found in today's work, each checked against the code first:
  - **All changes…** (What's new) opens the release notes of the version the card names. It used to open the app's own version, so a build before a release ("What's new in 0.5.0" on 0.4.1) opened 0.4.1's notes. Until 0.5.0 is published its page is GitHub's "not found"; in a release the two versions are the same.
  - **Settings › Shortcuts, with a search on:** a shortcut found by its key stays listed, with the focus, when you give it another key, and so does one that gives its key away with "Use it here". It used to vanish with its focused button, so the focus fell to the page.
  - **"Not here"** (a usual key this keyboard doesn't have) shows in a second key's place too. Today's "quiet" rule hid it with the empty "+" until the row was pointed at.
- **Why:** a code review of today's three commits. The first was there from the start; the other two came with the Shortcuts tab's new look.
- **How:**
  - the main process builds the link from `WHATS_NEW.version`;
  - the search's matches are found when its text changes (`find`, a Set of ids in `shown`) and kept through redraws, rather than checked again against the keys at each one;
  - a missing key's button has its own class, `missing`, which the quiet rule leaves out.
- **Where:** `electron/main-log.js` (`app:open-release-notes`), `src/ui/shortcut-editor.js` (`shown`, `find`, `keySlot`), `style.css` ("Settings › Shortcuts"), the comments in `src/features/whats-new.js` and `electron/preload.js`; `tests/e2e/02-welcome.cjs`, `tests/e2e/26-custom-shortcuts.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=02,13,26 npm test`: 680 unit (2 skipped), 140 e2e, 48 smoke.
  - New in 26: search "space", give Play / pause F8, and its row stays with the focus; a layout where the key beside Shift types a letter shows Loop the bar's second key as "Not here", at full opacity without pointing at the row. That check failed with the old rule (opacity 0).
  - Changed in 02: All changes… expects the card's version.

## 2026-12-20: What's new in this version, on the welcome screen

- **What:** a card under the welcome screen's drop area, "What's new in 0.5.0":
  - the owner's note, when there is one (none yet);
  - one line per change in this version;
  - "Missing something, or found a bug? **Tell me…**" (Report a bug's dialog: an email or a GitHub issue) and **All changes…** (this version's release notes on GitHub, in the browser).

  Its ✕ puts it away until the next version; "What's new" in the welcome screen's corner brings it back. Outside Electron, Tell me… and All changes… are hidden.

- **Why:** the owner's idea (2026-12-20), a changelog of the new release on the welcome screen that doubles as talking to users. The owner chose all of it: the text bundled with each version (no network), a card under the drop area, shown until closed, a note in their own words (written by them, so empty for now), a way to reach them, a link to the full notes, and every change listed.
- **How:**
  - the text is data, `WHATS_NEW` in `src/core/whats-new.js`, filled in at each release (now a line in docs/maintaining.md's step 2). A unit test fails if its version is older than `package.json`'s, so a release can't go out with the last one's notes;
  - the card is filled with `textContent`, never HTML. Closing it stores the version in localStorage (`whatsNewClosed`);
  - All changes… asks the main process (`app:open-release-notes`, in `handleMainLog` beside `report:open`), which opens `releaseNotesLink(version)` for its own version. The page names no link, as with Report a bug;
  - Tell me… opens Report a bug's dialog (`reportBugFrom`).
- **Where:** `src/core/whats-new.js` (new), `src/features/whats-new.js` (new, `bindWhatsNew`), `src/features/report-bug.js` (`reportBugFrom`), `src/app.js` (its file map, `bindWhatsNew()`), `index.html` (`#welcomeNews`, `#welcomeNewsButton`), `style.css` ("Welcome screen": `.welcome-news`, `.link-button`), `electron/main-log.js`, `electron/preload.js` (`openReleaseNotes`); `docs/maintaining.md`, `docs/glossary.md`; `tests/unit/whats-new.test.mjs` (new), `tests/e2e/02-welcome.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=02,22,23 npm test`: 680 unit (2 skipped), 160 e2e, 48 smoke.
  - New in 02: the card under the drop area, as wide, with its version and every line, no note while there's none; All changes… asks for this version's notes; Tell me… opens Report a bug; ✕ stores the version and shows "What's new" in the corner, which brings it back.
  - Screenshots looked at: `welcome-news.png`, `welcome-news-light.png`, `welcome-recent.png`.
  - Not tried by hand in `npm start`. Not checked against a real browser opening the link: the test catches the request.

## 2026-12-20: Settings › Shortcuts: a bar with search and Reset to default, quieter rows, changed ones marked

- **What:** Settings › Shortcuts has a bar on top that stays while the list scrolls:
  - a search field ("Find a shortcut or key") that keeps the rows whose name or keys hold the text, and says "No shortcut matches …" when none do; Esc empties it before it closes the dialog;
  - how many shortcuts are changed ("3 changed");
  - **Reset to default**, always there, greyed out while nothing is changed. A click asks first, in the bar: "Put the 3 changed shortcuts back to their usual keys?" with Reset all and Cancel. The focus is on Cancel, and Esc answers no.

  The field's old Reset, beside its title (which reset everything without asking and scrolled away), is gone. A changed shortcut's keys are in the accent colour, and its group's heading says how many are changed ("Marks · 1 changed"). A key's ✕ and the empty "+" for a second key show only on the row under the pointer or with the focus. The key columns are a little narrower.

- **Why:** the owner's two additions to the list of what users asked for (2026-12-18): a Reset to default that asks if you're sure, and work on how the tab looks. The owner picked the bar on top, the quieter rows and the changed ones standing out, with the question asked in place (2026-12-20).
- **How:**
  - the editor's root holds the bar, built once, and the list, which `draw()` rebuilds. So the search keeps its text and focus while the list redraws, and the bar shows the count and the question each time;
  - the bar is `position: sticky` in the dialog's scrolling panel (`top: -16px`, the panel's top padding), in the card's colour;
  - a control can now say it has its own Reset (`ownsReset` on `Rendered`), and `renderField` then leaves the field's Reset out;
  - the ✕ and "+" fade with opacity, not visibility, so Tab still reaches them and shows them.
- **Where:** `src/ui/shortcut-editor.js` (`renderShortcutEditor`: the bar, `drawBar`, `matches`, `draw`), `src/ui/pref-fields.js` (`Rendered`, `renderField`), `src/prefs/index.js` (the comment above `shortcutsSection`), `style.css` ("Settings › Shortcuts"); `tests/e2e/26-custom-shortcuts.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=13,26 npm test`: 677 unit (2 skipped), 96 e2e, 48 smoke.
  - New in 26: Reset to default greyed out with nothing changed, and no Reset beside the title; a changed row, its heading and the bar's count; the ✕ only on the focused row; the search by name and by key, nothing found, Esc empties it; the bar still at the panel's top when scrolled to the end; Reset to default asks, Cancel is focused, and Esc and Cancel keep the keys. The earlier checks reset through Reset all.
  - Screenshots looked at: `26-custom-shortcuts.png`, `-reset.png`, `-light.png`.
  - Not tried by hand in `npm start`: the hover, and Tab through a row.

## 2026-12-20: Play starts at the loop's start (a setting, Settings › Playback)

- **What:** a new Settings section, **Playback**, after General, with one setting, "Play from the loop's start", off at first. On, with the loop on, playback started from outside the loop (Space, the Play button, Enter, comma, holding Z) starts at the loop's start; the green start point and the ▶ readout show it there. Off, as before: playback starts where it is, and the loop catches it once it gets there. Clicking outside the loop while playing still plays from there, and `[` still puts the loop's start at the start point you chose.
- **Why:** GitHub #4, point 1 (Vini): "If the playhead is elsewhere in the track but I have the loop on, I'd like to start it at the start of the loop, no matter what." A setting, since starting where it is stays the owner's own preference. Vini was told it would come as a setting; next on the list of what users asked for.
- **How:** the transport's `playStartFor(from)`, which `play()` already starts from, gives the loop's start from outside an active loop when `setLoopStartsPlay(true)`; `playStartFor(from, { loop: false })` leaves that out. `bindPlayback` applies the setting at start-up and on each change, and redraws the start point then and on the transport's `"loop"` event (a loop drawn, moved or turned on while paused). `setLoopStart` (`[`) asks for the start point with `loop: false`, or with the setting on it would put the loop's start on itself.
- **Where:** `src/audio/transport.js` (`playStartFor`, `setLoopStartsPlay`), `src/prefs/index.js` (`playbackSection`, `loopStart`), `src/features/playback.js` (`startPoint`, `bindPlayback`, `setLoopStart`); `src/app.js`'s top comment; `docs/glossary.md` (Loop); `tests/unit/transport.test.mjs`, `tests/unit/prefs.test.mjs`, `tests/e2e/03-audio-and-loop.cjs`, `tests/e2e/13-settings.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=03,13 npm test` (with `PULSE_SINK` on the computer's own output): 677 unit (2 skipped), 137 e2e, 48 smoke. New: in the unit tests, `playStartFor` with the setting (before, after and inside the loop, after the end, `loop: false`, no loop) and `play()` from outside; the section's default; in 03, off Play outside the loop starts there, on at the loop's start, which ▶ shows, and `[` outside still moves the loop's start; in 13, the Playback tab. Not tried by hand in `npm start`.

## 2026-12-18: The welcome screen's recent files in a panel on the left

- **What:** the last session ("Pick up where you left off") and the recent files moved from under the card into a panel on the welcome screen's left, as tall as the window, which scrolls by itself: about a dozen rows show at once, where a usual window showed two or three. Its head says "Recent", with Clear recent files beside it; the lists are headed "Projects" and "Files", as in File › Open recent. The last session's row is tinted with the accent. The panel is wide (38 % of the window, between 300 and 560 px), so more of a long name shows; a name that still doesn't fit is cut short with …, at a width that follows the window's, and the row's tooltip gives the whole name, with its whole folder under it (it was the full path, the name at its end). For the panel, the bee, the title and the card are a size smaller (the bee 112 px, the title 38 px, the card 540 px wide, its buttons' text 14 px), centred in the rest of the window. With nothing to list (a first start), there's no panel, and the screen looks as before, a size smaller.
- **Why:** a user wrote (2026-12-18) that they could "see hardly 2 of them" and had to scroll. The owner chose this layout from three designs (layout A), then asked for everything else a size smaller so the panel could be wider, and for names cut by the window's size, whole on hover.
- **How:** `#welcome` is a row: `.welcome-side` (the panel: a head, then `.welcome-side-lists`, which scrolls, with the faded ends `.welcome-below` had) and `.welcome-main` (the glow, and `.welcome-content` centred with `margin: auto`, so a short window scrolls to it rather than cutting it). The panel hides itself by CSS when neither `#welcomeSession` nor `#welcomeRecent` shows (`:has`). Clear recent files is in the panel's head, so `render` hides it with the recent files (the last session alone also shows the panel). The tooltip: `nameAndFolder` (the File menu's rows keep the full path). The window still shows only once both lists are in place, so the panel doesn't arrive after the start. The panel rises in with the rest on launch (off for reduced motion). Gone: `.welcome-below` and the spacer above the bee.
- **Where:** `index.html` (`#welcome`), `style.css` ("Welcome screen"; the reduced-motion list), `src/features/recent.js` (`welcomeList`'s headings, `render`); `tests/e2e/02-welcome.cjs`, `22-recent.cjs`, `23-last-session.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=02,22,23 npm test`: 674 unit (2 skipped), 156 e2e, 48 smoke. New checks: in 02, no panel on a first start, the card in the middle of the window, Open and From YouTube on one row; in 22, the panel left of the card and as tall as the window, the headings "Projects" and "Files", the tooltip (the whole name, then the folder), Clear leaving the panel only for the last session, the panel narrowing with the window (456 px at 1200, 342 at 900), a long name cut short, neither the screen nor the panel scrolling sideways; in 23, the last session first in the panel. Looked at the screenshots `tests/output/welcome-recent.png` (1200×800) and `welcome-recent-small.png` (900×640). **Not checked:** by hand in `npm start`; a light theme; Windows and a Mac. In the narrower card, the formats' third chip (Project) goes onto a second line.

## 2026-12-18: The loop has an ✕ that removes it

- **What:** the side panel's Loop section has an ✕ at the end of the loop's line, as each mark in the marks list has its ×. A click removes the loop, on or off, the same as Shift+L; it turns red under the pointer, and its tooltip names the key ("Remove the loop (Shift+L)", as the user's keyboard prints it). With no loop, neither the ✕ nor the chip shows, only the hint on how to make one.
- **Why:** GitHub #4, point 3: "Once I create a loop, I can't get rid of it. It would be good to have a little X to remove the loop the same way the marks have that." Shift+L already cleared it, but nothing on screen did. Its reporter was told it would come in a future release; first on the list of what users asked for (`local/PRIORITY-USER-REQUESTS.md`, the owner's call).
- **How:** a button `#loopClear` beside `#loopInfo`, shown and hidden with it by `renderLoopInfo`; a click calls `clearLoop`, as Shift+L does. It always shows while there's a loop (unlike a mark's ×, which shows under the pointer), since the point is that it can be found. The loop's chip now shares its line with it (`flex: 1 1 0` instead of `1 1 100%`). Not undoable, like Shift+L: undo covers marks and regions only.
- **Where:** `index.html` (the Loop section), `src/ui/dom.js` (`dom.loopClear`, `renderLoopInfo`), `src/features/playback.js` (`bindTransportButtons`), `style.css` (the Loop section, in "Sound dock"); `docs/glossary.md` (Loop); `tests/e2e/03-audio-and-loop.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=03 npm test`: 674 unit (2 skipped), 56 e2e (new in 03: no ✕ without a loop, the hint instead; the ✕ shows with a loop turned off, its tooltip naming Shift+L; a real click on it removes the chip, the loop on the waveform and the ✕, and gives its focus back), 48 smoke. Its look checked on the test's screenshot (`tests/output/loop-clear.png`). **Not checked:** by hand in `npm start`; big video; a narrow side panel.

---

## 2026-12-18: Fixes from a code review: a folder with %, text fields keep their keys, the video window let go

- **What:** three fixes (none released yet):
  - **EarBee works from a folder with a % in its name again** ("100% done", or a Windows user name with a %). Since the page guard (2026-12-07), the main process refused every message from the page there: the splash stayed, no settings, no files, nothing saved. A folder named like "a%20b" didn't even load the page, as in every version before.
  - **In a text field, the keys that move or delete in the text stay the field's,** with Ctrl or ⌘ too. A custom shortcut on Ctrl+← (Settings › Shortcuts) stepped back while a mark was being renamed, instead of moving a word back; one on Ctrl+Backspace could have deleted the mark. Everywhere else such a shortcut still works.
  - **A closed video window is let go.** Each time it closed, its page (with its canvas) stayed in memory for the rest of the session, and its key labels were still searched whenever the keys or the layout changed.
- **Why:** a second `/code-review`, after the fixes above; all three confirmed. The first comes from the page guard (`433321c`), not from GitHub #6. The owner's call: the editing keys are left to the text field, rather than refused as shortcuts.
- **How:**
  - The folder: `loadFile` puts a `%` of the path into the URL as it is, so the URL doesn't decode back to the file, and `fromPage` refused it (or, for "a%20b", Chromium looked for "a b"). The page, the splash and the tests' window now load by `fileUrl` (`pathToFileURL`, new in `electron/paths.js`), whose URL names the file exactly.
  - The text keys: `CONFIG.shortcuts.textKeys` (arrows, Home, End, Page Up/Down, Backspace, Delete, by `event.key`, so the number pad's too). `handleShortcutKey` leaves them to a text field; a release still goes to its press.
  - The video window: `watchKeys` drops a window's page on its `pagehide`; `refresh()` also drops one with no window (a closed window's document has none, so the old `defaultView?.closed` was never true). `watchedDocuments()`, for the tests.
- **Where:** `electron/paths.js` (`fileUrl`), `electron/main.js`, `electron/windows.js` (the splash), `electron/page-guard.js` (comment), `src/config.js` (`shortcuts.textKeys`), `src/ui/shortcuts.js`, `src/ui/key-layout.js`; `tests/e2e/harness.cjs`, `tests/unit/page-guard.test.mjs`, `tests/e2e/18-video-window.cjs`, `tests/e2e/26-custom-shortcuts.cjs`.
- **Verified by:** `npm run check`; the full `npm test`: 674 unit (2 skipped; new: the page's URL accepted in "100% done", "x%zz y", "a%20b" and "zażółć", and already as Chromium writes it), 937 e2e (new in 26: Ctrl+← as Step back steps back, but in a text field moves a word back; in 18: the open window's page is kept, a closed one's let go), 48 smoke. The smoke test was also run on a copy of the app in a folder named "100% done": it failed before the fix (the splash never closed, no theme, no recent files) and passed after (48). **Not verified:** Windows (a user name with a %, the per-user install), a Mac (⌘← in a text field), by hand in `npm start`.

---

## 2026-12-18: Fixes from a code review: keys written by hand, symbols on letter keys, "?" first, held keys let go, a Mac's Open

- **What:** eight fixes to today's shortcuts on other layouts and custom shortcuts (GitHub #6), and one to the Mac's menu bar (none released yet):
  - **The in-page File menu and the beats menu name their keys as the rest do:** your own keys, and as your keyboard prints them. They still said Ctrl+O, Ctrl+S, Ctrl+Shift+S, B and Shift+B.
  - **"Space" isn't written as a word any more:** the shortcuts list's "plays from here next time", the start point's tooltip on the ruler, and the help for sharp jumps in Settings › Advanced name the key Replay has.
  - **A symbol key whose place types a letter on your layout goes to the key that types that symbol.** On Dvorak, Pause / resume (,) and Stop (.) were on the keys that type W and V (and named so); now they're on the keys that type , and . there. When that key is another shortcut's (AZERTY's ; is where a US , is, which is Pause / resume), the shortcut has no key on this layout: the shortcuts list leaves it out (— when none is left), and Settings › Shortcuts shows "Not here" on its button, to choose another.
  - **A symbol at a letter's place is recorded as that symbol.** Pressing AZERTY's , (where a US M is) in Settings › Shortcuts gave the shortcut the letter M.
  - **"?" opens the shortcuts on any layout.** On Dvorak, Shift and the key in the US [ place types ?, but ran Previous phrase.
  - **A held key is let go when its release won't come:** when ⌘ goes up (a Mac reports no release for a key let go while ⌘ is down) and when the window loses focus. Holding Z in the video window and switching to another app left the track playing; the main window already let go of it.
  - **On a Mac, the menu bar waits while the page's own file picker is up.** File › Open, or any menu command, could run over it: a second picker, or the project opened behind the first. (From the Mac menu-bar fixes earlier today, not from #6.)
- **Why:** `/code-review` of the two #6 commits found all eight; each was confirmed by reading the code. The owner's calls: a moved symbol goes to the key that types it, or has none; "?" wins over a shortcut on the same key by place; held keys are let go when ⌘ goes up; the Mac fix now, though it can't be checked here.
- **How:**
  - Hand-written key names: `data-key-text` on the menus' spans in `index.html`; `{key:play.replay}` in the descriptions and the help; the timeline sets the start point's `data-key-title`, which `watchKeys` fills (the timeline is built before it starts).
  - Moved symbols: `placesFor(table, layout)` in `src/core/key-bindings.js` (pure) gives, for each place key whose place types a Latin letter on this layout, the code where the layout prints its US symbol, or `null` when a place key already sits there. `onKey`, `keyLabel` and `comboText` take it; `isMissing` says a key has none. `src/ui/key-layout.js` works it out again with the table and the layout (`currentPlaces`, `missingHere`); matching, the list and the editor pass it. Nothing stored changes.
  - Recording: `bindingFromPress` (core, unit-tested) replaces the editor's own. A press at a letter's place that types one character, not another alphabet's letter, is kept as a `char` binding; `makeBinding` gives such a binding no letter.
  - "?": `matchShortcut` tries the shortcuts with a matching `char` binding first.
  - Held keys: `bindShortcuts` lets each held key go (its `up`, with a made-up release) on a ⌘ release and on the window's `blur`.
  - The picker: `chooseFile` and `isChoosingFile` in `src/features/open-file.js`, used by the welcome button, File › Open… and Ctrl+O. Choosing ends on the input's `change` or `cancel`, or any press in the page (none reaches it while a picker is up, so a picker that never opened can't leave it stuck). `busy()` in `src/features/app-menu.js` checks it.
- **Where:** `src/core/key-bindings.js`, `src/core/shortcut-match.js`, `src/ui/key-layout.js`, `src/ui/shortcuts.js`, `src/ui/shortcut-editor.js`, `src/timeline.js`, `src/features/open-file.js`, `src/features/file-menu.js`, `src/features/app-menu.js`, `src/app.js` (`play.start-here`, `file.open`), `src/prefs/index.js` (sharp jumps), `index.html` (the menus); `tests/unit/key-bindings.test.mjs`, `tests/unit/shortcut-match.test.mjs`, `tests/e2e/01-static-ui.cjs`, `tests/e2e/26-custom-shortcuts.cjs`.
- **Verified by:** `npm run check`; the full `npm test`: 670 unit (2 skipped; new: where place keys go on Dvorak, AZERTY, US and Finnish maps, matched and named there, and missing; a press recorded as a letter, a symbol or a place; Dvorak ? and , and ;, with their releases; AZERTY M), 935 e2e (new in 01: the menus' keys, the ruler's tooltip, "Space plays from here next time", Dvorak's , and .; in 26: AZERTY's , recorded as ",", Z let go on blur and on a ⌘ release, a menu command waiting while the picker is up), 48 smoke. **Not verified:** a real AZERTY or Dvorak keyboard (the tests use made-up layout maps and key events), a Mac (⌘ released while Z is held; File › Open while the picker is up), the video window losing focus while Z is held, by hand in `npm start`. Not handled: on Dvorak, the list still names Previous phrase Shift+/ (the layout map gives no shifted characters, so it can't tell that it types ?).

---

## 2026-12-18: Custom shortcuts: your own keys, in Settings › Shortcuts

- **What:** the second half of GitHub #6. A new Settings tab, **Shortcuts**, lists every shortcut in its group, with its keys as buttons:
  - **Click a key, press the new one.** Esc stops waiting (Settings stays open); Tab moves on. A shortcut can have **two keys**: "+" adds the second, ✕ takes one away; one with none shows "No key".
  - **A letter stays a letter** on any layout; other keys are kept by their place, with Ctrl (Cmd on a Mac) and Shift as held. Alt is the system's, as before.
  - **A key another shortcut has:** the row asks "L is “Loop on / off”. Use it here instead?" Use it here moves it, and the other shortcut is left without it; Keep it there changes nothing. Each shortcut is separate: moving L doesn't move Shift+L.
  - **Refused, with a message:** the standard shortcuts' keys (Open, Save, Save as, Undo, Redo, Esc: listed as "standard", the same in every app, and what a Mac's menu bar shows), and keys the system keeps (Tab; Ctrl with A, C, V, X, N, W, Q, H, M, comma or `` ` ``).
  - **↺** puts one shortcut back; the tab's **Reset**, all of them.
  - The new keys work at once, in the video window too, and every label follows: the shortcuts list, the tooltips, the hints.
- **Why:** #6 asked for it too, and the owner chose how (2026-12-18): a Settings tab; all but the standard shortcuts; up to two keys; ask, then take; each shortcut separate; modifiers as before. And that it stays in its own modules, apart from the rest of the app.
- **How:**
  - **Kept** as a new settings section, `shortcuts`, with one field of a new type, `keys`: `{ [shortcut id]: bindings }`, only the shortcuts that differ from their usual keys. `cleanCustomKeys` (`src/core/key-bindings.js`) checks it, in the page and the main process alike. A shortcut whose entry is bad is dropped and gets its usual keys; the rest stay. Ids aren't checked there, so an unknown one is ignored when the keys are applied.
  - **Applied** only by `src/features/custom-shortcuts.js`: `withCustomKeys` gives each changed shortcut a copy with its `bindings`; `fixed` entries keep theirs. The result goes to `useShortcutKeys` (`src/ui/key-layout.js`), again on every change of the setting. Key presses (`bindShortcuts`), the shortcuts dialog (`renderShortcutLegend`), the labels and the Settings tab all read that one table (`shortcutTable()`), so nothing else knows about custom keys.
  - **The tab** (`src/ui/shortcut-editor.js`, the `keys` renderer in `src/ui/pref-fields.js`): while a button waits, a capture listener takes the next press, keeps it from the dialog (Esc would close it) and the button (Space would click it), and swallows its release.
    - `recordedBinding` stores a Latin letter as `Key<letter>`, otherwise `event.code`.
    - Refused, in order: `isReserved` (`CONFIG.shortcuts.reserved`), one of its own keys, a `fixed` shortcut's.
    - The shortcut that has a key: `findConflict`, the same key and modifiers. Or the one the press would run (`matchShortcut`), for ? by its character.
    - Clicking elsewhere stops waiting by redrawing only that button, so the click isn't lost.
  - **In a text field** only presses with Ctrl held run a shortcut: by the press now, not the table's `ctrl`, since a Ctrl shortcut could be given a plain letter, which would then fire while typing a mark's name.
  - A keyboard icon for the tab (`#i-keyboard` in `index.html`'s sprite).
- **Where:** `src/features/custom-shortcuts.js` (new), `src/ui/shortcut-editor.js` (new), `src/core/key-bindings.js` (`keysOf`, `MAX_KEYS`, `sameKey`, `cleanCustomKeys`, `withCustomKeys`, `findConflict`, `isReserved`), `src/core/shortcut-match.js` (`keysOf` from there), `src/ui/key-layout.js` (`shortcutTable`), `src/ui/shortcuts.js` (`bindShortcuts(isBlocked, target)`, `renderShortcutLegend()`, text fields by the press; the header: `fixed`), `src/prefs/fields.js` (the `keys` type), `src/prefs/index.js` (the `shortcuts` section), `src/ui/pref-fields.js`, `src/config.js` (`shortcuts.reserved`), `src/app.js` (`fixed` on the standard shortcuts; `bindCustomShortcuts`; the file map), `index.html` (`#i-keyboard`), `style.css` ("Settings › Shortcuts"); `docs/glossary.md`, `README.md`, `AGENTS.md` (topic 26).
- **Verified by:** `npm run check`; `npm run test:unit`, with new tests in `tests/unit/key-bindings.test.mjs` (the same key; applying, with the standard ones kept and unknown ids ignored; conflicts; reserved keys; cleaning stored keys) and `tests/unit/prefs.test.mjs` (the `keys` type); a new e2e topic, `tests/e2e/26-custom-shortcuts.cjs`, with real key presses: M → K (K marks, M doesn't, the tooltip and the list say K), L asked about then taken (Loop left without a key), Ctrl+S and Ctrl+C refused, Esc stops waiting with Settings still open, a second key, ↺ and Reset; `tests/e2e/13-settings.cjs` expects the new tab. The whole `npm test` passed (658 unit, 2 skipped; 931 e2e; 48 smoke), then, after the text-field change, `TB_TOPICS=03,08,14,26` (179, and the smoke test).
  - **Not checked:** by hand in `npm start`; a Mac (the ⌘ keys recorded as Ctrl); a screen reader on the tab.

## 2026-12-18: Shortcuts on other keyboard layouts: letters by the letter, every key named as your keyboard prints it

- **What:** the first half of GitHub #6 (custom shortcuts come next):
  - **Letter shortcuts go by the letter printed on the key,** on any layout: M marks, L loops, B finds the beats, Z plays while held, wherever the keyboard has them. Before, they went by the key's place: on a French keyboard M was the key printed `,`, and the key printed M played while held; on a German one, Z was the key printed Y. On a layout that types no Latin letters (Russian, Greek) they stay on the US places.
  - **Other keys keep their place,** since they were picked for it (`[` and `]` side by side, `,` and `.`, `=` and `-`). **They're now named as the keyboard prints them,** in the shortcuts list, the tooltips, and the hints (the loop's "`[` and `]`", the empty marks list's M and R, the welcome screen's Ctrl+O). On a Finnish keyboard the loop keys show as Å and ¨. The labels follow when the layout is switched while EarBee is open.
  - **? opens the shortcuts wherever the layout has it** (Shift+ß on a German keyboard), not only on the US `/` key.
  - **On a Mac every label uses ⌘ and ⇧,** as its menus do: ⇧⌘S, ⌘Z, ⇧L.
  - The shortcuts list names the keypad's keys ("Keypad +", "Keypad 0"), and lists them for the picture's zoom too.
- **Why:** a Finnish user reported that the shortcuts list shows US symbols that aren't on their keys (#6), and was told it would most likely be in the next release. The owner's calls (2026-12-18): all letters by the letter, Z included; symbols by place with the user's labels; a Mac's own symbols.
- **How:**
  - **A binding model** (`src/core/key-bindings.js`, new, pure): each code in a shortcut's `codes` becomes a binding `{ code, letter?, char?, ctrl, shift }`. KeyA … KeyZ get their `letter`, so the table never writes it (the `letter` field is gone). `onKey` matches a press:
    - a key that types a Latin letter is only ever that letter, never its place: the French M can't also be the `;` of "Play while held";
    - letters fall back to their place only when the key types a letter of another alphabet;
    - every other key goes by `code`, and a `char` binding (?) by `event.key`, Shift as needed.
  - `keyLabel` and `comboText` name a binding from Chromium's `navigator.keyboard.getLayoutMap()`: the letter, the character the layout prints at that code (in capitals), a name (Space, Esc, ←, Keypad Enter), or the US symbol when there's no map or the key comes back empty (a dead key). On a Mac, `⇧⌘` written together.
  - `fillKeyTemplate` fills a text naming keys: `"Stop ({key:play.stop})"` → "Stop (.)", with no empty brackets when a shortcut has no key (for custom shortcuts).
  - **The labels** (`src/ui/key-layout.js`, new): it holds the table by `id` and reads the layout map at start, when a window gets focus, and when a plain key types something the map didn't expect (at most once a second). When the map changes, it refills every `data-key-title` / `data-key-text` template in the main window and the video window, and tells the shortcuts list to redraw. Tooltips made in code use `keyTitle(element, template)`; messages use `fillKeys`. Tooltips name a shortcut's main key; the list names all of them.
  - **Releases** (`src/ui/shortcuts.js`): a release goes to the shortcut its press started, remembered per window by `code`, since a letter's place isn't the table's on every layout. The old rule (the first shortcut on that key with `up`) is the fallback.
  - Every `SHORTCUTS` entry has an `id` (`"loop.toggle"`, `"marks.point"`…). The hand-written `keys` labels are gone, and the ? shortcut has `char: "?"`. The descriptions naming keys use `{key:<id>}`.
- **Where:** `src/core/key-bindings.js` (new), `src/ui/key-layout.js` (new), `src/core/shortcut-match.js` (matching through bindings), `src/ui/shortcuts.js` (the header, releases, `keycaps` and `renderShortcutLegend`, `isMac` from key-layout), `src/app.js` (`SHORTCUTS`: `id`, `char`, no `keys`/`letter`; `start`: `useShortcutKeys`, `watchKeys`; the header and COMMON CHANGES), `index.html` (`data-key-title` / `data-key-text` on the transport buttons, the start and stop points, the help button, the marks buttons, the loop hint, the welcome screen), `src/ui/dom.js` (the beats chip), `src/ui/pref-fields.js` (help with keys), `src/prefs/index.js` (the beat click's help), `src/features/beats.js`, `playback.js`, `tuning.js`, `big-video.js`, `video-zoom.js` (`stepButton`), `video-window/index.js`; `README.md` (file map).
- **Verified by:**
  - `npm run check`; `npm run test:unit` (649, 2 skipped), with `tests/unit/key-bindings.test.mjs` (new: bindings, labels with and without a layout map, a Mac's symbols, templates) and `tests/unit/shortcut-match.test.mjs` (QWERTZ, AZERTY, Finnish, Cyrillic presses and releases, ? on German and French keyboards);
  - e2e `TB_TOPICS=01,03,04,05,14` and `01,08,13,16,18,20`, all passing, with the smoke test. Topic 01 has two new checks: the tooltips and hints name their keys, and with a Finnish layout map the loop hint and the shortcuts list show Å and ¨, then go back. It also now expects the Edit group, added with Undo (`9c2b5ad`); that check had failed since then.
  - **Not checked:** a real Finnish, German or French keyboard (the layout map was given to the page in topic 01; switching the system's layout here would have changed the owner's own keyboard); Windows, a Mac, Wayland; by hand in `npm start`.

## 2026-12-18: Fixes from a code review: Z held, Open's order, Undo by its letter, a Mac's ⌘ keys once

- **What:** four fixes to today's undo and redo and the Mac's menu bar (neither released yet):
  - **Letting go of Z stops "Play while held" again.** Since Ctrl+Z became Undo, holding Z played the track but letting go didn't stop it (; still worked).
  - **A Mac's File › Open shows its dialog first, then asks about unsaved changes,** as the page's own Open does. Before, it asked first: answering Don't save and then cancelling the dialog threw away the last session's kept changes while the song stayed open with them on screen.
  - **Undo and Redo go by the letter printed on the key,** as a text field's undo and a Mac's menu do. On a German, Swiss or Czech keyboard (Z and Y swapped), Ctrl+Z redid; on a French one, Ctrl+W undid. On a layout that types no Latin letters (Russian, Greek), they stay on the key in Z's and Y's place. Every other shortcut still goes by the key's place (GitHub #6 is about those).
  - **On a Mac, ⌘Z, ⇧⌘Z, ⌘O, ⌘S and ⇧⌘S run once.** The page's own key and the menu bar's could both have run them: undoing two steps, or showing two Open dialogs.
- **Why:** `/code-review` of the undo commit found all four. The first three were certain; the Mac one couldn't be checked without a Mac, and is fixed so it can't happen either way.
- **How:**
  - Matching a key to a shortcut moved out of `src/ui/shortcuts.js` into a pure `matchShortcut` in `src/core/shortcut-match.js`, with unit tests.
    - A release goes to the first shortcut on that key that does something on release (`up`). Before, it went to the first one on that key, which was now Undo.
    - A shortcut with a `letter` (Undo `"z"`, Redo `"z"` and `"y"`) matches `event.key` when that is a Latin letter, otherwise its `codes`.
    - A shortcut with `menuBar` (Open, Save, Save as, Undo, Redo with Shift) is left alone on a Mac with EarBee's menu bar (`/Macintosh/` in the user agent and the preload's `onMenuCommand`): the key goes on to the menu bar, which runs it. Ctrl+Y has no menu item and stays the page's.
  - File › Open is now two steps in the main process: `project:choose` shows the dialog and keeps the file chosen for that window, answering only its name; `project:open-chosen` opens it, once. The page asks about unsaved changes in between (`openChosen` in `src/features/project/index.js`). The page still never sends a path.
- **Where:** `src/core/shortcut-match.js` (new), `src/ui/shortcuts.js` (`menuBar`, the header and the `Shortcut` typedef: `letter`, `menuBar`), `src/app.js` (the File and Edit shortcuts, the file map), `electron/project-files.js` (`project:choose`, `project:open-chosen`, the header), `electron/preload.js` (`project.openChosen`), `src/features/project/index.js` (`openChosen`, `ProjectBridge`), `src/features/app-menu.js` (comment); `tests/unit/shortcut-match.test.mjs` (new), `tests/unit/app-menu.test.mjs`, `tests/e2e/14-marks.cjs`, `tests/e2e/22-recent.cjs`.
- **Verified by:** `npm run check`; 629 unit (new: a release to Play while held with Undo first; Undo and Redo on QWERTY, QWERTZ, AZERTY and Cyrillic; the keys a Mac's menu bar takes and those it leaves; choosing and then opening, once, only in its own window, a file gone in between); `TB_TOPICS=14 npm test`: 59 e2e (new: Z and ; held play, letting go stops); `TB_TOPICS=16,22 npm test`: 121 e2e (new in 22: the dialog first, then unsaved changes; Cancel keeps them; the dialog cancelled asks nothing and the • stays); `TB_TOPICS=03,04,05 npm test`: 111 e2e; 48 smoke each time. **Not verified:** a Mac (⌘Z undoes one step; ⌘O shows one dialog), a German or French keyboard by hand.

---

## 2026-12-18: Undo and redo for marks and regions

- **What:** Ctrl+Z takes back the last change to the marks: a point or region added, deleted, moved, renamed or recoloured, or a video's chapters imported. Ctrl+Shift+Z or Ctrl+Y does it again. Each one says what it did in a notification ("Undone: deleted “Verse”", "Redone: added 5 regions"), or "Nothing to undo". In a text field (a mark's name), Ctrl+Z is the text's own undo, as before. On a Mac, Edit › Undo and Redo do the same (⌘Z, ⇧⌘Z). A new song or project starts with nothing to undo. Up to 200 steps are kept.
- **Why:** a user's request (GitHub #7): "if I create or modify a region and press Undo, it doesn't work". A deleted mark couldn't be brought back. The owner's calls: marks and regions only for now, with a notification each time, and built so more can become undoable without changing the core.
- **How:**
  - `src/core/undo.js` (pure): one history of **areas**. An area gives its saved form (`capture`), a way to put one back (`restore`) and, optionally, `describe(before, after)`. The history keeps each step as the forms before and after, so an area needs no code for undoing each kind of edit.
  - An area calls `changed()` after an edit. Changes in the same moment (one task) become one step, recorded in a microtask: importing chapters adds many regions at once. It calls `reset()` when it starts over (a new track's marks, a project's loaded): where it starts, not a change.
  - Undo and redo put the forms back (in reverse for undo), and what that changes isn't recorded. An edit that changes nothing records nothing. A new change empties redo. `CONFIG.undo.limit` caps the steps.
  - `src/features/undo.js` holds the page's one history: `addUndoable` (how a feature joins), `undo` / `redo` (with the notifications) and `clearUndo` (`loadMedia`, with the other resets).
  - The marks are the first area (`bindUndo` in `src/features/marks.js`), using the form projects save. The store's `"change"` now says why (`"edit"`, `"reset"`, `"restore"`). Its new `restore(saved)` puts a form back without starting the numbering again, so a new mark never takes an id a mark had. `describeMarksChange` names one mark ("renamed “Mark 1” to “Intro”") or counts several ("added 5 regions").
  - The keys: a new "Edit" group in SHORTCUTS. A new shortcut property, `inTextFields: false`, leaves the key to a text field.
  - A Mac's Edit menu is EarBee's own now: Undo and Redo send `undo` / `redo` to the page, then the system's Cut, Copy, Paste and the rest. With a text field focused, the page runs the field's own undo (`document.execCommand`), whatever else is open: there the page leaves ⌘Z alone, so it reaches the menu.
  - To make something else undoable (the loop, say): `addUndoable` in its feature, then `changed()` and `reset()` ("COMMON CHANGES" in `src/app.js`).
- **Where:** `src/core/undo.js` (new), `src/features/undo.js` (new), `src/marks/index.js` (`commit`'s reason, `restore`, `describeMarksChange`), `src/features/marks.js` (`bindUndo`), `src/features/open-file.js` (`clearUndo` in `loadMedia`), `src/ui/shortcuts.js` (`inTextFields`), `src/app.js` (the "Edit" shortcuts, the file map, COMMON CHANGES), `src/config.js` (`undo.limit`), `electron/app-menu.js` (the Edit menu, `COMMANDS`), `src/features/app-menu.js` (`undo`, `redo`, a text field's own), `docs/glossary.md`; `tests/unit/undo.test.mjs` (new), `tests/unit/marks.test.mjs`, `tests/unit/app-menu.test.mjs`, `tests/e2e/14-marks.cjs` ("Undo and redo"), `tests/e2e/22-recent.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=14 npm test` and `TB_TOPICS=16,22 npm test`: 615 unit (new: the core with stand-in areas, the store's reasons and `restore`, the descriptions, the Edit menu), 57 e2e in 14 (new: Ctrl+Z after M, Ctrl+Shift+Z, Ctrl+Y; a deleted mark back with its name and colour; a dragged one back in place; a rename undone; Ctrl+Z in a name field undoes the typing, not the marks; undone back to the saved project, the • goes; a new file: "Nothing to undo"), 120 e2e in 16 and 22 (new: Edit › Undo and Redo from the menu bar; in a name field, the typing), 48 smoke each time. **Not verified:** by hand in a real window (undo and redo while a song plays; Ctrl+Z while typing a name); a Mac's Edit menu.

---

## 2026-12-18: Fixes from a code review: the knobs' pointer lock, and a Mac's menu bar

- **What:**
  - **Dragging a knob goes on past the screen's edge again.** Since the security fixes (2026-12-07, not released), a knob drag stopped at the edge of the screen, and each drag logged a refused permission.
  - **A Mac's menu bar, three fixes:**
    - With one of the page's own menus open (File, the beats, a right-click menu), a command from the menu bar, or ⌘S and ⌘O, closes it first, then runs. Before, the page's menu stayed open over what the command opened.
    - Only one command at a time. A second File › Open, Open Recent or Save while a dialog is up (Open, Save, unsaved changes) is ignored. Before, a second Open could load a file while the first dialog was still up.
    - With a video window in front, a command goes to the window that video belongs to. Before, with two EarBee windows, it went to the newest one.
- **Why:** `/code-review` on `dev` found all four. The page's own keys do nothing while one of its menus is open, so on a Mac ⌘S went on to the menu bar. Closing the page's menu rather than ignoring the command is the owner's call: a click in the menu bar should always do something.
- **How:**
  - `limitPermissions` grants `pointerLock` too: Electron asks the permission handler for `requestPointerLock()` (`src/ui/knob.js`).
  - The page's side closes every `.menu:popover-open` (each checked again: a side menu closes with its menu), and runs one command at a time (`running`, until its promise settles).
  - The main process counts the native dialogs up for each page (`withDialog`, wrapping `withOwner` and File › Open's dialog), and `createMenuCommands` drops a command for a page with one up (`dialogUp`). The page's own check covers the moments between two dialogs, such as Save As's own dialog closing before the system's Save dialog opens.
  - A video window has no parent window (the page opens it with `window.open`), so `getParentWindow()` gave nothing. `videoWindowOwner(win)` finds its page in the video windows' map (`ownerOf`).
  - Not covered: the page's own Open (Chromium's file chooser, from the page's File menu or Ctrl+O) with a command from the menu bar at the same moment.
- **Where:** `electron/page-guard.js` (`ALLOWED_PERMISSIONS`, comment), `electron/main.js` (the "Security" comment, `withDialog`, `dialogsUp`, `projectDialogs.choose`, `handleAppMenu`'s `ownerOf` and `dialogUp`), `electron/app-menu.js` (`createMenuCommands`: `ownerOf`, `dialogUp`; `handleAppMenu`), `electron/windows.js` (`videoWindowOwner`), `src/features/app-menu.js` (`closeMenus`, `running`); `tests/unit/page-guard.test.mjs`, `tests/unit/app-menu.test.mjs`, `tests/e2e/harness.cjs` (the stand-in dialogs counted, `dialogUp`), `tests/e2e/22-recent.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=13,18,22 npm test`: 596 unit (new: the pointer lock granted; a video window's command to its own window, not the newest; a command dropped while a dialog is up, and sent once it's down; `handleAppMenu` passing both on), 182 e2e (new in 22: a second Open and an Open Recent dropped while Open's dialog is up, then the file chosen opens; the File menu and its Open recent closed by Save As from the menu bar; the right-click menu closed by Settings), 48 smoke. **Not verified:** the pointer lock in a real window (the tests' offscreen window never gets one): drag the speed knob far up in `npm start`; the cursor hides, the value keeps changing past the screen's edge, and Settings › Notifications shows no refused permission. Anything on a Mac.

---

## 2026-12-18: A Mac's menu bar has File › Open, Open Recent, Save and the rest

- **What:** on a Mac, the menu bar at the top of the screen has EarBee's own menus:
  - **EarBee:** About, Settings… (⌘,), Hide, Quit.
  - **File:** New Window (⌘N), Open… (⌘O), Open Recent (the projects, then the files, and Clear Menu), Save (⌘S), Save As… (⇧⌘S), From YouTube…, Close Window.
  - **Edit**, **Window:** the usual ones.
  - **View:** Enter Full Screen (from the source also Reload and the developer tools).
  - **Help:** Keyboard Shortcuts, Report a Bug….

  They work with no window open too: a window opens and does what was chosen. Windows and Linux are unchanged: they have no menu bar, as before.

- **Why:** a user's request (GitHub #8): on a Mac the File menu had only Close Window, Electron's default. "I need to close EarBee and re-open to get the main menu again every time": on a Mac, closing the window leaves EarBee running, and nothing in the menu could open a file.
- **How:**
  - `electron/app-menu.js` builds the menu (`menuTemplate`; plain objects, so it's tested without a Mac) and sets it on a Mac only, again whenever the recent files change.
  - Each item sends the window a command by name (`COMMANDS`, as `menu:command`): only a recent entry's id, never a path. `createMenuCommands` picks the window in front (a video window's own app window), or the newest one. With none open, it opens one (`createWindow` now returns it) and holds the command until that page says it's listening (`menu:listening`, sent by `onMenuCommand` in the preload). The page listens only once it's built (after `earbee.ready()`, in `src/app.js`), and the Open dialog goes over the window only once that shows (it may still be behind the splash). A page reloading gets nothing until it listens again.
  - The page runs each command as its own buttons and keys do, unsaved changes asked about first (`src/features/app-menu.js`), but not over a dialog or while a file loads.
  - File › Open can't use the page's file input: a click sent from the menu isn't the user's, and Chromium won't open the chooser for it. So the page asks first about unsaved changes, then the main process shows the native Open dialog (`project:choose`, `dialogs.choose`; every file shows, and the page says if one can't be played) and answers as for a recent file (`openChosen`).
  - ⌘O, ⌘S and ⇧⌘S are the page's own keys, which it handles (and stops) first, so the menu only shows them; they reach the menu only with no window open.
  - Undo in the Edit menu still only works in text fields (a mark's name). Undoing marks and regions is GitHub #7.
- **Where:** `electron/app-menu.js` (new), `electron/main.js` (the "Menu" comment, `handleAppMenu`, `projectDialogs.choose`, `createWindow` returns the window), `electron/project-files.js` (`project:choose`), `electron/preload.js` (`onMenuCommand`, `project.choose`), `src/features/app-menu.js` (new), `src/features/project/index.js` (`openChosen`), `src/features/settings.js` (`openSettings` exported), `src/features/report-bug.js` (`reportBug`), `src/features/download.js` (`openDownloadDialog` exported), `src/app.js` (the file map, `bindAppMenu`); `tests/unit/app-menu.test.mjs` (new), `tests/e2e/harness.cjs` (`menu`, `projectDialogs.choose`), `tests/e2e/22-recent.cjs` ("A Mac's menu bar").
- **Verified by:** `npm run check`; `TB_TOPICS=22 npm test`: 594 unit (the new ones: the menu's items and keys, Open Recent and Clear Menu, Reload only from the source, which window gets a command, a window opened when there's none, a reloading page, only the page's own commands, the menu set only on a Mac, Open's dialog for a song, a project, canceled, a file gone, a path from the page ignored), 70 e2e (each command, sent as main.js sends it: Open through the dialog, canceled, unsaved changes first, Open Recent, Save As, nothing while a dialog is open, Settings, Keyboard Shortcuts, From YouTube, Report a Bug), 48 smoke (the real `main.js`, on Linux). **Not verified:** on a Mac at all (no Mac here): the menu as it shows, its keys, a window opening from the menu with none open, and whether ⌘O runs only once (the page's key, not the menu's too).

---

## 2026-12-07: The packaged app runs only its own app.asar, checked where the system can

- **What:** the packaged EarBee loads its code only from its `app.asar`, not from an `app` folder put next to it. On Windows and macOS it also checks that `app.asar` is the one it was built with, and refuses to start if not.
- **Why:** the same security review (2026-12-07) suggested both fuses as hardening. Kept in a commit of their own so they can be dropped alone: a Mac that won't start can't update itself back (a Mac is only told of new versions).
- **How:** two more fuses in `build.electronFuses`: `onlyLoadAppFromAsar` and `enableEmbeddedAsarIntegrityValidation`. electron-builder writes the asar's hash into the app (Info.plist on a Mac, a resource on Windows) before signing. Linux has no integrity check in Electron; the fuse does nothing there. The unpacked files (`asarUnpack`: the models, ONNX Runtime) aren't covered by the hash.
- **Where:** `package.json`.
- **Verified by:** `npm run build:dir`; `npx @electron/fuses read` shows all four fuses; the packaged build still runs as Node (yt-dlp's runtime) and ignores `NODE_OPTIONS`; `--inspect` opens no inspector in the app (the unfused Electron does). The full `npm test` against the packaged build: 575 unit, 891 of 892 e2e (topic 06's "minimap wheel pauses following" failed once, then passed twice with `TB_TOPICS=03,06`, each with the smoke test of the fused binary, 48 of 48). **Not verified:** Windows and macOS, the systems where the integrity check runs (a Windows test build for the VM; the Mac at the next release's mac-intel-check).

---

## 2026-12-07: The main process hears only EarBee's page, which gets no permission but the clipboard

- **What:** three more walls, invisible to the user. (1) Every message to the main process is checked first: only the top frame of a window showing EarBee's `index.html` is answered. (2) The page is refused every browser permission (the camera, the microphone, notifications, …) but writing to the clipboard, which the notification log's Copy uses. (3) The packaged app ignores `NODE_OPTIONS` and Node's `--inspect` arguments.
- **Why:** the same security review (2026-12-07) suggested them as hardening. EarBee loads nothing but its own page, so none of these was open to anyone; they keep it so if that ever changes.
- **How:**
  - `trustedIpc(ipcMain, pageFile)` is a stand-in for ipcMain with the three methods the handlers use (`handle`, `on`, `removeListener`). Each message must come from a frame with no parent whose URL is the page's file (`fromPage`; paths compared with `pathKey`). If not: an invoke rejects ("Not EarBee's page."), a send is dropped, a sendSync gets `null`, and a warning goes to the log. main.js makes it once, as `ipcMain`, so every `handle…(ipcMain, …)` gets it unchanged.
  - `limitPermissions(session)` sets the permission request and check handlers; a refused request is logged, so a permission the app starts needing shows up in Settings › Notifications.
  - The e2e harness uses both, as main.js does, so every topic runs with them.
  - The video window: Electron runs the preload in it too (an `about:blank` window the page opens and fills), where it said the page had started and asked for the settings. Both were refused now, with a warning in the user's log each time the window opened. The preload now sends nothing at start there (`isPage`). It never needed either: the page copies its theme into the window itself.
  - Electron fuses, set by electron-builder (`build.electronFuses`): `enableNodeOptionsEnvironmentVariable` and `enableNodeCliInspectArguments` off. `runAsNode` stays on, written out: yt-dlp runs EarBee's own binary as Node for YouTube (downloader.js says so). The tests use `--remote-debugging-port`, which these fuses don't touch.
- **Where:** `electron/page-guard.js` (new: `fromPage`, `trustedIpc`, `limitPermissions`), `electron/main.js` (the "Security" comment, `ipcMain`, `limitPermissions` at start), `electron/downloader.js` (comment), `electron/preload.js` (`isPage`), `package.json` (`build.electronFuses`), `tests/e2e/harness.cjs`; `tests/unit/page-guard.test.mjs` (new).
- **Verified by:** `npm run check`; the full `npm test` (575 unit, 892 e2e, 48 smoke; its log showed the video window's two refused messages, hence `isPage`), then `TB_TOPICS=08,18` (89 e2e, 48 smoke) with no message refused; the unit tests of `page-guard.js` (the page's frame only, not a frame inside it, another file or `about:blank`; `removeListener`; the permissions).

---

## 2026-12-07: Electron 44.12.1, and newer build tools

- **What:** EarBee runs on Electron 44.12.1 (was 44.4.5), with the security fixes of the 44 line since. The tools that build the app are updated as far as they go without a major version.
- **Why:** the same security review (2026-12-07): two of Electron's advisories apply to 44.4.5, one of them to the connections EarBee makes itself (the update check, yt-dlp's download, the stem model). `npm audit` also flagged build tools (`cross-spawn`, `undici`, `tar` and others).
- **How:** `npm install --save-dev electron@^44.12.1`, then `npm audit fix` (without `--force`): electron-builder 26.18.1 and the packages under it, ESLint's. Still flagged, all build tools only: electron-builder's whole 25–26 range (the "fix" offered is a downgrade to 24), and `tar` 7.5.24 under it, with no newer fix yet. Nothing EarBee ships is flagged (`npm audit --omit=dev`).
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** `npm run check`; `npm run test:unit` (569); `TB_TOPICS=01,03 npm test` (66 e2e, 48 smoke); the full `npm test` with the next changes.

---

## 2026-12-07: The release build's jobs can only read, but the one that makes the draft

- **What:** in the GitHub workflows, only the job that makes a release's draft can write to the repository. The jobs that build and test can only read, and don't keep the token after checking out. The action that uploads the release's files is pinned to one commit.
- **Why:** the same security review (2026-12-07): every job of the release workflow had a token that could write, available to every package `npm ci` installs and runs while the app is built. And the upload action was named by a tag (`@v2`) that its owner can move to other code.
- **How:** `permissions: contents: read` at the top of both workflows, `contents: write` on the release job alone (it runs nothing from npm), and `persist-credentials: false` on each `actions/checkout`. `softprops/action-gh-release` is named by the commit `3bb1273…` of its `v2.6.2`, which is what `v2` pointed at. GitHub's own `actions/*` stay on their tags. The release workflow's top comment explains it, with how to update the pin.
- **Where:** `.github/workflows/release.yml`, `.github/workflows/ci.yml`.
- **Verified by:** `prettier --check` and a YAML parse (the permissions as intended). The CI workflow runs on the push; the release workflow is only tried at the next release (a tag), so it isn't verified yet.

---

## 2026-12-07: A download is always saved in the download folder

- **What:** a download's file name can no longer put it anywhere but the download folder. YouTube downloads are named as before.
- **Why:** the same security review (2026-12-07): the file name ends with yt-dlp's id for the video, `Title [id].m4a`, and only the title was cleaned. For a site other than YouTube, yt-dlp can take the id from the link itself, so a link made for it could name another folder.
- **How:** `fileNameFor` keeps only letters, digits, `-` and `_` of the id (anything else becomes `_`), at most 64 characters. A YouTube id is unchanged. Then, before writing, the target's folder must be the download folder itself, or the download fails with "The download's name isn't one EarBee can save."
- **Where:** `electron/downloader.js` (`fileNameFor`, where `join()` makes the target); `tests/unit/downloader.test.mjs` ("the id can't name a folder").
- **Verified by:** `npm run check`; `npm run test:unit` (569); `TB_TOPICS=03,09 npm test` (115 e2e, 48 smoke).

---

## 2026-12-07: Saving a project only writes over that project

- **What:** Ctrl+S, autosave and Save on closing write only over a project the window opened or saved. Any other file is refused, and left as it was. Save as (the dialog) is unchanged. Nothing changes for the user.
- **Why:** a security review sent by a user (2026-12-07) found that the main process would save a project to any path the page named. The page is meant never to name a path it wasn't given, so a page that had gone wrong could have written over any of the user's files.
- **How:** `createProjectFiles` keeps, for each window (its webContents, in a WeakMap), the projects it opened (`open()`, which every way of opening goes through: File › Open, a drop, the recent list, the last session) or saved (`save()`, Save as included). `save()` with a path refuses it unless it's one of those and ends in `.ebee`, with "EarBee can only save over the project that's open. Use Save as." Paths are compared with `pathKey` (paths.js), as the system does.
- **Where:** `electron/project-files.js` (`ownProjects`, `save`, `open`), `electron/preload.js` (comment); `tests/unit/project.test.mjs` (a `saveAs` helper: new projects are made through the dialog; "saved without asking only over a project this window opened or saved"), `tests/e2e/15-security.cjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (568); `TB_TOPICS=15,16,23,24 npm test` (116 e2e, 48 smoke).

---

## 2026-12-05: Version 0.4.1

- **What:** EarBee 0.4.1, a fix release for Windows: Find the beats and Separate stems no longer close EarBee; the beat model and stem separation work without the Visual C++ Redistributable; a download no longer fails at the very end. The entries below, "Find the beats and Separate stems work on Windows" and "Downloads on Windows no longer fail at the very end", have the details. Mac and Linux are built again too, with nothing new for them but the download's tidier clean-up.
- **Why:** every Windows user on 0.4.0 had the crash (a user's report); these can't wait for 0.5.0, whose scope doesn't change. All three systems are built because they share the latest release: the website's buttons and the AppImage's updater take their files from it (the owner's call, 2026-12-05).
- **How:** `npm version 0.4.1 --no-git-tag-version`; `testing` and `main` moved up; the tag `v0.4.1` builds the draft release.
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** the full `npm test` on `dev`, with the sound on the computer's own output (`PULSE_SINK=alsa_output.pci-0000_05_00.6.analog-stereo`): with the owner's Bluetooth speaker as the default output, two playback-timing checks fail every run (topic 03's "…and playback wraps at the pointer before the mouse is released", topic 20's "while playing, ← ← ← go back a beat each"), and pass with the computer's own. The draft's files are checked before publishing.

---

## 2026-12-05: Downloads on Windows no longer fail at the very end

- **What:** on Windows, a download from YouTube that had finished could still end with "The download failed: ENOTEMPTY, Directory not empty: …\Temp\earbee-download-…". It now finishes; a temporary folder that can't be removed at once is removed a moment later, or at a later start.
- **Why:** the owner saw it on their Windows VM, twice in a row and before (0.3.x, they believe), and took it for the VM being slow.
- **How:** `download()` removed its work folder in its `finally` with `fs.rmSync`, so an error there replaced the download's own result. On Windows a file can't be removed while it's still open: the removal waits for it to close, and until then the folder isn't empty. Mediabunny closes the parts `join()` read without waiting for it (`FilePathSource`'s `_dispose`: `void this._fileHandle.close()`), so they were often still open. Linux removes open files, so it never showed there. Now `removeWorkFolder` removes the folder in the background with `fs.promises.rm`'s retries (`maxRetries: 5`, `retryDelay: 200`, for ENOTEMPTY, EBUSY and EPERM) and only warns if it still fails; `removeStaleWorkFolders` removes what's left after a day. A retry after YouTube's HTTP 403 now gets a fresh folder instead of emptying the old one.
- **Where:** `electron/downloader.js` (`removeWorkFolder`, `download`).
- **Verified by:** `npm run check`; `npm run test:unit` (567 pass); `TB_TOPICS=03,09 npm test`: 114 pass, 1 fail, topic 03's "…and playback wraps at the pointer before the mouse is released", which fails the same without this change; topic 09's "temporary download folders are removed" passes; the smoke test (48 pass). On Windows: a test build (`1d90b75`) on the owner's VM: downloads work.

---

## 2026-12-05: Find the beats and Separate stems work on Windows

- **What:** on Windows, Find the beats and Separate stems work. In 0.4.0 the window disappeared as either started, with no message and nothing in Settings › Notifications; projects whose beats were already found still opened, since they don't run the beat model. Under that was an older problem: on a Windows without the "Visual C++ Redistributable", ONNX Runtime couldn't load at all ("The specified module could not be found."), so the beats came from the simple beat finder and the stems failed, probably since Windows builds first had the beat model.
- **Why:** a user reported it after updating to 0.4.0 (Find the beats crashed the app); the owner found the same on their Windows VM, for the stems too, but not on Linux. With the crash fixed, the VM's log showed ONNX Runtime failing to load.
- **How:**
  - The crash: 0.4.0 started forking the beat model's and the stems' utility processes with their stderr piped (`stdio: ["ignore", "inherit", "pipe"]`), so their warnings reach the log (`forwardStderr`). That's the one change both share since 0.3.2, where they were forked without `stdio`, and the window going without a dialog means the main process itself died, not the page (which shows "EarBee stopped unexpectedly"). On Windows they're now forked as in 0.3.2 (`"inherit"`, Electron's default), and their stderr isn't in the log there; Linux and Mac keep the pipe. Why the pipe kills the main process on Windows wasn't found (no Electron issue for it turned up); it may have been ONNX Runtime failing to load, below, though that alone didn't crash 0.3.2.
  - ONNX Runtime: `onnxruntime_binding.node` and `onnxruntime.dll` import the Microsoft Visual C++ runtime (`msvcp140.dll`, `msvcp140_1.dll`, `msvcp140_atomic_wait.dll`, `vcruntime140.dll`, `vcruntime140_1.dll`; `objdump -p` lists them). Windows doesn't come with it and Electron doesn't need it. A new electron-builder `afterPack` hook copies those five from the build machine's Visual Studio (its newest `VC\Redist\MSVC\<version>\x64\Microsoft.VC*.CRT`, the files Microsoft provides for shipping) next to the binding, where Windows looks first. Both the release workflow and the Windows test builds (`wiktor-rocks/scratch-k7q2`) run `npm run build:win` on `windows-latest`, so neither workflow changed. Without a Visual Studio runtime folder the Windows build fails instead of making an installer without it. Other systems' builds are untouched.
- **Where:** `electron/main-log.js` (`UTILITY_STDIO`), used by `electron/beat-model.js` (`start`) and `electron/stems/index.js` (`stems:start`); `scripts/after-pack.cjs` (new), `package.json` (`build.afterPack`); `THIRD_PARTY_NOTICES.md` (the Visual C++ runtime).
- **Verified by:** `npm run check`; `npm run test:unit` (567 pass); `TB_TOPICS=20 npm test`: 64 pass, 1 fail, "while playing, ← ← ← go back a beat each" ([5.76, 5.26, 4.76]), which fails the same without these changes; the smoke test (48 pass). The hook, run by hand: it does nothing for Linux, and fails with its message without the files or a Visual Studio. The 0.3.2 and 0.4.0 Windows installers hold the same ONNX Runtime files and no Visual C++ runtime. On Windows: the first fix in a test build (`b63bf7e`) on the owner's VM: no crash, and the log said ONNX Runtime couldn't load; the second in another test build (`b934541`): the stems worked on the same VM, still without the Redistributable; then with the download fix (`1d90b75`), the owner confirmed it all works: Find the beats and Separate stems.

---

## 2026-12-04: Blog pictures recorded from the app

- **What:** `scripts/record-blog-media.cjs`, a script that records a blog post's pictures and clips from the real app, in the EarBee and EarBee Light themes, into the website's `img/blog/`. Its first post is "How to loop a part of a song (to learn it by ear)": one bar looping on the beats, the loop moved on and then taking in both bars (a clip), and a section named "Riff" looping at half speed.
- **Why:** the owner asked for the post's pictures to be made the way the landing page's are: recorded from the app, so they show what it really does, and can be made again when the app changes.
- **How:** like `scripts/record-site-media.cjs` (the e2e harness, offscreen, real keys, clicks and drags, frames piped to ffmpeg), with two differences for a post's narrow column: the page is drawn at 150 %, so its text stays readable when shrunk to the column, and the waveform pictures show only the timeline, made taller by dragging its handle. The region's colour is clicked to Violet, so the dark and light pictures match. It warns when a click on the waveform lands away from where it was meant. `record-site-media.cjs` is unchanged.
- **Where:** `scripts/record-blog-media.cjs` (new). Run: `env -u ELECTRON_RUN_AS_NODE npx electron scripts/record-blog-media.cjs --post=loop-a-part-of-a-song --media="<the demo file>"`.
- **Verified by:** `npm run check`; run four times, each picture and clip looked at as PNGs and in the built post, in both modes (the loop's edges on the beat lines, nothing covering the scene). The pictures are published with the post (EarBee/earbee.org, `7a8a442`).

---

## 2026-12-04: Version 0.4.0

- **What:** EarBee 0.4.0: everything on `testing` since 0.3.2. Picking up where you left off (the last session, kept as you go) and saving projects automatically; notifications in one place, with a log to copy and Report a bug; From YouTube's search history, quality picker and fixed size; right-click menus for loops and regions; Tune the song to your A; Keep every download; the play head kept in the middle; and the fixes from two code reviews. The full list is in the entries below, from "Pick up where you left off: the last session, kept as you go" (2026-11-20) on.
- **Why:** the features planned for 0.4.0 are done and on `testing`; the owner said no more features for 0.4.0 (2026-11-30), and the open ideas (an octave shift, the waveform's seams, more speed buttons, the side panel at the top or bottom, applying for Windows code signing) wait for a later release (the owner's call, 2026-12-04).
- **How:** `npm version 0.4.0 --no-git-tag-version`; `testing` and `main` moved up; the tag `v0.4.0` builds the draft release.
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** the full `npm test` on these files, before the commit: 567 unit (2 skipped: the Windows and macOS letter-case tests), 891 end-to-end, 48 smoke, all pass. The draft release's files, its mac-intel-check and its AppImage are checked after the tag, before publishing.

---

## 2026-12-04: A region's name isn't covered by a mark inside it; the log's times on the 24-hour clock

Two small things found while using the app (the owner asked for a look for obvious bugs).

1. **A region's name in the marks lane could be covered by a point's label inside it.** A region from 2 s to 5 s with a point at 2.6 s showed only "Region": the point's label was drawn over the rest.
   - **Now:** a region's label ends a little before the first mark that starts inside it, with an ellipsis ("Regi…"), as a point's already ends before the next mark. The full name is still its tooltip and in the Marks list.
   - **How:** `labelRoom` sets the label's `max-width` from where that mark falls in the bar, less the bar's padding and border (`REGION_INSET`, 7 px, as `.lane-region` has) and a 4 px gap (`LABEL_GAP`).
   - **Where:** `renderMarks` and `labelRoom` in `src/timeline.js`; a note at `.lane-region` in `style.css`.
2. **The notification log's times followed the system's clock** ("09:50 AM" on a 12-hour system), while the welcome screen always says "today 09:48". Now the log uses the 24-hour clock too (`hourCycle: "h23"`), as its own comment already said.
   - **Where:** `when` in `src/features/notification-log.js`.

- **Why:** the owner asked for both to be fixed.
- **Verified by:** `npm run check`; `npm run test:unit` (567 pass); `TB_TOPICS=03,13,14 npm test` (179 e2e, smoke 48). In the app on the e2e harness: with a region 2–5 s and a point at 2.6 s, the region's label ends at x = 191, 4 px before the point's line (195), with an ellipsis; a region with nothing inside shows its whole name; the log shows "09:55".

## 2026-12-04: Fixes from a second code review: two windows' log and searches, Don't save while loading, the download's quality, stderr lines, limits in CONFIG

A second code review of `dev` found three bugs and four small things; all seven are fixed.

1. **Two windows overwrote each other's notification log and recent searches.** Each page read the stored log once and wrote its whole copy back, so whichever window stored last took out the other's entries. A packaged EarBee started again opens a second window, so this is common.
   - **Now:** the stored log is the one copy every window shares. Each page keeps only its own entries not stored yet (`pending`); storing reads the log again and adds them (`mergeEntries`, in time order, repeats counted). Another window storing (the `storage` event) makes the page read it again, so an open Settings › Notifications updates. Clear empties it for every window. Copy and Report a bug read it fresh (`notificationLog({ fresh: true })`).
   - The recent searches are read from storage each time (at most 20), redrawn when another window changes them, and removed by the search itself (`removeSearch(history, search)`), not by their place in the list.
   - **Where:** `src/ui/toast.js`, `mergeEntries` in `src/core/notification-log.js`, `src/features/notification-log.js` (Copy), the search history in `src/features/download.js`, `removeSearch` in `src/core/search-history.js`.
2. **The main process's problems reached only one window.** With the shared log (1), the page that gets an entry stores it once, and the other windows see it from there; sending it to every window would log it once per window. Only the comment changed.
   - **Where:** the top of `electron/main-log.js`.
3. **After Don't save, the changes thrown away could be kept again** while the next file was still downloading or loading: the old project was still what was open, so a click or the 30-second write while playing kept it, unsaved. After a crash then, opening the project brought them back.
   - **Now:** `changesThrownAway` records what was thrown away (the media and its dirtying state). Nothing is kept while that is still exactly what is open; once it changes (the next file never came, and it's being worked on), or another session starts, it's kept as usual.
   - **Where:** `src/features/project/last-session.js` (`thrownAway`, `write`, the `pagehide` write, `sessionStarted`).
4. **"Downloaded … at 480p, the best this video has" could be untrue:** the format choice prefers H.264, and above 1080p it skips heights in between. It now says only what it got: "Downloaded “…” at 480p (you chose up to 1080p)".
   - **Where:** `src/features/download.js`; the check in `tests/e2e/09-downloads.cjs`.
5. **A final session write that failed left its temporary file** in the last-session folder (a file held by a virus scanner, on Windows). Now it's removed, as the background writes' are.
   - **Where:** `writeFile` in `electron/session-store.js`.
6. **A utility process's stderr line could be cut in two** in the log, if it came in pieces more than half a second apart. Now text after the last line break waits for the rest of its line; if nothing more comes for another gap, it goes as it is. `\r` counts as a line break.
   - **Where:** `forwardStderr` in `electron/main-log.js`.
7. **Limits in code, not CONFIG** (AGENTS.md › Conventions): `CONFIG.downloads` (`keptMax`, `beatMs`, `staleMs`), `CONFIG.session.othersKeptMs`, `CONFIG.notifications.mainWaitingMax` and `stderrGapMs`.
   - **Where:** `src/config.js`; read in `electron/unsaved-downloads.js`, `electron/session-store.js`, `electron/main-log.js`.

- **Why:** the owner asked for all seven to be fixed.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (567 pass, 2 skipped). New unit tests: `mergeEntries` (two windows' entries both kept, in time order; a repeat counted; trimmed; after Clear); `removeSearch` by the search, after another window changed the list; a stderr line in two pieces is one line, and one with no newline still goes; a failed final write leaves no `.tmp`.
  - `TB_TOPICS=03,09,13,16,23,24 npm test`: 302 e2e pass (topic 09 checks the new wording), smoke 48 pass.
  - A throwaway Electron script: a `localStorage` change in one `file://` window fires the `storage` event in another (and not in its own), as the shared log relies on.
  - **Not run:** the full `npm test`. Not covered by a test: fix 3 (Don't save, then a long download), and two real EarBee windows sharing the log and the searches. Not tried by hand.

## 2026-12-04: The From YouTube dialog keeps its size

- **What:** the From YouTube dialog is the same size from the moment it opens, whatever it shows: typing, the recent searches, "Searching…", results and Show more no longer resize it.
- **Why:** it fitted its content until results showed, then took a fixed height. Being centred on the screen, it moved its search bar and buttons as it grew or shrank, so a button could jump away just as you went to click it (the owner's report).
- **How:** `.youtube-dialog` always has Settings' height (`min(760px, 100vh − 48px)`), not only with results. The results area always takes the height left, even when empty, so the footer stays at the bottom.
- **Where:** `style.css`, "From YouTube dialog".
- **Verified by:** `npm run check`; `TB_TOPICS=03,09 npm test` (115 e2e, smoke 48). Its screenshots before the change showed the jump (the search bar at y ≈ 255 with recent searches, y ≈ 142 with results); after it, both `search-history.png` and `download-dialog.png` show the same frame (y ≈ 25 to 775) with the search bar at y ≈ 142. Not looked at in a real window.

## 2026-12-04: Fixes from a code review: two windows and one session, Don't save, stems saved while separating, quitting, downloads, closing while loading, the log

A code review of `dev` found six bugs and two small things; all eight are fixed.

1. **A second window could reopen the last session while the window it belonged to was still open.** A packaged EarBee started again opens a window in the running one, and its welcome screen offered the shared last session. Reopening it there put window 1's unsaved changes into window 2: both then edited the same project, and whichever saved last threw the other's work away.
   - **Now:** while the window it belongs to is open (`heldBy`: the one that wrote it, or the one that reopened it, until a write lands), another window isn't offered it (`summary(sender)`), can't reopen it ("That session is open in another EarBee window.") and doesn't get its changes when it opens the project another way (`changesFor`). A window reloaded after a crash has a new page, so it's still offered its own.
   - Don't save (as the window closes, or as something else opens) also covers a session the window reopened and hasn't written yet.
   - **Where:** `electron/session-store.js`.
2. **Don't save could be undone by a write already on its way.** If another window's session was on disk, `dropChanges` did nothing, and the window's queued write then landed with the changes the user had just thrown away.
   - **Now:** `dropChanges` first records the last write number the window had sent (`dropped`); none of those lands afterwards (`stale`), whoever's session is on disk.
   - **Where:** `electron/session-store.js`.
3. **Saving a project while stems were separating marked the stems as complete.** The project held the stems separated so far, but the session then named the project's stems for all of them, so after a crash the stems were silent past the saved point.
   - **Cause:** a separation goes on with the same revision, and the page told stems apart by revision alone.
   - **Now:** the session also tracks how much the stems cover (`stemsMark`). `writeNow` takes which stems it saved, in the same moment as what it writes, and `projectSaved` names exactly those. If more are separated afterwards, the session names the stems as saved (the • stays) until the rest are copied, once ready.
   - **Where:** `src/features/project/last-session.js` (`named`, `stemsSectionNow`, `copyStems`, `projectSaved`), `writeNow` in `src/features/project/index.js`.
4. **A normal quit could leave the last session one change behind.** The page skipped its final write when the same text had already been sent, even if the main process hadn't written it yet; the app could then quit first.
   - **Now:** the page counts its writes still on their way (`inFlight`) and writes the final copy as it goes while there are any. A final write takes the place of one still queued.
   - **Where:** `src/features/project/last-session.js`.
5. **A download listed for deleting and downloaded again stayed where it was on the list,** so the next start didn't spare it as the newest: after a crash before the session was written, it could be deleted.
   - **Now:** downloaded again, it moves to the end of the list.
   - **Where:** `downloaded()` in `electron/unsaved-downloads.js`.
6. **Closing the window while a file was loading could keep asking to save.** A save waits for nothing to be loading, so Save failed and the question came back for as long as the load ran.
   - **Now:** closing with Save (or autosave) cancels the load first and waits for it to end (`stopLoading`), then saves what's open, or just closes if nothing is unsaved.
   - **Where:** `stopLoading` and `withLoading` in `src/features/open-file.js`; `onSaveThenClose` in `src/features/project/index.js`.
7. **An error written the whole log (up to a megabyte) at once even while playing.**
   - **Now:** while playing, errors wait for a pause like other entries; leaving the page still writes them. A page crash is still in the main process's log.
   - **Where:** `logEntry` in `src/ui/toast.js`.
8. **Forgetting a deleted download on the recent list compared paths letter for letter.** On Windows and macOS, a path differing only in case stayed on the list.
   - **Now:** `samePath` (`electron/paths.js`), as the list of unsaved downloads compares them.
   - **Where:** `forget()` in `electron/recent-files.js`.

- **Why:** the owner asked for all eight to be fixed.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (562 pass, 2 skipped). New unit tests: a second window isn't offered, can't reopen, and doesn't get the changes of a session another open window holds (wrote or reopened); Don't save after reopening; Don't save with a write on its way while another window's session is on disk (the session-store ones fail on the code before); downloaded again, the newest; `forget()` in another letter case.
  - `TB_TOPICS=03,09,13,16,21,23,24 npm test`: 374 e2e pass, smoke 48 pass.
  - **Not run:** the letter-case test (skipped on Linux; it runs on Windows and macOS); the full `npm test`. No test covers 3, 4, 6 and 7 directly (page code; the e2e topics for those areas pass). Not tried by hand: Ctrl+S while separating then a kill; closing while a big video loads.

## 2026-12-03: Windows test builds, made by GitHub

- **What:** AGENTS.md › Test builds says how to make a Windows installer of any pushed commit, for the owner to try in a Windows VM before a release.
- **Why:** the owner wanted to check the installer's icon fix (2026-11-30) on Windows; `npm run build:win` on Linux stops at the installer, which needs Wine.
- **How:** a separate public repository, `wiktor-rocks/scratch-k7q2` (a README and one workflow), builds on GitHub's `windows-latest` from a commit of `wiktor-rocks/earbee`, as `release.yml` does, and attaches `EarBee-<version>-<label>-<date and time>-win-x64-setup.exe` to a release of its own. Started with `gh workflow run build.yml --repo wiktor-rocks/scratch-k7q2 -f ref=<commit> -f label=<branch>-<short commit>`. Kept apart so that test builds never show up among EarBee's releases, where the updater looks.
- **Where:** `AGENTS.md` ("Test builds"); the workflow is `.github/workflows/build.yml` in `wiktor-rocks/scratch-k7q2`.
- **Verified by:** a build of `dev` at `1ba162e` (2 minutes; a 143 MB installer). Not yet installed on Windows.

## 2026-11-30: The Windows installer's shortcuts show EarBee's icon

- **What:** the desktop and Start menu shortcuts the Windows installer makes, the taskbar and `EarBee.exe` itself show the EarBee bee, not Electron's icon. The exe's details (Task Manager, Properties) also say EarBee, with its version.
- **Why:** the shortcuts showed Electron's icon.
- **How:** `"signAndEditExecutable": false` skipped code signing, but also the editing of the exe's resources, where its icon and details go: the exe stayed Electron's, and the shortcuts take their icon from it. Now `"signExecutable": false`: only signing is skipped; electron-builder writes `assets/icon.ico` (16–256 px) and the details into the exe (with resedit, plain JavaScript, so on any build machine). When the installer is signed (0.4.0's "Apply for open-source code signing"), `signExecutable` comes out.
- **Where:** `build.win` in `package.json`.
- **Verified by:** `electron-builder --win --dir` on Linux: the built `EarBee.exe` has the icon group 16–256 px, its 256 px image the same as `assets/icon.ico`'s, and EarBee's name and version. Not checked on Windows: the installer's shortcuts themselves.

## 2026-11-30: Fixes from a code review: YouTube above 1080p, Keep every download, autosave across files, the log

A code review of the work since 2026-11-18 found four bugs and two small things; all six are fixed.

1. **1440p and 2160p from YouTube came at 1080p**, and the notification said "at 1080p, the best this video has", which wasn't true.
   - **Cause:** the format choice tried H.264 first (`bv[vcodec^=avc1][height<=N]`), and YouTube has H.264 only up to 1080p, so it always won.
   - **Now:** above 1080p (`AVC_MAX`), the best picture taller than 1080p, up to the choice, comes first (VP9 or AV1, as Settings › Downloads' help says). Without one, it's as for 1080p (H.264 first). At 1080p and below, nothing changed.
   - **Where:** `videoFormat` in `electron/downloader.js`.
2. **Turning "Keep every download" back on didn't keep the listed downloads until EarBee restarted.** Turned on and off again in one run, they were still deleted at the next start.
   - **Now:** `keepingAll()` empties the list as soon as the setting changes to on (`prefsStore.onChange` in `main.js`, and in the e2e harness).
3. **A crashed EarBee's process id, given to another program, could stop unsaved downloads from ever being deleted.** That program looked like another EarBee running, for as long as it ran; Windows reuses ids soon.
   - **Now:** `runs` are `{ pid, seen }`. Each EarBee renews its `seen` every 5 minutes (`beat()`, `BEAT_MS`). One not seen for 15 minutes (`STALE_MS`) isn't running, whatever has its id now: at worst, deleting waits one start.
   - An older list's bare ids count as not running.
   - **Where:** `electron/unsaved-downloads.js`, `electron/main.js`.
4. **A save by itself that failed carried over to the next file.** The next project started with the • and, if its save failed with the same message, nothing said so.
   - **Now:** `newSession()` (where a load begins: `loadMedia`, `loadProject`, `openLastSession`) also clears the waiting save and the failure.
   - **Where:** `src/features/project/index.js`.
5. **An error that kept coming wrote the whole log (up to a megabyte) each time, even while playing.**
   - **Now:** an error is written at once only if none was in the last second (`CONFIG.notifications.saveAfterMs`); the rest wait like other entries, and for a pause while playing (leaving the page still writes them).
   - **Where:** `logEntry` in `src/ui/toast.js`.
6. **`src/app.js`'s file map** now lists `core/search-history.js`.

- **Why:** the owner asked for all six to be fixed.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (557 pass).
  - `TB_TOPICS=03,09,13,16,23,24 npm test` (302 pass). In that run the smoke test had two window-position checks fail ("off-screen state ignored", "corrupt state file ignored"); run again alone, it passed 48 of 48, and nothing here touches the window.
  - New checks:
    - unit: `videoFormat` at 1440p and 2160p; the setting turned back on keeps the listed ones at once; an EarBee not seen for 15 minutes is gone, even with its id alive; a beat keeps one counted; an older list's ids are ignored;
    - topic 24: a project whose save fails, opened again after another file, says so again.
  - Not covered by a test: 5 (the throttling), a real YouTube video above 1080p (the fake yt-dlp stands in), Windows reusing an id.

## 2026-11-30: The play head stays in the middle while playing (a setting)

- **What:** a new setting, Settings › Waveform › "Keep the play head in the middle", off at first, so nothing changes for anyone who doesn't turn it on. While playing zoomed in, the waveform scrolls along and the play head stays in the middle of the view, as Cubase's "Stationary Cursor" does. Off, as before, the play head crosses the view and the view jumps a page at the right edge (Cubase's "Page Scroll").
  - The view only moves forward. A play head left of the middle (at the start of the song, after a click or Space) walks to the middle first, so nothing jumps. One right of the middle, or out of view, is centred at once. At the song's ends the view stops and the play head moves on to the edge.
  - A loop that sits left of the middle repeats with the view still.
  - Moving the view by hand while playing (the wheel, the minimap, a drag) holds it as before, until the play head comes back into view or a click, step or Space brings the view back.
  - Paused, stepping and clicking move the view as before. So does big video, where the whole song is in view.
- **Why:** a user asked for it ("the waveform moves and the cursor stays in the middle all the time, an old habit from years using Cubase"). The owner's calls: a setting, in 0.4.0, off at first so current users aren't confused (it was on at first in the first commit, `3b51531`). Steinberg's help pages couldn't be read by a tool, so Cubase's behaviour was taken from Steinberg's forums and search summaries of the help pages.
- **How:**
  - `follow()` takes `playing`. With `centered` on and playing, it scrolls to `cursorX - width / 2`, clamped to the song, when that is more than half a pixel ahead of the view or when the play head is out of view. Otherwise (paused, or the setting off) it pages as before.
  - The view moves by `scrollLeft` on WaveSurfer's canvases, so a frame's scroll redraws nothing. A new canvas is drawn about once per view width, as with paging.
  - `setAppearance()` takes the whole Settings › Waveform section. It reads `centerPlayhead` into `centered`, and reshapes and redraws only when the look changed, so turning the setting on or off doesn't redraw.
- **Where:** `src/prefs/index.js` (`waveform.centerPlayhead`), `src/waveform.js` (`follow`, `setAppearance`, `centered`), `src/app.js` (the `follow` calls), `docs/glossary.md`; tests in `tests/e2e/06-zoom.cjs`, `tests/e2e/13-settings.cjs`, `tests/unit/prefs.test.mjs`.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (552 pass);
  - `TB_TOPICS=03,04,05,06,13,17,19 npm test` (282 pass, smoke 48).
  - New checks in topic 06, zoomed to 3.3 s of a 20 s song:
    - from the start, the play head walks right with the view still;
    - then it stays within 0.6 px of the middle over 61 frames while the view scrolls;
    - played from 85 % across, it's centred at once;
    - a loop in the left third repeats with the scroll unchanged;
    - the lanes stay in sync in every frame (worst 0.01 px).
  - The paging checks run with the setting off (as at first); the lanes' check runs with it on.
  - New check in topic 13: the switch is off at first, and turning it on and off is saved.
  - Not tried by hand in a real window: smoothness on a long song with a video, and how it feels.

## 2026-11-28: Downloads not saved in a project can go: "Keep every download"

- **What:** a new setting, Settings › Downloads › "Keep every download", on at first (as before). Off, a song or video downloaded then that no saved project links to is deleted the next time EarBee starts. A deleted download comes off the recent list too. To keep a download, save a project that links to it. A project with the media inside has its own copy, so its download still goes. Never deleted:
  - earlier downloads (made with the setting on), and any file EarBee didn't download;
  - a download that replaced a file already there (the same song again), and a file a saved project linked to, even downloaded again later;
  - anything listed, once the setting is turned back on (the list is emptied);
  - at a start, the last session's song or video (so "Pick up where you left off" still works) and the newest download (a crash before the last session was written could leave it not yet the last session's); both go at a later start;
  - anything, while another EarBee uses the same settings folder (`npm start` beside the installed one).
- **Why:** the owner downloads a lot, and the files piled up in the downloads folder even when they never meant to keep the project. The owner's calls: at the next start (not at once, so a crash or a quit can still be picked up), on at first, and in 0.4.0.
- **How:** each part knows only its own job:
  - `electron/unsaved-downloads.js` (new) keeps `{ files, kept, runs }` in `unsaved-downloads.json` in the settings folder. It's written only when it changed, to a temporary file then renamed, and removed when empty.
    - `downloaded(file, { replaced })` lists a download unless the setting is on (then it takes it off), it replaced a file, or it's on `kept`.
    - `kept(file)` moves one to `kept` (the newest 500).
    - `tidy({ spare, removed })` at startup registers this EarBee in `runs` and drops ones that have gone (`process.kill(pid, 0)`). With the setting on, it empties the list; while another EarBee runs, it deletes nothing; otherwise it deletes all but the spared and the newest. Only plain files; a missing one just comes off the list; one that can't be deleted stays, for next time.
    - `leave()`, on `will-quit`, takes this EarBee off `runs`.
  - `electron/paths.js` (new): `pathKey` and `samePath` (moved from `session-store.js`), so paths compare as the system does (letter case on Windows and macOS) everywhere.
  - The downloader's `join()` says whether it replaced a file (`replaced`).
  - `handleDownloads` (`electron/downloader.js`) takes `onDownloaded`, and `handleProjects` (`electron/project-files.js`) takes `mediaKept`. A project saved linking to its media calls it, with the media looked up before the save (put inside, it's the project after).
  - New: `sessions.mediaPath()` (the last session's file) and `recentFiles.forget(file)`. `main.js` joins them, and so does the e2e harness.
- **Where:** `electron/unsaved-downloads.js`, `electron/paths.js`, `electron/main.js`, `electron/downloader.js`, `electron/project-files.js`, `electron/session-store.js`, `electron/recent-files.js`, `src/prefs/index.js` (`downloads.keep`), `src/app.js` (comment), `docs/glossary.md`; tests in `tests/unit/unsaved-downloads.test.mjs`, `tests/unit/paths.test.mjs`, `tests/unit/recent-files.test.mjs`, `tests/unit/session-store.test.mjs`, `tests/unit/prefs.test.mjs`, `tests/e2e/09-downloads.cjs`, `tests/e2e/harness.cjs`, `tests/smoke.cjs`.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (552 pass, 1 skipped: Windows-only);
  - `TB_TOPICS=03,09,13 npm test` (192 pass, smoke 48).
  - New checks:
    - unit: listed only with the setting off; `kept`; a replaced file and a kept one aren't listed (even downloaded anew); the setting back on keeps everything; `tidy` spares the last session's file and the newest, drops missing ones, never touches a folder, deletes nothing while another EarBee runs (and drops one that crashed); no write when nothing changed, no file left when empty; `pathKey`, `samePath`; `forget`; `mediaPath`;
    - topic 09: the setting shows, on; a download isn't listed while it's on, is listed once it's off, comes off once a linked project is saved, and isn't listed again when downloaded once more;
    - the smoke test, with the real `main.js`: at a start, the listed download is deleted and off the recent list, the last session's song and the newest stay, and the EarBee is off `runs` once it quits.
  - A code review found six problems in the first version, all fixed before it was committed: a song downloaded again after being saved in a project could be deleted; turning the setting back on didn't keep the listed ones; paths compared differently in places; a crash right after a download could lose it; an `npm start` beside the installed EarBee could delete a download it had open; the list was written at every start.
  - Not covered: Windows and macOS letter case for real (the unit test for it runs only on Windows); symlinked folders and junctions aren't resolved. Not tried by hand in a real window.

## 2026-11-28: Beat and bar steps back while playing go back a beat each

- **What:** with the step set to "1 beat" or "1 bar" (offered once the beats are found), pressing ← (or the step-back button) several times while playing now goes back a beat (or bar) each time. Before, it kept landing on the same beat unless you pressed very quickly. Steps in seconds, steps forward, and stepping while paused are as before.
- **Why:** the owner: while playing, the playhead was very hard to move back with the beat and bar steps; it only moved if pressed rapidly. A step back goes to the last beat more than 30 ms before the cursor. While playing, the cursor had moved on past the beat it had just landed on by the next press, so the "previous beat" was that same beat again. (The owner said steps in seconds don't need changing.)
- **How:** `step()` remembers the beat a beat or bar step back landed on while playing, and when (`stepsBack`). The next one within `CONFIG.step.chainMs` (1000 ms) goes back from that beat. Any other jump (a click, a loop wrapping round) or a change of state (pause, stop) ends the run. The step's own seek is told apart by a `stepping` flag around it.
- **Where:** `src/features/playback.js` (`step`, `bindPlayback`), `src/config.js` (`step.chainMs`), `tests/e2e/20-beats.cjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (539 pass); `TB_TOPICS=03,05,20 npm test` (144 pass, smoke 44). The new check plays from 6.1 s on `bars.wav` (a beat every 0.5 s), then presses ← three times 0.3 s apart. It lands on 6.25, 5.75 and 5.25 (before the fix: 6.25 each time). Not tried by hand in a real window.

## 2026-11-28: Autosave while playing: the last session is the project's journal

- **What:**
  - With Settings › General › Save projects automatically on, a change made while playing no longer leaves the • on until you pause. About 2 seconds after the change, the • goes: the change is safe on disk, in the last session. The project's file is still written at the next pause, on closing, or before something else opens, as before.
  - Opening a project in any way (File › Open, a drop, the recent list) after a crash or a kill now brings back the changes the last session kept of it, with the notice "Brought back the changes from your last session." Before, only Reopen on the welcome screen did. They aren't brought back once the project was saved since, after Don't save, nor while the page that kept them is still open. The notice shows only when something was put back.
- **Why:** the owner: autosave not working while playing looks like a bug. Saving the whole `.ebee` (the stems, and the media if it's inside) while playing is too heavy, but the last session already kept a project's changes beside it while playing. So it was made the project's journal (a write-ahead log), and the `.ebee` save on a pause is the step that writes the journal into the file (compaction).
- **How:** each part has one job, and the rules are pure functions:
  - `src/project/unsaved.js` (new): `showsUnsaved`, the rule for the •: dirty, unless the project saves itself, no save by itself has failed, what makes it unsaved is its sections (`keepable`: not a song found somewhere else, which the last session can't keep), and the last session holds exactly what is open.
  - `last-session.js` announces `journalEvents` "kept" `{ state, complete }` once a write has landed. `state` is the page's dirtying state taken with it; `complete` is false while stems that are open aren't named in it (new ones being prepared or not copied yet). It also announces "displaced" when another window's session takes this one's place (one per computer).
  - **Which page wrote it:** each page load has its own id, made by the preload (`pageId`), sent with every write. A new page says `session:page-started`. The store keeps each window's current page (`pageStarted`, `closed`). The writer is gone when its window closed or shows another page (a reload, also after a crash), or it was an earlier run's. No ordering race: the new page's preload runs after the old page's last write.
  - **Don't save in the page** (opening something else) calls `changesThrownAway`: the store's `dropChanges` writes the project as last saved, as the window-closing `discard` does (both use `writeAsSaved`), but the window goes on. Forgetting the last session tells the page that kept it.
  - `features/project/index.js` keeps `keptState` and asks the rule in `renderTitle`. `session.dirty` still means "the file is behind", for closing and for the last session's `unsaved`. One helper, `openProjectWith`, opens a project with or without kept changes, for Reopen and every other way.
  - `session-store.js`:
    - `keptChangesApply` (pure): the same project (`samePath`: letter case ignored on Windows and macOS), unsaved, the same mtime, and the page that wrote it gone.
    - `changesFor` uses it. `open()`'s project branch is now a shared `projectChanges`.
    - Writes resolve to whether they landed, and `onDisplaced` tells a window its session was replaced.
    - `openWithKeptChanges(projectFiles, sessions)` makes the opener. `project-files.js` and `recent-files.js` are given it as `open` (they don't know about the last session), in `main.js` and in the e2e harness.
- **Where:** `src/project/unsaved.js`, `src/features/project/index.js`, `src/features/project/last-session.js`, `electron/session-store.js`, `electron/project-files.js` (`handleProjects`), `electron/recent-files.js` (`handleRecentFiles`), `electron/main.js`, `electron/preload.js` (the page id, `session.onDisplaced`, `session.dropChanges`), `src/app.js` (comment), `docs/glossary.md`; tests in `tests/unit/unsaved.test.mjs`, `tests/unit/session-store.test.mjs`, `tests/e2e/23-last-session.cjs`, `tests/e2e/24-autosave.cjs`, `tests/e2e/harness.cjs`, `tests/smoke.cjs`.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (539 pass);
  - `TB_TOPICS=16,23,24 npm test` (107 pass, smoke 44).
  - New checks:
    - while playing, the file waits and the • goes once the change is kept, then the file is saved on the pause; with autosave off, the • stays while playing;
    - opening the project through File › Open, then through the recent list, after a reload brings the change back with the notice; Don't save, then the same project again, and a project saved since, open as saved; a project unsaved only because its song was found elsewhere gets no "Brought back";
    - in the smoke test, with the real `main.js`: a kill, then the project from the recent list has its mark back;
    - unit tests: the rule; `keptChangesApply`, `samePath`; a reload or crash (a new page), an earlier run, a closed window; a final write alone doesn't make a page gone; `dropChanges`; displacement (not for a page that's gone) and `forget` telling the writer; writes that don't land.
  - A code review of the first version found eight problems, all fixed before this was committed: a crash then reload lost the kept changes; closing an idle window overwrote another window's journal; forgetting didn't tell the writer; Don't save in the page was brought back later; a relinked-only project counted as kept; the title kept an old failure's •; Windows paths differing in case; the file list in `src/app.js`.
  - Two checks changed meaning: a change made while a save is going now reads the last session's `unsaved` rather than the •, and the stems check waits for the file rather than the • (the last session can hold the stems first).
  - Not covered by a test: the • staying while playing with new stems not yet copied (the logic is in `capture()`; an e2e setup for it would be slow); a real renderer crash (the unit test stands in with a new page id); Windows paths on Windows. Not tried by hand in a real window.

## 2026-11-28: Fixes from a code review

- **What:** eight problems a code review found on `dev`, fixed:
  1. **Tune is an unsaved change.** Fine set by Tune shows the • and saves itself with autosave, and the last session keeps it. Before, closing with the window's × could lose it without asking.
  2. **Don't save always closes the window**, even when the last session can't be updated (e.g. a file held by a virus scanner on Windows). Before, the window stayed open and each Don't save failed the same way.
  3. **A packaged EarBee no longer deletes the stems files of an `npm start` beside it.** That included one still being written, which left the other's last session with broken stems. Stems files this EarBee didn't make go only once they're a day old, as they already did for unpackaged runs.
  4. **A save still preparing can't write the next file into the old project.** Ctrl+S while the stems were being prepared, then a new song and Don't save, could overwrite the old project with the new song's empty marks. Nor does any save of the old project run while another file is loading.
  5. **Autosave isn't put off by clicks and keys that change nothing.** Stepping or clicking the waveform no longer keeps restarting its wait, so a dirty project saves itself even while you keep doing that.
  6. **A last-session write no longer reads session.json back** on the main process (which also serves the song) to know which stems file it named.
  7. **The notification log isn't stored while playing.** A warning that keeps coming no longer writes up to a megabyte to storage every second during playback; it's stored at the next pause (errors still at once, and leaving the page still writes what waits).
  8. **The load-profiling diagnostic reads the notification card** instead of the `#message` line that no longer exists.
- **Why:** the owner ran `/code-review` and asked to fix all of them.
- **How:**
  1. `tuningEvents` ("applied") in `src/features/tuning.js`, like the beats' `beatEvents`; `features/project/index.js` checks for changes on it and `last-session.js` writes.
  2. `guardClose`'s Don't save catches (and logs) a failing `onDiscard` before leaving.
  3. The store's `alone` option is gone; `main.js` tidies at startup always, since that takes only day-old leftovers now.
  4. `sessionNumber` counts from the moment a load begins (`loadMedia`, the last session's media, as `loadProject` already did). `writeNow` notes it before waiting for the sections to prepare, and gives up if it changed or a file is loading (`isLoading`, open-file.js).
  5. `checkDirty` remembers the state it saw last and restarts the wait only when it differs; `markSaved` clears it, so a save or a new session still counts as news.
  6. `session-store.js` keeps the stems file its last write named (`named`), read from disk once. `tidy` still reads the file, since another EarBee may have written it.
  7. `src/ui/toast.js`: the timer stores the log only while not playing, otherwise it waits another `saveAfterMs`.
  8. `tests/diagnostics/profile-load.cjs` reads `#notices`' notice or error.
- **Where:** `src/features/tuning.js`, `src/features/project/index.js`, `src/features/project/last-session.js`, `electron/project-files.js`, `electron/session-store.js`, `electron/main.js`, `src/ui/toast.js`, `tests/diagnostics/profile-load.cjs`; tests in `tests/unit/close-guard.test.mjs`, `tests/unit/session-store.test.mjs`, `tests/e2e/24-autosave.cjs`, `tests/e2e/25-tuning.cjs`.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (520 pass);
  - `TB_TOPICS=03,16,21,23,24,25 npm test` (235 pass, smoke 39).
  - New checks: Don't save closes when the last session can't be told; an earlier run's stems file goes once a day old, while another EarBee's being written stays; clicks that change nothing don't put autosave off; Fine set by Tune is an unsaved change. The last one fails without its fix.
  - Not covered by a test: 4 (a race), 7 (the log during playback), and 8 (the diagnostic needs its media).

## 2026-11-28: Tuning's A is a knob

- **What:** the A that Tune tunes to is now a knob, "Tune to", under Semitones, with Tune beside it, like Fine. It works like the other knobs: drag, the wheel, the arrow keys, Shift for fine. Its value ("A = 440 Hz") is typed the same way as theirs: double-click, a number, Enter (Escape leaves it). It's still kept to 400–480 Hz, in steps of 0.1 Hz, and remembered between runs. Typing an A no longer tunes by itself; Tune (or `T`) does.
- **Why:** the owner: "it should be a knob like everything else, and the text field should be like the others."
- **How:**
  - the knob is `buildKnob` (`src/ui/knob.js`), its arc starting from 440 Hz as the pitch knobs' start from 0;
  - the typed field is the knobs' own, made reusable as `bindTypedReadout` in `src/ui/controls.js`: `bindTypedValue` (the sound settings) now calls it, unchanged in what it does. It takes "432", "432.5 Hz" or "A = 442".
  - The A isn't one of `SLIDERS`: those are the song's sound settings, reset when a file opens and saved in projects, and the A is your instrument's.
  - `.tune-row` is `display: contents`, so the knob and the button sit in the Pitch section's two columns.
- **Where:** `src/features/tuning.js` (`setReference`, `bindTuning`), `src/ui/controls.js` (`bindTypedReadout`), `index.html` (`#tuneRow`), `style.css` (Sound dock), `docs/glossary.md`, `tests/e2e/25-tuning.cjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (519 pass); `TB_TOPICS=03,05,25 npm test` (87 pass, smoke 39). Topic 05 checks typing the other knobs' values. Topic 25 now checks the knob, typing 999 (kept to 480; the field showed 450 first), and turning the knob to 450. Its screenshot shows the knob under Semitones with Tune beside it. Not tried by hand in a real window.

## 2026-11-28: Tune the song to your A

- **What:** the Pitch section has a **Tune** button, with "A = [440] Hz" beside it, and the key `T` does the same:
  - Tune measures how far the whole song's notes sit from A = 440 Hz (a second or two for a song), then sets **Fine** so the song plays at the A in the box. Semitones isn't touched, so a shift you've set stays.
  - A notification says where the song was and what Fine is now, e.g. "“Song” is at about A = 446.1 Hz, 24 cents sharp. Tuned to A = 440 Hz: Fine is now -24 ct."
  - While it measures, the button shows a turning ring and the percent; a second click (or `T`) stops it and nothing changes.
  - What was measured is kept for the open song, so another A (432, 442…) applies at once. A new file forgets it.
  - The A is your instrument's, so it's remembered between runs (not saved in projects); it's kept to 400–480 Hz. Enter in the box tunes. An A more than half a semitone from 440 (e.g. 415) tunes to its nearest notes, as Fine only reaches ±50 cents.
  - A song with too few clear notes (drums, speech, noise) says so ("Couldn't tell the tuning…") and changes nothing.
- **Why:** in 0.4.0's scope (the owner, 2026-11-20): "Tune the track to A440 automatically (or any other value), so that you don't have to do it by ear." The owner chose (2026-11-28) a button on demand, the A in a box beside it, and the whole song measured; and asked for it to be self-contained, like the other features.
- **How:** the measuring is pure (`src/core/tuning.js`, its header explains it):
  1. spectra of about 0.19 s (8192 samples at 44.1/48 kHz), every half that, Hann-windowed (`createSpectrum` from `core/fft.js`);
  2. each frame's 8 strongest peaks between 100 and 2500 Hz, above −26 dB of its loudest, in frames above −60 dB, each placed between the bins by Grandke's formula for a Hann window (exact for a sine: the unit tests found a parabola on the log magnitudes up to 0.9 cent off at 110 Hz);
  3. each peak's distance from its nearest note at A = 440 Hz (−50 … 50 cents, a circle) into a histogram of 0.1 cent, weighted by the square root of its loudness;
  4. the smoothed histogram's highest point, refined by the circular mean within 8 cents of it. Taking the highest point, not the mean of everything, keeps the 5th and 7th harmonics (14 and 31 cents flat of equal temperament) from pulling it. The 3rd harmonic (2 cents sharp) still pulls it about half a cent, which Fine's whole cents don't show;
  5. no answer when the weight is spread round the circle (under 0.2 of it together) or with fewer than 100 peaks.
  - The Fine setting is `1200·log2(A/440) − offset`, wrapped into −50 … 50 and rounded (`correctionCents`).
  - The worker (`src/audio/tuning-worker.js`) decodes the file again, as the beat finder does (the player's samples are on the audio thread), and feeds the meter. One worker, off the page's main thread.
  - `eachMono` (reading a track as mono, in chunks) moved, unchanged, from `beat-worker.js` to `open-track.js`, so both workers use it.
  - Self-contained: everything outside its three files is marked "Tuning (", and `CONFIG.tuning.enabled` off removes the button, the box and `T`.
  - **Known limit:** a song that is only a voice with wide vibrato (an a cappella singer) can come out towards one side of the vibrato. Steady instruments under it measure right (the unit tests have a singer with ±40 cents of vibrato over a bass).
- **Where:** `src/core/tuning.js`, `src/audio/tuning-worker.js`, `src/features/tuning.js` (new); `src/audio/open-track.js` (`eachMono`), `src/audio/beat-worker.js`; `CONFIG.tuning` in `src/config.js`; `#tuneRow` in `index.html`; `.tune-row` in `style.css` (Sound dock); `resetTuning` in `src/features/open-file.js`; `bindTuning` and the `T` entry in `SHORTCUTS` in `src/app.js` (and its header); `docs/glossary.md` ("Tune", "reference A"); `tests/unit/tuning.test.mjs`, `tests/e2e/25-tuning.cjs`, the fixture `sharp-tune.wav` (`tests/make-fixtures.sh`, `tests/launch.cjs`, `tests/run.cjs`).
- **Verified by:**
  - 15 new unit tests: notes at 0, +23, −37, +12.5 and ±49 cents (within 1 cent), at 48 kHz, quiet, a singer with vibrato over a bass; noise, silence and half a second give no answer; the Fine setting for 440, 432, 442, 446 → 442, and 415.
  - New end-to-end topic 25 (8 checks): a 440 Hz tone leaves Fine at 0; `T` on a song at A = 446 Hz sets Fine to −24 and keeps Semitones at +2; 450 Hz then applies at once (+15); Enter with 999 keeps the box to 480 (+27); a new file measures again; a second click stops it with nothing changed. Its screenshot (`tests/output/tuning.png`) shows the row under the two knobs.
  - Real songs, decoded with ffmpeg (each in 1–2.5 s): the halves of a song agreed (8.2 and 7.9 cents); a copy shifted by a known amount with ffmpeg measured where expected (9.3 for 9.2; distorted guitars 41.0 for 44.2). No reference tool (librosa) was at hand to compare the absolute values.
  - `npm run check`; `npm run test:unit` (519 pass); `TB_TOPICS=01,20,25 npm test` (85 pass, smoke 39); topic 20 because the beat worker now imports `eachMono`.
  - Not checked: by ear against an instrument, and smoothness while tuning a long song as it plays, in a real window (`npm start`).

## 2026-11-27: A flaky check: the minimap wheel waits for playback to start

- **What:** the end-to-end checks "wheel on the minimap scrolls, doesn't zoom" and "minimap wheel pauses following" (topic 06) now wheel the minimap once playback has really started, instead of after a fixed 250 ms. Nothing in the app changed.
- **Why:** "minimap wheel pauses following" failed the full `npm test` before `testing` moved up (2863 → 1490: the view jumped back after the wheel), though it passed alone. The owner asked for the test to be fixed.
- **How:** a probe of the scroll position every 25 ms showed that Space moves the view twice: at once to the start point, then again when the sound starts (about 110–140 ms later, after the output's delay; longer when the computer is busy). A wheel before that second move is undone by it. Waiting for the scroll to change wasn't enough (it stopped at the first move, and then the first check failed in two runs of three). So the test now waits until the position moves on from the start point (up to 2 s), then 100 ms to settle.
- **Where:** `tests/e2e/06-zoom.cjs`.
- **Verified by:**
  - `TB_TOPICS=03,06 npm test` four times (74 each), then twice more with all 8 CPUs kept busy (74 each);
  - then the full `npm test`: 504 unit, 864 of 864 e2e, smoke 39.

## 2026-11-27: A flaky check: M while playing allows two frames

- **What:** the end-to-end check "M while playing marks where it was heard" (topic 14) now allows the mark up to 40 ms past the position the test read, instead of 20 ms. Nothing in the app changed.
- **Why:** it failed one full `npm test` before `testing` moved up (the mark 23 ms after the read position). Rerun three times, it failed once on `dev` and once on `dev` as it was before the day's changes (`60a4062`), so it's the check, not the app. The owner chose to widen it.
- **How:** the test reads the position as last drawn, which can be a frame behind the key's own time; both reads now and then land in the same frame. Two frames' leeway covers that; the lower bound (100 ms before) is unchanged.
- **Where:** `tests/e2e/14-marks.cjs`.
- **Verified by:** `TB_TOPICS=03,14 npm test` three times, all passing (101 each). Then the full `npm test`: 504 unit, 863 of 864 e2e. This check passed; another timing check failed, "minimap wheel pauses following" (topic 06): the view's jump back to where Space plays from came after the test's fixed 250 ms wait in the busy full run. It passed 3 of 3 alone. The owner chose to move `testing` up as it was; that check's wait is still to fix.

## 2026-11-27: The last session: a failed write doesn't stop the next; the final write stays

- **What:** two fixes to keeping the last session (2026-11-20):
  - one write that fails (a full disk, a file held by a virus scanner on Windows) no longer stops the session from being kept for the rest of the run: the next write runs as usual;
  - closing the window just as a background write lands no longer leaves the session a few seconds older.
- **Why:** a code review found both. The owner said to fix them in 0.4.0.
- **How:** in `writeFile`:
  - the write queue never stays failed: each write is `queue.then(…)`, returned to its caller, and `queue` is that step with its failure caught. Before, one rejection skipped every later write;
  - a background write checks it's still the newest and renames its temporary file in one go (`fs.renameSync`, a quick metadata change). With `fs.promises.rename`, the rename ran on libuv's threadpool, so the final write (synchronous, as the window closes) could land first and then be replaced by the older copy.
- **Where:** `electron/session-store.js` (`writeFile`), `tests/unit/session-store.test.mjs`.
- **Verified by:**
  - two new unit tests, each failing on the code before the fix and passing after: a write that fails with EBUSY, then the next one kept; a final write made while a background one renames, still there afterwards;
  - `npm run check`; `npm run test:unit` (504 pass); `TB_TOPICS=03,23,24 npm test` (109 pass, smoke 39).

## 2026-11-27: Report a bug: on the welcome screen and in Settings

- **What:** a "Report a bug…" button on the welcome screen (top right, a quiet one left of the gear) and in Settings › Notifications (beside Copy and Clear). A click puts the whole notification log on the clipboard, the same text as Copy, and opens a small "Report a bug" dialog:
  - "✓ EarBee's log is on your clipboard." (or, if it couldn't be copied, to use Settings › Notifications › Copy instead);
  - "Paste it into your report: it shows what EarBee did before the problem. It may contain the names of files you opened and the folders they're in, so take out anything you'd rather not share." and "Tell us what you did, what happened, and what you expected.";
  - **Email us** ("In your mail app, to contact@earbee.org"): the mail app opens a message to contact@earbee.org, subject "EarBee bug report", with "What I did:", "What happened:", "What I expected:" and "EarBee's log (it's on the clipboard: paste it below):" to fill in;
  - **Open an issue on GitHub** ("In your browser; needs a GitHub account"): the browser opens the repository's bug report form (`issues/new?template=bug_report.yml`).
  - Once the mail app or browser opens, the dialog closes. If it can't, the dialog stays and gives the address to go to by hand (contact@earbee.org, or github.com/wiktor-rocks/earbee/issues). Esc, ✕ or a click outside close it; over Settings, Esc closes only it.
  - In a plain browser (no main process to open them) the buttons don't show.
- **Why:** the owner: "let's add a \"report a bug\" button to the welcome screen, and maybe somewhere in the settings". Copying the log first, then the choice between an email and a GitHub issue, was the owner's decision. In Settings it sits in Notifications because that's where the log it sends is, next to the Copy it repeats.
- **How:**
  - **`src/core/bug-report.js`** (new, pure): the address, the issue form's URL, the email's subject and body, `mailtoLink` (encoded per RFC 6068: `%20`, line breaks `%0D%0A`), `reportLink(way)` ("email" or "github"; anything else `null`) and `reportAddress(way)` for the by-hand fallback.
  - **The main process opens them**, by name only: IPC `report:open` in `handleMainLog` (`electron/main-log.js`) takes "email" or "github", looks the link up in `src/core/bug-report.js` (required from CommonJS, as `prefs-store.js` does `src/prefs`) and calls `shell.openExternal`; it resolves to whether that worked, and a failure is logged as a warning. The page can't pass a link, so it can't open anything else. `window.earbee.openReport(way)` in the preload.
  - **`src/features/report-bug.js`** (new): `bindReportBug()` (from `start()`) shows and wires the welcome button and the dialog; `reportBugButton()` makes Settings' button; `isReportOpen()` blocks the shortcuts while it's open. The dialog opens first, then the log is copied: a dialog opened without the user's activation (e.g. after a slow copy) is grouped with Settings by Chromium, and one Esc would close both.
  - **`copyLog(from)`** is now exported from `src/features/notification-log.js` and used by both Copy and Report a bug; the copied header says where it was copied from ("from Report a bug"). `buildNotificationLog(id, more)` takes extra buttons for its head.
  - A bug icon (`#i-bug`) in `index.html`'s sprite; the dialog (`#reportDialog`) uses the other dialogs' header and ✕.
- **Where:** `src/core/bug-report.js` (new), `src/features/report-bug.js` (new), `src/features/notification-log.js` (`copyLog`, `header`, `buildNotificationLog`), `src/features/settings.js` (`build`), `src/app.js` (`start`, `keysBlocked`, the file map), `index.html` (`#welcomeReportBug`, `#reportDialog`, `#i-bug`), `style.css` ("Menus (File, beats), and the welcome corner": `.welcome-report`; new section "Report a bug dialog"), `electron/main-log.js` (`report:open`), `electron/main.js` (its `openExternal`, the header), `electron/preload.js` (`openReport`), `docs/glossary.md`, `tests/e2e/harness.cjs` (`report`: the links asked for, and `fails`), `tests/e2e/02-welcome.cjs`, `tests/e2e/13-settings.cjs`, `tests/unit/bug-report.test.mjs` (new).
- **Verified by:**
  - `npm run check`; `npm run test:unit` (504 pass, 5 of them new: the mailto encoding, the email's address, subject and body read back, the issue form's URL, nothing for any other way, the by-hand addresses);
  - `TB_TOPICS=02,13 npm test`: 114 pass, smoke 39 pass. New checks: on the welcome screen, the button left of the gear; a click copies the log (the version line first, "from Report a bug", an entry and its detail) and opens the dialog, which says so; Email us asks the main process for the mailto link to contact@earbee.org and closes; Open an issue on GitHub asks for the issue form and closes; Esc closes it; when they can't open, it stays open with contact@earbee.org or github.com/wiktor-rocks/earbee/issues; ✕ closes it. In Settings › Notifications: the button after Copy and Clear; a click copies the log and opens the dialog over Settings; GitHub asked for, Settings still open; after a real (mouse) click, Esc closes only the report dialog.
  - Not checked: a real mail app or browser opening (the harness records the links instead; the smoke test runs the real `main.js`, which registers the handler), by hand in a real window, Windows and the Mac.

## 2026-11-27: The notification log is the master log, with Copy

- **What:** Settings › Notifications now keeps everything, so a user can be told "open Settings › Notifications, press Copy, paste it into the bug report":
  - every notification, as before;
  - every problem behind the scenes, marked ⚠ and quieter. These are only in the log, never a card: console warnings and errors, an error nothing caught, a promise nobody handled, the main process's warnings and errors (from before the page loaded too, so a crash of the page shows after the reload), the beat model's and the stems' processes' error output, and the video worker's warnings;
  - an error card's stack and causes, in the log only (the card keeps its short text).

  **Copy** puts it all on the clipboard as text, oldest first: a line with EarBee's version, the system, Electron and Chrome, when it was copied, then one line per entry with its detail indented beneath. The same problem several times in a row is one entry, "×N". A long detail (a stack) shows folded; a click opens it. The log keeps the newest 500 (was 200).

- **Why:** the owner: "add a copy button to notifications, and put every single type of notification, error etc, in those notifications. I want notifications to be a master log for every single thing, so that if there is some error, a user can be told to go into notifications and copy it in case of a bug report." On cards: "the more behind the scenes console logs should only appear in the notifications menu in the settings … Only when an error stops the user from using the program properly should an actual notification appear." Added to 0.4.0 at the owner's call.
- **How:**
  - **`src/ui/problems.js`** (new), `captureProblems()`, first thing in `start()`:
    - wraps `console.warn` and `console.error` (they still print) into `logProblem`;
    - adds `window` `error` and `unhandledrejection` listeners, logged as errors with no card;
    - takes the main process's entries, `earbee.mainLog.pending()` then `onEntry`.
    - A flag keeps a failing log from logging itself. `quietly(fn)` lets `reportError` (`ui/dom.js`) log its own error, with `describe(error)` as the detail, without a second entry.
  - **`src/ui/toast.js`:**
    - `logEntry` and `logProblem`; `showMessage` takes a log-only detail.
    - A warning is written to storage a second later, so a burst is one write and never in playback's way; what's waiting is written on `pagehide`.
    - A detail is cut at `CONFIG.notifications.detailMax` (4000 characters).
  - **`src/core/notification-log.js`:** the `"warning"` kind, `repeat` (`appendEntry` counts the same entry again), `describe`, `consoleEntry`, `stamp` and `formatLog`.
  - **`electron/main-log.js`** (new), installed at the top of `main.js`:
    - wraps the main process's console;
    - sends each entry to the page that asked, or keeps it (the newest 100) while there's none: before the page loads, while it reloads after a crash;
    - `forwardStderr`: the utility processes are forked with stderr piped (`stdio: ["ignore", "inherit", "pipe"]`), a burst of lines as one warning;
    - IPC `log:pending`, `app:info` and `clipboard:write`. Copy goes through the main process's clipboard: the page's own needs the window focused.
  - **The video worker** wraps its console to post `{ type: "log" }`; `video/view.js` gives it to the page's `console.warn`.
  - **Kept out of playback's way, and within the storage** (after a code review of the first version):
    - the list in Settings is drawn only while it's on screen, at most once a frame, and an opened stack stays open;
    - only an error is stored at once, anything else a second later;
    - what's stored is at most `CONFIG.notifications.storeMax` (1,000,000 characters; `storedLog` drops the oldest details first, then the oldest entries);
    - an entry's text is cut at `textMax` (500) and its detail at `detailMax` (3000), and samples and big arrays are given by their size.
  - **Its order and kinds:**
    - entries go in by their time, so the main process's that waited (a crash before the reload) land where they happened;
    - the main process's `console.error` stays an error;
    - the utility processes' lines are under their own name ("Stems: …"), not "Main: Stems: …".
    - The new limits are in `CONFIG.notifications` (`foldedLines`, `saveAfterMs`, `copiedMs`).
  - Not logged: deliberately silent catches (expected, e.g. storage refused), `console.log` and `console.debug`, and anything before `start()` runs.
- **Where:** `src/ui/problems.js`, `src/ui/toast.js`, `src/ui/dom.js` (`reportError`), `src/core/notification-log.js`, `src/config.js`, `src/features/notification-log.js`, `src/app.js` (start, the file map, COMMON CHANGES), `src/video/video-worker.js`, `src/video/view.js`, `style.css` (Settings dialog), `electron/main-log.js`, `electron/main.js`, `electron/preload.js`, `electron/beat-model.js`, `electron/stems/index.js`, `docs/glossary.md`, `tests/e2e/harness.cjs` (the main log and `clipboardText`), `tests/e2e/13-settings.cjs`, `tests/unit/notification-log.test.mjs`, `tests/unit/main-log.test.mjs` (new).
- **Verified by:**
  - `npm run check`; `npm run test:unit` (497 pass, with the time order, `storedLog`, big arrays, and a utility process's line under its own name);
  - `TB_TOPICS=13 npm test` (72 pass, smoke 39), with new checks: a console warning logged with its detail; an uncaught error and an unhandled rejection logged as errors with their stacks; a main-process warning reaching the log; `reportError` logged once with its stack and cause, and the only new card; the same warning twice as one entry ×2; the ⚠ mark and a folded detail; Copy putting the header and the entries, oldest first, on the clipboard, and its label reading "Copied"; the newest 500 kept;
  - `TB_TOPICS=03,08,13,20,21 npm test` after the review's fixes (video, beats, stems: the worker and the utility processes' piped stderr): 319 of 320; the one failure was the new list's frame of delay in a check, fixed, then `TB_TOPICS=13` 72 pass, smoke 39.
  - Not checked: by hand in a real window; Windows and the Mac; a real page crash.

## 2026-11-27: Show in the side panel: the sections ticked when shown

- **What:** Settings › Layout › "Hide in the side panel" is now "Show in the side panel". Every section is ticked at first, and unticking one puts it away (its shortcuts still work). Before, all were unticked and ticking one hid it.
- **Why:** the owner: "Everything is ON in the beginning, turning it off disables it. Right now you're turning on to hide." Added to 0.4.0 at the owner's call.
- **How:** the setting is still kept as the hidden ones (`layout.hiddenSections`), so a section added later shows and saved settings carry over unchanged. Only the dialog flips: a `set` field may have `inverted: true`, and its boxes then tick the options not in the value, and a change saves the unticked ones.
- **Where:** `src/prefs/fields.js` (`inverted`, its typedef and the comment on field types), `src/ui/pref-fields.js` (`set`), `src/prefs/index.js` (the `hiddenSections` field), `src/features/panel-sections.js` (header), `tests/e2e/13-settings.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=13 npm test` (64 pass, smoke 39), with a new check that every box is ticked at first, and the existing ones (a click on Loop, then Marks, puts them away and saves `["loop"]`, then `["loop","marks"]`; clicking again brings them back, `[]`) passing unchanged apart from their names, plus a check that Loop's box is unticked once it's put away.

## 2026-11-27: No text highlighting in Settings and the other dialogs

- **What:** text in Settings (button labels, the options, the help lines, the tabs) can't be highlighted any more, and neither can text in the other dialogs (From YouTube, Save, the shortcuts) or the popovers. The notification log in Settings › Notifications stays selectable, so a path in a message can still be copied, and so do text fields.
- **Why:** the owner: "text highlighting works on text in the settings. This needs to be turned off", for example inside buttons.
- **How:** the page's `user-select: none` is on `body`, but an open dialog doesn't take it: Chromium starts it again as selectable (the open Settings dialog reported `text`, and so did everything inside it). `dialog, [popover] { user-select: none; }` says it again.
- **Where:** `style.css` (the base rules at the top, next to the `body` and `input, textarea` ones).
- **Verified by:** `npm run check`; a temporary probe in topic 13 (removed afterwards) read `getComputedStyle(...).userSelect` with Settings open. Before the fix: `text` for the dialog and everything in it. After: `none` for every dialog and popover and all of Settings' text, leaving `text` only for its checkboxes, radios and sliders, which have no text. `TB_TOPICS=13 npm test` passed with the probe (63, smoke 39). Not checked: dragging across the text by hand in a real window.

## 2026-11-27: [ sets the loop start at the start point

- **What:** `[` (Loop start) puts the loop's start at the start point, the green line where Space plays from next, instead of at the cursor. While playing, or after pausing, that's where you started listening, so `[` then `]` loops what you just heard. Paused after a click, the two are in the same place, so nothing changes there. `]` still puts the end at the cursor. The shortcuts list says "Loop start, at the start point".
- **Why:** the owner: "When setting the loop start shortcut, make that from the start point, not from the play head." Added to 0.4.0 at the owner's call.
- **How:** `setLoopStart` takes `startPoint()` (the start point as shown, with "from the top after the end") instead of `player.transport.position`. It still snaps onto a beat close by and keeps the loop's end if it's after the new start, otherwise the end of the track.
- **Where:** `src/features/playback.js` (`setLoopStart`), `src/app.js` (the `SHORTCUTS` table), `docs/glossary.md` (Loop).
- **Verified by:** `npm run check`. The e2e checks that press `[` (topics 03, 06, 16, 20, 23) click first, which moves the start point there too; they weren't run. Not checked: by hand in a real window.

## 2026-11-21: Right-click menus: loop a region, save the loop as a region

- **What:** right-clicking now opens a menu of what you can do with what you clicked. The first two items:
  - **Loop this region**, on a region's bar in the marks lane or its row in the marks list. The loop becomes the region and turns on; paused, the cursor goes to the region's start, and the region is selected.
  - **Save the loop as a region**, on the loop on the waveform or on the loop chip ("↻ 0:08–0:11"). A new region with the loop's times is added and selected, with the usual next name. If a region with those exact times is already there, that one is selected instead and nothing is added. A notification says which.

  The menu opens where you clicked, or by the focused item with Shift+F10 or the Menu key. ↑ / ↓ move through it, Esc or a click elsewhere closes it, and while it's open the app's keys wait. A right-click on anything else (a point, the waveform outside the loop) does nothing, as before.

- **Why:** the owner: "ability to make a region out of a loop, and loop a region. We need to implement a more general right clicking menu for stuff like this." It's added to 0.4.0 at the owner's call, designed fresh (not from the rejected `backup/testing-2026-10-12` work), with just these two items for now. More can come one at a time; the ideas are in the scratchpad and the assistant's notes.
- **How:**
  - **`src/ui/context-menu.js`** (new): one `#contextMenu` popover, filled on each right-click.
    - Features add providers with `addContextMenu(provider)`. A provider gets the `contextmenu` event and returns its items (`{ label, keys?, run }`) or `null`, and the first to answer wins. An unanswered right-click isn't `preventDefault`ed.
    - It opens at a 0×0 anchor (`#contextMenuAnchor`, anchor name `--context-menu`) moved to the pointer, or under the focused element from the keyboard. The existing `.menu` CSS (`position-area`, `position-try-fallbacks`) flips it at the window's edges.
    - **On Linux and a Mac, `contextmenu` comes with the press of the right button,** and the release that follows counted as a click outside the popover and closed it at once. So while the right button is held, the menu opens on its release (`openWhenLetGo`). The first test run caught this.
    - `moveFocus` is exported from `ui/menu.js` and shared. `isContextMenuOpen()` joins `keysBlocked` in `app.js`.
  - **`src/features/marks.js`:**
    - `loopRegion(region)`: `setLoopRegion` and a seek when paused, as `moveLoopBy` does;
    - `saveLoopAsRegion()`: `marks.addRegion`, or the region already there, within 1 ms;
    - their providers in `bindContextItems()`: a region by `#marksLane [data-mark-id]` or `#marksList .mark-row[data-id]`; the loop by `#loopInfo`, or `#waveform` with `player.waveform.timeAtClientX` inside the loop. marks.js now imports `getLoopRegion` and `setLoopRegion` from `features/playback.js`, which imports nothing from marks.js.
- **Where:** `src/ui/context-menu.js`, `src/ui/menu.js`, `src/features/marks.js`, `src/app.js` (wiring, the header's FILES and COMMON CHANGES), `index.html`, `style.css` (Menus), `docs/glossary.md` ("Right-click menu"), `tests/e2e/14-marks.cjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (483 pass); `TB_TOPICS=03,14 npm test` (101 pass, smoke 39 pass), then `TB_TOPICS=14` (48 pass). New in topic 14, with real right-clicks (the button pressed, then let go):
  - on a region in the lane, the menu has just "Loop this region", which loops 2–5 s, on, with the cursor at 2 s and the region selected;
  - the same from its row;
  - a point: no menu;
  - inside the loop on the waveform, "Save the loop as a region" adds an 8–11 s region, selected; from the loop chip again, nothing more is added;
  - outside the loop: no menu;
  - while it's open, M adds no point, and Esc closes it;
  - Shift+F10 in the region's row opens it by the row, its item focused.

  Before `openWhenLetGo`, four of those failed because the menu closed on the release. Screenshots looked at: `context-menu.png` (dark) and `context-menu-light.png`. Not checked: a Mac and Windows; by hand in a real window.

## 2026-11-20: Checks for closing after a failed save and for an unneeded stems copy; stale copies go at start

- **What:**
  - An installed EarBee removes earlier runs' stems copies that nothing names as it starts. Before, they went only after the next change that wrote the last session.
  - New end-to-end checks for two fixes that had been left to reading the code: closing a song whose Save As fails, and a stems copy that the project made unneeded.
- **Why:** the owner asked why those had been left unchecked; both could be tested after all. The clear-up at start came up while planning the packaged check.
- **How:**
  - `electron/main.js` calls `sessions.tidy()` once, in a packaged EarBee (which holds the lock), after creating the store.
  - **The harness** (`tests/e2e/harness.cjs`):
    - `askToClose()` sends the page `project:save-then-close`, as `guardClose` does after Save, and `closeReplies` records what the page answers (`close`, `save-failed`);
    - `setStemCopyDelay(ms)` slows each stem kept for the last session (it wraps `sessions.addStem`).
- **Where:** `electron/main.js`, `tests/e2e/harness.cjs`, `tests/e2e/24-autosave.cjs`, `tests/e2e/23-last-session.cjs`.
- **Verified by:** `npm run check`. `TB_TOPICS=24 npm test` (24 pass): Save As failing on close answers `save-failed`; canceled, nothing; saved, `close`; a project that can't be written, `save-failed`. `TB_TOPICS=23 npm test` (32 pass): stems being copied slowly, playback started, the song saved as a project meanwhile, then paused. The copy stops, no new stems file is left, and the session names the project's stems. With `wanted()`'s new condition taken out for one run, that check failed: the session named a second copy (`"file"`) and a new file appeared. The earlier song's copy stays this window's until it closes, as it did before.
  - The full `npm test` after "Don't save spares other windows" had one failure, in topic 06 ("wheel on the minimap scrolls, doesn't zoom": the check waits a fixed 250 ms for the view to move back). Nothing that day touched the waveform, and `TB_TOPICS=03,04,05,06` passed three times out of three: a flaky check.
  - **A packaged build** (`npm run build:linux`; its smoke test 39 pass), started by a script with a temporary settings folder (`--user-data-dir`):
    - a stray stems file put there before the start was gone right after it;
    - started a second time with the same folder, it quit after 1.5 s with exit code 0, while the first kept running with one more window (`xdotool`, counting windows titled EarBee: 3 → 4).

    Not checked: copying the old ScriBee settings only once the lock is held (that copy is skipped with `--user-data-dir`, so it needs the real settings folder); "Restart and update now" with the lock released, which needs the two-build update test in docs/maintaining.md.

## 2026-11-20: The last session: Don't save spares other windows; no stray stems copies

- **What:** five more fixes from the second code review:
  - **Don't save in one window can't wipe another window's last session.** Before, if the closing window's latest write hadn't reached the disk yet, Don't save could rewrite or forget another window's session, unsaved work and stems included.
  - **A window closed in the middle of a stems copy leaves nothing behind.** Before, the part being written could come back as a stray file after the clean-up.
  - **A stems copy that the project has made unneeded stops.** If the project saved the stems while the copy was waiting for playback to stop, the session used to name a second copy, hundreds of MB.
  - **Stems copies from an earlier run go at once** in an installed EarBee, which is the only one using its folder, instead of staying for a day. (`npm start` keeps the day, as it may run beside the installed one.)
  - **The welcome screen:** "Pick up where you left off" no longer sits under the list's top fade.
- **Why:** the second `/code-review medium`; the owner said to fix everything it found.
- **How:**
  - **`electron/session-store.js`:**
    - `onDisk` (replacing `lastWriter`) is the window whose write last landed, set by `writeFile(data, final, owner)` after the rename. A queued write from a `discarded` window doesn't land, and windows stay discarded after closing (a write of theirs may still be queued);
    - `closed(id)` removes a copy's `.tmp` after `stems.done`, and `endStems` throws "isn't wanted any more" (removing the `.tmp`) if the copy left `writing` while it waited;
    - `createSessionStore(…, { alone })`: when `alone()`, `tidy()` deletes any stems file nothing names. `main.js` passes `app.isPackaged`, since a packaged EarBee holds the lock.
  - **`src/features/project/last-session.js`:** `copyStems`'s `wanted()` is also false once `named` has the copy's revision (the project's stems).
  - **`style.css`** (Welcome screen): `.welcome-below` has 16 px of padding on top, the fade's height, and a 20 px margin. `.welcome-recent` has no margin of its own.
- **Where:** `electron/session-store.js`, `electron/main.js`, `src/features/project/last-session.js`, `style.css`, `tests/unit/session-store.test.mjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (483 pass). New in session-store:
  - Don't save before that window's write lands leaves another window's session as it was;
  - a window closed during an append leaves nothing, and its `endStems` rejects;
  - when alone, an earlier run's unnamed stems file goes at once.

  The older abandoned-copy test now waits for the removal. `TB_TOPICS=02,21,22,23 npm test` (191 pass, smoke 39 pass). `welcome-recent.png` and `welcome-recent-small.png` were looked at. Not checked: the copy stopping once the project has the stems (timing); `alone` in a packaged build.

## 2026-11-20: Saving: a Save dialog holds nothing up; a late save leaves the next file alone

- **What:** five fixes from a second code review, of the day's saving and closing work (`f70a24e`, `08d5c3a`, `d35cf71`):
  - **A Save dialog left open in one window no longer holds up other windows' saves.** Since saves go one at a time, one window's Save dialog made every other window's save, and its closing, wait for it.
  - **A save that ends after another file has opened leaves that file alone.** If you pressed Ctrl+S on a big project and then opened another song with Don't save while it was still writing, the song took the project's name and place. The next Ctrl+S then wrote the song over the project. This was there before today's work.
  - **Closing a song whose Save As fails asks Save / Don't save / Cancel,** instead of just staying open. Canceling Save As still just keeps the window open.
  - **A second EarBee started while one is running quits before touching the settings folder.** It used to copy the old ScriBee settings first.
  - **Tests:** topic 24 makes its folder writable again whatever happens, so a failed run doesn't break the next.
- **Why:** a `/code-review medium` of the day's three commits; the owner said to fix everything it found.
- **How:**
  - `electron/project-files.js`: `save()` asks where (`dialogs.save`) before joining the queue (`saving`), so only the writing (`saveNow`) waits its turn; `sourceOf()` is shared by both.
  - `src/features/project/index.js`: `sessionNumber` counts the sessions started (`startMediaSession`, `loadProject`); `writeNow` leaves `session` alone if it changed during `bridge.save`. `askSaveAs()` says how Save As ended ("saved", "canceled", "failed"); `saveProjectAs()` keeps its true/false. The save-then-close handler calls `bridge.saveFailed()` on "failed", and when the project can't be written.
  - `electron/main.js`: `anotherIsRunning` is worked out before `adoptOldSettings()`, which runs only if this EarBee is the one.
  - `tests/e2e/24-autosave.cjs`: `readOnly(work)`, with `try/finally`, and a `chmod` back before the folder is emptied.
- **Where:** `electron/project-files.js`, `electron/main.js`, `src/features/project/index.js`, `tests/unit/project.test.mjs`, `tests/e2e/24-autosave.cjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (480 pass; new: a save to a given file finishes while another's Save dialog is still open, and that one then answers canceled). `TB_TOPICS=16,24 npm test` (66 pass, smoke 39 pass), with a new check in 24: with autosave off and a 4 s save, Ctrl+S, a change, then a song opened with Don't save. After the save, the title is the song's, Ctrl+S asks where to save it, and the project still has what was saved. With the fix taken out for one run, that check failed as the review said (the song became `late.ebee` and wrote over it with 0 marks). Not checked: closing a song whose Save As fails (no closing window in the harness; the main side is in `close-guard`); the order of the lock and the old settings, which needs a packaged build.

## 2026-11-20: The welcome screen's recent files scroll by themselves

- **What:** on the welcome screen, the bee, the title and the drop zone always stay in the same place, however many recent files and projects there are. The last session ("Pick up where you left off") and the recent files fill the room below. When they don't fit, they scroll on their own, with softly faded edges, and **Clear recent files** scrolls with them. Before, the whole screen was centred, so more recent files pushed the bee and the drop zone up, and a long list scrolled the whole screen. In a short window (under 720 px) the bee is smaller, now with or without recent files, so nothing moves when they're cleared. Only a window too short for the drop zone itself scrolls the whole screen.
- **Why:** the owner, for 0.4.0: "make the recent files window on the welcome page scrollable by itself, so that the rest of the UI elements stay where they are initially."
- **How:**
  - **`index.html`:** the last session and the recent files are inside a new `.welcome-below`.
  - **`style.css`**, "Welcome screen":
    - `.welcome` is the viewport's height and scrolls only if the content overflows it;
    - `.welcome-content` fills that height. Its `::before` (`flex: 1`) is the room above the bee, and `.welcome-below` (`flex: 3`, `min-height: 0`, `overflow-y: auto`) the room below, so the card's place doesn't depend on what's in the lists;
    - `.welcome-below` keeps a 24 px gap under the card outside its scrolling, fades its ends with a `mask-image`, keeps its rows out of the fades with padding and `scroll-padding`, and keeps the lists centred with `scrollbar-gutter: stable both-edges`;
    - the short-window bee rule no longer depends on recent files being shown (and leaves the loading screen's bee alone).

  The welcome animations are unchanged: the new box is the content's fourth child, as the lists were.

- **Where:** `index.html` (`.welcome-below`), `style.css` (Welcome screen), `tests/e2e/22-recent.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=02,22 npm test` (88 pass, smoke 39 pass). New in topic 22: with 16 entries the drop zone is where it was with none (within 1 px), the lists' box scrolls, and the screen doesn't. The small-window checks (the last entry and Clear can be scrolled to, nothing sideways, long names cut short) still pass inside the new box. Screenshots looked at: `welcome.png` (no lists), `welcome-recent.png` (1200×800, with the last session) and `welcome-recent-small.png` (900×640, scrolled to the end). Not checked: a real window by hand, the light themes.

## 2026-11-20: The last session: the right stems, Don't save forgets, one EarBee at a time

- **What:** fixes to "Pick up where you left off", found by the same code review:
  - **The right stems come back.** If you opened another song or project while the last one's stems were still being copied for the session, the next start could play the old song's stems over the new one. A copy now stops when another file opens, and throws away what it wrote.
  - **The stems copy waits while you play,** instead of carrying on with each stem's few MB.
  - **No half-written copies left behind:** a copy that stops, or a window closed during one, deletes its file at once. Before, it stayed for up to an hour.
  - **Ctrl+S with nothing to save keeps your place.** Before, Reopen then said the project "was saved since" and opened it at the start.
  - **Don't save means it** (the owner's call). Closing a window with Don't save no longer brings the thrown-away changes back on the next start. A project is offered as it was last saved; a song never saved isn't offered.
  - **One EarBee at a time.** Starting EarBee while it's running opens another window in the one running, as it would in most apps. Before, two EarBees could share the settings folder, and one could delete the other's stems copy. `npm start` isn't affected: it runs beside the installed EarBee as before.
- **Why:** the `/code-review medium` of `dev` (2026-11-20). The owner chose that Don't save forgets, and one EarBee with more windows over only sparing another EarBee's files.
- **How:**
  - **The copy** (`features/project/last-session.js`): `sessionStarted()` counts the sessions (`sessions`). `copyStems(revision, session)` checks that count and the stems' revision before each stem and before `endStems`, and waits while playing (`untilPaused`). Any copy that doesn't end calls `bridge.abortStems`. `projectSaved()` clears `lastWritten`, so the session is written again with the project's new time.
  - **The store** (`electron/session-store.js`):
    - `abortStems` (`session:stems-abort`) drops the copy being written and deletes its `.tmp`; `closed(id)` deletes that window's too;
    - `tidy()` deletes at once only the stems files this process `made`; any other unnamed file only once it's a day old (`OTHERS_KEPT_MS`), since it may be another EarBee's (`npm start`);
    - `discard(id)` ignores that window's later writes, including the final one as it closes. If the last session is that window's, it writes it again with no sections, no stems and `unsaved: false` for a project, and forgets it for a song.
  - **Closing:** `guardClose`'s `onDiscard` (main.js) calls `sessions.discard`.
  - **One EarBee** (`electron/main.js`): a packaged EarBee takes `app.requestSingleInstanceLock()`. If another has it, this one quits (`anotherIsRunning`), and the one running opens a window (`second-instance`). The lock is released before "Restart and update now", because the AppImage updater starts the new version while the old one is still quitting (`AppImageUpdater.doInstall`).
  - AGENTS.md › Test builds: quit the installed EarBee before starting a test build, or it only opens a window of the installed one.
- **Where:** `src/features/project/last-session.js`, `electron/session-store.js`, `electron/preload.js` (`session.abortStems`), `electron/main.js`, `AGENTS.md`; tests in `tests/unit/session-store.test.mjs` and `tests/e2e/23-last-session.cjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (479 pass). Five new in session-store: abort and a closed window leave nothing; another EarBee's finished file stays for a day, then goes; Don't save forgets a song and ignores the final write; it keeps a project as saved, with nothing over it; Don't save in another window leaves the last session alone. `TB_TOPICS=21,23,24 npm test`, then `TB_TOPICS=21,23` (103 pass) and `TB_TOPICS=23` alone (31 pass), smoke 39 pass each time. The new e2e check: Ctrl+S with nothing unsaved, then Reopen, comes back to the same place with no "saved since". Topic 23's first check now reloads before forgetting the session (a page with a file open keeps it as it goes). **Not checked:**
  - the stems copy stopping for another file, and waiting while playing, by a test (too timing-bound; checked in the code);
  - one EarBee at a time, and an update's restart with the lock: both need a packaged build, by hand;
  - Don't save end to end (the harness has no closing window; unit tests only).

## 2026-11-20: Saves wait for each other; a project that can't be saved can still be left

- **What:** fixes to saving, found by a code review of "Save projects automatically" before it reached `testing`:
  - **A change made while a project is saving stays unsaved.** Before, if you added a mark while a project was saving itself (a project with the video inside takes seconds), the • went away as if the mark had been written. It wasn't, and closing didn't ask. Now the • stays and it saves itself a moment later.
  - **Two saves never write the same project at once.** Ctrl+S, opening another file or closing during a save by itself now waits for that save. Before, with the media inside, the second save could copy the video from the wrong place in the file and leave the project's video broken.
  - **A project that can't be saved can still be left.** With autosave on, closing and opening another file save without asking. If that save fails (a full disk, an unplugged stick, a read-only folder), they now ask Save / Don't save / Cancel after all. Before, the window wouldn't close and another file wouldn't open.
  - **A mark's name still being typed is kept** when another file opens or the window closes, with autosave on or off. Before, it was lost: it didn't count as a change until its field was left.
- **Why:** a `/code-review medium` of `dev` (2026-11-20) found these; the owner asked for them to be fixed before trying the features by hand.
- **How:**
  - **The page** (`features/project/index.js`): `writeProject(where, options)` joins a queue (`saveQueue`, `savesGoing`) and its work is `writeNow`. `OPEN_PROJECT` saves the project where it is when its turn comes; Save As passes `{ file: null, embed }`. `writeNow` takes `captureProject()` and `dirtyingState()` together, and `markSaved(state)` records what was written, not what is open after the save. `autosaveWaits` waits for any save going (`savesGoing`). `commitTyping()` sends the focused text field its `change` before every save and at the start of `confirmUnsaved`. `confirmUnsaved` falls back to `bridge.confirm` when its quiet save fails. The save-then-close handler calls `bridge.saveFailed()` when the project can't be written (not when Save As is canceled).
  - **The main process** (`electron/project-files.js`): `save()` runs one save at a time (`saving`, `saveNow`), whichever window asks. `guardClose` listens for `project:save-failed` and asks Save / Don't save / Cancel; Save sends `project:save-then-close` again. It also takes `onDiscard`, called on Don't save, for the last session.
  - `electron/preload.js`: `project.saveFailed()`.
- **Where:** `src/features/project/index.js`, `electron/project-files.js`, `electron/preload.js`; tests in `tests/unit/close-guard.test.mjs`, `tests/e2e/24-autosave.cjs` and `tests/e2e/harness.cjs` (`setSaveDelay`: each project save starts that much later).
- **Verified by:** `npm run check`; `npm run test:unit` (474 pass, four new in close-guard: Don't save calls `onDiscard`; a failed save asks, and Don't save closes; Cancel stays open and Save sends again; another window's failure is ignored); `TB_TOPICS=16,24 npm test`, then `TB_TOPICS=24 npm test` after the typed-name fix (21 pass, smoke 39 pass). The new e2e checks, with each save starting 1.5 s late: a mark added during a save keeps the • and saves itself next; Ctrl+S during a save of a project with its media inside leaves a project that opens with every mark and its whole 20 s; a name being typed is in the file after another file opens; in a read-only folder, opening another file asks, and Cancel stays. Not checked by hand in a real window yet; closing is checked by the unit tests only.

## 2026-11-20: Save projects automatically (a setting)

- **What:** Settings › General has "Save projects automatically", off at first. With it on, an open project saves itself, as Ctrl+S would, 2 s after the last change, quietly: no "Project saved", the • going away says it. Projects with the song or video inside save themselves too.
  - **Not while playing:** it waits, and saves once playback pauses or stops. Nor while a mark's name is being typed (once it's in), or while the stems are being separated (once they're ready).
  - **Closing** saves without asking, and so does opening another file.
  - **A song never saved as a project** isn't saved (that takes Save As once) and is asked about as before.
  - **A save that fails** says so once. It isn't tried again until something changes, and that failure isn't shown again until a save has worked.
  - The last session ("Pick up where you left off") works as before, with the setting on or off.
- **Why:** the owner, for 0.4.0's autosave item: "We can just make it a setting." The owner chose to save the project file itself, never while playing (a save copies the stems, about 36 MB with six, and the media if it's inside), for every project, and closing without asking.
- **How:**
  - **The page:** "Saving by itself" in `features/project/index.js`. `checkDirty` schedules `autosaveNow` after `CONFIG.project.autosaveDelay`, and each change starts the wait again. `autosaveNow` waits (tries again a moment later) while playing, while a text field has focus, during a save or the Save As dialog, and while `stemsStage()` is downloading, decoding or separating. It saves with `writeProject(path, embedded, { quiet: true })`: no notification, and a name being typed isn't committed.
  - **Failures:** after one, `failedState` (the dirtying state it failed on) stops it trying again until that changes, so a failing save doesn't copy the stems every 2 s. Any save that works clears it.
  - **Opening another file:** `confirmUnsaved` saves instead of asking, for a project.
  - **The setting changing**, or playback stopping, schedules a save (`onPrefsChange`, transport `state`).
  - **Closing:** `guardClose` (`electron/project-files.js`) has a new `autosave` option. With it on, a dirty project (one with a name) gets `project:save-then-close` without the dialog: the page saves, then closes, and a failed save keeps the window open with its error. A song (no name) is asked about as before. `electron/main.js` passes it from `prefsStore.get("general").autosave` (`prefsStore` is now module-level).
- **Where:** `src/prefs/index.js` (`general.autosave`), `src/config.js` (`project.autosaveDelay`), `src/features/project/index.js`, `electron/project-files.js` (`guardClose`), `electron/main.js`; tests: `tests/e2e/24-autosave.cjs` (new), `tests/run.cjs`, `tests/unit/close-guard.test.mjs`, `tests/unit/prefs.test.mjs`; `README.md`, `AGENTS.md`, `docs/glossary.md`, the `src/app.js` header.
- **Verified by:** `npm run check`; the full `npm test` (470 unit, 825 e2e, 39 smoke, all passing).
  - **Topic 24** (17): off at first, and a change then isn't saved; turning it on saves what wasn't; a change saves itself, with no "Project saved"; while playing it isn't saved, and is once paused; a name half typed isn't saved, and is once it's in; a failing save (the folder read-only) is shown once, and saving works again after; a song never saved isn't saved and nothing asks; opening another file saves first, without asking; a project with its media inside saves too and opens again; with the stems being separated (slowed down) it isn't saved, and is, with them, once they're ready; off again, a change waits.
  - **Unit:** `close-guard.test.mjs` (3 new: a dirty project closes after saving without the dialog; a song still asks; a separation running is asked about first); `prefs.test.mjs` (the default).
  - Not checked: closing through the real `guardClose` in a real window (the e2e harness doesn't wire it; the unit test covers it), playback by ear with it on, Windows and the Mac.

---

## 2026-11-20: Pick up where you left off: the last session, kept as you go

- **What:** EarBee keeps what's open as you go: the song or video, the marks, the loop, the sound settings, the beats, the place, the zoom and the stems. On the next start, after quitting or a crash, the welcome screen offers it above the recent files, under "Pick up where you left off". The row shows the name, when it was kept ("today 14:32") and "unsaved changes" if there were any. One click reopens it as it was; × forgets it.
  - **A song never saved as a project** comes back with its marks and settings, and with the • (still unsaved).
  - **A project's file isn't written:** its unsaved changes are kept beside it. Reopening opens the project and puts them back over it, with the •; Save writes them, Don't save leaves the project as it was. If the project was saved since (in another EarBee), it opens as saved and says so.
  - **Stems** are copied once, when they're ready and nothing is playing, and come back without separating again. Stems the project already has aren't copied.
  - A song or project that has gone says so, and the offer stays. Opening another file replaces the last session.
  - Closing still asks Save / Don't save, as before (the owner's choice): this is a safety net, not a replacement for saving.
- **Why:** NEXT-RELEASE-0.4.0's "Autosave, and reopen the last session". The owner chose an offer on the welcome screen (not reopening by itself), a separate copy rather than writing into the project file, keeping the stems (copied once), and keeping the close dialog.
- **How:**
  - **The page** (`features/project/last-session.js`) captures every section (`sections.js`), as a project would, without the stems' bytes: the stems section names them `"project"` (the open project's own) or `"file"` (the copy). It writes 2 s after a change (`CONFIG.session.autosaveDelay`, checked after the same inputs, clicks and keys as unsaved changes, plus marks, beats, pause and jumps), every 30 s while playing (`playingInterval`), and synchronously on `pagehide`. It only writes when the JSON changed. A kill leaves the write before it.
  - **The stems' copy:** once the stems are `"ready"` (the new `stemsStage()` in `features/stems/index.js`) and playback is paused, `whenPrepared()`, then one stem per idle callback (about 6 MB each), so no message is big and playback comes first. Their `revision` (which changes only when new stems are separated) says whether the copy is current; while stems are loading, the section as last kept stands in.
  - **The main process** (`electron/session-store.js`) keeps `last-session/session.json` (written to a temporary file, then renamed) and `stems-<uuid>.bin`. Its writes are asynchronous, one after the other, because the main process also serves the song or video to the page: written synchronously, a write sometimes took it 40–100 ms. Only the final write, as the window goes, is synchronous, and an earlier write still going never lands over it. The page never names a path: the media is looked up from its URL (`mediaFiles.lookup`), and the project is the one that URL belongs to. A saved project now owns its media's URL (`mediaFiles.belongsTo`, called by `project-files.js` after a save), so a session saved with Save As names the project. Reopening a project goes through `projectFiles.open` (its media search and locate dialog), and only the sections that differ from the project's are restored over it, so identical beats or stems don't count as a change or load twice. An older stems copy is deleted once the session no longer names it.
  - **The offer** is `#welcomeSession`, in the recent files' row style; `formatWhen` (`core/format.js`) says when. `bindProject` now resolves once the offer is in place, so the window shows with it.
- **Where:** new: `electron/session-store.js`, `src/features/project/last-session.js`, `tests/e2e/23-last-session.cjs`, `tests/unit/session-store.test.mjs`. Changed: `electron/main.js`, `electron/preload.js` (`window.earbee.session`), `electron/media-files.js` (`belongsTo`), `electron/project-files.js`; `src/features/project/index.js` (`openLastSession`, `restoreChanges`), `src/features/stems/index.js` (`stemsStage`), `src/config.js` (`session`), `src/core/format.js` (`formatWhen`), `src/ui/dom.js`, `src/app.js`, `index.html`, `style.css` ("Welcome screen"); `tests/e2e/harness.cjs`, `tests/run.cjs`, `tests/smoke.cjs`; `README.md`, `AGENTS.md`, `docs/glossary.md`.
- **Verified by:** `npm run check`; the full `npm test` (467 unit, 808 e2e, 39 smoke, all passing).
  - **Unit** (`session-store.test.mjs`, 16): writing and reading, damaged or foreign files, a song that has gone, a project's session and a project saved since, the stems a stem at a time and served back, an older copy deleted, the final write overtaking an earlier one, `formatWhen`.
  - **Topic 23** (30): a song's session after a reload, as it was (speed, pitch, loop, marks, place) with the •; a project with a change not saved (its file byte for byte the same), reopened with the change and the •, then saved; a project saved since; a song gone; ×; a new file replacing it; stems copied once, not again for a mix change, and back without separating. While playing, a write takes the page 0.2–0.8 ms (9.4 ms at most with the main process's answer), with no long task.
  - **The smoke test**, through the real `main.js`: a mark added, the app killed (SIGKILL), and on the next start the offer, and Reopen bringing the mark back.
  - Topic 22's selectors now look only in the recent files (the offer has rows of the same kind).
  - The screenshot `last-session-offer.png` was looked at. Not checked: a real window by hand (`npm start`), Windows and the Mac, two EarBee windows at once (the last to write wins, by design).

---

## 2026-11-18: A video downloaded below the chosen quality says so

- **What:** when a downloaded video's picture is less tall than the quality chosen, its notification says what it got: "Downloaded “…” at 480p, the best this video has". Otherwise it's as before.
- **Why:** the owner: someone might be confused about why their video is lower quality than the one they chose. Asked whether yt-dlp can tell a video's best quality: not from a search (its results don't carry formats), only with one more request per video, 1–3 s each. The owner chose to say it once the video is downloaded, which costs no extra requests, over saying it in each result card.
- **How:**
  - yt-dlp is also asked to print `before_dl:[tb-height] %(height)s` for each part; the sound part prints "NA". `fetchParts` keeps the tallest, and it goes back as `height` in the download's result.
  - `downloadLink` compares it with the quality chosen for that download.
  - The fake yt-dlp prints the height too: as tall as `-f` asks, at most 1080p, or 480p for `https://fake.test/small`.
- **Where:** `electron/downloader.js` (`fetchParts`, `download`, the `download:start` handler), `src/features/download.js` (`downloadLink`, the `DownloadResult` type), `tests/fake-yt-dlp.cjs`, `tests/e2e/09-downloads.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=03,09,13 npm test` (451 unit, 176 e2e, 33 smoke, all passing). New checks: `/small` as video at 1080p says "at 480p, the best this video has"; `/song` at 1080p says only "Downloaded …". Not checked: the real yt-dlp's `%(height)s` for each part of a real YouTube video. It's yt-dlp's documented field for a format's height, but no real download was run.

## 2026-11-18: Searching shows it's busy: a turning ring, and Show more says "Loading more…"

- **What:** in From YouTube, "Searching YouTube…" (and the downloader's setup line before a first search) has a small turning ring before it. Show more stays where it is while the next page comes, turns into "Loading more…" with the same ring, and can't be clicked again. If that page fails, the button says "Couldn't load more. Try again", with the reason as its tooltip, and a click tries again. With reduced motion, the ring stands still.
- **Why:** the owner: a click on Show more gave no feedback, which was confusing. Show more hid itself, and "Searching…" was shown on the line above the results, scrolled out of view by then. Then: the same ring for "Searching YouTube". The first build's ring didn't turn: the page's rule that stops every animation not marked `!important` (style.css, section 1) stopped it too.
- **How:** `showMoreState` ("ready", "loading", "failed") in `searchFor` for pages after the first. `showStatus` gains the kind "busy" (class `loading`). One `::before` ring for both, `search-turn` marked `!important`, and listed in the reduced-motion block.
- **Where:** `src/features/download.js` (`showMoreState`, `showStatus`, `searchFor`); `style.css` ("Searching (in the download dialog)", the reduced-motion block in section 4, and the list in section 1's comment); `tests/e2e/09-downloads.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=03,09 npm test` (111 e2e, 33 smoke, all passing). New checks: Show more goes through "Loading more… (disabled)" and back to "Show more"; while searching, the status line's ring has the `search-turn` animation. Not checked: the ring in a real window, by eye.

## 2026-11-18: More room above the welcome screen's recent files

- **What:** the recent projects and files sit 36 px below the welcome screen's drop zone, instead of 8 px.
- **Why:** the owner asked for more margin between the drop zone's dashed border and "Recent projects". The gap had shrunk when the welcome screen's message line went (it sat between them; "Notifications in one place" below).
- **How / where:** `.welcome-recent`'s `margin-top` in `style.css` ("Welcome screen").
- **Verified by:** `npm run check`; `TB_TOPICS=22 npm test` (58 e2e, 33 smoke); the screenshot `welcome-recent.png` was looked at.

## 2026-11-18: Video quality chosen in From YouTube

- **What:** the From YouTube dialog has a quality picker (480p to 2160p) at the right of "Get". It starts on Settings › Downloads › Best video quality each time, and a choice there is for that download only: the setting doesn't change. It's off while Audio is chosen, and the Video tile's "up to …p" follows it. The setting's help says so.
- **Why:** "choose download quality from the youtube download menu", in NEXT-RELEASE-0.4.0's list for the app. The owner wants it in the dialog, with Settings keeping the default.
- **How:**
  - `VIDEO_HEIGHTS` is now exported from `src/prefs/index.js`, so the setting, the picker and the main process share one list.
  - The chosen height goes with the download: `downloadLink(url, kind, maxHeight)` → `earbee.download(url, kind, maxHeight)` → `download:start` → `downloader.download(url, kind, onProgress, { maxHeight })`.
  - The main process uses the height only if it's in `VIDEO_HEIGHTS`, because it goes into yt-dlp's format string. Anything else falls back to the setting, as before.
- **Where:** `src/features/download.js` (`showQuality`, `chosenHeight`), `src/prefs/index.js`, `src/ui/dom.js`, `index.html` (`#downloadQuality`), `style.css` (`.download-quality`), `electron/preload.js`, `electron/downloader.js` (`download`, the `download:start` handler); tests: `tests/e2e/13-settings.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=03,09,13 npm test` (451 unit, 172 e2e, 33 smoke) and `TB_TOPICS=03,13 npm test` after the picker's style (116 e2e, 33 smoke), all passing. The new checks: the picker starts on the setting (720p); it's off for audio; 1440p chosen changes the Video tile and asks yt-dlp for `height<=1440` while the setting stays 720p; the dialog starts on 720p again; a height the page sends that Settings doesn't offer (123) gives the setting's. The screenshot `download-quality.png` was looked at. Not checked: a real YouTube download at a chosen quality.

## 2026-11-18: Search history in From YouTube

- **What:** while the From YouTube dialog's box is empty, it lists the searches made lately: the words and the site (YouTube or SoundCloud), newest first. One click searches them again on that site. × removes one, and Clear removes them all. ↓ from the box goes into the list, and ↑ from its first row comes back. Typing hides the list and brings back the results, which were kept. It keeps the newest 20, between runs. The same words on the same site (spaces and case aside) move to the top instead of showing twice.
- **Why:** "history for youtube search", in NEXT-RELEASE-0.4.0's list for the app. The owner chose: past searches only (Open recent already lists downloads), shown while the box is empty, the newest 20 kept between runs.
- **How:**
  - A search is kept once it has answered (`searchFor`, page 1), even with no results. A failed or stopped one isn't.
  - The list is plain data (`core/search-history.js`: `addSearch`, `removeSearch`, `parseHistory`), stored as JSON under `earbee.searchHistory` (`ui/storage.js`). When it's read back, an entry for a site that's no longer in `SEARCH_SOURCES` is left out.
  - `updateSearchMode` shows the list. While the list shows, a CSS rule hides the rest of `.youtube-results`, so the results come back unchanged.
  - A row sets the box and the site (remembered as `downloads.searchSource`, as the picker does), then searches.
- **Where:** `src/features/download.js` ("Search history"), `src/core/search-history.js`, `src/config.js` (`search.historyMax`), `src/ui/dom.js`, `index.html` (`#searchHistory`), `style.css` ("Searching (in the download dialog)"), `docs/glossary.md`; tests: `tests/unit/search-history.test.mjs`, `tests/e2e/09-downloads.cjs`.
- **Verified by:** `npm run check`; `TB_TOPICS=03,09 npm test` (451 unit, 109 e2e, 33 smoke, all passing). The new checks: no history at first; after the searches, newest first, with sites, without the failed or stopped ones; ↓ / ↑; a click searching again on its site and moving it to the top; emptying and typing; ×; Clear. The screenshot `search-history.png` was looked at. Not checked: a real search through yt-dlp, in a real window.

## 2026-11-18: Notifications in one place, with a log

- **What:** every message EarBee shows (a file opened, a project saved, a download, the stems ready, a notice, an error) appears in the same stack, with the same look, at the transport's top right corner. It follows the transport in every layout: the side panel left or right, big video's compact bar, smaller windows. On the welcome screen it's in the window's bottom-right corner.
  - A confirmation fades after 4 s. A notice or an error stays until it's closed (×) or the next one takes its place; there's only ever one. A small mark tells the kinds apart: a tick, an "i", or a red "!".
  - A click anywhere on any card removes it at once, with no fade.
  - **Settings › Notifications** (a new tab) lists every message shown, newest first, with its time and detail (a path can be selected and copied). It's kept between runs (the newest 200) and has a Clear button. Confirmations turned off in Settings › General are still logged there.
  - A new version is also said once in the stack ("EarBee X is downloaded", or "is out" on a Mac), beside the pill.
- **Why:** NEXT-RELEASE-0.4.0's "Notifications rebuilt": messages showed up in weird places. Confirmations floated at the bottom centre of the window, off-centre with the side panel and over the picture in big video. Errors and notices were a small red or grey line next to the time, or under the drop zone on the welcome screen. The owner chose the corner above the transport, and that a notice or an error stays until closed. They added the instant click and the log.
- **How:**
  - `ui/toast.js` is the one place: `notify` (done) and `showMessage` (notice, error; empty text clears, as before). It no longer imports `ui/dom.js`, which now delegates `showNotice`, `reportError` and `clearMessage` to it, so no caller changed.
  - The stack, `#notices`, is placed with CSS anchor positioning on `.transport` (`anchor-name: --transport`). The fallback values in `anchor()` put it in the window's corner when the transport isn't shown.
  - The log is plain data (`core/notification-log.js`: `appendEntry`, `parseLog`), stored as JSON in the browser's storage under `earbee.notificationLog` (`ui/storage.js`). Its length is `CONFIG.notifications.logMax`.
  - The Settings tab isn't a prefs section: `features/settings.js` adds it after the sections (`addTab`), with its panel from `features/notification-log.js`, which redraws on `onLogChange`.
  - Removed: `#message`, `#welcomeMessage` and their `.message` / `.welcome-message` styles.
- **Where:** `src/ui/toast.js`, `src/ui/dom.js` ("Errors and notices"), `src/core/notification-log.js`, `src/features/notification-log.js`, `src/features/settings.js`, `src/features/updates.js`, `src/config.js` (`notifications.logMax`), `src/prefs/index.js` (the switch's help); `index.html` (`#notices`, the `i-bell` icon); `style.css` ("Notifications (ui/toast.js)", the notification log in "Settings dialog", `anchor-name` in "Transport bar"); `docs/glossary.md`, `README.md` and the `src/app.js` header. Tests: `tests/preload.cjs` (`__message()`, `__stackPlace()`), `tests/e2e/harness.cjs` (`toasts()` reads only the stack), topics 02, 07, 08, 09, 13, 16, 19, 20, 21 and 22 read the stack instead of the message line, and `tests/unit/notification-log.test.mjs`.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (443 pass);
  - `TB_TOPICS=01,02,03,04,05,06,07,08,09 npm test` (389 e2e, 33 smoke) and `TB_TOPICS=03,13,16,19,20,21,22 npm test` (297 e2e, 33 smoke), all passing. New checks: the stack's place with the panel right and left, in big video and on the welcome screen; the order and kinds; a notice replacing an error; a click removing a card in the same frame; the fade; the log newest first, live, trimmed to 200, cleared, and kept over a reload.
  - The screenshots `notifications.png`, `notification-log.png` and `welcome-error.png` were looked at.
  - Not checked: a real window (`npm start`) and the video window by hand.

## 2026-11-17: "macOS 13 or later" where the Mac downloads are offered

- **What:** the release notes, the README, earbee.org's Mac card and its FAQ say the Mac downloads need macOS 13 (Ventura) or later. The published 0.3.2 release's notes were changed by hand to say so too.
- **Why:** the first Intel Mac user had macOS 11.7, and macOS refused to open EarBee ("minimum macOS 13.0"). Nothing said so before the download. The minimum comes from Electron (44): Electron 38 dropped macOS 11, and later versions raised it to 13. It applies to Apple Silicon too, and it applied to 0.2.0 (the same Electron).
- **How:** text only. Supporting older macOS would mean building the Mac app on Electron 37 or older, which no longer gets security fixes: not done.
- **Where:** `.github/workflows/release.yml` (the notes' Mac line), `README.md`; EarBee/earbee.org: `index.html` (the Mac card), `_data/faq.json`.
- **Verified by:** `npm run check`; the site's `npm run check`, `npm run build` and `node scripts/seo/check.cjs`; the live release notes read back.

---

## 2026-11-17: Version 0.3.2

- **What:** EarBee 0.3.2, with one change: a download for Intel Macs again, `mac-x64.dmg`, beside the Apple Silicon one (details in "Intel Macs again" below). On an Intel Mac, the beats come from the simple beat finder, and the Stems part of the Mixer offers no separating.
- **Why:** someone asked for an Intel Mac build; the owner wants it in every release from now on.
- **How:** `npm version 0.3.2 --no-git-tag-version`; `testing` and `main` moved up; the tag `v0.3.2` builds the draft release. The website's second Mac button goes live with it (EarBee/earbee.org, `main` moved up to `draft`).
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** the full `npm test` on these files, before the commit: 438 unit, 748 end-to-end, 33 smoke, all pass. The draft release's files, its mac-intel-check and its AppImage are checked after the tag, before publishing.

---

## 2026-11-17: Intel Macs again

- **What:** from 0.3.2, each release has a Mac download for Intel Macs again, `EarBee-…-mac-x64.dmg`, beside the Apple Silicon one. On an Intel Mac, EarBee finds the beats with the simple beat finder (no beat model), and the Stems part of the Mixer offers no separating: it says "Separating stems isn't available on this computer." A project's saved stems still load and play there, since they need no model.
- **Why:** someone asked for an Intel Mac build. Intel was dropped in 0.3.0 ("No more Intel Mac builds", 2026-11-06) because ONNX Runtime has no Intel Mac build, and nothing could be tried on an Intel Mac. The owner wants it back for every release, without the release workflow getting in the way when GitHub's Intel machine goes away.
- **How:**
  - **Building:** `build.mac.target` builds `arm64` and `x64`. The one Mac job in the release workflow makes both `.dmg`s, their `.blockmap`s and one `latest-mac.yml` listing both. Two Mac jobs would have uploaded two artifacts named `earbee-macOS` and two `latest-mac.yml`s.
  - **Trying it:** a new job, `mac-intel-check`, on GitHub's Intel Mac machine (`macos-15-intel`), mounts the x64 `.dmg` and runs the smoke test against it. On a Mac the app stays open when its window closes, as Mac apps do, so there the smoke test checks that instead of the app quitting, then quits it (`session` in `tests/smoke.cjs`; it had never run on a Mac). The release doesn't wait for it: the draft is made either way, and "Check the draft" says to look at that job. GitHub retires that machine in 2027; then the job fails at once and is to be removed.
  - **No separating where it can't run:** `onnxRuntimeAvailable()` (new) looks for `onnxruntime-node`'s binaries for this platform and architecture, as folders, without loading the native module in the main process. `"stems:model"` answers `supported` with it, and the page hides the two Separate buttons and shows the note instead. Before this, an Intel Mac would have downloaded the stem model only to fail. The beat model needed nothing: it already falls back to the simple beat finder.
  - The release notes, the README and docs/maintaining.md name both Mac downloads. The website's Mac card follows in EarBee/earbee.org, published with 0.3.2.
- **Where:** `package.json` (`build.mac`), `.github/workflows/release.yml` (`mac-intel-check`, the notes), `electron/onnx-runtime.js` (new), `electron/stems/index.js` (`handleStems`, `supported`), `src/features/stems/index.js` (`separable`, `render`, `build`, `bindStems`), `README.md`, `docs/maintaining.md`; tests: `tests/unit/onnx-runtime.test.mjs` (new), `tests/unit/stems-index.test.mjs`, `tests/smoke.cjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (438); `TB_TOPICS=21 npm test` (72 end-to-end, 33 smoke), from the source and against a packaged Linux build (`build:dir`), where `onnxRuntimeAvailable()` gives `true`, and `false` for darwin/x64. A trial tag, `v0.3.2-rc.1` (deleted after): its draft had both `.dmg`s, their `.blockmap`s and a `latest-mac.yml` listing both; on the Intel Mac every smoke check passed but "app quits when the window is closed", which is the Mac's way (fixed above). A second, `v0.3.2-rc.2` (deleted after): every job passed, the Intel Mac's smoke test 34 of 34. Not verified: EarBee on a real Intel Mac beyond the smoke test (playback, the beats, the Stems note).

---

## 2026-11-14: Version 0.3.1

- **What:** EarBee 0.3.1, a small release. Details are in the entries below, back to "A contact address, contact@earbee.org" (2026-11-11).
  - **Fixed:** short dropouts in the sound with a stem muted, soloed, panned or turned down while the computer is busy. The sound also goes out through a larger buffer, which rides out a busy moment for any song.
  - **Changed:** the recent files are in a side menu, File › Open recent, instead of in the File menu itself.
- **Why:** the fix matters to anyone using the stems, so it goes out before 0.4.0.
- **How:** `npm version 0.3.1 --no-git-tag-version`; `testing` and `main` moved up; the tag `v0.3.1` builds the draft release.
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** the full `npm test` on these files, before the commit: 434 unit, 748 end-to-end, 33 smoke, all pass. The draft release's files and its AppImage are checked after the tag, before publishing.

---

## 2026-11-13: No more dropouts with a stem muted on a busy computer

- **What:** playback no longer has short dropouts (clicks, tiny gaps) when a stem is muted, soloed, panned or turned down while the computer is busy with something else. And the sound now goes out through a larger buffer, which rides out a busy moment for any song, with or without stems. A key press is heard about 35 ms later than before (play, pause, a jump); the time shown and the video still match what's heard.
- **Why:** the owner heard hiccups in playback since the stems arrived, with plenty of memory free and no video. Measured (docs/diagnostics/audio-dropouts.md): with a stem muted the audio thread did more than twice its usual work (29 % of a core against 13 %), and under load it dropped out far more often than the full mix (in 40 s: 38 against 0 with 16 busy loops, 201 against 3 and 2342 against 343 with processes copying memory, 781 against 8 with processes allocating). On a quiet computer there were none in 10 minutes, and none were in the sound itself (recorded and checked, straight and looped).
- **How:** two changes.
  - The stretcher's worklet refills its whole input (about 0.1 s) on every block of 128 samples, and the stems were mixed over all of it each time. It now keeps the mixed input from one block to the next and mixes only the new samples (`stemCache`); whatever changes the mix (the track, a piece of stems arriving, a gain) makes it start over (`stemVersion`). The result is the same sample for sample. Nothing is allocated in the mixing any more.
  - The audio context asks for the "playback" buffer (`CONFIG.audio.latencyHint`): 23 ms here against 11. The transport already allows for the output delay, so positions stay exact.
  - After both, the same test: no dropouts except under the heaviest memory load (17 for the full mix, 46 with a stem muted, in 40 s), and the audio thread at 13 % of a core with a stem muted.
- **Where:** `src/vendor/signalsmith-stretch/SignalsmithStretch.mjs` (`process`, `mixStems`, the remote methods; described in its `README.md`); `src/audio/engine.js` (`create`); `src/config.js` (`audio.latencyHint`); new: `tests/diagnostics/dropouts.cjs` (`npm run diagnose:dropouts -- <project.ebee>`), `docs/diagnostics/audio-dropouts.md`; `README.md`; `tests/e2e/06-zoom.cjs`, `tests/e2e/21-stems.cjs` (their waits).
- **Verified by:** `npm run check`; the full `npm test` (434 unit, 748 e2e, 33 smoke: topic 21's renders with stems are still identical sample for sample, and the positions and the video's frames still match the sound). Two checks needed their waits changed: topic 06 scrolled the minimap 0.1 s after Space, before the view had gone back to where Space plays from, which now takes the larger buffer's delay (it waits 0.25 s); topic 21 read a message before the failure it provokes was shown (it waits for the message); `npm run diagnose:dropouts`, before and after (the table in the diagnostics doc). Not verified: how it sounds to the owner's ear; whether these were the very hiccups the owner heard (they weren't reproduced on a quiet computer, only under load); Windows and Mac; separating a song while playing wasn't measured again after the fix.

---

## 2026-11-12: The recent files move into a side menu, File › Open recent

- **What:** the File menu no longer lists the recent projects and files itself. It has one row, "Open recent ›", whose side menu opens beside it with the two lists, headed "Projects" and "Files" (up to 5 of each, as before). Pointing at the row opens it after a moment; so do a click, Enter and →. ← and Esc close it and go back to the row; pointing at another row of the File menu closes it too. Picking an entry closes both menus and opens it, as before. With nothing on the lists, the row isn't there. The welcome screen is unchanged.
- **Why:** the owner's note for 0.4.0: the recent files cluttered the File menu (up to 12 extra rows under its four items). The owner chose one side menu with both lists, over one side menu per list or lists that fold open in place.
- **How:** the side menu is a `[popover]` element inside the File menu's own element, which makes it the File menu's child: opening it leaves the File menu open, a press in the File menu closes only the side menu, and closing the File menu closes it too. CSS places it against the row (`anchor-name: --recent-open`, `position-area: right span-bottom`, flipping near the window's edge). The File menu's arrow keys and its close-on-pick now skip a side menu's items and the row that opens it. Shortcuts already ignore keys pressed in an open popover, so ← and → don't step through the song meanwhile.
- **Where:** `src/ui/menu.js` (`bindSubmenu`, new; `bindMenu` keeps to its own items); `src/features/recent.js` (`bindRecent`, `render`: the row's visibility, the headings); `index.html` (`#recentMenuButton`, `#fileMenuRecent` is now a popover); `src/ui/dom.js`; `style.css` (Menus: `.submenu-button`, `.recent-menu`).
- **Verified by:** `npm run check`; `npm run test:unit` (434); `TB_TOPICS=22` (58, with new checks: the row reached by the arrow keys, → opens the side menu beside the File menu with the keyboard on its first entry, the arrow keys stay in it, ← closes it back to the row) and `TB_TOPICS=03,16` (97; topic 16's list of the File menu's rows leaves out the new row, as it did the recent entries); the smoke test (33). The screenshot `tests/output/file-menu-recent.png` shows it in place. Not yet tried in a real window by the owner, nor on Windows or Mac.

---

## 2026-11-11: A contact address, contact@earbee.org

- **What:** the README has a "Contact" section (before "Licence"): email contact@earbee.org, or open an issue for a bug or a feature request. The page for opening a new issue also offers "Email", for a question or an idea.
- **Why:** the owner's request: an email address on the website and on GitHub, now that contact@earbee.org works (forwarded by the domain's registrar).
- **How:** text only. The website got the address too, in its own repository.
- **Where:** `README.md` ("Contact"); `.github/ISSUE_TEMPLATE/config.yml` (`contact_links`).
- **Verified by:** `npm run format:check`.

---

## 2026-11-09: A `dev` branch between the experiments and `testing`

- **What:** a new permanent branch, `dev`, where work happens now. The chain is `exp/<idea>` → `dev` → `testing` → `main`. Fixes, small changes and features that take days are committed on `dev`; experiments start from `dev` and are merged back into it; the CHANGELOG is written there. `testing` only fast-forwards to `dev` when the owner says `dev` is finished, after `npm test`, and nothing is committed to it directly; `main` still fast-forwards to `testing`.
- **Why:** the owner's request: a feature that takes several sessions sat half-done on `testing`, which is also the build the owner uses to try the latest app. Now `testing` only ever holds finished work.
- **How:** the owner chose each rule (2026-11-09): everyday work on `dev` (not only the long features); `testing` takes all of `dev` by fast-forward, never feature by feature, so half-done work on `dev` makes `testing` wait; CHANGELOG entries on `dev`; bugs found in the `testing` build fixed on `dev` too, so `testing` never gets commits of its own and a fast-forward always works. `dev` was made from `testing` at `ab15c8a` (Version 0.3.0).
- **Where:** `docs/maintaining.md` ("How it's set up", "Each time you work on it": a new step 4 moves `testing` up to `dev`, the old step 4 is step 5; procedures A–F use `dev` instead of `testing`; "Putting out a new version"; "Other things that come up"); `AGENTS.md` ("Branches", "Which checks for which change", the CHANGELOG convention, "Ending a session"); `.github/workflows/ci.yml` (CI runs on pushes to `dev`).
- **Verified by:** `npm run format:check`, `npm run check`; procedures A and D read through step by step for the new branch names.

---

## 2026-11-09: The README describes the beats and stem separation

- **What:** the README's introduction has a second paragraph: EarBee finds the beats and bars (a loop can be one bar, moving on goes bar by bar) and splits a song into its instruments, both on your computer with machine-learning models (Beat This! and Demucs), nothing uploaded, no account. The platforms and the licence get their own line, and the screenshot's caption matches the current screenshot (0.75×, the beats, one bar looping).
- **Why:** the owner's change, written before this session: the README still described EarBee as it was before 0.3.0.
- **How:** text only.
- **Where:** `README.md`.
- **Verified by:** `npm run format:check`.

---

## 2026-11-06: FLAC and ALAC aren't supported

- **What:** a FLAC or ALAC file is refused with the usual message ("Couldn't open “x”. It isn't an audio file this app can decode."), and a video with a FLAC soundtrack with "Couldn't read the audio in “x”. Videos need a soundtrack this app can decode." The song already open stays open. The welcome screen and the FAQ no longer name FLAC.
- **Why:** the owner's decision. Neither format opened on `testing`, though the welcome screen and the FAQ promised FLAC.
- **How:** `openTrack` refuses a track whose codec is `flac`, so it goes by what's in the file, not its name. The kind is `"failed"`, because `"cannot-decode"` would make `decodeFile` try again with `decodeAudioData`. `ALL_FORMATS` stays for the same reason: without FLAC in the list, the file would reach that retry too. ALAC needs no code: Mediabunny doesn't know the codec, and `decodeAudioData` fails on it. The file picker still lists both (its `audio/*` is a wildcard), and choosing one gives the message. The cause of the earlier failure wasn't looked into.
- **Where:** `src/audio/open-track.js`; `src/audio/beat-worker.js` (`EXACT_FORMATS`, its import and comments); `index.html`; `site/_data/faq.json`; `tests/e2e/07-errors.cjs`, `tests/make-fixtures.sh`, `tests/launch.cjs` (two new fixtures, `no-flac.flac` and `no-alac.m4a`).
- **Verified by:** `npm run check`, `npm --prefix site run build`, `node scripts/seo/check.cjs`; `TB_TOPICS=03,04,05,06,07,20 npm test` (213 pass, 0 fail; smoke 33 pass; unit 434 pass). The new checks also passed before the change, with 16-bit files, so they hold the behaviour in place but don't show the refusal line runs; a throwaway script showed Mediabunny reads both the 16-bit and a 24-bit FLAC as `flac`, and ALAC as no codec. **Not verified:** a video with a FLAC soundtrack; Windows and Mac; the released 0.2.0.

---

## 2026-11-06: The home page describes stem separation (the website)

- **What:** a new section on earbee.org's home page, after the beats, "Play along with your favourite songs.": on guitar, bass or drums, EarBee splits a song into its instruments, so you can turn your part down and play it yourself. Four points: the six stems, the mixer, the whole song or only the loop, on your computer. "What it does" gets a Stems line.
- **Why:** the owner's wording for the feature, asked for on 2026-11-06: "play along with your favorite songs, guitar, bass or drums". The home page didn't mention stems at all.
- **How:** text only, in the Free section's list style (`.free-list`), so no new CSS. No clip yet: that belongs to "New screenshots and clips". Spelled "favourite", as the rest of the site is. Goes online when `main` moves up with 0.3.0, the release that has stems.
- **Also fixed:** the phone's top bar found its GitHub link by `data-link="repo"`, which "The site's links are real without JavaScript" removed, so GitHub stayed in the bar and the page scrolled sideways on a phone. It's now `.nav-github`. Never online: it came up before `main` moved.
- **Where:** `site/index.html`, `site/_includes/base.njk`, `site/style.css`.
- **Verified by:** `npm run check`, `npm --prefix site run build`, `node scripts/seo/check.cjs`; the section looked at in screenshots, dark and light at 1300 px and dark at 420 px; in Electron with its cache cleared, the home page and a post at 420 and 360 px hide GitHub and don't scroll sideways, and show it at 1300 px. Not checked: a real phone. The owner hasn't read the new wording yet.

---

## 2026-11-06: No more Intel Mac builds

- **What:** from 0.3.0, the Mac download is for Apple Silicon only. The home page's Mac card has one Download button and says "for Apple Silicon (M1 or later)" and that 0.2.0 is the last version for Intel Macs; the FAQ, the release notes and the README say the same. The home page and the FAQ no longer mention beats without bars on Intel Macs. The Amazing Slow Downer post no longer says EarBee runs on Intel Macs (online as soon as this is pushed: a post goes online from `testing`). The issue forms offer one "macOS".
- **Why:** the owner's decision. Nothing was tested on Intel Macs: they had no beat model (ONNX Runtime ships no Intel Mac build), and no memory guard for stems.
- **How:** `build.mac.target` in `package.json` builds `arm64` only. `FILES.macIntel` and the second-button styles are gone from the site. The 0.2.0 Intel `.dmg` stays on its GitHub release. The simple beat finder stays: the page uses it outside Electron and when the beat model can't run. On the release workflow's Mac machine, which is Apple Silicon, nothing else changes.
- **Where:** `package.json`, `.github/workflows/release.yml`, `.github/ISSUE_TEMPLATE/`, `site/index.html`, `site/style.css`, `site/download.js`, `site/_data/faq.json`, `site/blog/free-alternative-to-amazing-slow-downer.md`, `README.md`, `docs/maintaining.md`, `docs/glossary.md`, `electron/beat-model-process.js`.
- **Verified by:** `npm run check`, `npm run test:unit` (434), `npm --prefix site run build`, `node scripts/seo/check.cjs`; no Intel mention is left in the repository but the "last version" lines; the built page in Electron has one Mac button, which the script points at the exact Apple Silicon file; the download section looked at in a screenshot. Not checked: the Mac build itself, which only a release build on a Mac can show: "Check the draft" in docs/maintaining.md (that `mac-arm64.dmg` is there and `mac-x64.dmg` isn't).

---

## 2026-11-06: The site's links are real without JavaScript; the Windows card and the README's Mac line (the website, docs)

- **What:** on earbee.org, the GitHub, Source code, MIT licence and All releases links carry their real addresses in the page itself, and the four download buttons start on the latest release, then become the exact file as before. The Windows card says "Installer, .exe: no admin rights needed" instead of "Portable .exe: nothing to install". The README no longer says the macOS builds haven't been tried on a Mac.
- **Why:** 0.3.0's SEO list: those links all said `#download` in the HTML and only got their addresses from the page's script, so without JavaScript, or for a crawler that doesn't run it, they led nowhere useful. The Windows card would have been wrong from the day 0.3.0 ships its installer. The owner has run the Mac builds.
- **How:** links that always go to one place are plain links, without `data-link`, so `download.js` no longer fills them. The download buttons keep `data-link`, because the script still gives each its file and size. "Download for…", "Other systems" and "See the downloads" stay on `#download`: without knowing the visitor's system, that section is the right place. Goes online when `main` moves up, like the rest of the site but the posts. The Intel Mac mentions stay until the owner decides about them.
- **Where:** `site/index.html`, `site/_includes/base.njk`, `site/download.js` (`fillDownloads`), `README.md`.
- **Verified by:** `npm run check`, `npm --prefix site run build`, `node scripts/seo/check.cjs`; the built home page and a post read without running the script show the real addresses, and "Download for…" on `#download`; the four GitHub addresses answer 200; the built page in Electron gets every button's exact 0.2.0 file and size from the script. Not checked: the page by eye, and the installer's name on the Windows card with a real 0.3.0 release (0.2.0 has the portable file; `FILES.windows` matches both).

---

## 2026-11-06: Recent files, on the welcome screen and in the File menu

- **What:** the projects and the songs or videos opened lately, in two lists, newest first, the 8 newest of each on the welcome screen and the 5 newest of each in the File menu. One click opens an entry, asking about unsaved changes first as usual. A row shows the name and the last two folders; hovering shows the full path. On the welcome screen a row can be removed and the lists cleared. A file that has gone says where it was and comes off the list, and the open song stays open. A plain file reopens blank, as before: no autosave or memory per song.
- **Why:** 0.3.0's "Recent files on the welcome page". The owner chose recent files only for now (no autosave or crash recovery), two lists, and the File menu as well, because the welcome screen only appears when the app starts.
- **How:** the main process keeps the paths in `recent-files.json` in the settings folder, not in the settings: those reach the page whole at startup, and each EarBee would overwrite the other's copy. Every operation reads the file first, so two EarBees side by side keep each other's entries. The page names an entry by its id (a hash of the path, which only works while the entry is listed) and what has just loaded by its media URL, so it can't put a path of its own on the list or open one. Recording happens only after a load succeeds; a save records its project in `project:save`. The URLs of a project's song say which project they came with, so the project is listed rather than the song. Existence is checked before opening, because a shared file that has gone only looks undecodable to the page. The window waits for the list before it shows, so the screen doesn't jump. Opening shares `openMedia` and `showOpenedProject` with `openFile`.
- **Where:** `electron/recent-files.js` (`createRecentFiles`, `handleRecentFiles`), `electron/media-files.js` (`share`: `project`), `electron/project-files.js` (`handleProjects`, `answer`), `electron/preload.js` (`recent`), `electron/main.js`, `src/features/recent.js`, `src/features/project/index.js` (`openRecent`, `openMedia`, `showOpenedProject`), `src/features/file-menu.js`, `src/ui/dom.js` (`showMessage`), `src/app.js`, `src/config.js` (`recent`), `index.html` (`#welcomeRecent`, `#fileMenuRecent`), `style.css` (Welcome screen, Menus), `tests/unit/recent-files.test.mjs`, `tests/e2e/22-recent.cjs`, topics 02, 15 and 16, `tests/smoke.cjs`, `tests/e2e/harness.cjs`, `tests/run.cjs`, `AGENTS.md`.
- **Verified by:** `npm test` on the merge: 434 unit, 737 e2e, 33 smoke. Topic 22 covers the lists, projects, downloads, the File menu, unsaved changes, missing files, removing and clearing, and a 900×640 window; topic 15 that a path can't be opened or listed; the smoke test opening an entry through the real `main.js`. In a real window with a throwaway script: the light theme, two EarBees side by side. The owner tried it ("it works fine"). Not checked: Windows and Mac; the hidden state outside Electron (no test runs the page in a plain browser).

---

## 2026-11-08: Version 0.3.0

- **What:** EarBee 0.3.0. Details are in the entries below, back to "Fixes: no false “couldn't be decoded”…" (2026-10-18).
  - **New:**
    - **AI stem separation:** split the song, or only the loop, into vocals, drums, bass, guitar, piano and the rest, then turn each up or down, pan, solo or mute it. The model is downloaded the first time; projects keep the stems and the mix. One Mixer section: Volume, a new Balance knob and the stems.
    - **A new look:** warm themes (plus EarBee Graphite and EarBee Moss), a flat layout with the sound and the marks in one side panel, whose sections you can drag into any order, hide, and put on the left or the right; a ring transport under the waveform; light themes that fit; slim scrollbars.
    - **The sound dock's knobs:** drag up or down (Shift for fine), scroll, or double-click to type a value; their sensitivity is a setting.
    - **The EQ's Focus:** keep one range of notes and cut the rest, with presets for the bass, the guitar, the four voices and the piano's two hands; it follows the pitch shift.
    - **Editing the beats:** half or double time, bars, a steady grid, the bar's start; projects keep them.
    - **Video:** zoom into the picture (scroll, drag, Ctrl+= / Ctrl+- / Ctrl+0), a handle between the video and the waveform, the picture sharp at once after a jump, and decoded off the page's thread so everything stays smooth.
    - **Recent files** on the welcome screen and in the File menu.
    - **A Windows installer, and EarBee updates itself:** on Windows and Linux (the AppImage) it installs a new version when you quit, or at once with Restart and update now; a Mac is told there's one. Settings › General › Check for updates. From 0.3.0 on: 0.2.0 has no updater, so its users download this one by hand.
  - **Better:** slower speeds, down to 0.05×, and Shift+, / Shift+. to change the speed; finding the beats starts at once on any length of file and gives way to playback; Shift for the loop (Shift+drag moves an edge or the whole loop, a plain click near an edge puts the cursor on it); Ctrl+wheel scrolls the waveform; Esc leaves big video; the top bar can hide itself; the video's buttons can stay shown; ten mark colours; the start point holds still while a loop plays; themes are chosen in Settings › Theme (no theme button).
  - **Good to know:** the Mac download is for Apple Silicon only; for Intel Macs, the last version is 0.2.0. FLAC and ALAC files aren't supported: they're refused with a message.
- **Why:** the owner (2026-11-08): "I want to make 0.3.0, have it out already, other stuff will be out in minor versions." The scope was `local/NEXT-RELEASE-0.3.0.md`.
- **How:** `npm version 0.3.0 --no-git-tag-version`, then `main` moved up to `testing` and tagged `v0.3.0`, which builds the release (docs/maintaining.md, "Putting out a new version"). The website moves to its own repository at the same time (the entry below).
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** the full `npm test` before `main` moved, and the smoke test against the draft release's AppImage. Windows and Mac builds published without being tried first (the owner's choice).

---

## 2026-11-08: The website moves to its own repository (EarBee/earbee.org)

- **What:** earbee.org (the landing page, the blog, its small apps, the SEO tools and the blog guide) now lives in its own repository, [EarBee/earbee.org](https://github.com/EarBee/earbee.org), locally `../earbee.org`, with two branches: `draft` to work on and `main`, which publishes. The app repository no longer has `site/`, `scripts/seo/`, `docs/blog.md`, `pages.yml`, `seo.yml` or CI's `site` job. The site got new screenshots and clips in the app's new look, a share picture, and swatches for all nineteen themes (EarBee Graphite and Moss were missing; the EarBee swatch had the old colours). The README's picture, which pointed at a file that no longer existed, is now `assets/screenshot.webp`.
- **Why:** the owner (2026-11-08): "The website needs to be completely separate from the app. I don't want to do weird pushes by mistake because I edit the site. I also publish small apps to the site." Until now posts went online from `testing` and the rest of the site from `main`, mixed with the app's branches.
- **How:** the site's history was kept: a clone filtered to `site/` (`git filter-branch --subdirectory-filter site`, 48 commits) became the new repository. In it: `pages.yml` publishes on a push to `main` only; `ci.yml` checks formatting, the build and the SEO check on both branches; Eleventy ignores the repository's own files (`AGENTS.md`, `docs/`, `scripts/`, `local/`); the SEO scripts read the repository root. The owner's `local/seo/` and `local/GETTING-FOUND.md` moved to its `local/`. Here, `scripts/record-site-media.cjs` takes `--site=` (by default `../earbee.org`), waits for the video's low-res preview before a scene (its label showed in the clip, and the beats waited behind it), and scrolls the side panel back to the top before the screenshot. Until the switch at the 0.3.0 release, earbee.org keeps serving its last deploy from this repository; then the custom domain moves to the new one.
- **Where:** removed `site/`, `scripts/seo/`, `docs/blog.md`, `.github/workflows/pages.yml`, `seo.yml`; `.github/workflows/ci.yml`, `eslint.config.js`, `.gitignore`, `.prettierignore`, `AGENTS.md`, `README.md`, `docs/maintaining.md` ("The website"), `scripts/record-site-media.cjs`, `assets/screenshot.webp`.
- **Verified by:** in the new repository: `npm run check`, `npm run build` (17 files, as before), `node scripts/seo/check.cjs` (no errors), CI green on `draft`; every new screenshot, and contact sheets of every clip, looked at. Here: `npm run check`, `npm run test:unit`. Not checked: the new site in a browser.

---

## 2026-11-08: Blog post "AnthemScore free alternative: when to work it out by ear" (the website)

- **What:** an eleventh post, at `/blog/anthemscore-free-alternative/`. What AnthemScore is and costs, whether there's a free version, whether it's safe, a table comparing it with EarBee, why EarBee doesn't transcribe for you, when working a song out by ear beats an automatic guess, six steps to do it, what EarBee adds, what AnthemScore does better, whether it's worth it, and which to pick.
- **Why:** idea 20 in docs/blog.md, from an impression the owner saw in Search Console. An assistant wrote it in the owner's voice; the owner published it as it was. The owner also asked (2026-11-08) that "alternative to" posts link to the other project's own website, after checking that it's real.
- **How:** `keyword: "anthemscore free alternative"` (the most seen phrasing in `local/seo/keywords-anthemscore-alternative.md`), in the title, the address and the first sentence; headings answer "is AnthemScore free / safe / worth it". It says plainly that EarBee doesn't transcribe automatically, and that AnthemScore Professional also slows down and loops. Every fact about AnthemScore comes from its maker's site, lunaverus.com (home, purchase, compareEditions, faq, download, documentation, all read on 2026-11-08), and every link to it goes there. Prices are dated "In November 2026". True for 0.2.0: no stems.
- **Where:** `site/blog/anthemscore-free-alternative.md`; idea 20 marked Written in `docs/blog.md`.
- **Verified by:** `npm run check`, `npm --prefix site run build`, `node scripts/seo/check.cjs`. Not checked: the page in a browser; AnthemScore's accuracy (not tested; the post doesn't grade it). Not checked by the owner: the assistant's translation-app analogy, "older recordings are often slightly off", and the "use both" suggestion.

---

## 2026-11-06: Blog post "Free Riffstation alternative for Windows, Mac and Linux" (the website)

- **What:** a tenth post, at `/blog/free-riffstation-alternative/`. What happened to Riffstation, what it did, a table comparing it with EarBee, why EarBee doesn't detect chords, five steps to find the chords by ear, what EarBee adds, what Riffstation did better, and which to pick.
- **Why:** next on 0.3.0's SEO list, and the highest-ranked phrase left in the keyword research (`local/seo/opportunities-2026-10-30.md`). An assistant wrote it in the owner's voice; the owner published it as it was.
- **How:** `keyword: "riffstation alternative"`, in the title, the address and the first sentence. It compares only Riffstation and EarBee, with one sentence naming Chordify for readers who just want the chords. True for 0.2.0: no stems, so it says EarBee can't isolate a part (after 0.3.0, change that and set `updated:`). The year Fender bought Riffstation is left out, because no page that could be read gives it.
- **Where:** `site/blog/free-riffstation-alternative.md`.
- **Verified by:** `npm run check`, `npm --prefix site run build`, `node scripts/seo/check.cjs`; the page answers at earbee.org after the push. Not checked: the page in a browser; the Chordify link (its site refused an automated request); whether old copies of Riffstation still run; the desktop app's withdrawal in early 2019 has one source, AlternativeTo, and the post says so. Not checked by the owner: the assistant's five chord steps, its "answers at the back of the book" analogy and its caution about download sites.

---

## 2026-11-04: No "write EPIPE" error dialog when started from a launcher

- **What:** EarBee started from a launcher (Gear Lever, the desktop's app menu) no longer shows "A JavaScript error occurred in the main process … Error: write EPIPE" a while after it opens.
- **Why:** the owner saw the dialog in the test build of `testing` installed with Gear Lever. Its stack ended in electron-updater's `checkForUpdates`, which logs each check to the console.
- **How:** a launcher may close its end of the app's stdout. A log line written there then fails with EPIPE, emitted as an `error` on `process.stdout`, and with no listener it is an uncaught exception, which Electron shows as a dialog. The main process now listens for errors on stdout and stderr and drops EPIPE (the line had no reader anyway); any other error is thrown as before. This covers every log line in the main process, not only the updater's.
- **Where:** `electron/main.js`, right after `registerMediaScheme`.
- **Verified by:** a stand-in main process started with its stdout on a pipe whose reading end was already closed: logging two lines at once, as the updater does, gave the same uncaught `write EPIPE`. With the fix's lines loaded first, it ran to the end. Then `npm run check`, `npm run test:unit` and `TB_TOPICS=01 npm test` (with the smoke test).

## 2026-11-04: Post idea: "AnthemScore free alternative" (docs)

- **What:** idea 20 in docs/blog.md's post ideas: an honest "alternative to" post for AnthemScore.
- **Why:** the owner saw an impression for "anthemscore free alternative" in Search Console and wants a post about it.
- **How:** the idea says what makes it different from the other "alternative to" posts. AnthemScore transcribes automatically and EarBee doesn't, so the post says so plainly and compares only the two. AnthemScore's features and price are to be checked on its site before writing.
- **Where:** `docs/blog.md` ("Post ideas").
- **Verified by:** `npm run format:check`.

## 2026-11-04: A Windows installer, and EarBee updates itself

- **What:**
  - **Windows gets an installer**, `EarBee-…-win-x64-setup.exe`, instead of the portable `.exe`. It installs for the user alone (no admin rights, no wizard), adds a Start-menu entry and an uninstaller, and opens EarBee when done. Settings stay when it's uninstalled. It isn't signed yet, so Windows still warns the first time.
  - **Automatic updates.** About 30 seconds after it starts, and then every six hours, EarBee looks at the latest published release on GitHub:
    - **Windows (the installer) and Linux (the AppImage):** a newer version is downloaded in the background and installed when EarBee quits. A pill in the top bar (and in the welcome screen's corner) says **Update ready**; its menu has **Restart and update now**, which first asks about unsaved work, as quitting does.
    - **macOS**, which can't update itself without Apple's signing, and Linux run any other way than as the AppImage: the pill says **EarBee 0.3.1 is out** and opens the release's page.
  - **Settings › General › Check for updates** (on) turns the checking off.
- **Why:** 0.3.0's two "Installing and updating" items: the Windows exe as an installer, and automatic updates for Windows and Linux with reminders on a Mac, so everyone on 0.3.0 can update easily. The owner chose:
  - NSIS, unsigned for now;
  - electron-updater on GitHub Releases;
  - installing quietly on quit;
  - dropping the portable exe;
  - the pill.
    Signing, the Microsoft Store and winget are for later.
- **How:**
  - **Building** (`package.json`):
    - `win.target` is `nsis` (`oneClick`, per user, `artifactName` `…-win-x64-setup.exe`);
    - `publish` is GitHub (`wiktor-rocks/earbee`), so electron-builder writes `latest.yml`, `latest-linux.yml` and `.blockmap` files and puts `app-update.yml` in the app;
    - the build scripts pass `--publish never`: the release workflow still makes the draft release.
  - **The release** (`.github/workflows/release.yml`) uploads the `latest*.yml` and `.blockmap` files too; its notes describe the installer and the updates. A draft is never seen by the updater, so publishing the draft is what sends an update to everyone.
  - **`electron/updates.js`** (new):
    - `updateMode` (install, notice, or off when not packaged, so `npm start` and the tests never check) and `isNewer`, both pure and unit-tested;
    - "install" loads `electron-updater` (a new dependency, 6.8.11) only where it's used;
    - "notice" reads GitHub's latest release (`EARBEE_UPDATES_URL` replaces it for testing);
    - the checks follow the setting;
    - "Restart and update now" closes every window through the close guard, and once they're all gone `main.js` calls `quitAndInstall`.
  - **`src/features/updates.js`** (new): the pill, from `earbee.updates` (`electron/preload.js`), with its menu (`ui/menu.js`); style.css, "Update pill".
  - **The website:** `site/download.js` offers `-setup.exe` (and still the old name), and the FAQ's "Does it need the internet?" now names the stem model and the update check. Both go live when `main` moves up.
- **Where:** `package.json`, `package-lock.json`, `.github/workflows/release.yml`, `electron/updates.js` (new), `electron/main.js` and `electron/preload.js` (marked "Updates ("), `src/features/updates.js` (new), `src/app.js`, `src/prefs/index.js` (`general.checkUpdates`), `index.html`, `style.css`, `site/download.js`, `site/_data/faq.json`, `README.md`, `docs/maintaining.md` (a new "Updates" section, with how to try an update before a release), `docs/glossary.md` (Update pill), `THIRD_PARTY_NOTICES.md`. Tests: `tests/unit/updates.test.mjs` (new), `tests/unit/prefs.test.mjs`, `tests/e2e/13-settings.cjs` and `harness.cjs` (a stand-in for the update state).
- **Verified by:**
  - `npm test` after the merge: 410 unit, 680 e2e, 28 smoke. (The first attempt was undone: topic 20 failed one check, an older test broken by "Shift+drag inside the loop moves the whole loop", fixed on `testing` first: "The beats test clears the loop before drawing one".)
  - **An AppImage update, end to end:** a 0.2.98 build pointed at a local server found 0.2.99 there, showed **Update ready**, and **Restart and update now** replaced the file and started 0.2.99. The owner did the same with the test builds: "great, it worked".
  - e2e 13: the setting in General; the pill for both states, in the top bar and the welcome corner; its menu's restart; the page link; no pill without an update.
  - **Not verified:**
    - Windows: no installer has been built or installed yet (the owner's VM test is to come: the install, the icon, an update on quit, the restart asking about unsaved work, the uninstaller);
    - the Mac notice in a packaged app;
    - a real update from GitHub (the first will be 0.3.0 to 0.3.1; 0.2.0 has no updater, so its users download 0.3.0 by hand once).

## 2026-11-04: The beats test clears the loop before drawing one

- **What:** e2e topic 20's two Shift+drag checks ("a Shift+drag near the beats snaps onto them", "…with Alt it doesn't") clear the loop first (Shift+L).
- **Why:** since "Shift+drag inside the loop moves the whole loop" (2026-11-03), their drags, which started inside the loop left by the checks before them, moved that loop instead of drawing a new one. So the first failed in the full `npm test` before merging `exp/installer-updates` (that merge was undone, as procedure D says). Only topic 03 had been run for that change, not 20.
- **How:** `key("L", ["shift"])` before each drag. The app is unchanged: inside a loop, Shift+drag moves it, as the owner chose.
- **Where:** `tests/e2e/20-beats.cjs`.
- **Verified by:** `TB_TOPICS=20 npm test`: 64 pass, with 410 unit and 28 smoke.

## 2026-11-04: More mark colours, picked at random

- **What:**
  - **Ten mark colours instead of six:** yellow, lime, teal and magenta join rose, orange, green, blue, violet and grey.
  - **A new mark's colour is picked at random** among the least used so far, but never that of the two marks before it or the two after it in time, nor of the mark made just before. So marks side by side always differ, and the colours spread over the song. A downloaded video's chapters are picked the same way (they went through the colours in order).
  - A click on a mark's colour still steps through all of them in order.
- **Why:** the owner: "The mark colours should be distinct… 8 is not enough, make it semi random". Six colours in a fixed order repeated every sixth mark.
- **How:**
  - `MARK_COLORS` (`src/themes/index.js`) has the new colours, each with a shade for dark themes and one for light ones, and their `--mark-*` defaults in style.css.
  - Two more were tried and dropped, because they couldn't be told apart in light themes' shades:
    - indigo, too close to blue and violet;
    - a brown or clay, which on a light theme is either too pale or too close to orange and the yellow's olive.
  - `nextColor()` in the marks store (`src/marks/index.js`) picks the colour; `createMarks` takes a `random` the tests can fix. `importChapters` (`src/features/marks.js`) no longer gives a colour.
  - Projects keep a mark's colour by its id, as before: the old six are all still there.
- **Where:** `src/themes/index.js`, `style.css` (the `--mark-*` tokens), `src/marks/index.js`, `src/features/marks.js`, `src/app.js` (COMMON CHANGES). Tests: `tests/unit/marks.test.mjs`, `tests/unit/themes.test.mjs`, `tests/e2e/09-downloads.cjs`.
- **Verified by:**
  - Unit (407 pass):
    - every colour readable (3:1) on every theme's background and panels, in its shade;
    - every pair apart (RGB distance ≥ 60) in both shades;
    - ten marks use all ten colours once;
    - after 60 more at random times, no two neighbours share a colour, and the counts stay within 3 of each other.
  - e2e: `TB_TOPICS=03,09,14 npm test` (141 pass), then `TB_TOPICS=03,09` after the chapters change (100 pass, the chapters magenta, violet, blue).
  - Not checked: the new colours by eye on the waveform, in dark and light themes.

## 2026-11-04: The side panel scrolls as one

- **What:** when the side panel's sections don't fit, the whole panel scrolls, the sound sections and the marks alike. Before, the sound sections scrolled on their own above the marks (and below them, when some were moved under the marks). The marks section still keeps at least 180 px, with its list scrolling inside it.
- **Why:** the owner's 0.3.0 item: the marks were "not a part of the sidebar when it comes to scrolling… as if section in section… sections should be equal". On the first try the marks' own scroll went too; the owner wants it kept, inside the section.
- **How:**
  - style.css: `.panel` is `overflow-y: auto`, and the docks (`.dock`, `.dock-below`) are `flex: none`, without their own scroll. `.sidebar` is `flex: 1 0 var(--marks-min-height)` with that minimum, so it fills the rest of the panel and never gets shorter; `#marksList` scrolls inside it as before.
  - `src/features/panel-order.js`: moving a section keeps the panel's and the marks list's scroll, a drag near the panel's top or bottom edge scrolls the panel, and the drop line is placed in the panel's scrolled content.
  - Selecting a mark scrolls it into view as before (`scrollIntoView`), which may now scroll the panel too.
- **Where:** `style.css` ("Layout" in section 5, "Marks sidebar", "Sound dock", "Smaller windows"), `src/features/panel-order.js`. Tests: `tests/e2e/14-marks.cjs`.
- **Verified by:**
  - e2e 14:
    - many marks scroll inside their section, the page doesn't grow, the selected mark is in view;
    - a short window (960 × 560): the panel scrolls, the dock doesn't on its own, the marks right under the sound and 180 px tall, their list scrolling, all of them in view at the bottom;
    - the panel order checks, the drag now with the panel scrolled.
  - `TB_TOPICS=03,14 npm test`: 94 pass, with 405 unit and 28 smoke (a first run, with the marks' scroll gone, failed one panel-order check: the drag started near the panel's top edge, which scrolled it; the test now starts away from the edges). A screenshot, looked at.
  - Not checked: dragging a section in a real window with the panel scrolled.

## 2026-11-04: The side panel on the left or the right (Settings › Layout)

- **What:** Settings › Layout › **The side panel**: **On the left** or **On the right** (the default, as before), each button on the side it stands for. On the left, the panel sits beside the picture, the waveform and the transport on their left. The top bar's side-panel button still puts it away, and its icon draws the panel's bar on that side.
- **Why:** the owner's 0.3.0 item "The side panel on the left or the right, as a setting".
- **How:**
  - A `choice` field, `layout.panelSide` (`src/prefs/index.js`), first in Layout.
  - `src/features/panel-side.js` (new) marks it on `<html>` as `data-panel-side`, like the video's buttons.
  - In style.css, `:root[data-panel-side="left"] .workspace:not(.sidebar-hidden)` swaps the grid's areas and columns (put away and big video keep their one column). The panel's hairline moves to its right edge, and `#sidebarToggle`'s icon is mirrored.
- **Where:** `src/prefs/index.js`, `src/features/panel-side.js` (new), `src/app.js` (wiring marked "Panel side ("; the header), `style.css` (section 5, the workspace), `docs/glossary.md` (Dock). Tests: `tests/unit/prefs.test.mjs`, `tests/e2e/13-settings.cjs`.
- **Verified by:**
  - Unit: the layout defaults; an unknown side falls back to the right.
  - e2e 13: On the left is saved and puts the panel at the window's left edge, the stage right of it and as wide as before; put away, the stage takes the whole width; back on the right, every box is where it was. A screenshot, looked at.
  - `TB_TOPICS=13 npm test`: 44 pass, with 405 unit and 28 smoke; `npm run check`.
  - Not checked: big video and the narrow-window layout with the panel on the left, by eye.

## 2026-11-03: Shift+drag inside the loop moves the whole loop

- **What:** with Shift held, a drag inside the loop (away from its edges) picks the loop up and moves it, as long as it was. It stops at the track's start and end, and its start snaps to the beats (unless Alt is held). With Shift held, the pointer is a hand inside the loop. A Shift+click there without moving seeks, as before. Shift+drag outside the loop still draws a new one.
- **Why:** the owner, right after "Shift for the loop": "Shift and mouse can also just move the loop altogether".
- **How:** a fourth kind of drag in `bindPointerSeek()` (`src/waveform.js`), `move`: the loop's start plus how far the pointer has gone since the press, snapped, then kept within the track. Until the pointer moves it stays exactly where it was, so a Shift+click doesn't snap it or send it again. `.over-loop` and `.moving-loop` on the waveform give the `grab` and `grabbing` cursors (style.css, beside `.near-loop-edge`).
- **Where:** `src/waveform.js`, `style.css`, `README.md`, `docs/glossary.md` (Loop). Tests: `tests/e2e/03-audio-and-loop.cjs`.
- **Verified by:**
  - e2e 03: Shift+drag inside the loop moves it by the drag; dragged past the end, it stops there, as long as before; dragged back; a Shift+click inside seeks and leaves the loop.
  - `TB_TOPICS=03 npm test`: 53 pass, with 405 unit and 28 smoke; `npm run check`.
  - Not checked: the hand cursor and the feel in a real window.

## 2026-11-03: Custom scrollbars

- **What:** every scrollbar in the app (the side panel, the marks, the dialogs, the welcome screen) is a slim rounded thumb in the theme's colours on no track, brighter while pointed at or dragged, instead of the system's.
- **Why:** the owner's 0.3.0 line "custom scrollbars for the app".
- **How:**
  - `::-webkit-scrollbar` rules for the whole page: 10 px to grab, the thumb inset by a 3 px transparent border so it looks thinner.
  - Its colours are two new tokens, `--scrollbar` and `--scrollbar-hover`, mixed from `--text`, so every theme, light or dark, gets its own without a change to the palettes.
  - The two `scrollbar-width: thin` (the dock, the marks list) are gone: in Chromium a standard `scrollbar-width` or `scrollbar-color` turns the `::-webkit-scrollbar` styles off for that element.
  - The video window has nothing that scrolls, so nothing changed there.
- **Where:** `style.css` (the tokens; "Scrollbars", new, in section 2; "Marks sidebar", "Sound dock").
- **Verified by:**
  - By eye, in the e2e screenshot of the side panel scrolled (`tests/output/panel-order.png`, the default theme): a slim thumb, no track.
  - `npm run check`.
  - Not checked: a light theme, and the hover colour, by eye.

## 2026-11-03: Hide sections of the side panel (Settings › Layout)

- **What:** Settings › Layout › **Hide in the side panel**: tick any of Speed, Pitch, Mixer, EQ, Beats, Points, Loop and Marks to put it away; untick it to bring it back. Their shortcuts still work. A hidden section keeps its place in the panel's order.
- **Why:** the owner's 0.3.0 line: "Settings for hiding the sidebar sections. I might want to hide the loop section for example."
- **How:**
  - **A new kind of setting, `set`** (`src/prefs/fields.js`): any number of a field's options, kept as an array of their values in the options' order, each once; anything else falls back to the default. The Settings dialog shows it as a row of tiles like a choice's, with checkboxes (`src/ui/pref-fields.js`). `isDefault()` compares a set by its items, for the Reset button.
  - **The setting** `layout.hiddenSections` (`src/prefs/index.js`) keeps the hidden ones, so a section added later shows.
  - **`src/features/panel-sections.js`** (new) sets `hidden` on each `.<key>-group` and on `#sidebar` (the marks), and follows the setting.
  - **Panel order** (`src/features/panel-order.js`): dropping skips hidden sections, and ↑ / ↓ on a grip moves past them, so each press visibly moves the section. A dock whose sections are all hidden takes no room (style.css, "Panel order").
- **Where:** `src/prefs/fields.js`, `src/prefs/index.js`, `src/ui/pref-fields.js`, `src/features/panel-sections.js` (new), `src/features/panel-order.js`, `src/app.js` (wiring marked "Panel sections ("; the header), `style.css` ("Panel order"). Tests: `tests/unit/prefs.test.mjs`, `tests/e2e/13-settings.cjs`, `tests/e2e/14-marks.cjs`.
- **Verified by:**
  - Unit: a set keeps known items in order and refuses unknown or repeated ones, a bad default fails at once, `isDefault` compares items; the layout section's defaults; `hiddenSections` normalising (405 pass).
  - e2e 13: ticking Loop hides its section, saved, Reset shown; Marks too; unticking both brings them back and Reset goes (a screenshot of the tiles). e2e 14: ↓ on Speed's grip moves it past a hidden Pitch, below the Mixer. The same run as "Shift for the loop" (149 pass).
  - Not checked: dragging a section with others hidden (the drop code skips them; not tested).

## 2026-11-03: Ctrl+wheel on the waveform scrolls

- **What:** the wheel with Ctrl (⌘ on a Mac) over the waveform or the lanes above it scrolls the view, as the wheel on the minimap does, without going down to the minimap. The plain wheel still zooms.
- **Why:** the owner's 0.3.0 line "Shift or Control scroll should allow you to move the waveform while on it… let's do Control". A touchpad pinch arrives as Ctrl+wheel too, so it now scrolls instead of zooming: the owner doesn't pinch, and chose Ctrl.
- **How:** in `wheel()` (`src/waveform.js`), with `ctrlKey` or `metaKey` the delta (up and down, or sideways) moves the scroll, and following the cursor pauses, as on the minimap. The lanes use the same handler. Its `preventDefault()` already keeps Electron from zooming the page.
- **Where:** `src/waveform.js`, `docs/glossary.md` (Minimap). Tests: `tests/e2e/06-zoom.cjs`.
- **Verified by:**
  - e2e 06: Ctrl+wheel over the waveform scrolls the view back (2864 → 2064 px) and doesn't zoom. The same run as "Shift for the loop" (149 pass).
  - Not checked: a touchpad, ⌘ on a Mac, the feel of the speed in a real window.

## 2026-11-03: Shift for the loop; a click near a loop edge puts the cursor on it

- **What:**
  - **A click on the waveform always seeks,** even on a loop edge. A click within 6 px of one puts the cursor exactly on the loop's start or end. Dragging from there scrubs.
  - **Shift is for the loop:** Shift+drag near an edge moves that edge; Shift+drag anywhere else draws a new loop, as before. The resize cursor shows near an edge only while Shift is held.
- **Why:** the owner: "loop handles don't allow me to put the playhead at the beginning or the end of the loop, it's obstructed", and "let's use Shift for when you want to do something with the loop". Added to 0.3.0's scope that day; the owner chose the exact landing on the edge.
- **How:** `bindPointerSeek()` in `src/waveform.js`: a press grabs an edge only with Shift. Without it, a seek that starts near an edge seeks to that edge's time while the pointer is still where it was pressed. The hover keeps whether Shift is down, and a window `keydown` / `keyup` for Shift updates the cursor without the mouse moving.
- **Where:** `src/waveform.js`, `src/config.js` (the `edgeGrabPx` comment), `README.md`, `docs/glossary.md` (Loop). Tests: `tests/e2e/03-audio-and-loop.cjs`.
- **Verified by:**
  - e2e 03: Shift+drag moves B, then A; a plain click 4 px inside either edge puts the cursor exactly on it and leaves the loop as it was; a plain drag from an edge scrubs and leaves the edge; a Shift+drag while playing changes the loop as it goes.
  - `TB_TOPICS=03,06,13,14 npm test`: 149 pass, 3 fail, all in topic 03's live drag, which still pressed without Shift (the test fixed); then `TB_TOPICS=03 npm test`: 49 pass, with 405 unit and 28 smoke.
  - Not checked: the Shift cursor in a real window (left for the owner, `npm start`).

## 2026-11-03: AI stem separation: six stems in the Mixer

- **What:**
  - **The Mixer.** The Volume section is now the Mixer: Volume, a new Balance knob (left and right), then the stems.
  - **Separating.** "Separate the loop" (without a loop: "Separate from the playhead") separates only that part. "Separate the whole song" separates the loop first, then the rest in the background, nearest the loop first. It splits the open song into six stems: vocals, drums, bass, guitar, piano and the rest ("Other"). The mixer shows as soon as the first part is done ("The loop's stems are ready"). A strip on the waveform shows what's separated so far. Stop keeps what's done, and "Separate the rest" carries on later. Cancel drops it.
  - **Each stem's row:** its name, a volume knob, solo and mute. A click on the name opens its panel: volume up to 200 %, pan, and Fold into Other (its row goes, its sound stays in Other; Show brings it back). With every stem at 100 % and centred, it plays the song itself.
  - **The model** (116 MB) is downloaded on first use. If the computer hasn't enough memory for a song's stems, separating says so and doesn't start, and suggests the loop alone, which needs little however long the song.
  - **Projects** keep the stems and the mix. New stems are an unsaved change as soon as they play. Closing EarBee mid-separation asks first.
- **Why:** the owner's 0.3.0 item, "AI stem separation". Along the way, the owner chose:
  - the guitar stem as a must, so the six-stem model;
  - any mix other than the song itself as the sum of the six stems (song minus stems left a ghost of a muted stem);
  - the loop alone as well as the whole song, another loop alone replacing the first;
  - that a save stops if the stems can't be prepared for it, rather than leaving them out;
  - the weights' licence (unclear, likely CC BY-NC) stated in the EarBee/models repository and THIRD_PARTY_NOTICES, not in the app.

  "One mixer section" and "left/right channel volume" were the owner's notes for the release too.

- **How:**
  - **The model:** Demucs `htdemucs_6s` exported to ONNX (`scripts/export-stem-model.py`, attention in slices so a segment needs less memory), with its inverse STFT and segment blending in JS (`electron/stems/stft.js`, `separate.js`, matching Demucs's `apply.py`, checked against a golden file). It's downloaded from github.com/EarBee/models (release `stem-model-1`) and checked (`model-file.js`). 8-bit models were tried and dropped (1.07× faster at best).
  - **The stem process** (`electron/stems/process.js`): a utility process at low priority, separating one 7.8 s segment at a time, about as long as the song plays (Ryzen 7 3750H). It keeps only the blend still needed (`keepFor`), and for the loop alone only the song within two segments of it, its normalising added up as the song comes (`songStats`).
  - **The page's worker** (`src/features/stems/worker.js`): decodes the song again at 44.1 kHz (mono to both sides), streams it to the process, and turns each piece back into the track's rate in 16 bits (`core/resample.js`, a shorter filter: `resampleZeroCrossings`).
  - **Playing:** the stems play through the same stretcher as the track, mixed into its input (the patch in `src/vendor/signalsmith-stretch`, see its README), so they keep in step at any speed, pitch or loop. Where they aren't separated yet, the track plays as it is (`spans.js`).
  - **Projects:** the stems are six Opus files after the header (project format version 2), made by a few workers a block at a time (`opus.js`). A project's stems that don't fit in memory, or don't match a relinked file, are kept as they are (`held`) and saved again unchanged.
  - **The memory check** (`memory.js`): what the stems would take against 80 % of the memory available (on macOS, 50 % of all of it). About 3 GB for a 4-minute song, 15 GB for an hour; about 2.1 GB for the loop alone.
  - **Learned:**
    - A message that transfers an ArrayBuffer to a utility process is silently dropped, so it's copied.
    - A utility process's port "close" doesn't come when the page reloads, so the main process stops it.
    - `Int16Array.from` with a function takes seconds over a song, so it's plain loops.
- **Where:**
  - **Stems:** `src/features/stems/` (new: `index.js`, `dock.js`, `mix.js`, `spans.js`, `memory.js`, `opus.js`, `project.js`, `worker.js`, `stems.css`) and `electron/stems/` (new: `index.js`, `process.js`, `separate.js`, `stft.js`, `model-file.js`). The wiring is marked "Stems (" in `src/app.js`, `src/features/open-file.js`, `index.html`, `src/config.js` (`stems`), `electron/main.js`, `electron/preload.js` and `src/waveform.js`.
  - **The Mixer:** `src/core/balance.js` (new), `src/ui/controls.js`, `src/config.js` (`balance`).
  - **Elsewhere:** `src/audio/engine.js` (`loadStems`, `writeStems`, `setStemGains`, `dropStems`), `src/vendor/signalsmith-stretch/`, `src/core/resample.js`, `src/project/format.js` (version 2), `src/features/project/`, `electron/project-files.js`, `electron/system.js` (memory), `style.css`, `docs/glossary.md`, `README.md`, `THIRD_PARTY_NOTICES.md`, `scripts/make-fake-stem-model.py`.
  - **Tests:** `tests/e2e/21-stems.cjs` (new), `tests/e2e/stem-process-slow.cjs`, harness hooks (a stand-in model whose stems are the song ÷ 6, `setStemDelay`, `setStemStartFails`, `setStemModelGone`, `memory`), `tests/unit/stems-*.test.mjs`, `balance.test.mjs`, `close-guard.test.mjs`, `project.test.mjs`.
- **Verified by:**
  - `npm test` after the merge: 402 unit, 661 e2e, 28 smoke. A first try failed only because the computer had 2.6 GB free and the memory check refused a test song: topic 21 now pretends there's plenty of memory, except where a check sets less (it passes with the real figure set to 2.6 GB).
  - Before the merge, a throwaway probe, not kept, with 47 checks comparing the six stems' sum with the track's own samples. No bugs found. It covered:
    - songs from 0.5 s to two segments; mono; 22.05 and 48 kHz; silence; a video; MP3, AAC and Vorbis (the stems line up with the song: lag 0);
    - the loop alone at the song's ends, tiny and nearly all of it;
    - speed, pitch, seeking and the loop changed while separating;
    - another file or a project opened mid-separation.
  - The probe's small differences (all inaudible): at rates other than 44.1 kHz, a loop-alone window's edges until the whole song is separated, and the song's last few samples.
  - The owner used the AppImage test build.
  - **Not verified:**
    - Windows and macOS (separation has never run there);
    - the real model's memory since the memory work (the 2 GB for a segment is an earlier measurement);
    - FLAC files, which didn't open in the probe (not the stems: the app's decoding, not checked on `testing`).

## 2026-11-03: Blog post "How to hear the bass in a song (and learn the bass line)" (the website)

- **What:** a ninth post, "How to hear the bass in a song (and learn the bass line)", at `/blog/hear-the-bass-in-a-song/`. Why the bass is hard to hear (small speakers, our ears at low notes, the kick drum, the mix), then six steps: something that can play it, an EQ (the lows up, the rest down, a little of the upper middle kept for the pluck), an octave up, the drums for the rhythm, the chords' roots for the notes, a loop of one bar slowed down. Then from hearing it to learning it, isolated bass tracks, and Try EarBee.
- **Why:** post idea 4 in `docs/blog.md`, aimed at "how to hear the bass in a song" (more searched than "how to learn bass lines by ear"; the owner's choice). An assistant wrote it in the owner's voice; the owner read it and published it as it was.
- **How:** `keyword: "how to hear the bass in a song"`, in the title, the address and the first sentence. True for 0.2.0: the EQ, an octave up, loops, slowing down, the beats; no stems or Focus (after 0.3.0, a stems section and `updated:`). Idea 4 now ends with **Written:** and the link.
- **Where:** `site/blog/hear-the-bass-in-a-song.md`, `docs/blog.md` (idea 4).
- **Verified by:** `npm --prefix site run build`, `node scripts/seo/check.cjs` (no errors or warnings for the post), `npm run check`; the page answers at earbee.org after the push. Not checked by the owner: the general facts the assistant added (small speakers, our ears at low volume, the genres where the bass is up front, the bass playing the chord's root on the first beat).

## 2026-11-01: The post ideas say which have become posts (docs)

- **What:** in `docs/blog.md`, "Post ideas", ideas 1, 3, 5, 8 and 17 end with **Written:** and a link to their post; the list's introduction says so.
- **Why:** the owner asked; finished ideas were still listed as if open.
- **How:** marked rather than removed, so the numbers other notes refer to ("idea 5") stay put. Idea 12 ("ear training by transcribing songs") is left open: whether "Why transcribe" covers it is the owner's call.
- **Where:** `docs/blog.md`.
- **Verified by:** `npm run format:check`.

## 2026-11-01: Blog post "Songs tuned half a step down (with an E♭ tuner)" (the website)

- **What:** an eighth post, "Songs tuned half a step down (with an E♭ tuner)", at `/blog/songs-tuned-half-a-step-down-eb-tuner/`.
  - An E♭ standard tuner right under the first paragraph. It listens through the microphone and shows the string, a needle from −50 to +50 cents, "In tune" (within 5 cents), "Tune up" or "Tune down", and the note it actually hears. Auto finds the string; a string's button plays its note (a plucked-like tone) and tunes that string only. The sound stays in the browser.
  - Why bands tune down; how to tell (E♭ is an awkward key in standard tuning, so a guitar song in E♭ is a first clue; a guitar note below the open low E proves it); tuning down versus shifting the recording up a semitone (a capo can't help); six songs to test your ear on, with no answers given.
- **Why:** post idea 5 in `docs/blog.md`. The owner asked for the tuner and for the title and address to name it ("E♭ tuner" is searched on its own). Naming a song's tuning is a spoiler (the owner's call), so the songs are a test for the ear. An assistant drafted the post; the owner cut and added passages (the key clue is the owner's).
- **How:**
  - `keyword: "songs tuned half a step down"`, in the title, the address and the first sentence.
  - Like the tap tempo calculator: HTML, an inline `<style>` and an inline `<script>` in the post, because posts go online from `testing` and `site/style.css` only from `main`. Only colour variables and `.button` classes that `main`'s stylesheet has too. Hidden without JavaScript. The heading's `id` (`#eb-tuner`) is written in HTML, as the post links to it.
  - The pitch: the McLeod pitch method (normalized square difference, the first peak at least 0.9 of the highest, parabolic interpolation) on 4096 samples, 60–420 Hz, about 30 times a second; a level gate, the median of the last five readings, the reading held a second after the note fades. A picked string is read in its own octave, as low strings sometimes sound loudest an octave up. The microphone without echo cancellation, noise suppression or automatic gain. The tuner doesn't listen while a string's note plays.
  - On phones (≤ 520 px), Auto takes a row of its own and the six strings share the next.
- **Where:** `site/blog/songs-tuned-half-a-step-down-eb-tuner.md`.
- **Verified by:**
  - In Electron, on the preview, with WAV files as a fake microphone: E♭2, D♭3, B♭3 and E♭4 read in tune; 80 Hz as E♭ +49 ("Tune down"); a standard E as E♭ +100, "heard E"; a low E♭ with a weak fundamental in tune; silence shows nothing; a picked string (with its note played) and Stop work; no errors. Screenshots in both themes at 900 and 390 px wide, with no sideways scrolling.
  - Not tried: a real guitar, Firefox or Safari, a real phone. Not checked against sources: which of the six songs are tuned down.
  - `node scripts/seo/check.cjs`: no errors or warnings for the post. `npm --prefix site run build`: the post is built. `npm run check`.

## 2026-10-30: No more "not tried on a Mac" (the website and the release notes)

- **What:** the download section's macOS card no longer says "Not yet tested on a real Mac: tell us how it went", and the release notes no longer say "Not yet tried on a Mac; please report how it does."
- **Why:** the owner has run the Mac builds (the 0.3.0 item "Mac notes"), and asked for both to go.
- **How:** the two sentences are removed; the rest of each Mac note (drag it to Applications, the right-click Open the first time) stays. The site's "issues" link is set by `download.js` for any `data-link="issues"`, so it needs no change now that none is left on the home page. The site's change goes online when `main` moves up; the release notes change with the next release.
- **Where:** `site/index.html` (the macOS card); `.github/workflows/release.yml` (the release body).
- **Verified by:** `npm --prefix site run build`, `node scripts/seo/check.cjs` (only the 2 older warnings), `npm run check`.

## 2026-10-30: Settings › Layout (the top bar can hide itself, the video's buttons always shown); no theme button

- **What:**
  - **A Layout tab in Settings**, after Waveform, with two settings:
    - **Hide the top bar** (off by default). The bar slides away and the stage and the side panel take its room, once.
      - It slides back over them when the pointer reaches the window's top edge, and stays while the pointer is on it or one of its menus is open.
      - It goes 0.6 s after the pointer is off it: below it, or out of the window.
      - A drag up to the top doesn't bring it. Tab into it shows it too.
    - **The video's buttons** (the zoom, its own window, big video): **Always**, the new default, or **On hover**, as before (shown while the pointer is on the picture, one of them has focus, or the picture is zoomed in). The video's own window follows it.
  - **No theme button or menu.** The palette button in the top bar and on the welcome screen, and its colour-theme menu, are gone. Themes are chosen in Settings › Theme only. The welcome screen keeps its gear.
- **Why:** the owner asked for an auto-hiding top bar "as a setting", for the video's buttons to be visible at all times, as a setting with that as the default, and then for themes to be kept to Settings. The first two were added to 0.3.0's scope that day. Built on an experiment branch (`exp/layout-settings`); the owner tried it with `npm start` and asked for the bar not to hide while the pointer is on it.
- **How:**
  - **Settings:** one new section, `layout`, declared like the others (`defineSection`), so the dialog's tab and controls, the main process's checking and saving, and every window's updates come with it. Each setting is applied by its own small feature that reads it with `getPrefs` and follows it with `onPrefsChange`.
  - **The top bar** (`features/topbar-autohide.js`):
    - `.app.topbar-autohide` gives the grid's top row to the workspace (as big video does). The bar is then `position: fixed`, slid up out of sight by `transform`.
    - `.revealed`, `:has(:focus-visible)` (keyboard focus only: a click leaves focus on a button, which mustn't hold it) and `:has([aria-expanded="true"])` (its File menu open) slide it down.
    - Only `transform` changes as it comes and goes, so nothing under it is laid out or redrawn again (playback is king). The slide is 150 ms, off with reduced motion.
    - One `pointermove` listener, only while the setting is on, follows the pointer's height. It shows the bar within `CONFIG.layout.topbarRevealPx` (4 px) of the top with no button held, keeps it while the pointer is within the bar's height, and hides it `topbarHideMs` (600 ms) after the pointer is below it or out of the window.
    - The pointer's height, not `:hover`: a bar sliding in under a still pointer doesn't get `:hover` until the pointer moves, and it hid with the pointer on it.
  - **The video's buttons** (`features/video-buttons.js`): `data-video-buttons` on `<html>`. The CSS shows the bar by default, and hides it under `[data-video-buttons="hover"]` with the old rules for showing it.
  - **The video window** used to copy the theme on `onThemeChange`. It now mirrors `<html>`'s `style`, `data-theme` and `data-video-buttons` with a `MutationObserver`, whatever changes them, so it needs no settings code of its own.
  - **The theme menu's removal:** its markup, its code in `features/settings.js` (`bindThemePicker`, `isThemeMenuOpen`) and its styles (`.theme-menu`, `.theme-item`, `.theme-name`).
    - `.theme-swatch` stays: Settings › Theme uses it.
    - The welcome screen's gear now has the `.icon-button` class, which `.theme-button` used to duplicate.
- **Where:**
  - `src/prefs/index.js` (`layoutSection`), `src/features/topbar-autohide.js` and `src/features/video-buttons.js` (new), `src/features/video-window/index.js` (`followLook`), `src/features/settings.js`, `src/config.js` (`CONFIG.layout`), `src/app.js` (wiring marked "Top bar autohide (" and "Video buttons ("; the header).
  - `index.html`; `style.css` ("Top bar", "Video controls", "Menus (File, beats), and the welcome corner", the reduced-motion block); comments in `src/ui/menu.js`, `src/ui/prefs.js`, `src/ui/pref-fields.js`; `docs/glossary.md` (Top bar, The video's buttons, Settings).
  - Tests: `tests/unit/prefs.test.mjs`, `tests/e2e/08`, `10`, `13`, `16`, `18`.
- **Verified by:**
  - Unit: the layout section's defaults; invalid values fall back.
  - e2e:
    - 13 (the Layout tab; Hide the top bar saved; the bar out of sight and the stage taking its room; a drag to the top doesn't bring it; the pointer at the top does, with the stage staying put; it stays with the pointer on it, at the very top and lower down; it goes after the pointer leaves; it stays while the File menu is open; off puts it back as it was; a theme chosen in Settings applies at once);
    - 08 (the buttons shown without hovering; On hover: shown while zoomed in, hidden once all of the picture shows, shown with the pointer on it);
    - 18 (the video window follows the setting and keeps the theme);
    - 10 (no theme button, buttons or menu; themes through the setting);
    - 16 (the menu checks that were the theme menu's, now on the File menu: shortcuts held off, a real click closes and reopens it, Shift+Tab, Enter and Esc bring focus back). They must not click the File menu's first item, Open…: its file chooser stays active and blocks the video window in topic 18. So the shortcut check presses M, not Space, and the menu opens with one click, as Enter does.
  - `npm run check` on each commit, and `npm test` after the merge (344 unit, 589 e2e, 28 smoke; the third attempt: the first two were undone, for the flaky zoom check, fixed separately, and for test 16 clicking Open…).
  - Not checked: a light theme, a touchpad, a window that isn't maximized.

## 2026-10-30: The flaky video zoom check (test 08) is fixed

- **What:** the check "a file chosen while zoomed in (and wheeled over while it loads) opens with all of its picture" no longer fails now and then. Nothing in the app changed.
- **Why:** it failed twice in a full `npm test` that day, each time after a merge that couldn't affect it (still at 1.197×, one wheel notch), and passed on the next run. The owner asked to fix it "once and for all".
- **How:**
  - **The cause:** the test sent its 8 wheel turns over 200 ms after choosing the file, without checking that it was still loading. When the small test video opened sooner, the last turns reached the new picture and zoomed it, as they should: a user may zoom a file that has opened.
  - **The app was right:** while a file loads, the loading overlay covers the window and the player is inert, so a turn can't zoom the picture then.
  - **Now:** the test waits until the overlay is up, sends the turns at once, and the page notes for each turn it gets whether the overlay was still up. The check needs at least one turn (Chromium merges turns sent together), all of them during the load, and the new video showing all of its picture. If a turn ever comes late again, the failure says so.
- **Where:** `tests/e2e/08-video.cjs`.
- **Verified by:** `TB_TOPICS=03,08 npm test` three times, the third with every CPU core kept busy: the check passed each time, its turns arriving as 2 merged events, both during the load. In the busy run, "the proxy is built where a drag went" failed: background building is slower when the computer is saturated, by design (playback first); it passed in the other two.

## 2026-10-30: The EQ's Focus: keep one range of notes, with presets for instruments and voices

- **What:**
  - The EQ has a **Focus**: it keeps one range of notes and cuts everything outside it, to hear one instrument or voice.
  - The range is set in **note names**, with two knobs in the EQ's popover, Lowest and Highest. A double-click on a value types a note ("E2", "f#3", "Bb1"). An end pushed past the other pushes it along.
  - **Presets**, as chips above the knobs: Bass guitar (B0–C5), Guitar (D2–C7), Soprano (A3–F6), Alto (D3–C6), Tenor (A2–G5), Bass voice (C2–C5), Piano, left hand (A0–F4) and Piano, right hand (B3–C8). A preset turns the EQ on. A range that matches no preset is "Custom". "Off" is the whole range, A0–C8, which cuts nothing.
  - While it cuts, the side panel shows it under the EQ's title ("Bass guitar · B0–C5"), muted while the EQ is off. A click opens the popover.
  - **It follows the pitch shift:** with the bass moved up an octave, the Bass guitar preset still keeps the bass.
  - The EQ's On/Off turns the Focus off too. The popover has the Focus first, then the bands (with their Reset, which leaves the Focus alone). The side panel's button is now "Focus, bands".
  - Saved in projects. A project saved before opens with the Focus off. A new file starts with it off, and Reset sound turns it off.
- **Why:** the 0.3.0 item "EQ presets for different instruments": filter out everything that isn't in a bass guitar's range, SATB too, "maybe some smarter way to do EQ for the purposes of transcribing music". The five bands are too wide to isolate one instrument, and set in Hz. The owner chose a range of notes to keep, on top of the bands, with presets for the bass guitar, the guitar, the four voices and the piano's two hands. Built on an experiment branch (`exp/eq-focus`); the owner tried it as an AppImage ("good for now").
- **How:**
  - **Audio:** Signalsmith → the Focus (a high-pass, then a low-pass) → the bands → volume → limiter. Each cut is an 8-pole Butterworth filter (48 dB an octave): 4 two-pole biquads with the Butterworth Qs (`butterworthQs`), flat up to the cutoff and 3 dB down at it. Identical Q 0.707 stages would be 12 dB down there.
  - The cutoffs are the edge notes' frequencies (A4 = 440 Hz), times 2^(pitch shift / 12): the EQ comes after Signalsmith, which is the source, so nothing can go before it.
  - An end at A0 or C8 cuts nothing on that side, so no separate on/off flag is needed. The filters then sit at 10 Hz (the high-pass) and the Nyquist frequency (the low-pass). Changes ramp like the bands' gains, so they don't click.
  - **The ranges** cover each instrument's notes plus its lowest overtones, which make a note easy to name. They are a first guess, to tune by ear.
  - **Settings:** `eqFocusLow` and `eqFocusHigh`, MIDI note numbers, are two more `SLIDERS` entries, so the knobs, typing, Reset sound and a new file come for free. A `SliderSpec` can now have `typed` (how its value is shown and read when typed).
  - **Projects:** the `sound` section saves `focus: { low, high }`. The high end is restored first, so the low one can't push it.
- **Where:**
  - `src/config.js` (`CONFIG.eq.focus`), `src/core/focus.js` (new: `noteNumber`, `noteFrequency`, `focusCutoffs`, `butterworthQs`, `focusPresetFor`), `src/core/format.js` (`noteName`).
  - `src/audio/engine.js` (`buildGraph`, `applyEq`, `setFocus`), `src/context.js`, `src/ui/controls.js` (`buildEqKnobs`, `applyFocus`, `setFocusPreset`, `parseNote`, the `typed` option), `src/ui/dom.js` (`renderFocus`, `focusChips`), `src/features/project/sections.js`.
  - `index.html` (the popover, `#eqFocusSummary`), `style.css` ("EQ: on/off in the dock, the Focus and the band knobs in a popover"), `src/app.js` (the header), `docs/glossary.md` (EQ, Focus).
  - Tests: `tests/unit/focus.test.mjs` (new), `tests/e2e/01`, `05`, `07`, `16`.
- **Verified by:**
  - Unit: note names and numbers both ways for every note, frequencies, the cutoffs (the ends cut nothing, the pitch shift moves them), the Butterworth Qs for 1, 2 and 4 stages, the presets inside the range and matched back.
  - e2e: 01 (the chips and knobs; a preset's notes, the EQ on, the summary; an end pushing the other; Off); 07 (a bad file keeps the Focus, a new file turns it off); 16 (saved and reopened in a project; an older project without it opens with it off); 05 (screenshots of the popover and the summary).
  - The AppImage `dist/EarBee-0.2.0-exp-eq-focus-2026-10-30-2006-x86_64.AppImage`, smoke test passed, tried by the owner.
  - `npm run check`, and `npm test` after the merge (342 unit, 581 e2e, 28 smoke).
  - Not checked: a light theme, and every preset by ear.

## 2026-10-30: earbee.org in the app's new look (the website)

- **What:** the site looks like the app since its new look.
  - **Colours:** the app's warm EarBee and EarBee Light themes, in place of the old blue-grey ones. The browser's theme colour too.
  - **The top bar** is like the app's: across the whole window, held at the top, on the panels' colour with a hairline under it. The links are quiet buttons, Download a soft one, and the theme switch an icon button behind a hairline.
  - **Buttons and keycaps** are soft, like the app's: a hairline and a tint on hover, 8 px corners.
  - **Flat parts instead of cards:** the downloads are one panel with hairlines between the systems (the visitor's own has an amber line along its top, and its button is amber). The key list, the box after a post and the phone note are flat with hairlines. The screenshot and the clips lose their big shadow and ring.
  - **The waveform strip** sits in a well, like the app's waveform.
  - **The blog:** hairlines and the app's corners.
  - **Two fixes:** buttons use the page's font (the BPM post's Tap and Start again were in the system font). On a 320 px phone, the hero's download keeps its label on one line, with the size under it when it doesn't fit beside it (it used to split into two narrow columns).
- **Why:** the 0.3.0 item "Colors that match the app". The owner chose "a bolder redo", on an experiment branch (`exp/site-new-look`), with no new screenshots or clips yet.
- **How:**
  - The colours and the derived tokens (`--surface-hover`, `--hairline`, `--inset`, `--inset-shade`, `--radius`, `--radius-sm`) are the app's: `src/themes/palettes.js` and `cssVariables()` in `src/themes/index.js`, copied by hand into `site/style.css`.
  - Every class name and colour variable the site had is kept, and new ones are only added. The posts go online from `testing` but with `main`'s `style.css`, so a post written against the new names would break online until `main` moves up.
  - The top bar keeps the page's width inside it with `padding-inline: max(16px, (100% - 1120px) / 2)`. `scroll-padding-top` keeps a jump to `#download` clear of it.
  - The well has a hairline edge, which the app's doesn't need: on the site it sits on the page's background, not on a panel.
  - **Not changed:** the screenshot, the clips, the themes clip and its swatches. The EarBee swatch keeps the old colours to match the clip, until they are recorded again (the 0.3.0 item "New screenshots and clips").
  - Goes online when `main` moves up.
- **Where:** `site/style.css` (the tokens; "Top bar", buttons and keycaps, "Screenshot", "Sections" (the key list, the downloads), "Blog", "Narrower screens"); `site/_includes/base.njk` (`theme-color`); `site/download.js` (the theme colour by mode).
- **Verified by:**
  - In Electron, on the built site: screenshots of the home page (every section), the blog's page, a post with a table and the BPM post with its calculator, in both themes at 1280, 820, 390 and 320 px, with no sideways scrolling. The hero's button measured with the longest label and a size at 320, 360 and 390 px.
  - The BPM post with `testing`'s old `site/style.css` still renders.
  - `npm --prefix site run build`, `node scripts/seo/check.cjs` (only the 2 older warnings), `npm run check` on each commit, and `npm test` after the merge (332 unit, 576 e2e, 28 smoke). Its first run had one failure in the video tests (08, "a file chosen while zoomed in … opens with all of its picture": still at 1.2×), so the merge was undone; the second run passed. The redo changes only `site/`, which the app doesn't load, so that check fails now and then, independently of the redo.
  - Not seen by the owner in a browser before the merge.

## 2026-10-30: The site's footer credits Electron and the author (the website)

- **What:** the footer, on every page of earbee.org, now says EarBee is "built on Electron" (beside the MIT licence) and ends with "Created by wiktor.rocks", a link to the owner's site.
- **Why:** the footer credited the libraries but not Electron, which the whole app is built on (0.3.0's to-do item, and a reminder in the owner's scratchpad). The owner asked for the author credit in the same session.
- **How:** two more links in the footer's one line; no new styles. Goes online when `main` moves up (only the posts go online from `testing`).
- **Where:** `site/_includes/base.njk` (the `<footer>`).
- **Verified by:**
  - In Electron, on the built site: screenshots of the footer in both themes, at 1280 and 390 px wide, with no sideways scrolling.
  - `npm --prefix site run build`, `node scripts/seo/check.cjs` (no new warnings), `npm run check`.

## 2026-10-30: Blog post "How to find the BPM of a song (with a tap tempo calculator)" (the website)

- **What:** a seventh post, "How to find the BPM of a song (with a tap tempo calculator)", at `/blog/find-the-bpm-of-a-song-tap-tempo/`.
  - A tap tempo calculator right under the first sentence: tap along (a click, a touch, or Space once clicked) for the tempo with half and double time; or type in a count of beats in 10, 15, 30 or 60 seconds; and the tempo heard at another speed.
  - Which beat to count (half and double time), counting by ear in four steps with a click to check, what beat-finding software gets wrong, why the bars matter more than the number for learning a song, and the tempo heard when a song is slowed down.
  - EarBee: it finds the beats and the bars, a click on each beat to check them, half or double time and moving the bars to fix them, stepping and looping by the bar.
  - The site's reading time leaves out a post's own script and styles, which would otherwise count as words.
- **Why:** post idea 8 in `docs/blog.md`, chosen by keyword research (`local/seo/opportunities-2026-10-30.md`): "how to find the BPM of a song" had the most search suggestions of the phrases looked at, and its top results were weak (copied "10 easy ways" pages). The owner asked for the calculator, near the top, and for the title and address to say so. An assistant wrote the post in the owner's style.
- **How:**
  - `keyword: "how to find the bpm of a song"`, in the title, the address and the first sentence; "tap tempo" in the title, the address and the calculator's heading.
  - The calculator is HTML, an inline `<style>` and an inline `<script>` in the post itself: posts go online from `testing`, but `site/style.css` only from `main`. It uses the live site's colour variables and `.button` classes, so it follows both themes. Hidden without JavaScript.
  - The tempo from taps is the average over the whole run of taps (steadier than the last few); a pause of over two seconds starts a new run.
  - The heading has an `id` written in HTML (`#tap-tempo-calculator`): Markdown headings get none, and the post links to it twice.
  - The reading-time change goes online when `main` moves up; until then the post shows a minute or two more.
- **Where:** `site/blog/find-the-bpm-of-a-song-tap-tempo.md`; `site/eleventy.config.js` (`readingTime`).
- **Verified by:**
  - In Electron, on the preview: synthetic taps every 500 ms give 120 BPM ("half time 60, double time 240"), every 400 ms about 150; Space taps without scrolling the page; 30 beats in 15 s give 120, heard as 90 at 75 %; screenshots in both themes and at 390 px wide, with no sideways scrolling. Not tried on a real phone.
  - `node scripts/seo/check.cjs`: no errors or warnings for the post.
  - `npm --prefix site run build`: the post is built.
  - `npm run check`.

## 2026-10-30: Outside the loop, playback runs normally until the loop catches it

- **What:**
  - With a loop on, a click outside it and Play (or Space) plays from where you clicked. From before the loop, playback runs into it and then stays in it. From after it, playback runs on to the end of the track.
  - A click or a step (arrow keys) outside the loop while playing does the same.
  - The start point (green line, ▶ readout) shows where you clicked, even outside the loop.
  - Before, playback started outside an active loop always moved to the loop start.
  - Drawing, moving (Shift+[ / Shift+]) or turning on a loop while playing still jumps into it at once, as before.
- **Why:** the owner: "If the user clicks outside of the loop and plays back, it plays normally, only when the cursor is again 'caught' by the loop, it stays in there." They chose to keep the jump into a loop that is set while playing.
- **How:**
  - Signalsmith already plays a segment that starts before the loop normally, and wraps it once it reaches the loop's end. `timelinePositionAt` models the same.
  - What it can't do is start a looping segment at or after the loop's end: it would drag it back one loop length per audio block. That's why playback used to be moved to the loop start.
  - Now `apply()` sends a segment starting at or after the loop's end with no loop (0, 0), and plans the track's end for it. A segment before the loop's end carries the loop and plans no end.
  - `playStartFor()` only sends playback back to the top after the end.
  - The start point no longer listens to `"loop"`. A loop set while playing still moves it, through its `"jump"`.
- **Where:**
  - `src/audio/transport.js` (`apply`, `playStartFor`, the header).
  - `src/features/playback.js` (`bindPlayback`, comments); `src/app.js` (COMMON CHANGES); `docs/glossary.md` (Loop).
  - Tests: `tests/unit/transport.test.mjs` (from before the loop it is caught; past it, no loop and the end comes), `tests/e2e/03-audio-and-loop.cjs` (from before, caught and kept; from after, plays on; a click after B while looping plays on), `tests/e2e/04-space-replay.cjs` (the start point and Space outside a loop), `tests/e2e/05-stepping.cjs` (a step past B while looping plays on).
- **Verified by:**
  - `npm run check`; `npm run test:unit` (332 pass); `TB_TOPICS=03,04 npm test` (78 pass, smoke 28).
  - Full `npm test`: 574 pass, 2 fail.
    - Topic 05's "stepping past B while looping lands in loop" relied on the old rule. It now checks that playback runs on (`TB_TOPICS=03,05`: 72 pass).
    - Topic 08's "a file chosen while zoomed in (and wheeled over while it loads)…" is a race in the test that also fails without this change.

## 2026-10-30: The start point holds still while a loop plays

- **What:** while a loop plays, the start point (the green line and the ▶ readout) stays where you started playing. Space replays from there after a pause. Before, it moved on every wrap-around, by a few milliseconds each time. Outside an active loop it still shows the loop start, as before.
- **Why:** the owner, in the 0.3.0 scope: "The start moves by itself while the loop is running, it's moving slightly, by a couple of milliseconds."
- **How:**
  - The transport sends a `"jump"` on each wrap-around. The wrapped position is whatever the first frame after the wrap reads: a few ms past the loop start, a little different each time. The start point followed every `"jump"`, so it crept on each pass. Each wrap also gave the video a new ready point to prepare.
  - A wrap's `"jump"` now carries `{ wrapped: true }`, and the start point ignores it.
  - The other `"jump"` listeners still treat a wrap as a jump: the waveform following, the video and the beat click.
  - Drawing a loop while playing outside it still moves the start point to the loop start, because that isn't a wrap.
- **Where:** `src/audio/transport.js` (`draw`, the Events doc); `src/features/playback.js` (`bindPlayback`, the `returnPoint` comment); `tests/e2e/04-space-replay.cjs`; `tests/unit/transport.test.mjs`.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (331 pass).
  - `TB_TOPICS=03,04 npm test` (76 pass, smoke 28). Its new check (the readout and the line stay exactly the same through two wraps, and Space replays from there) fails without the fix: the start point went from 0:14.511 to 0:14.005, then crept on.
  - `TB_TOPICS=03,08 npm test`: 98 pass. One check fails, "a file chosen while zoomed in (and wheeled over while it loads)…", which also fails on 2 of 3 runs without this change (a race in the test).

## 2026-10-30: Light themes fit the new look

- **What:** on every light theme:
  - the waveform and minimap sit in a softly tinted well instead of a grey one, with a gentle shadow along its top;
  - the waveform stands out as clearly as on the dark themes, and on EarBee Light the amber played part is clearly apart from the rest;
  - Play and Stop use a deeper green and red;
  - on EarBee Light, text in the accent (the chosen speed, the selected Settings tab and menu items, and so on) is a deeper amber that reads on its pale panels.
  - The dark themes look the same as before.
- **Why:** the owner, in the 0.3.0 scope: "After the UI upgrade all light themes look weird."
  - The new look sank the waveform into a well made by mixing the background with black, which turns cream and white into a dull grey.
  - The light themes' wave colours were picked for the white panel the waveform used to sit on. In the well they measured 1.17–1.49:1 (dark themes: 1.77–2.30:1).
  - EarBee Light's amber was 1.12:1 against its wave.
  - Play's green (made for dark panels) was about 1.8:1 on cream.
- **How:**
  - Three new optional theme roles, derived when a theme leaves them out:
    - `inset`: a dark theme's background moved 7 % toward black (as before); a light theme's 4.5 % toward its own text colour, which keeps its hue.
    - `insetShade`: the colour of the well's top shadow.
    - `accentText`: the accent as text, which only EarBee Light sets (`#8a5f00`).
  - Play's and Stop's colours are a fixed table with one shade per scheme, like the marks' colours.
  - The 8 light themes' `wave` colours moved toward their text colour until they reach about 1.8:1 against the well.
  - The logo's "Bee" and the file-kind icon keep the brand amber.
- **Where:**
  - `src/themes/index.js`: `ROLES`, `DERIVED`, `TRANSPORT_COLORS`, `cssVariables`.
  - `src/themes/palettes.js`: the light themes' `wave`, EarBee Light's `accentText`.
  - `style.css`: `:root` (`--inset`, `--inset-shade`, `--accent-text`, `--play…`, `--stop-button…`), `.timeline-wave`, `button.play-button`, `button.ring-button#stop`, and the rules that colour text with the accent.
  - `tests/unit/themes.test.mjs`: new checks, on every theme, of the wave and minimap against the well, the accent text, Play and Stop, and the played part apart from the unplayed.
- **Verified by:**
  - `npm run check`; `npm run test:unit` (331 pass).
  - `TB_TOPICS=03,10 npm test` (64 pass, smoke 28 pass); topic 17 passed.
  - Screenshots of every theme: the light ones looked at; the dark ones' well and Play colours sampled, the same values as before.
  - Not yet tried by the owner in a real window.

## 2026-10-30: Assistants may change the scratchpad, with the owner's approval (AGENTS.md)

- **What:** an assistant may now add to, change or remove from `local/SCRATCHPAD.md`, but only after the owner has approved that exact change. Before, only the owner changed it.
- **Why:** the owner: "change the required docs so that scratchpad CAN be edited, but only after my approval".
- **How:** the assistant shows the words to add, change or remove, and where, and edits only after a yes; each change needs its own yes. At the end of a session, loose ideas come with the exact lines proposed for the scratchpad.
- **Where:** `AGENTS.md` ("First, in every session"; "Read first", item 0; "Ending a session", step 6); `local/README.md` (on this computer only).
- **Verified by:** `npm run format:check`.

## 2026-10-30: Videos open without waiting for a preview nobody sees

- **What:** opening a video no longer waits (up to 3 s) for the low-res copy's "overview", and "Preparing the picture X %" is gone from the loading screen. The low-res copy itself is built as before, in the background, with its progress beside the video's buttons.
- **Why:** since the previous entry, the overview (one frame per keyframe, built first while loading) was never shown: a keyframe stands in for a frame seconds after it, which the owner saw as a wrong frame. It still cost the wait, the CPU and its memory. The owner asked for it to go.
- **How:** the proxy builds only the copy itself (its builders start as soon as the file is prepared, as before); `frameAt` answers `null` where nothing is built, and the page waits for the exact frame. Loading no longer asks the worker about the overview (`overviewReady`, the `watch-overview` / `overview` messages), and the memory check counts only the copy. Measured on the same machine, three openings each, before → after: a 5-minute 1080p MP4 4.7–5.9 s → 5.2–5.4 s, a 3-minute 4K MP4 4.9–7.7 s → 4.7–4.8 s, `long-counter.webm` 1.7–2.7 s → 1.6–1.8 s: as fast or faster, and steadier (for these files most of the time is decoding the sound).
- **Where:** `src/video/proxy.js` (the overview's building and its API gone; `build`), `src/video/video-worker.js` (`startProxy`, `markBuilt`; `watchOverview` gone), `src/video/view.js` (`overviewReady` and `data-proxy-overview` gone), `src/features/open-file.js` (`loadMediaFile`, `checkMemory`), `src/config.js` (`video.proxy.overview` gone); `tests/e2e/08-video.cjs` (the overview's check gone; "several places at once" waits up to 3 s for the builders, as loading no longer gives them that time).
- **Verified by:** `npm run check`; `npm run test:unit`; topics 08, 18, 19, 11, 12, 16 and 03–07 pass (07's "bad file keeps loop of previous song" needs 04–06 before it, as known). The opening times above (`local/bench/media/`).

## 2026-10-30: A new look, a side panel in any order, and no wrong frames after a jump

- **What:**
  - **The look.** The EarBee theme is warm ("Espresso", no navy), and there are two new themes: EarBee Graphite (neutral greys) and EarBee Moss (smoky grey-greens). The layout is flat: no cards, grain or gradients, with hairlines between the parts.
  - **The side panel.** Everything that was under and beside the waveform is now one panel on the right: Speed, Pitch, Volume, EQ, Beats (the ♩ button), Points (▶ ■), Loop (with a hint when there's none), then Marks. The top bar's button hides it all. When the panel is short, the sound part scrolls on its own and the marks keep at least 180 px with their own scrolling. Each section has a grip on its left edge (always shown, faint): drag it up or down, or press ↑ / ↓ with the grip focused, to put the sections in any order, Marks included. Sound sections dragged below the marks get a scrolling area of their own. The order is remembered on this computer.
  - **The transport.** It sits under the waveform, only as wide as the stage: the time on the left; the step arrows, Play (a green ring, filled while playing) and Stop as rings in the middle; the step size as a dashed link on the right. The minimap sits between the waveform and the transport. The continuous waveform is the default shape. With a video, the timeline starts at 23 % of the stage (was 40 %).
  - **The video's buttons** are together in one pill in the picture's bottom-right corner, as on YouTube: the zoom (− 1.0× +), the video in its own window, then big video. It shows on hover and while zoomed in.
  - **No wrong frames after a jump.** Until the video's low-res copy is built (about a minute for a 5-minute 1080p video, up to 2½ minutes for 4K while playing), a click or a drag where it isn't built yet used to show the keyframe before, 1–16 s off, and while playing it held that frame for up to half a second. Now nothing from elsewhere is shown: the picture stays, dimmed, with "Loading the frame…" in the middle, until the exact frame is decoded (0.1–0.6 s at 1080p here). "Loading low-resolution preview 43%" sits just left of the video's buttons until the whole copy is built.
  - **The low-res copy keeps every frame of a 30 fps file.** Before, it dropped every other frame of many 30 fps videos (WebM stores times to the millisecond), so it could be one frame off the sharp picture.
  - **Marks:** a new mark takes the colour after the newest mark's, instead of always Rose.
- **Why:** the owner wanted a calmer, warmer look ("no metallic gradients"), picked the layout and the transport (mock-up 3b, ring transport T3) from mock-ups on a canvas, and asked for the side panel's sections to be movable "so that nothing else has to depend on it", then for the grips always shown ("appearing on hover is distracting"), and for the video's buttons in one place. The owner reported low-res frames turning into a different sharp frame after a click, and the picture freezing on clicks while playing; once that was traced, the owner asked not to see wrong frames at all where the copy isn't built, and for a loading percentage beside the video's buttons.
- **How:**
  - **The panel order** (`src/features/panel-order.js`, self-contained): finds the sections itself (each `.dock-group`, keyed by its `*-group` class, and `#sidebar`), adds the grips, and moves the elements themselves, so every listener stays with them. Sound sections after the marks go into a second `.dock` it makes (`.dock-below`), so each part keeps its own scrolling. Dragging uses pointer events (not HTML drag-and-drop): a line shows where the section would land, docks scroll near their edges, and Esc cancels. The order is saved in browser storage (`earbee.panelOrder`); unknown sections in it are dropped, and new ones go back to their default place.
  - **The video's buttons:** `index.html` has an empty `.video-controls` holder in the pane (the video window's pane has one too). Each feature appends its own button into it (or into the pane, without one), and CSS `order` fixes the order, so removing a feature still only means deleting its own parts.
  - **No wrong frames:** the diagnosis came from a temporary trace of 52 clicks in the worker (removed). The low-res copy's overview (one frame per keyframe, built first while loading) answered where nothing else was built: by design, but a keyframe can be seconds before the click. Now `proxy.frameAt` answers `null` where the copy isn't built (still sending a builder there), and the worker posts `waiting`. view.js then marks the pane `loading-frame` (dimmed, the message) until a frame is drawn. The decoder's frames on the way to a target during a drag are drawn only within `useWhenOffBySeconds` (0.15 s) of it. The worker's `built` message carries `proxy.progress()` (the built parts as shares, and whether all of it is built). view.js shows it in a `.video-loading` label, placed left of the controls by measuring their width (a ResizeObserver): anchoring a pseudo-element to them made it vanish after clicks.
  - **The 30 fps fix:** `keepsFrame` (`src/video/proxy-plan.js`) keeps a frame a frame period after the last one kept, less half a source frame, instead of 0.1 ms.
  - **Measured, not changed:** decoding is software-only here (Electron's GPU video decode isn't available, even with the VA-API switches), about 5 ms a 1080p frame and 20 ms a 4K frame; that is the wait after a jump. A 160 px copy builds only 16 % faster than 320 px (the cost is decoding the original), so a smaller third copy wouldn't help. The overview is still built while loading (and waited for, up to 3 s), but nothing shows it any more.
  - **Waveform seams:** at 90 % display scaling the screen rounded each waveform canvas's start and width separately, leaving a 1 px strip where two met; every canvas but the last now reaches 2 CSS px over the next (`overlapSeam`).
- **Where:** `index.html`, `style.css` (new: "Panel order", "Video loading", "Video controls"; reworked: the tokens, "Top bar", "Stage", "Transport bar", "Marks sidebar", "Sound dock", "Big video", "Video zoom", "Smaller windows"), `src/themes/palettes.js`, `src/features/panel-order.js` (new; its wiring marked "Panel order ("), `src/features/layout.js`, `src/features/big-video.js`, `src/features/video-zoom.js`, `src/features/video-window/` (`index.js`, `video-window.css`), `src/features/stage-split.js`, `src/marks/index.js` (`nextColor`), `src/waveform-draw.js` (`overlapSeam`), `src/video/proxy.js` (`frameAt`, `builtAt`, `progress`), `src/video/proxy-plan.js` (`keepsFrame`), `src/video/video-worker.js` (`serveProxy`, `run`, the `waiting` message), `src/video/view.js` (`markShown`, `showBuilt`, `loadingLabel`, `observePane`), `src/ui/dom.js`, `src/app.js`, `src/config.js`, `src/prefs/index.js`, `docs/glossary.md`; tests: `tests/unit/proxy-plan.test.mjs`, `tests/unit/waveform-draw.test.mjs`, `tests/unit/themes.test.mjs`, `tests/unit/prefs.test.mjs`, `tests/e2e/03`, `08`, `10`, `14`, `17`, `18`, `19`, `tests/preload.cjs`.
- **Verified by:** `npm run check`; `npm test` after the merge (330 unit, 573 e2e, 28 smoke). New checks: in 14, dragging Volume above Speed, Marks above Loop (Loop goes into the dock below), ↓ on a focused grip (the step size stays), the saved order, and the reset; the short window's scrolling side panel. In 08, the video's buttons together in the bottom-right corner in their order, the loading label while the copy is built and gone once it's complete, and a far drag right after opening that draws no frame more than 0.5 s from where the drag was, says it's loading, then shows the exact frame. In 18, the video window's zoom in its bottom-right corner. In 17, the seams at four display scalings. Unit: the thinning at 30 fps (ms-rounded), 60 fps and 24 fps. Screenshots looked at: the panel mid-drag, the video's buttons, the loading label beside the pill, and the dimmed "Loading the frame…". Not tried by the owner in a real window: the panel order, the grips, the video's buttons, the loading behaviour. Not tried at all: a touchpad, light themes on the new layout at every width, hardware decoding.

## 2026-10-28: Blog post "Free Amazing Slow Downer alternative for Mac and Windows" (the website)

- **What:** a sixth post, "Free Amazing Slow Downer alternative for Mac and Windows", at `/blog/free-alternative-to-amazing-slow-downer/`.
  - What Amazing Slow Downer does and costs, a table comparing it with EarBee, what EarBee adds and why each part helps learning, what Amazing Slow Downer does better, the same routine in EarBee in seven steps, Macs, and Spotify.
- **Why:** the next "alternative to" post on the owner's SEO list (local/NEXT-RELEASE-0.3.0.md). The owner asked for EarBee only, without the other free tools ("otherwise it's just a repeat" of the Transcribe! post), and in their own style; an assistant wrote it, the owner approved it.
- **How:**
  - `keyword: "amazing slow downer alternative"`, the most frequent of Google's suggestions (`scripts/seo/keywords.cjs`); "mac", "free" and "spotify", the next ones, have a place in the title, a heading and a section.
  - Prices and features from Roni Music's own pages and store (2026-10-28): $39.95 for Windows or Mac, $9.95 for Android, about $15 for iPhone and iPad, free Lite versions on phones; no Spotify or Apple Music on computers, and none on phones since September 2022.
  - The table's "No" for Amazing Slow Downer's waveform loops, marks, beats, video and YouTube links wasn't confirmed from its pages; the owner accepted the post as it is.
  - EarBee is described without keys or numbers (the blog's rule).
- **Where:** `site/blog/free-alternative-to-amazing-slow-downer.md`.
- **Verified by:**
  - `node scripts/seo/check.cjs`: no errors or warnings for the post.
  - `npm --prefix site run build`: the post is built.
  - `npm run format:check`.

## 2026-10-27: Blog post "How to slow down a song without changing the pitch" (the website)

- **What:** a fifth post, "How to slow down a song without changing the pitch", at `/blog/slow-down-a-song-without-changing-pitch/`.
  - Why slowing a record or tape lowers the pitch, what time-stretching does instead, five steps that work in any player, how slow to go, and why very slow speeds sound strange.
  - Shifting the pitch at the same speed (tuning down, cents, a bass line up an octave), and the free ways to do it: YouTube, VLC and Audacity.
  - EarBee comes up in the first paragraph, and the post names its time-stretcher, Signalsmith Stretch.
  - "Why transcribing music by ear makes you a better musician" now links to it, in step 5 of "How to start".
- **Why:** post idea 1 in `docs/blog.md`. An assistant wrote the post in the owner's style, at the owner's request; the owner asked for EarBee earlier in the post and the time-stretcher's mention.
- **How:**
  - `keyword: "how to slow down a song without changing the pitch"`, in the title, the address and the first sentence.
  - The claims about YouTube, VLC and Audacity are the ones already checked for the Transcribe! post (2026-10-25).
  - EarBee is described without keys or numbers (the blog's rule); its percentages are practice advice, not the app's range.
- **Where:** `site/blog/slow-down-a-song-without-changing-pitch.md`, `site/blog/why-transcribe-music-by-ear.md`.
- **Verified by:**
  - `node scripts/seo/check.cjs`: no errors or warnings for the post.
  - `npm --prefix site run build`: the post is built.
  - `npm run check`.

## 2026-10-27: Zooming into the video

- **What:** the wheel over the picture zooms in where the pointer is, up to 8×: the picture first grows to fill its pane (the black bars go), then shows a smaller part of the frame, sharp. Once zoomed in, dragging the picture moves it. Ctrl+= / Ctrl+- zoom around the middle, Ctrl+0 shows all of it. Small "− 1.0× +" controls sit in the picture's bottom-left corner: on hover, and always while zoomed in; a click on the level shows all of it. It works in the main window, in big video and in the video window, and the zoom goes with the picture between them. Each file starts with all of its picture; the zoom isn't saved in projects. If zooming ever fails, the picture goes back to all of it and a message says so: the zoom never costs the picture.
- **Why:** the owner wanted to see a hand on the fretboard or the keys up close. Trying it, the owner found the picture stopping when zooming while playing (fixed), then asked to make sure the feature "doesn't cause huge errors in the future", and to test its edge cases before the merge.
- **How:**
  - **The maths** (`src/video/zoom.js`, pure, shared by the page and the worker): a view is `{ zoom, x, y }`, the middle of what shows as fractions of the frame; `zoomedView` gives the crop and where it goes, `zoomAround` keeps the point under the pointer put, `panBy` follows a drag, `clampView` keeps what shows inside the frame. Every function gives back something drawable for any input (NaN, Infinity, an empty box), and `safeView` checks views that come in messages.
  - **The drawing** (`src/video/video-worker.js`): each frame is cropped as it's drawn (`drawWithFit` with `crop`, in whole pixels: Mediabunny takes nothing else, and a fraction once stopped the worker); proxy frames are cropped with `drawImage`. The worker keeps a copy of the frame on screen (paused; and playing zoomed in while frames come more than 80 ms apart, i.e. at slow speeds), so a zoom, a move or a resize redraws at once without decoding; copying every 4K frame at normal speed cost about 15 % more CPU, so it doesn't. Everything that only exists for the zoom runs through `zoomSafely`: if it throws, the zoom resets, the page hears `zoom-failed`, and the frame is drawn as without a zoom.
  - **The page** (`src/video/view.js`, "Zooming in"): keeps the view, sends it to the worker, and keeps it within what the pane's shape allows when the pane resizes, so a drag starts from what's drawn. A new file's shape comes with its first frame; until then it can't be zoomed. `canvas.dataset.zoom` says the view, for the tests.
  - **The input** (`src/features/video-zoom.js`): a wheel pixel zooms by e^0.0015, so a trackpad's many small steps zoom as far as a notch; the wheel over the controls doesn't zoom. A drag follows the window's pointer moves and ends on release, or as soon as a move comes with the button up (a release the window never got, e.g. Alt+Tab mid-drag). Each pane's controls are let go when its window closes (a closed video window's page stays whole, so its elements stay "connected").
- **Where:** `src/video/zoom.js` (new), `src/features/video-zoom.js` (new; its wiring marked "Video zoom ("), `src/video/view.js`, `src/video/video-worker.js` (`setView`, `zoomSafely`, `keepStill`, `drawStill`, `resizeSurface`), `src/app.js` (the keys in SHORTCUTS), `src/features/video-window/index.js`, `src/config.js` (`video.zoom`), `style.css` ("Video zoom"), `docs/glossary.md`; tests: `tests/unit/video-zoom.test.mjs` (new), `tests/e2e/08-video.cjs`, `tests/e2e/18-video-window.cjs`, `tests/make-fixtures.sh` (`rotated.mp4`), `tests/preload.cjs` (`window.__videoWorker`).
- **Verified by:** `npm run check`; `npm test` after the merge (321 unit, 563 e2e, 28 smoke). Unit: the maths, and 20,000 odd inputs that must all give drawable views (they found two NaN holes). In 08: the wheel zooms at the pointer and fills the pane without decoding again; dragging, the keys, the controls, the 8× limit; zooming while playing (fails without whole-pixel crops) and at 0.25× while dragged; broken views sent straight to the worker; a rotated phone video; and the edge cases: a file chosen while zoomed and wheeled over while loading, a portrait file zoomed at once, an audio file, a far jump where the proxy isn't built, scrubbing, big video on and off, a shorter pane (failed before `keepZoomInPane`), the smallest pane at 8× playing, the wheel over the controls, trackpad-sized steps, Ctrl+wheel (zooms the picture, never the page), sideways scrolling, a drag released over the waveform, a missed release (failed before the `buttons` check), Ctrl+= / Ctrl+- in a knob's typed value (they zoom, as other Ctrl shortcuts work there; the field keeps its text). In 18: zooming in the video window, its controls and Ctrl+0, the zoom coming back with the picture, the picture brought back mid-drag, and a closed window's controls let go (failed before `pagehide`). Measured (`BENCH=zoom`): 1080p zoomed plays as at 1×, 4K zoomed about +3–4 % CPU. The owner tried it in a real window before the edge cases ("it's working now"). Not tried in a real window: a touchpad's scroll and pinch, smoothness at 4K while dragging, two screens of different sharpness, a very wide video, 8K, memory after many 4K videos.

## 2026-10-27: The next release's scope, in a file of its own (AGENTS.md)

- **What:** what goes into the next release is kept in `local/NEXT-RELEASE-<version>.md`: a few things to finish (each with "done when"), what's already in (written for the release notes), and the release steps with the number filled in. Assistants show its open items at the start of every session, after the reminders, tick them off, and say so when a request isn't in its scope; only the owner changes the scope. The first is `NEXT-RELEASE-0.3.0.md`.
- **Why:** the owner's reminder: "Keep a 'Next release' doc, that will keep only the changes you want to make in the next release, so that you don't drown in ideas", to keep the scope narrow enough to keep releasing.
- **How:** next to the scratchpad and FOR-TOMORROW.md in `local/` (not committed). 0.3.0 is the next number: new features since 0.2.0 (docs/maintaining.md, "Choose the number"). Its scope, chosen by the owner: what's on `testing`, plus the video zoom (edge cases, then the merge), Electron's credit on the site, new screenshots and clips, and the Mac notes.
- **Where:** `AGENTS.md` ("First, in every session", "Read first" item 0, "Ending a session" step 6), `docs/maintaining.md` ("Putting out a new version"), `local/README.md` and `local/NEXT-RELEASE-0.3.0.md` (local).
- **Verified by:** `npm run format:check`; the file read back against the CHANGELOG since 0.2.0 and the site (the footer already credits the other parts, so only Electron is missing; the README's picture points to a file that doesn't exist).

## 2026-10-27: earbee.org: questions on the home page, and llms.txt

- **What:** the home page gets a "Questions" section before Download: ten short questions and answers (is it free, does slowing down change the pitch, which computers, YouTube, files, the internet, the beats, whether it writes out the notes, Transcribe!, projects), each opening on a click. The same questions go into the page's FAQ structured data, and earbee.org/llms.txt describes the site in plain text for AI assistants: what EarBee is (and isn't), the links, every post and the questions. On `testing` only: they go online with the next release, when `main` moves up (only the posts are published from `testing`).
- **Why:** the owner asked how to be found in the age of AI assistants (they found apps through ChatGPT themselves), and chose these two of the suggestions: answers that assistants and search engines can quote as they are, and the proposed llms.txt (cheap, its effect unproven).
- **How:** one list, `site/_data/faq.json`, feeds the section (a Nunjucks loop of `<details>`), the `FAQPage` JSON-LD (in `base.njk`, for the home page, beside its `SoftwareApplication`) and `llms.txt`, so the three always agree, as Google requires of the structured data. `llms.txt` is built from `site/llms.njk` (as the sitemap is; not an `.html` page, so the sitemap leaves it out), with the posts from `collections.posts` and nothing escaped (plain text). The answers are general (no exact numbers or keys), as for the posts; the "+" / "−" uses `--accent-text`, readable on the light theme.
- **Where:** `site/_data/faq.json` (new), `site/index.html` (the section), `site/_includes/base.njk` (the JSON-LD), `site/llms.njk` (new), `site/style.css` ("Questions", and the section titles' amber bar); `docs/blog.md` ("Change the rest of the site").
- **Verified by:** `npm --prefix site run build`: the page has the ten questions and both JSON-LD blocks parse, with the same questions as on the page; `llms.txt` lists the four posts and the questions, without escaped characters; the sitemap leaves it out. `node scripts/seo/check.cjs`: 0 errors (the 2 warnings were there before). `npm run check`. Looked at in Electron, dark and light at 1280 px and dark at 390 px, a question open. To check by the owner: the list of files in "What files does it open?", and Intel Macs in "Can it find the tempo and the bars?".

## 2026-10-27: A handle between the video and the waveform

- **What:** with a video open, a small grip in the gap between the picture and the timeline. Drag it up to make the waveform taller, down to make the video bigger (the timeline goes down to a thin strip, 110 px), without going to big video. The size is saved in project files, and a new file starts at the usual layout. Like the zoom, dragging it isn't an unsaved change. Big video and the video window hide it. While dragging, the picture stays on screen and the waveform fills its new height at once, then is drawn again once the drag settles.
- **Why:** the owner: "Sometimes I wish I could just find a handle, drag it, and make the video larger, without going to big video mode" (also in the scratchpad). The owner chose the thin-strip minimum and saving it with the project, and kept dragging it from counting as an unsaved change. Trying it, the owner found the picture flickering black and the waveform taking about half a second to fill its new height, then, after a first fix, "still wonky, especially when making it larger"; both are fixed.
- **How:**
  - The stage's video rows are `minmax(var(--timeline-min, 170px), calc(var(--timeline-share, 0.4) * 100%))` for the timeline: without a drag, the layout of before (40 %, at least 170 px). A drag sets `--timeline-share` on `#stage` (the pointer's place, kept to at least 110 px of timeline and 120 px of picture) and lowers `--timeline-min`, once a frame. The handle is an absolutely placed child of the stage's grid in the timeline's row, moved 8 px up into the gap, so it takes no room. Moves and the release are followed on the window, as the pointer capture doesn't take with the tests' synthetic mouse.
  - **The picture:** resizing a canvas clears it, and it was only drawn again with the next frame (or, paused, once decoded again). The worker now copies the picture out before the resize and draws it straight back at the new size; paused, it draws the frame again, sharp, `CONFIG.video.resizeRedrawMs` (150 ms) after the last resize.
  - **The waveform:** WaveSurfer's scroll area was as tall as its drawing, so a growing timeline showed an empty band below it, with the loop and the cursor, until the redraw. Its host, scroll area and wrapper now fill the waveform (`::part`), and while the height settles the drawn layers (`.canvases`, `.progress`) are stretched (`scaleY`) to it; the stretch comes off on `redrawcomplete`. WaveSurfer is given the height in pixels instead of `"auto"`, so it doesn't redraw by itself on height changes: `bindResizeClamp` redraws once, 100 ms after the last change.
- **Where:** `src/features/stage-split.js` (new: `bindStageSplit`, `getTimelineShare`, `setTimelineShare`, `resetTimelineShare`; its wiring marked "Stage split ("); `src/features/project/sections.js` (the `"stage"` section); `src/features/open-file.js`; `src/app.js`; `src/config.js` (`stage`, `video.resizeRedrawMs`); `src/video/video-worker.js` (`resizeSurface`, `fitRect`); `src/waveform.js` (`bindResizeClamp`, `load`); `style.css` ("Stage", a new "Stage split handle" part, the waveform's `::part` heights); `docs/glossary.md` (a "Stage split handle" row); `tests/e2e/16-projects.cjs`, `tests/e2e/19-big-video.cjs`.
- **Verified by:** `npm run check`; `npm test` after the merge (306 unit, 520 e2e, 28 smoke). New checks in 19: the handle in the gap; a drag up of 100 px moves the split 100 px; the 110 px floor; hidden in big video, with the video window and for audio; a new file back at the default; mid-drag, the picture's middle isn't black (fails without the redraw-back) and the waveform is stretched, then redrawn unstretched; a slow drag with pauses keeps the drawing at the waveform's height (fails on the code before the last fix). In 16, the size comes back with the project, and another file starts without it. The owner tried it in a real window: smooth, and after the fixes "it works fine".

## 2026-10-27: The sound dock: drag knobs instead of sliders

- **What:** speed, semitones, fine pitch and volume are round knobs, each with its name and value beside it, and the dock is one slim row (about 64 px tall instead of about 100), so the waveform gets the room. The EQ bands are knobs too, in the Bands popover as before.
  - **Turning one:** drag up to turn it up, down to turn it down; Shift turns it 5× finer. The cursor hides while dragging and comes back where it was. The wheel turns it too (with Shift, one step a notch). Double-clicking a value swaps in a field to type one (Enter sets it, Escape doesn't). Tab and the arrow keys work as before.
  - **The ring** shows the value: from the minimum for speed and volume, from the default in the middle for pitch and the EQ, so up or down reads at a glance.
  - **Speed presets:** 0.5×, 0.75× and 1× next to the knob; all 12 behind "…".
  - **Settings › General › Knob sensitivity** (25–400 %, default 100 %): how far a drag turns a knob.
- **Why:** an idea from the owner's scratchpad ("Visual knobs that you can drag precisely, kind of like oldschool sony vegas"): the sliders took a lot of room and were hard to set precisely. The owner chose the flat ring look, the one-row dock, and the drag, pointer lock, wheel and typing (not a double-click reset); asked for the EQ to stay in its popover; and found 200 and then 400 px for the whole range too sensitive, hence 800, and asked for the setting.
- **How:**
  - The `<input type="range">` of each setting stays, out of sight inside the knob: it still holds the value, so `setSetting()`, project files, the arrow keys and screen readers are unchanged. `buildKnob()` wraps it with an SVG dial (a 270° track, the value's arc and a pointer) and returns `render(value)`, which `setSetting()` calls.
  - A drag keeps an unrounded value (so a slow fine drag still gets from step to step) and sends it snapped to the slider's step (`snapToStep`), only when it changes. Locked, the distance comes from `movementY`; without a lock (refused, or the test window) from the pointer's position. Moves and the release are listened for on the window, because the lock takes over the pointer capture.
  - The drag covers the whole range in `CONFIG.knob.travel` (800 px) at 100 %, divided by `fine` (5) with Shift; a wheel notch is `wheelPixels` (40) of drag at 100 %, whatever the setting.
  - A typed value is read leniently ("−3", "0,75") and snapped; a text field blocks the shortcuts while it's open.
  - The knob doesn't take the focus on a click, so ← / → still step the cursor after a drag (as with a clicked slider).
- **Where:** `src/ui/knob.js` (new: `buildKnob`, `snapToStep`); `src/ui/controls.js` (`initSliders`, `bindTypedValue`, `buildEqKnobs`, `buildSpeedChips`; `buildScales` gone); `src/ui/dom.js` (`speedChips` returns both sets); `src/config.js` (`knob`, `speed.dockPresets`); `src/prefs/index.js` (`knobSensitivity`); `index.html` (the dock); `style.css` ("Sound dock", "EQ", a new "Knobs" section, the narrow and short window rules); `src/app.js` (the header); `docs/glossary.md` (a "Knob" row); `tests/e2e/01-static-ui.cjs`, `tests/e2e/05-stepping.cjs`, `tests/unit/prefs.test.mjs`.
- **Verified by:** `npm run check`; `npm test` on the branch (306 unit, 507 e2e, 28 smoke) and after the merge (306 unit, 508 e2e, 28 smoke). New checks: every slider has a knob, the five EQ knobs are in their popover, the presets (3 and 12) (01); a drag up turns the speed up, Shift turns it 5× finer, Knob sensitivity 200 % turns it twice as far, Shift+wheel moves one step, a typed value sets it (05). Screenshots: `tests/output/dock-knobs.png`, `dock-eq-knobs.png`. The owner tried the drag in a real window (the sensitivity); not yet checked there: the pointer lock, narrow and short windows, light themes.

## 2026-10-27: Settings › Advanced: how much memory sharp video jumps may use

- **What:** a new Settings section, **Advanced**, with **Memory for sharp video jumps**: Off, Low, Normal (the default, as before) or High. Off lets no decoder wait (a jump shows the blurry picture for a moment, as before the ready points); High gives more of them to big videos (two at 4K, with enough memory free). A change applies at once, to the open video too.
- **Why:** the owner asked for the ready points' memory budget as an advanced setting, after it turned out a 4K video often gets none at Normal.
- **How:**
  - `CONFIG.video.readyPoints.levels` holds each level's `maxBytes` and `maxMemoryShare` (Off 0; Low 320 MB, 5 %; Normal 640 MB, 15 %; High 1.28 GB, 30 %); both rise together, or High couldn't give 4K more.
  - `app.js` hands the setting to `videoView.setReadyLevel()`, which sends the level's limits to the worker (again when the worker starts); the worker's `allowedPoints()` uses them, and `setPoints` closes or readies decoders for the new allowance.
  - The help says what it's for: right after a jump the picture can be blurry for a moment, and this memory keeps it ready at the loop start, the start point and the nearest marks. Each option gives its cap and share of free memory; those are CONFIG's numbers, which the prefs layer can't import, so a unit test checks they agree, and that the choices are the levels.
- **Where:** `src/prefs/index.js` (`advancedSection`), `src/config.js` (`video.readyPoints.levels`), `src/video/view.js` (`setReadyLevel`), `src/video/video-worker.js` (the `level` message), `src/app.js`; `docs/glossary.md` (a "Ready points" row); `tests/unit/ready-budget.test.mjs`, `tests/e2e/08-video.cjs`, `tests/e2e/13-settings.cjs`.
- **Verified by:** `npm run check`; `npm run test:unit` (305: the budget at each level, and that the setting's choices are the levels; then the budget and prefs tests again for the numbers in its options); `TB_TOPICS=08,13 npm test` (49 e2e, 28 smoke): Off leaves no decoder waiting (`data-ready-allowed` 0), Normal again readies the loop start's, and Settings has an Advanced tab. Not looked at in a real window yet.

## 2026-10-27: The ready points have a memory budget: fewer of them for big videos

- **What:** how many decoders wait at the video's ready points now depends on the video's size and the memory free: up to 4 at 1080p, 1 at 4K (none when memory is tight), none at 8K. When only some fit, the loop start comes first, then the start point, then the marks. Points closer than 50 ms (the start point just after a loop wrap) share one decoder.
- **Why:** the owner asked to make sure a 4K video can't use up the memory. Measured (`BENCH=points` in `local/bench/app-bench.cjs`, memory per process from `app.getAppMetrics()`), each waiting decoder held far more than its one frame: about 155 MB at 1080p and 380 MB at 4K (Mediabunny decodes up to 8 frames ahead, and H.264 keeps its reference frames), so four at 4K took about **+1.5 GB**. No leak: over 40 loop wraps and 20 mark jumps it went up and down with the number of points, and back to the baseline once they were let go. Also, after each wrap the start point (a few ms after the loop start) got a decoder of its own.
- **How:**
  - `readyPointsFor()` (new, pure, `src/video/ready-budget.js`): a decoder counts as `heldFrames` (48) frames of 1.5 bytes a pixel; together they get at most `maxBytes` (640 MB) and at most `maxMemoryShare` (15 %) of the memory free when the video opens (the main process's `availableMemory`, sent with `setAvailableMemory`). The worker gives decoders to the first that many points only.
  - `setReadyPoints` merges its groups in a fixed order (loop, start, marks) and treats points within `sameSeconds` (50 ms) as one; `takeStandby` takes a decoder for a jump up to that far past its frame, shows its frame and decodes on to the exact one.
  - The canvas's `data-ready-allowed` says how many the video may have.
- **Where:** `src/video/ready-budget.js` (new), `src/video/video-worker.js` (`allowedPoints`, `wantedPoints`, `takeStandby`, the `memory` message), `src/video/view.js` (`GROUPS`, `setAvailableMemory`, the header), `src/features/open-file.js`, `src/config.js` (`video.readyPoints`); `tests/unit/ready-budget.test.mjs` (new), `tests/e2e/08-video.cjs`.
- **Verified by:**
  - `BENCH=points` on `video-5min.mp4` (1080p) and `video-4k-3min.mp4` (4K), page process (Tab) memory: before, 1080p +620 MB with four points and 4K +1,540 MB with four. After: 1080p the same four (three after wraps, the start point sharing the loop start's), +500 MB; 4K one point (the loop start) when 4.8 GB were free, +360 MB, and none in a run with less free. Released, it came back to the baseline each time.
  - `npm run check`; `npm run test:unit` (300, 6 new); `TB_TOPICS=08,12,19 npm test` (45 e2e, 28 smoke), and topic 08's new check that a 360p video may have all four.
  - Not tried in a real window by a person yet.

## 2026-10-27: The video is sharp at once after jumps to the loop start, the start point and the marks (experiment `exp/sharp-jump-points`)

- **What:** up to four "ready points" each have a decoder waiting, already decoded up to their frame: the loop start, the start point (green ▶), and the marks Shift+← / Shift+→ would go to from where playback is. A loop going round, Space, a mark jump, or a jump there while paused, shows the sharp frame at once, with no proxy, and plays on from it.
- **Why:** the owner's idea. After a jump, the blurry proxy showed until the sharp decoder had worked forward from the keyframe before, which in real videos can be seconds back; these are the jumps made over and over while transcribing.
- **How:**
  - Each point gets a decoder of its own (a `VideoSampleSink`), opened at `keyframeBefore` the point and pulled up to the frame there, which it holds. `takeStandby()` makes it the cursor in `start()` and `showFrameAt()`, draws its frame, and the point gets a new one.
  - They get ready one at a time, only while the sharp decoding is idle and playback isn't behind (`busyForPoints`); even the decoder is opened only then, because the start point moves with every click and drag. The proxy builders give way to them.
  - The page sends the points from `showStartPoint` and `setLoopRegion` (`features/playback.js`) and `readyNearestMarks` (`features/marks.js`, on every position, with `previousMark`'s tolerance while playing). `setReadyPoints` merges the groups, drops near-duplicates, caps them at `CONFIG.video.readyPoints.max` and sends only changes. The canvas's `data-ready-points` lists the ones ready.
- **Where:** `src/video/video-worker.js` ("Ready points"), `src/video/view.js` (`setReadyPoints`, the header's "Ready points"), `src/features/playback.js`, `src/features/marks.js`, `src/config.js` (`video.readyPoints`); `tests/e2e/08-video.cjs`.
- **Verified by:**
  - Three new checks in topic 08, on `long-counter.webm` (a loop at 15 s; the keyframe before is at 0): a decoder gets ready there, both wraps show a sharp frame at 15 s at once, and a jump there while paused is sharp at once. With `max: 0` all three fail (the proxy shows), so they measure the change.
  - `npm test` on the merge: 294 unit, 498 e2e, 28 smoke. The test AppImage's smoke test.
  - The owner tried the AppImage on real videos: "it looks pretty good".
  - Not measured: the memory with four decoders waiting on a 4K video (each holds a frame, about 12 MB at 4K, plus its queue).

## 2026-10-27: The website lists matching your tuning (the website)

- **What:** "What it does" on earbee.org has a new item, **Match your tuning**: "Band tuned down to E♭ or D? Shift the song to match your guitar, in semitones and cents, at the same speed." "Slower, same pitch" is about the speed only now (it ended with "Or change the pitch, not the speed.").
- **Why:** the owner's idea, first as "Tune the song to any guitar tuning". Shifting the pitch moves the whole song, so it matches a guitar tuned down as a whole, or a recording off A440; it can't give Drop D or DADGAD, which change single strings. Hence "match your tuning", not "any tuning".
- **How:** the item sits next to "Slower, same pitch" in the first row; there are nine items now, so "Long files, offline" is alone in the last row.
- **Where:** `site/index.html` ("What it does").
- **Verified by:** `npm run check`, `npm --prefix site run build`, `node scripts/seo/check.cjs` (0 errors; its 2 warnings are an existing post's); the built page captured at 1280 px wide.

## 2026-10-27: Esc leaves big video

- **What:** Esc brings the usual layout back from big video, as F does. Esc still stops marking a region and deselects a mark, one thing per press: first a region being marked, then big video, then the selected mark. The button over the picture says "Back to normal (F or Esc)".
- **Why:** the owner asked for it; Esc is what leaves a video player's big or fullscreen view.
- **How:** a key has one entry in `SHORTCUTS`, so Esc's entry calls `escape()` in `app.js`, which tries each in turn. `leaveBigVideo()` acts only while the big layout is on screen, so with the video in its own window Esc doesn't quietly turn off big video for when it comes back.
- **Where:** `src/features/big-video.js` (`leaveBigVideo`), `src/features/marks.js` (`isMarkingRegion`), `src/app.js` (`escape`, the Esc entry); `docs/glossary.md`; test 19.
- **Verified by:** `npm run check`; `TB_TOPICS=14,19 npm test` (60 e2e, 28 smoke), with new checks in topic 19: Esc goes back from big video, a second Esc changes nothing, and a double-click makes it big again; topic 14's Esc checks (stop marking, deselect) still pass.

## 2026-10-27: Slower speeds, down to 0.05×, and Shift+, / Shift+. for the speed

- **What:**
  - The speed now goes down to 0.05× (was 0.25×). The presets start at 0.1× (in place of 0.3×), so there are still twelve.
  - **Shift+,** slows down by 1 %, **Shift+.** speeds up by 1 %; held, they repeat. The shortcuts list shows them under Playback.
- **Why:** the owner wanted to slow very fast passages further than a quarter, and to nudge the speed from the keyboard. Z was the first idea for the keys, but it is "Play while held"; < and > are YouTube's keys for speed.
- **How:**
  - `CONFIG.speed.min` is 0.05; the slider's scale, the clamping and projects follow from it. The video's picture is drawn by its worker, not by `playbackRate`, so Chromium's 0.0625 floor doesn't apply.
  - `nudgeSpeed()` moves by `CONFIG.speed.nudge` (0.01) and rounds to it, so a step lands exactly on a preset and lights its chip (`renderSpeedChips` compares with `===`).
  - The shortcuts are Shift + the physical Comma and Period keys; Shift is matched exactly, so plain , (pause) and . (stop) are unchanged.
- **Where:** `src/config.js` (`speed.min`, `presets`, `nudge`), `src/ui/controls.js` (`nudgeSpeed`), `src/app.js` (`SHORTCUTS`); `README.md`, `docs/glossary.md`, `docs/blog.md`, `site/index.html` (the speed range); tests 01 and 03.
- **Verified by:** `npm run check`; `npm run test:unit` (294); `TB_TOPICS=01,03,04,05,08 npm test` (115 e2e, 28 smoke), with new checks in topic 03: Shift+. from 1× gives 1.01×, Shift+, twice 0.99×, from 0.5× down to 0.49× with no preset lit and back up onto the 0.5× preset.

## 2026-10-26: The website's themes section shows the themes in a clip

- **What:** on earbee.org, "Seventeen colour themes" has a clip above the swatches: the screenshot's scene (a bar of "Main riff" looping at 0.75×) playing while the theme changes every 1.5 s, through all seventeen. The swatch of the theme on screen gets an amber ring. A click on a swatch shows its theme and holds it there; a second click, or a click on the clip, lets it cycle again. The clip is at most 720 px wide, so the swatches show with it. Silent and looping like the other clips; still, with controls, for reduced motion (a swatch then just shows its theme).
- **Why:** the owner's idea: a demonstration of the themes in the app itself, not only their colours; then smaller, to see the ring move along the swatches, and clickable.
- **How:**
  - `scripts/record-site-media.cjs` records it after the other demos, from the real app: the screenshot's scene (now `riffScene()`, shared with the screenshot), playing, with the theme set at fixed times from the start. The order is the swatches' in `site/index.html`, whose new `data-id` is each theme's id. `--only=themes` records just this clip. Its poster is its first slot (EarBee), not its end.
  - The recorder now writes frames by the clock: a late timer tick writes the frames it missed. Before, a busy app made the clip shorter than the recording (21.8 s for 25.5 s), which would have put the page's ring out of step. The other clips will run closer to real time when next recorded.
  - The clip is a `.clip` like the others, the same file for both page modes (`data-dark` and `data-light`), so `showModeMedia` and `calmClips` handle it. `followThemesClip()` lights the swatch at `currentTime / data-seconds`, on each video frame (`requestVideoFrameCallback`), else on `timeupdate`. The ring is an outline, because each swatch sets its own `--bg`.
  - Each swatch is now a `<button>` (`aria-pressed` while held). A click pauses the clip in the middle of that theme's turn; playing again by any way ends the hold. Seeking needs the server to answer range requests: GitHub Pages and Eleventy's preview do, Python's `http.server` doesn't (the clip then stays at 0).
- **Where:** `scripts/record-site-media.cjs`; `site/index.html` (themes section), `site/download.js` (`followThemesClip`), `site/style.css` (`.themes-clip`, `.swatches button`, `.swatches li.on`); `site/img/clip-themes.mp4` and `.webp` (new, 0.96 MB and 43 KB).
- **Verified by:** the clip is 25.47 s, and its theme changes land 60–100 ms after each 1.5 s mark (ffmpeg scene detection); frames from each slot show the swatches' order. The built page, captured at 1280 and 390 px wide: the ring was on Dracula at 4.9 s and on Gruvbox Dark at 9.0 s. On Eleventy's preview, clicks from a script: Nord held the clip paused at 6.75 s with Nord ringed and pressed; Nord again played on from there; Gruvbox Light, then a click on the clip, played on from 20.25 s; the page didn't scroll. A real mouse wasn't tried (the offscreen window's mouse events didn't reach the page). `npm run check`, `npm --prefix site run build`, `node scripts/seo/check.cjs` (0 errors; its 2 warnings are an existing post's). Not looked at in a real browser by a person yet.

## 2026-10-25: The video is decoded and drawn off the page's thread (experiment `exp/video-worker`)

- **What:** a video's picture is decoded and drawn in a worker of its own, not on the page's main thread. The waveform, the cursor and the time readout no longer slow down with the video, and the picture keeps moving when the page is busy. It shows most on big videos: on 4K while finding the beats, the page dropped 2 frames in 20 s instead of 74.
- **Why:** a CPU profile of the page while playing 4K showed drawing the video's frames (`drawImage`) taking 1.7 s of the main thread in 15 s, 4.4 s while finding the beats, on the thread that also moves the waveform and the readout. "Playback is king".
- **How:**
  - `src/video/video-worker.js` (a module Worker) holds what `view.js` did with frames: Mediabunny, the prepared videos, the proxy (`proxy.js`, unchanged), the decode cursor and loop, and the drawing, on OffscreenCanvases. Each canvas is handed over once (`transferControlToOffscreen`). A canvas not in use (the video window's, after it's closed) is shrunk to a pixel.
  - `src/video/view.js` is now the page side, with the same interface, so its callers don't change. It sends the files, the canvases' sizes and the transport's position on each animation frame, with the time it was taken. It puts what the worker drew on the canvas (`data-frame-time`, `data-proxy`, `data-proxy-built`, `data-proxy-overview`).
  - The worker draws on its own animation frames, at the page's latest position moved on by the rate the positions move (`CONFIG.video.clock`, at most 250 ms ahead), so a busy page doesn't hold the picture. Jumps and loops come as `start`, as before.
  - If the worker itself fails, the picture stops for the rest of the session (a canvas can be handed over only once), with one message. The audio is unaffected.
  - The tests' worker count (`tests/preload.cjs`) leaves out the video worker, which runs for the whole session.
- **Where:** `src/video/video-worker.js` (new), `src/video/view.js`; `CONFIG.video.clock`; `eslint.config.js` (worker globals); the file map in `src/app.js`; `tests/preload.cjs`.
- **Verified by:**
  - Visible-window benchmarks (`local/bench/`), 20 s of playing while finding the beats, before → after (with the low priority above):
    - 4K: page frames over 50 ms 74 → 2, p95 67 → 33 ms, the readout's longest stand-still 136 → 94 ms, video 22 → 23.4 fps;
    - 1080p: 11 → 0, p95 33 → 17 ms.
    - The page's main thread was busy 9.9 s of 15 → 4.5 s, with no drawing in it.
  - On the owner's 1080p 25 fps video: every frame shown, the position within 3–4 ms of steady, and the worker's own draws even (uneven 0.8–2.7 %, as on the page before). The 2/3-refresh rhythm of 25 fps on a 60 Hz screen remains, as in any player.
  - `npm test` after merging: 294 unit, 489 e2e, 28 smoke.

## 2026-10-25: Finding the beats gives way to playback (experiment `exp/beats-low-priority`)

- **What:** while the beats are found, a playing video stutters less: the beat model runs at below normal priority, and uses about a quarter less CPU. Finding them is as fast as before where it matters (the first beats in 3–4 s); all of an hour's beats take about 5 % longer (149 s instead of 142).
- **Why:** the owner's note "finding beats slows down the whole app: video lags, the time indicator lags in the waveform", and "playback is king".
- **How:**
  - `os.setPriority(PRIORITY_BELOW_NORMAL)` at the top of the beat model's process (nice 10 on Linux and macOS, "below normal" on Windows). It's set before ONNX Runtime starts its threads, because on Linux a priority is per thread and new threads take their creator's. If a system refuses it, finding still works.
  - ONNX Runtime's threads wait without spinning (`allow_spinning: "0"`, intra- and inter-op): spinning kept the CPU busy between windows for nothing.
  - For measuring such things: `TB_VISIBLE=1` runs the e2e harness in a real, visible window. The offscreen one hid nearly all of the stutter.
- **Where:** `electron/beat-model-process.js`; `tests/e2e/harness.cjs` (`TB_VISIBLE`).
- **Verified by:**
  - A new local benchmark (`BENCH=lag` in `local/bench/app-bench.cjs`) in a visible window, 20 s of playing while finding: on a 5-min 1080p video, frames over 50 ms went from 0–3 to 0, and the worst frame from 33–67 to 33–34 ms. The model's threads showed nice 10.
  - Finding times: first beats 3–4 s, all of an hour's 141–143 s with low priority alone, 149 s with no spinning too.
  - Fewer model threads (2) and one preparing worker were tried and didn't help further: on 4K the remaining stutter came from drawing the video on the page's thread (experiment `exp/video-worker`).
  - `npm test` after merging: 294 unit, 489 e2e, 28 smoke.

## 2026-10-25: "Playback is king" (AGENTS.md)

- **What:** a new first convention in `AGENTS.md`: audio and video play smoothly at all times, with the time indicator and the waveform. Background work (finding the beats, the video's preview copy, downloads, analysis) gives way: lower priority, fewer threads or a pause while playing, and it may take longer.
- **Why:** the owner's guiding rule for the program, said after measuring that finding the beats made a video stutter (experiment `exp/beats-low-priority`).
- **How:** a convention, so any assistant weighs trade-offs the same way. Smoothness is checked in a real window, since the offscreen test window hid nearly all of that stutter.
- **Where:** `AGENTS.md`, "Conventions".
- **Verified by:** `npm run format:check`.

## 2026-10-25: Blog post "Free alternative to Transcribe! for music" (the website)

- **What:** a fourth post, "Free alternative to Transcribe! for music: 5 compared fairly", at `/blog/free-alternative-to-transcribe/`.
  - What Transcribe! does and costs, what a transcribing tool needs, then EarBee, Sonic Visualiser, VLC, Audacity and Play it Slowly (plus YouTube's own speed setting), side by side in a table.
  - When Transcribe! is still worth paying for, which to choose, and why AI transcription won't replace transcribing by ear.
  - "Why transcribing music by ear makes you a better musician" now links to it, in its "Tools" section.
- **Why:** post idea 3 in `docs/blog.md`. The owner wrote the post; an assistant reviewed it.
- **How:**
  - `keyword: "free alternative to transcribe"`. That search is mostly about speech-to-text, so the title and the description say "for music".
  - Fact-checked against each tool's own pages (2026-10-25):
    - Transcribe!: a twentieth of the speed, up to three octaves, the 30-day trial, $39, and lower prices for several copies bought together.
    - Sonic Visualiser's slowest speed is an eighth (its source code; the draft said a tenth).
    - Audacity: since version 3.4, a clip's Pitch and Speed setting keeps the pitch but can't change while it plays (its manual; the draft said Change Tempo only).
    - Play it Slowly plays video.
    - VLC's equaliser menu is named for Windows and Linux only.
  - EarBee is described without keys or numbers (the blog's rule), and its claims were checked against the code.
  - The AI section comes after the comparison, so the answer comes first.
  - Playable was left out: the only listing found calls it a discontinued, paid Mac app.
- **Where:** `site/blog/free-alternative-to-transcribe.md`, `site/blog/why-transcribe-music-by-ear.md`.
- **Verified by:**
  - `node scripts/seo/check.cjs`: no errors or warnings for the post.
  - `npm --prefix site run build`: the post is built.
  - `npm run check`.

## 2026-10-25: Blog posts go online from `testing` (the website)

- **What:** a post goes online when it's pushed to `testing`, without moving `main`. The rest of the site (the home page, the layout, the styles) still goes online from `main`.
- **Why:** the owner didn't want to move `main` up to `testing` for every post. Moving `main` also takes the app's changes along, which should wait until they're tested.
- **How:**
  - The "Website" workflow now runs on a push to `main` or `testing` that changes `site/`. It always builds `main`'s `site/` with `testing`'s `site/blog/` and `site/img/blog/` in place of `main`'s (`git archive` of those two folders, after removing `main`'s, so a post deleted on `testing` goes too).
  - Every run builds the same mix, whichever branch started it, so a push to one branch can't take back what the other published. A change on `testing` outside the posts republishes the same site.
  - The home page stays with `main` because it describes the released app.
  - GitHub's `github-pages` environment must allow `testing` to deploy as well as `main` (Settings › Environments).
- **Where:** `.github/workflows/pages.yml`; `docs/blog.md` ("How it works", "Publish a post", "Change or remove a post", "When something goes wrong", "Quick reference"); `docs/maintaining.md`; `site/README.md`; `README.md`; `AGENTS.md` ("Pitfalls", "Branches").
- **Verified by:**
  - The workflow's posts step, run by hand on a copy of `main` with `testing`'s commit: it takes `testing`'s posts, removes a post that isn't on `testing`, and the site builds.
  - The workflow itself hasn't run on GitHub yet.
  - `npm run check`.

## 2026-10-24: The two flaky CI checks (beats and the welcome screen's motion) (tests)

- **What:** the e2e checks that failed now and then on CI, and passed on a rerun:
  - beats (topic 20): "B finds 120 BPM" (2026-10-18) and "a steady tone has no steady beat" (2026-10-24, on `main`), both showing "♩ Finding the beats 0 %";
  - the welcome screen (topic 02): "…and they move" (2026-10-18 and 2026-10-19), its two animations' clocks at 0 for the whole wait.
- **Why:** the owner asked to fix the flakes for good.
- **How:**
  - **Beats: a race in the test, not the app.** The CI logs show both failures 4 ms after the check before them: the test's wait never ran. `key()` returns before the page has handled the key, and `found()` waited only while the chip read "Finding" or "%". When its first look came before B had been handled, the chip still read "♩ Find the beats", so it returned at once, and the next look saw 0 %. Now `found()` also waits while the chip offers to find the beats (up to 60 s), a new `started()` waits for B to start the finding before the test clicks the chip (a click first would start it, and the late B would then stop it), and `linesShown()` waits for the chip to dim or undim after B hides or shows the lines, in place of fixed 50 ms sleeps.
  - **Welcome: a likely cause, not proven.** The window is offscreen and draws only when asked, and the animations' clocks advance only with frames. The wait now asks for a frame at each look (`wc.invalidate()`, as `shot()` does) and lasts up to 15 s instead of 5. It couldn't be reproduced here (no virtual display; with all cores busy the clocks still moved within 250 ms), so watch CI.
- **Where:** `tests/e2e/20-beats.cjs` (`started`, `found`, `linesShown`); `tests/e2e/02-welcome.cjs` ("…and they move").
- **Verified by:**
  - Beats: with B delivered 300 ms late (a temporary change to `key()` in `tests/e2e/harness.cjs`, taken out again), the old test failed ("B finds 120 BPM" and 22 more) and the new one passed (64 pass). Without the delay, `TB_TOPICS=20 npm test` passed 3 times out of 3.
  - Welcome: `TB_TOPICS=02 npm test` passed twice.
  - `npm run check`.

## 2026-10-24: Blog post "Is ear training worth it?" (the website)

- **What:** a third post, "Is ear training worth it? What drills can and can't do", at `/blog/is-ear-training-worth-it/`. Its answer: yes, if the training is active (singing, tapping, reading, writing, dictation) and used on real music, not only naming intervals in an app. It introduces Paul Hindemith's _Elementary Training for Musicians_ as the model of all-round basic musicianship, and links to a study in which adults learned absolute pitch. It links to both earlier posts.
- **Why:** post idea 17 in `docs/blog.md`, the other side of "Why transcribing music by ear makes you a better musician".
  - The owner wrote the core paragraphs (basic musical aptitude, basic musicianship and Hindemith, learning it like reading, "anything can be learned"); an assistant drafted the rest, polished it in the owner's style, and steered it toward Hindemith's views.
  - The keyword, "is ear training worth it", is the most-suggested question around the topic (`keywords.cjs`); the sections answer the next ones: interval training, how much per day, how long it takes, why it's hard.
  - Hindemith's views and quotes come from the preface of the 1949 Schott edition (the preface is dated 1946), not from memory.
- **How:** a Markdown post with `keyword: "is ear training worth it"`.
- **Where:** `site/blog/is-ear-training-worth-it.md`.
- **Verified by:**
  - `node scripts/seo/check.cjs`: no errors or warnings for the post.
  - `npm run check`.
  - `npm --prefix site run build`: the post is built.

## 2026-10-20: Finding the beats starts at once, on any length of file (experiment `exp/beat-windows`)

- **What:** after B, the first tempo shows within 2–3 s on a file of any length. Before, it took about 14 s for 10 minutes of sound, 69 s for an hour of MP3 and 108 s for an hour of Opus. All the beats are found sooner too. A search whose worker doesn't start within 30 s now fails with a message instead of staying at "Finding the beats 0 %".
- **Why:** the whole file was decoded and turned into the model's input (a log-mel spectrogram) before the model saw any of it, so on long files nothing showed for a long time. The worker that never started explains a CI failure seen twice ("B finds 120 BPM" stuck at 0 %).
- **How:**
  - The model's input is prepared one 30 s window at a time, by 2 workers, keeping a window or two ahead of the model.
    - MP3, MP4/M4A, WAV and FLAC: from the cursor outwards, the model's order, so the part being worked on comes first.
    - WebM, Matroska and Ogg: in one pass from the start, because their timestamps in the middle of a file are 1–3 ms off (measured with `local/bench/timestamps.cjs`).
  - The resampler and the spectrogram can start mid-file and give exactly the frames a whole-file pass would.
  - 2 workers were measured as the best: 1 took 153 s for an MP3 hour, 3 took 137 s, 2 took 134 s. They share the CPU with the model's 4 threads.
- **Where:**
  - `src/audio/beat-input.js` (new: the workers, the windows' order, the start timeout), `src/audio/beat-worker.js`;
  - `src/core/beat-this.js` (`windowSource`, `createWindowSpectrogram`), `src/core/melspec.js`, `src/core/resample.js`;
  - `src/features/beats.js` (`find`, `runModel`, `runSimple`, `stopPreparing`);
  - `CONFIG.beats.prepareWorkers`, `CONFIG.beats.startTimeoutMs`.
- **Verified by:**
  - The demo song looped to 10 minutes and an hour (`local/bench/media/`):
    - the first tempo in 2–3 s on every length;
    - all the beats of an MP3 hour in 134 s (was 183) and of an Opus hour in 162 s (was 222);
    - the beats identical to before, except 2 in the last 9 s of the Opus file, where the frame count comes from the duration.
  - A bug hunt on the test build with real songs:
    - while finding, video plays at the same frame rate (25 and 30 fps) and lag (~20 ms), with no low-resolution frames; the rest of the page redraws at ~52 fps instead of 60;
    - switching files mid-search, edits while filling and projects with beats all work, with no console errors.
  - Topic 20 ten times in a row on the branch.
  - `npm test` after bringing in `testing` (the beat editing, merged with it): 294 unit, 489 e2e, 28 smoke.

## 2026-10-20: Test builds named with their date and time (AGENTS.md)

- **What:** a test build's file name now has the date and time it was built after the branch, e.g. `EarBee-0.2.0-exp-beat-windows-2026-10-20-1518-x86_64.AppImage`. A new build of a branch no longer replaces the earlier one.
- **Why:** the owner asked for it: builds of the same branch had the same name, so which one was which (before or after a change) couldn't be seen.
- **How:** step 3 of "Test builds" adds `YYYY-MM-DD-HHMM` (local time) to the name, and says an earlier build stays and is mentioned to the owner. The two test builds in `dist/` were renamed after their build times.
- **Where:** `AGENTS.md` ("Test builds").
- **Verified by:** `npm run format:check`.

## 2026-10-20: Editing the beats, and beats saved in projects (experiment `exp/beat-edits`)

- **What:**
  - Once the beats are found, a click on the ♩ chip opens the beats menu:
    - **Show the beat lines** (B);
    - **Click on each beat** (Shift+B), moved here from Settings › General; still one setting for the whole app;
    - **Strong first beat of each bar**: off gives no bars at all (all lines alike, no accent, no "1 bar" step, `\` loops a beat);
    - **Steady grid**, on by default: stray extra beats dropped, gaps filled, so the beats don't waver between two tempos;
    - **Half time**, **Double time**;
    - **Subdivisions**: halves, thirds (triplets), quarters, as faint dashed lines that loop edges and marks snap to (never stepped or clicked);
    - **Bars start a beat earlier / later**;
    - **Find the beats again** (keeping the edits).
  - While finding, a click on the chip no longer stops the search; only B does.
  - Projects save the beats and the edits: reopening brings them back at once, without running the model, and the edits can still be undone. The step "1 beat" or "1 bar" now survives reopening.
- **Why:**
  - On a funk song (_Groove or Die_), the beat model counted everything in double time (a beat every 0.23 s; the song's is 0.46 s, 130 BPM), and around 0:08–0:14 it wavered between the two, so the lines looked wrong. Every other beat's score sat right at the model's threshold there.
  - It isn't a porting bug: EarBee's beats matched the Python original's (602 of 602 within 20 ms).
  - The full Beat This! model was measured too (`local/bench/model-compare.mjs`): 83 MB against 10.6 MB, about 1.7× slower, better on some songs, but also in double time on this one. So the small model stays, and choosing the tempo level is left to the user.
  - The owner asked for beat editing as project settings, the menu on the chip itself, an option without strong beats, and the beat click in the beats menu.
- **How:**
  - `beats.raw` keeps what the finder found; `beats.edits` holds the project's edits; `applyBeatEdits` works the edited beats out again from both whenever an edit changes. Everything else (lines, stepping, loops, snapping, the click, the chip's tempo) reads the edited beats, unchanged.
  - The steady grid takes the local beat as the median gap over 32 beats. Where that is about a whole multiple of the song's overall beat, the model counted that stretch at another level: it's brought to the song's level, so the grid fills there too. (On _Let There Be Rock_, the gaps off the grid went from 102 to 6.)
  - Half time keeps the side (odd or even beats) most of the nearby bar starts fall on, so one bar of an odd length doesn't break the grid, and keeps every other bar, so a bar keeps its number of beats.
  - A new project section, `beats`, saves the beats as found (to the ms) and the edits, before `playback`. Sections may now have a `dirtyKey()`, cheaper than `capture()`: the beats count as unsaved by a revision number and the edits, not by every beat. The model finishing in the background also checks for unsaved changes (`beatEvents`).
  - Settings fields can be `inDialog: false`: kept like the others, set elsewhere (the beat click). `bindMenu` takes `canOpen()`, so the chip finds the beats before it opens the menu.
  - The thresholds are in `CONFIG.beats.steady`, the defaults in `CONFIG.beats.edits`.
- **Where:**
  - `src/core/beat-edits.js` (new): `applyBeatEdits`, `steady`, `halfTime`, `doubleTime`;
  - `src/features/beats.js` (`take`, `applyEdits`, `setBeatEdits`, `restoreBeats`, `savedBeats`, "The beats menu"), `src/context.js` (`beats.raw`, `edits`, `subdivisions`);
  - `src/features/project/sections.js` (the `beats` section; `playback` keeps "beat" / "bar"), `src/features/project/index.js` (`dirtyKey`);
  - `src/timeline.js` (subdivision lines), `src/ui/menu.js` (`canOpen`), `src/ui/dom.js`, `src/prefs/` (`inDialog`), `src/features/settings.js`, `src/config.js`, `index.html` (`#beatMenu`), `style.css`;
  - `docs/glossary.md`, `README.md`.
- **Verified by:**
  - `npm test`: 289 unit (18 new in `tests/unit/beat-edits.test.mjs`, one on a fixture of the song's real beats, `tests/unit/fixtures/beats-double-time.json`), 489 e2e (new checks in topics 13, 16 and 20: the menu, every edit, snapping to subdivisions, saving and reopening beats), 28 smoke.
  - The test AppImage's smoke test.
  - The edits on the beats of six real songs (`local/bench/`): _Groove or Die_ gives 130 BPM with nothing off the grid, _Everlong_ is unchanged.
  - Once, topic 20's simple-finder check stuck at "Finding the beats 0 %": the known flake, not reproduced in later runs.

## 2026-10-19: The blog's first two posts, and "not freemium" under every post (the website)

- **What:**
  - Two posts:
    - "Why transcribing music by ear makes you a better musician", at `/blog/why-transcribe-music-by-ear/`;
    - "Easy songs to transcribe by ear: 8 to start hearing chords", at `/blog/easy-songs-to-transcribe/`. Each song comes with a way to work out its chords, never the chords themselves.

    The two posts link to each other.

  - Under every post, the EarBee box now says "No trial, no paid version, no account.", linked to the home page's "Free" section.
  - Two new post ideas in `docs/blog.md`: 16 "how to learn a song by ear", and 17 "the importance of ear training drills".
- **Why:** the blog had no posts.
  - The owner wrote and rewrote the posts with an assistant.
  - The keywords and wording come from the SEO tools' first analysis: people search "transcribing music by ear benefits" rather than "why transcribe songs", and "easy songs to transcribe" is the most-suggested search around the topic.
  - The owner's rules for posts:
    - describe EarBee in general terms (no exact ranges), so app changes don't outdate a post;
    - always call it "a free, open-source player";
    - no spoilers in song suggestions.
  - The box line makes "free" unmistakable, so it isn't read as freemium.
- **How:** the posts are Markdown with a `keyword:` in their headers. The box line is a `<p class="free-note">` in the post layout, styled small and muted under the buttons, with space before the phone note on phones.
- **Where:**
  - `site/blog/why-transcribe-music-by-ear.md`, `site/blog/easy-songs-to-transcribe.md`;
  - `site/_includes/post.njk`, `site/style.css` (the "Blog" section, `.post-cta .free-note`);
  - `docs/blog.md`.
- **Verified by:**
  - `node scripts/seo/check.cjs`: no errors; the two warnings are deliberate, since the first post's title and address leave out "benefits".
  - `npm run check`.
  - A clean `eleventy` build into a temporary folder: both posts and the feed.
  - Screenshots of the post box in light, dark and at 390 px wide. A real phone wasn't checked.

## 2026-10-19: SEO tools for the website, in one removable folder

- **What:** three commands for analysing the website for search engines.
  - `node scripts/seo/check.cjs` checks every page, drafts included: title and description lengths, canonical links, one `<h1>`, internal links and `#parts` (and no published page linking to a draft), the share picture, structured data. For posts, it also checks the keyword's use, duplicate keywords, heading levels, alt text, picture sizes, length, and the sitemap and feed.
  - `node scripts/seo/keywords.cjs <post>` collects Google's search suggestions around a post's keyword and marks which ones the post answers.
  - `node scripts/seo/console.cjs` reads Search Console: the searches per page, and what's worth acting on.

  A new header field, `keyword:`, names the search a post aims at. A new workflow, "SEO", runs the check on pushes that touch the site.

- **Why:** the owner wants posts analysed for SEO automatically, from free sources only. The tools are kept in one place so they can be removed without touching anything else.
- **How:**
  - Node's built-ins only, so there's no new dependency. The check builds a temporary copy of `site/` with its drafts made public, so the real site is never written.
  - It exits with 1 only for an error on a published page.
  - The suggestions come from Google's unofficial suggestion endpoint: about 60 requests, 300 ms apart, cached for 7 days in `local/seo/cache/`, and the run stops at the first refusal.
  - Search Console is read with a service account's key (`local/seo/service-account.json`), signed into a token with `node:crypto`.
  - Words are compared loosely (stop words dropped, common endings removed).
  - Reports go to `local/seo/`.
  - The assistant's analysis procedure, the Search Console setup and how to remove the tools are in the folder's README.
- **Where:**
  - `scripts/seo/`: `lib.cjs`, `check.cjs`, `keywords.cjs`, `console.cjs`, `README.md`;
  - `.github/workflows/seo.yml`;
  - one line in `AGENTS.md`;
  - `keyword:` in `site/blog/why-transcribe-music-by-ear.md`.
- **Verified by:**
  - `check.cjs` on the site: no errors, and `site/` unchanged.
  - Two deliberately broken posts (a draft, and a published post without a keyword) gave every expected `✗` and `!`, and exit code 1 for the published one.
  - `keywords.cjs` on the first post: 60 searches, 14 suggestions with coverage. A rerun came entirely from the cache, and with no network it stopped with a clear message.
  - `console.cjs` without a key prints the setup steps. Its signed token was checked against a throwaway key and a local fake token server; the real API call is untested until the owner has a key.
  - `npm run check`.

## 2026-10-19: The home page's title and description fit search results (the website)

- **What:** the home page's title is "EarBee: a free app for learning songs by ear" (was "EarBee: learn songs by ear"); its description is "A free desktop app for transcribing music: slow it down without changing the pitch, find the beats, loop the hard bar. Windows, macOS, Linux." (141 characters, was 203).
- **Why:** Google cuts a description at about 155 characters and social previews at fewer, so the end of the old one was never seen. The title had room for more of what people search for (an opengraph.xyz check found both).
- **How:** the header of `site/index.html`. The same words go to the `<title>`, the `og:` tags and the `SoftwareApplication` data, which read them from there.
- **Where:** `site/index.html`.
- **Verified by:** `npm run check`; `npm --prefix site run build`, whose home page carries the new title and description.

## 2026-10-19: A share picture that every site shows (the website)

- **What:** when a page of earbee.org is shared (Reddit, Facebook, LinkedIn, forums, chat apps), the preview shows a 1200×630 JPEG of the app instead of the 1280×800 WebP screenshot.
- **Why:** 1200×630 is the size these sites expect, so it isn't cropped; and some (LinkedIn, some chat apps) show no picture at all for a WebP.
- **How:** `site/img/share.jpg` is the dark screenshot scaled to 630 px high, with sides in the app's background colour (the ffmpeg command is in `site/README.md`). `site.json`'s `image`, the default for every page, points to it. The blog guide now suggests JPEG or PNG for a post's own share picture.
- **Where:** `site/img/share.jpg`, `site/_data/site.json`, `site/README.md`, `docs/blog.md`.
- **Verified by:** `npm run check`; `npm --prefix site run build`, whose pages name `https://earbee.org/img/share.jpg` as `og:image`.

## 2026-10-19: Reminders at the start of every session (AGENTS.md)

- **What:** at the start of every session, before answering the owner's first message (whatever it is), an assistant shows the items in the "Reminders" section of `local/SCRATCHPAD.md`, word for word.
- **Why:** the owner wants to be reminded of certain things in the next session, whatever they write to the assistant first.
- **How:** a section at the top of AGENTS.md, which every session loads (CLAUDE.md includes it). Missing file or empty section: nothing is said. The scratchpad is the owner's alone: assistants read it but never change it, even when asked; they suggest, and the owner writes. So "Ending a session" now puts loose ideas in the summary instead of the scratchpad.
- **Where:** `AGENTS.md` ("First, in every session", and "Read first", item 0); the section itself is in `local/SCRATCHPAD.md` (on this computer only).
- **Verified by:** `npm run format:check`.

## 2026-10-19: A blog on earbee.org (the website, built with Eleventy)

- **What:** the website has a blog at earbee.org/blog/.
  - Posts are Markdown files; one with `draft: true` shows in the preview only.
  - New pages: the blog's own page, an RSS feed (`/blog/feed.xml`), a sitemap, `robots.txt` and a "page not found" page.
  - Every page gets its own title, description, canonical address and social-sharing tags. The home page also carries `SoftwareApplication` data, and each post `BlogPosting` data, for search engines.
  - The top bar is now Blog, Download, GitHub and the theme switch. The footer links to the blog and its feed.
  - Links to the website point at earbee.org instead of the github.io address.
  - A guide for the owner, `docs/blog.md`: writing, publishing and changing posts, writing posts that rank, post ideas, Google Search Console and Bing, troubleshooting, and moving to another server.
  - No posts yet: the placeholder post was removed before the merge.
- **Why:** the owner wants search traffic. The blog waited for a custom domain (now earbee.org), so published addresses never change.
- **How:**
  - `site/` is a small Eleventy project with its own `package.json`, apart from the app's. The build doesn't install Electron or ONNX Runtime.
  - The home page's content stays in `index.html`. Its head, top bar and footer moved to `_includes/base.njk`, shared by every page; addresses there start with `/`, so they work from `/blog/<post>/`.
  - Posts are plain Markdown (no Nunjucks), so braces in them stay text. Their address, `/blog/<file name>/`, is computed in `blog/blog.11tydata.js`; a template string isn't filled in there.
  - Drafts are left out of `npm run build` by a preprocessor. `_site/` is ignored as input, in case a build was sent elsewhere with `--output`.
  - `pages.yml` now builds the site and publishes `site/_site`. CI has a `site` job that builds it on every push, so a broken post shows up before `main`.
  - Small-phone top bar: tighter under 400 px; Blog hides under 350 px and GitHub under 600 px.
- **Where:**
  - the site: `site/package.json`, `site/eleventy.config.js`, `site/_data/site.json`, `site/_includes/base.njk` and `post.njk`, `site/blog.njk`, `site/blog/blog.11tydata.js`, `site/sitemap.njk`, `site/robots.txt`, `site/404.md`, `site/index.html`, and `site/style.css` ("Blog", "Narrower screens");
  - the workflows: `.github/workflows/pages.yml`, `ci.yml`;
  - housekeeping: `.gitignore`, `.prettierignore`, `eslint.config.js`;
  - the docs: `docs/blog.md`, `site/README.md`, `docs/maintaining.md`, `README.md`, `AGENTS.md`;
  - earbee.org links: `package.json`, `.github/ISSUE_TEMPLATE/config.yml`.
- **Verified by:**
  - screenshots at 1280 and 390 px, dark and light: the home page is unchanged apart from the top bar and the footer, and the blog page, a post and the 404 page look right;
  - the top bar measured from 430 down to 320 px: no overflow;
  - a production build with a test post: valid feed and sitemap XML, the JSON-LD parses, drafts are left out, and braces and `\\` come out right;
  - the guide's post template and picture command, followed as written;
  - `npm run check`, CI (check and site) on `exp/blog`, and `npm test` after the merge.

## 2026-10-18: An end-of-session routine (AGENTS.md)

- **What:** AGENTS.md has an "Ending a session" section: what an assistant does when the owner says they're done. Stop what's running, put back temporary changes, commit finished work (and decide with the owner about unfinished work), push, tidy up, update `local/FOR-TOMORROW.md`, leave the working copy on `testing`, and sum up.
- **Why:** the owner wants each session to end in a clean, known state for the next one. "Read first" already covered the start of a session. During this one, temporary timing code had to be found and reverted, a commit stayed unpushed overnight, FOR-TOMORROW.md fell behind, and a build left by-products in `dist/`.
- **How:** eight short steps, each with its check where there is one (`git status`, `git status -sb`). No `git stash`, which is easy to forget. Unfinished work on `testing` is the owner's call: a new experiment branch, or left uncommitted and noted in FOR-TOMORROW.md.
- **Where:** `AGENTS.md` ("Ending a session", at the end).
- **Verified by:** `npm run format:check`; followed for the first time at the end of this session.

## 2026-10-18: How to make a test build (AGENTS.md)

- **What:** AGENTS.md has a "Test builds" section: when the owner asks for a test build of a branch, make an AppImage, named after the branch, with the build's by-products removed and the smoke test run on it.
- **Why:** asked for a test build of `exp/beat-windows`, an assistant made an unpacked build (`npm run build:dir`, the only build AGENTS.md listed) when an AppImage was wanted.
- **How:** six steps: a clean checkout, `npm run build:linux`, renaming the file (`EarBee-<version>-<branch>-x86_64.AppImage`, so it isn't taken for a release), deleting `dist/linux-unpacked` and `dist/builder-debug.yml`, the smoke test against the AppImage (`TB_APP_BINARY`), and giving the owner its path. It also says `build:dir` is for testing a packaged build, not for trying one, and that Windows and Mac test builds aren't set up yet.
- **Where:** `AGENTS.md` ("Test builds").
- **Verified by:** the steps were followed for `exp/beat-windows` (the smoke test passed, 28 checks); `npm run format:check`.

## 2026-10-18: Commit messages without trailer lines

- **What:** AGENTS.md now says a commit message is one short line and nothing else: no `Co-Authored-By` or other trailer lines, even where an assistant's tool adds them by default.
- **Why:** the user doesn't want the attribution line on every commit.
- **How:** one sentence added to the commit-message convention. Commits already pushed with the line keep it; history isn't rewritten.
- **Where:** `AGENTS.md` ("Conventions").
- **Verified by:** `npm run format:check`.

## 2026-10-18: No false "couldn't be decoded" when opening another video

- **What:** opening a video while another was playing could show "Part of the video couldn't be decoded, so the picture may stop updating" under the timeline, about the new file, which was fine. That message no longer appears unless the video on screen really fails to decode.
- **Why:** found while measuring performance (`local/performance-report.md`): switching between the demo clips logged `InputDisposedError: Input has been disposed`. Switching 10 times between a 1080p and a 4K clip showed the false message 4 times.
- **How:**
  - The old video's input is disposed as the new one is shown (`discard`), and its decoding loop then fails with Mediabunny's `InputDisposedError`.
  - The loop's one `try` around everything caught that failure. It checked `current`, which by then was the new video, and reported a problem for it.
  - Each pass of the loop now has its own `try`. A failure of a video that is no longer current, or has been discarded, closes its cursor and carries on with the current one. Any other failure goes to the existing handler, unchanged: logged once, and reported once per file.
- **Where:** `src/video/view.js` (`run`); a new check at the end of `tests/e2e/08-video.cjs`.
- **Verified by:**
  - The new e2e check: open another video while one plays, 4 times, and count the messages. It fails without the fix ("1 shown") and passes with it.
  - A local script switching the demo clips 10 times: before the fix 4–7 warnings and 4 false messages; after it, none.
  - `npm run check`, `npm run test:unit`, `TB_TOPICS=03,08,09,18,19 npm test` (142 pass).

## 2026-10-18: The local to-do list becomes a scratchpad

- **What:** `local/TODO.md` is now `local/SCRATCHPAD.md`: loose notes, ideas and things to do or try, with no checkboxes or format to keep. AGENTS.md names it, and says to check it with FOR-TOMORROW.md at the start of a session.
- **Why:** the user wanted a free-form scratchpad rather than a to-do list.
- **How:** the file was renamed and its items kept as plain notes; `local/README.md` and `local/FOR-TOMORROW.md` (both local) point to it.
- **Where:** `AGENTS.md` ("Read first"). The files themselves are local.
- **Verified by:** `npm run format:check`; nothing from `local/` shows in `git status`.

## 2026-10-18: A local/ folder for notes, with a to-do list

- **What:** a `local/` folder at the top of the repo that git ignores, for files that stay on the user's computer. It holds `FOR-TOMORROW.md` (moved in from the top), a new `TODO.md` checklist and a short `README.md` saying what the folder is. AGENTS.md now points to both notes files there.
- **Why:** the user wanted a to-do file as well, and one place for their local files.
- **How:**
  - The two notes files each have one job. FOR-TOMORROW.md is the handoff between sessions: what's in flight, with its next step, and context worth knowing. TODO.md is the checklist of things to do, decide, try, and parked ideas; those sections moved there from FOR-TOMORROW.md.
  - `.gitignore` ignores `local/` instead of the single file. Prettier already skips what git ignores; ESLint's ignore list gets `local/`, so a script kept there can't break `npm run check`.
- **Where:** `.gitignore`, `eslint.config.js`, `AGENTS.md` ("Read first"). The folder itself is local.
- **Verified by:** `npm run check`; `git check-ignore` confirms git ignores the folder, and `git status` shows nothing from it.

## 2026-10-18: FOR-TOMORROW.md, the open threads between sessions (local only)

- **What:** a file kept on the user's computer only, `FOR-TOMORROW.md` at the top of the folder (git ignores it), for what's still important but not done: in flight, to decide, not tried yet, parked ideas, good to know. Each entry says what it is, why it matters and the next step. AGENTS.md lists it first under "Read first", so an assistant starting fresh (after the context was cleared) checks it, and keeps it current.
- **Why:** the user clears the assistant's context between working sessions and wants the open threads to survive that, on their own computer, not on GitHub.
- **How:** it's a plain file the user can read and edit, not an assistant's private notes. `.gitignore` lists it, so it's never committed; AGENTS.md says to read it if it exists, and never to commit it. Finished threads are deleted from it; the CHANGELOG keeps the record. It starts with: CI on the ETXTBSY fix (and moving `main` after), the local-only `backup/testing-2026-10-12` branch, the beat model on Intel Macs, `npm audit`'s findings, the untried Mac builds, the blog and right-click ideas, e2e topics leaning on earlier ones, and where the demo sources are kept.
- **Where:** `.gitignore`; `AGENTS.md` ("Read first"). The file itself is local.
- **Verified by:** `npm run format:check`; `git check-ignore` confirms git ignores the file, and no commit contains it.

## 2026-10-18: yt-dlp starts even when its file is briefly busy (ETXTBSY)

- **What:** starting yt-dlp no longer fails with "spawn ETXTBSY" just after it was set up. That was rare in the app, but frequent in CI: one unit test ("a new search doesn't cancel the setup…") failed on four pushes in a day, sometimes several times running, and each time the job had to be re-run.
- **Why:** the user asked for the flaky test to be fixed. The cause was in the downloader, not the test: the test runs the real setup, which downloads yt-dlp, writes it, and starts it.
- **How:**
  - On Linux, a program can't start while any process has its file open for writing. Right after the setup writes yt-dlp, a process started elsewhere at that moment (in the tests, other tests start processes in parallel) briefly inherits the open file, and the start fails with ETXTBSY. It passes within milliseconds.
  - `run` now tries the start again on ETXTBSY: up to 5 times, waiting 50, 100, 150 and 200 ms, and not after a cancel. Any other error is thrown as before. `spawn()` throws this error rather than reporting it on the child's "error" event (as it does for a missing file), so the retry catches the throw; the first try at the fix handled the event, and the new test showed it didn't work.
  - A new unit test makes the case happen every time: it holds the stand-in yt-dlp open for writing, starts a search, and frees the file 80 ms later. It fails without the fix with exactly CI's error (`spawn ETXTBSY`), and passes with it.
  - AGENTS.md no longer lists the flaky test as a pitfall, and now says e2e topic 09 needs a file open (`TB_TOPICS=03,09`); run alone, one of its checks fails whether or not this change is in.
- **Where:** `electron/downloader.js` (`run`, `runOnce`, `START_ATTEMPTS`), `tests/unit/search.test.mjs` ("starting yt-dlp while its file is busy"), `AGENTS.md`.
- **Verified by:** the new test, 5 runs in a row, and failing without the fix. `npm run check`; `TB_TOPICS=03,09 npm test` (270 unit, 88 e2e, 28 smoke). Then CI on `testing`.

## 2026-10-17: A codebase comfortable for AI assistants: AGENTS.md, a glossary, the main process type-checked

- **What:**
  - **`AGENTS.md`**, the one place an AI assistant starts: what EarBee is (the page and the main process), what to read first, how to find your way in the big files (style.css's outline, CHANGELOG's top), the commands, which checks to run for which change, the conventions, the known pitfalls, and the branches. `CLAUDE.md` includes it, for Claude Code.
  - **`docs/glossary.md`**: the app's words (start and stop point, region, phrase, snapping, beat model, Peak + loudness, the dock, the proxy, project sections…) mapped to the identifiers and files in the code.
  - **The main process is type-checked too.** `npm run check` now runs `tsc` on `electron/` (new `electron/jsconfig.json`) as well as on the page.
  - The header of `src/app.js` ends with "READ ALSO": the glossary and AGENTS.md.
- **Why:** the user wants any LLM to be able to work in the repo without being told the basics each time: where things are, what the app's words mean in code, what to run, and what's known to go wrong. Type-checking the main process catches an assistant's mistakes there the way they're already caught in the page.
- **How:**
  - The pitfalls were scattered through code comments and notes: `ELECTRON_RUN_AS_NODE` from VS Code's terminal, e2e needing a display (`xvfb-run -a`), the harness emptying `tests/output/downloads`, the flaky `spawn ETXTBSY` unit test in CI, `.npmrc` and ONNX Runtime's CUDA, and `site/` being published as is.
  - **Types:** `electron/jsconfig.json` uses the page's lenient settings, with Node's module system (`NodeNext`), Node's types, and the DOM's for `preload.js` and `splash.js`, which run in a page. It found 9 errors, all JSDoc out of step with the code; the fixes change no behaviour. The `fetch` option's type now names `globalThis.fetch` (it referred to itself). Two `resolve` callbacks became `() => resolve(undefined)`. The GPU info gets its shape (Electron types it `unknown`). electron-reload is cast to what it is (its types declare a default export the module doesn't have). The Downloads settings get their type at the call. `allowVideoWindow` gets JSDoc, including `icon`.
  - `@types/node@^22` is now a devDependency, matching the Node the app needs. It came only through electron-builder before (at 24), and could have vanished.
  - Every identifier in the glossary was checked with `grep` against the files it names, and every command in AGENTS.md was run.
- **Where:** new `AGENTS.md`, `CLAUDE.md`, `docs/glossary.md`, `electron/jsconfig.json`; `package.json` (`typecheck`, `@types/node`), `package-lock.json`; `electron/main.js`, `downloader.js`, `windows.js` (JSDoc); `src/app.js` (header).
- **Verified by:** `npm run check` with the new type-check. A type error planted in `electron/beat-model.js` was caught, then removed. The unit tests (269), one unit file on its own, `TB_TOPICS=20 npm test` (41 e2e, 28 smoke) and the style.css outline grep. `npm audit`'s 12 findings are all in electron-builder's and electron-reload's dependencies, as before; `@types/node` added none.

## 2026-10-17: The experiment procedure, step by step; notes for AI assistants

- **What:** the "Trying an idea: an experiment branch" section of `docs/maintaining.md` is now an exact procedure that a person or an AI assistant can follow the same way every time. It starts with six rules: the branch name, stop when something goes wrong, what never to do, where the CHANGELOG is written, who decides, and a clean working tree. Then come procedures A (start), B (work), C (bring in `testing`), D (merge into `testing`), E (throw away) and F (see what's there), each a table of numbered steps with the command and the check of its result. New `AGENTS.md` sums up the branches and the per-change routine for AI assistants and points to the procedure. New `CLAUDE.md` includes it, for Claude Code.
- **Why:** the user wants an LLM to be able to repeat the procedure exactly, every time.
- **How:**
  - Each step's check is something a reader can test: an exact line of output, an exit code (`git ls-remote --exit-code` exits with 2 when a branch isn't there; `git merge-base --is-ancestor` with 0), or "no error". On anything else, rule 2 says stop and report.
  - The two places where failing is expected say what to do. A conflict in C5: `git merge --abort`, then a person resolves it. Failed tests in D5: `git reset --hard ORIG_HEAD` undoes the unpushed merge.
  - D merges with `--no-ff` and a fixed message ("Merge experiment exp/IDEA"), so a finished experiment is visible in the history. C runs first, so D can't conflict.
  - Before D and E an assistant asks the owner (rule 5).
- **Where:** `docs/maintaining.md`, new `AGENTS.md` and `CLAUDE.md`, `README.md` (pointer).
- **Verified by:** `npm run format:check`. Procedures A to E were run in a scratch clone with a local stand-in for GitHub, and every expected output was checked against the real one. A merge conflict in C5 was provoked, and so was `-d` refusing an unmerged branch. Two checks were reworded to match git's real wording: "Deleted branch … (was …)", and "- [deleted]" followed by several spaces.

## 2026-10-17: Experiments on their own branches

- **What:** a third kind of branch, for trying ideas that might not work out: `exp/<idea>` (say, `exp/tuner`), one per idea, made from `testing`. If the idea works, the whole branch is merged into `testing` and deleted; if not, it's just deleted. `docs/maintaining.md` has a new section, "Trying an idea: an experiment branch", with the commands for starting one, keeping it up to date, bringing it into `testing`, throwing it away, finding your way and handling a merge conflict. CI checks every `exp/` branch too.
- **Why:** the user wanted a place to experiment without cluttering `testing`. They compared one permanent `experiments` branch (good commits cherry-picked into `testing`) with a branch per idea, and chose the branch per idea: an idea that works comes back with one merge, and a failed one leaves nothing behind.
- **How:**
  - The rules: one idea per branch; `git merge testing` to keep a long one up to date (no rebasing pushed work); the CHANGELOG entry is written when the idea is merged into `testing`, not on the experiment; an experiment reaches `main` only through `testing`.
  - CI's push trigger is `[main, testing, "exp/**"]`, so experiments get the 1-minute checks (formatting, lint, types, unit tests). The e2e tests, the website and releases stay with `main` and tags. GitHub reads the workflow from the pushed commit, so new experiments made from `testing` get it without `main` moving.
- **Where:** `docs/maintaining.md` ("How it's set up", the new section, "Undoing things"), `README.md` (the pointer to it), `.github/workflows/ci.yml`.
- **Verified by:** `npm run format:check`. A throwaway `exp/ci-check` branch, made, pushed and deleted with the documented commands, got its CI run.

## 2026-10-17: The landing page: beats and loops, demos from the app, phones

- **What:**
  - **A section on the beats** ("It hears the beat. You loop the bar."): finding the beats and bars, and looping a bar then the next, each beside a looping clip of the app. "What it does" gains "Beats and bars", the keys list gains `B`, `\`, `=` `-` and Shift+`[` `]`, and the credits add Beat This! and ONNX Runtime. The top bar's "Beats" link goes to the new section.
  - **A new screenshot and two clips, recorded from the app**, each in a dark (EarBee) and a light (EarBee Light) version, with the Peak + loudness waveform. The page shows the version for its mode, and swaps them when the mode changes. The old screenshot, which still said "TranscriBee", is gone.
  - **Shorter, concrete text** throughout: one idea per sentence, the key and what it does.
  - **Phones and small screens:** a phone or tablet is told that EarBee is a desktop app instead of being offered a download; the top bar keeps the logo, a thumb-sized Download button and the theme switch; the hero's big bee is hidden under 860 px; key combinations and the build command don't break across lines; headings and paragraphs avoid a lone last word; under 1100 px every download is a full-width button, so the Mac card's two sit one under the other.
  - **A little amber in the second half:** a short bar above each section title from "What it does" on, and an amber start to each divider line in "What it does".
  - The hero's "Free and open source" line is gone; the Free section right below says it in full.
- **Why:** the user asked for the page to talk about the 0.2.0 features with screenshots and clips, in plainer words, and to work on phones; then for the details above as they reviewed it on a local server.
- **How:**
  - **The demos:** a stock concert video (Pexels 16803490, whose own soundtrack is silent) with 19 s of "Rock City Ransom" by Ragnar Random (OpenGameArt, CC0) under it. `scripts/record-site-media.cjs` drives the real app offscreen through the e2e harness: each scene opens the file, zooms the waveform in and presses real keys; the clips' frames come from the offscreen window's paint events and go to ffmpeg at 30 fps. It records every scene in both themes and writes `site/img/clip-*-{dark,light}.{mp4,webp}` and `screenshot-{dark,light}.webp`, 1.4 MB together.
  - **Which version shows:** the screenshot is a `<picture>` whose `<source>` follows the system; the clips name their files in `data-dark` / `data-light`. `showModeMedia` in `download.js` gives each the page's mode (a mode chosen with the button overrides the system's), at load, on the button, and when the system changes. Without JavaScript the screenshot still shows.
  - **Phones:** the head script adds `phone` to `<html>` on a phone or tablet (including an iPad that reports itself as a Mac), which swaps the hero's buttons for the note, before the page shows.
  - The section's order is back to the original: the Free section sits right after the hero, as its own spacing assumes.
- **Where:** `site/index.html`, `site/style.css`, `site/download.js` (`showModeMedia`, `currentMode`, `calmClips`), `site/README.md` (the demos, and how to make them again), `site/img/`; new `scripts/record-site-media.cjs`; `eslint.config.js` (`scripts/**/*.cjs` as Node).
- **Verified by:** `npm run check`. The page rendered offscreen at 390, 600, 768, 1024, 1280 and 1600 px, dark and light, with nothing wider than the window. In a browser: a dark system gets the dark set, playing; the theme button swaps everything to light; a light system gets the light set; with reduced motion the clips stay paused on their posters, with controls. Every recorded frame was looked at for leftover hover labels and notifications.

## 2026-10-17: Version 0.2.0

- **What:** EarBee 0.2.0, the first release under the new name. Details are in the entries below, back to "A splash window while the app starts".
  - **New:**
    - **Finding the beats** (B), by the Beat This! model: a line on each beat and a stronger one on the first of each bar, the tempo, and ← / → by beat or by bar. **A click on each beat** (Shift+B) checks them by ear.
    - **Looping by the music:** `\` loops the bar you're in, `=` / `-` double or halve the loop, and Shift+`]` / Shift+`[` move it on or back by a phrase. Loop edges and marks snap to the beats; hold Alt to place them freely.
    - Dragging a loop edge while playing takes effect at once.
    - A **splash window** while the app starts.
  - **Better:** 12 speed presets, finer at the slow end (0.25× to 0.5× in 0.05 steps), beside the Speed title. More room in the From YouTube dialog.
  - **Renamed: ScriBee is now EarBee.**
    - On its first start, EarBee takes over ScriBee's settings: the theme, the window, the download folder and the rest.
    - Project files are now `.ebee`. Rename a `.sbee` file to `.ebee` to open it; the content is the same.
    - New downloads go to `Downloads/EarBee`, unless you chose another folder.
  - **Good to know:** the beat model makes the downloads about 25–30 MB larger (about 45 MB once unpacked; the Intel Mac build 8 MB, without ONNX Runtime). Intel Macs can't run it, so they find beats with the simple finder, without bars.
- **Why:** the user asked for a new release of what was on `testing`, and chose 0.2.0 (new features, while 1.0.0 waits until the Mac builds have been tried).
- **How:** `npm version 0.2.0 --no-git-tag-version`, then `main` moved up to `testing` and tagged `v0.2.0`, which builds the release (docs/maintaining.md, "Putting out a new version").
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** the full `npm test` before `main` moved; main's CI; and the draft release's files: the smoke test against the Linux AppImage, and the Windows and Apple Silicon builds checked for the beat model and ONNX Runtime's native files.

## 2026-10-17: More room in the From YouTube dialog

- **What:** the From YouTube dialog is less cramped. Opened from the welcome screen (no results yet), the option cards no longer sit right on the footer's line. Search results start further below the cards and stop short of the footer, with more space around and between them. The search bar and its button are a little taller, the option cards have more padding, and every part of the dialog keeps the same 22 px side margin as its header.
- **Why:** the user asked for more padding in several places in this dialog, before the 0.2.0 release.
- **How:** spacing only, all in `style.css`:

  | Rule                                    | Was                          | Now                                                                       |
  | --------------------------------------- | ---------------------------- | ------------------------------------------------------------------------- |
  | `.youtube-top` padding                  | `18px 20px 4px`              | `20px 22px` (empty dialog: 20 px between the cards and the footer, was 4) |
  | `.youtube-results` padding, gap         | `10px 14px 10px 20px`, `8px` | `4px 16px 18px 22px`, `10px`                                              |
  | `.search-results` gap                   | `2px`                        | `6px`                                                                     |
  | `.search-result` padding                | `6px`                        | `8px 10px`                                                                |
  | `.youtube-search` height, padding       | `46px`, `0 5px 0 14px`       | `50px`, `0 7px 0 16px`                                                    |
  | `.youtube-search button.primary` height | `36px`                       | `38px`                                                                    |
  | `.youtube-options` gap                  | `10px`                       | `12px`                                                                    |
  | `.youtube-options .pref-field` (new)    | `.pref-field`'s `14px 16px`  | `16px 18px`, in this dialog only; Settings is unchanged                   |
  | `.youtube-footer` padding               | `12px 22px 14px`             | `14px 22px 16px`                                                          |

- **Where:** `style.css`, "From YouTube dialog" and the `.search-result*` rules above it.
- **Verified by:** `npm run check`; `tests/e2e/02-welcome.cjs` and `09-downloads.cjs` (72) with the unit (269) and smoke (28) tests. Screenshots of the dialog opened from the welcome screen, with search results, at 1200×800 and 960×680, and in EarBee Light were checked by eye: nothing wraps, and only the results scroll.

## 2026-10-17: Two beat-finding edge cases

- **What:**
  - Pressing B just as the beat model's process stops for being idle now uses the model as usual. Before, that search fell back to the simple beat finder (no bars).
  - If a beat search fails partway, the beats found so far are forgotten with it: their lines, the beat or bar step, and the clicks. Before, the lines stayed on the waveform while the chip said "Find the beats" again.
- **Why:** both turned up in a review of `testing` before merging it into `main`. Neither had been seen in use; the user asked for them fixed first.
- **How:**
  - **The model's process:** `kill()` returns before the process exits, and `child` stayed set until its `exit` event, so a window sent in between went to the dying process and failed. Now the idle stop (`stop`) forgets the process as it kills it, so the next window starts a new one. Each process keeps its own `pending` requests, so a late `exit` from the old one fails only its own (none), not the new one's.
  - **A failed search:** `fail` now calls `resetBeats(media)`, which also stops the search and puts a beat or bar step back to the default. It does nothing for a search that's no longer the latest (`mine !== search`), so a late failure can't wipe a newer file's beats.
- **Where:** `electron/beat-model.js` (`createBeatModel`: `start`, `stop`, `run`); `src/features/beats.js` (`find`'s `fail`).
- **Verified by:** new `tests/unit/beat-model.test.mjs` with a fake utility process: it starts on the first window; it stops after a minute idle, never while a window runs; a window sent while an idle process is still exiting goes to a new process and is answered (this test fails on the old code); a process that dies fails only its own windows. `npm run check`, the unit tests (269), `tests/e2e/20-beats.cjs` (41) and the smoke test (28). Making a search fail partway would need a fault in the model's answers, which the tests can't inject, so the second fix was checked by reading the code.

## 2026-10-17: Twelve speed presets, finer at the slow end

- **What:** the Speed group has 12 preset buttons instead of 8: 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.6, 0.7, 0.75, 0.8, 0.9 and 1×. The group is now two columns: the title and the slider on the left, the presets on the right, their first row level with the "Speed" title. The presets sit in two rows of six; under 1100 px wide, three rows of four.
- **Why:** the user wanted finer control from the buttons, with the new ones at the low speeds (the old set jumped straight from 0.25× to 0.5×), and the buttons to start at the height of the title.
- **How:**
  - The four new presets fill the 0.25–0.5 gap in 0.05 steps; every old preset stays.
  - The grid was 8 columns (4 under 1280 px). It is now 6, and 4 only under 1100 px: six still fit beside the slider down to 1100 px.
  - The title row and the slider are wrapped in `.speed-main`, a column; `.speed-group` lays it out in a row with the presets. `align-items: flex-start` keeps the presets from stretching to the column's height (they grew to 32 px tall). The rule is `.dock .speed-group` so the short window's `.dock-group { gap: 3px }` doesn't close up the 14 px between the columns; `.speed-main` gets the short window's 3 px gap itself.
  - With the presets beside the title, the dock is 18 px shorter on a wide window (102 px instead of 120) and about the same under 1100 px (118 instead of 120).
- **Where:** `src/config.js` (`CONFIG.speed.presets`); `index.html` (the Speed group: `.speed-main` replaces `.speed-controls`); `style.css` (`.dock .speed-group`, `.speed-main`, `.chips`, the `max-width: 1099px` query, which took over the old 1279 px rule, and the `max-height: 719px` query).
- **Verified by:** `npm run check`. In an offscreen Electron window at 1600, 1440, 1279, 1100 and 960 px wide, and at 1440 and 960 px with a short window (680 px): 12 buttons; a click on 0.35× sets the readout and highlights the button; the first row's top and centre match the title row's; the speed slider is level with the volume slider; the buttons stay inside the Speed group. Screenshots of the dock were checked by eye.

## 2026-10-17: ScriBee is now EarBee

- **What:** the app is called **EarBee** everywhere: window titles, the wordmark (Ear**Bee**, "Bee" in the accent colour), the splash, the theme names (EarBee, EarBee Light), messages, the landing page, the GitHub templates and the docs. Project files are now `.ebee`; existing `.sbee` files don't open any more (rename them: the content is the same). Downloads go to `~/Downloads/EarBee` unless another folder was chosen. On its first start under the new name, the app copies ScriBee's settings folder, and this time nothing resets: the colour theme, the sidebar and the video-window choice all carry over.
- **Why:** the user renamed the app. ScriBee 0.1.0 and 0.1.1 are published, so people's settings had to come along. The user chose `.ebee` only (no reading `.sbee`), and links to `wiktor-rocks/earbee`; the user renames the GitHub repo themselves.
- **How:**
  - Every name was changed by rule (the history entries below keep the old ones): `ScriBee` → `EarBee`, `scribee` → `earbee`, `.sbee` → `.ebee`, `Scri<b>Bee</b>` → `Ear<b>Bee</b>`. So also the bridge (`window.earbee`), the media URL scheme (`earbee-media://`), the video window's frame name, the localStorage keys, the temp-folder prefixes, the theme ids (`earbee`, `earbee-light`), the project format id (`earbee-project`), the package (`name`, `appId: com.earbee.app`, `executableName`, the repo URLs), `site/download.js`'s `REPO`, and `assets/earbee-source.png`.
  - **Settings folder:** `adoptOldSettings()` now copies `…/ScriBee` (marker `adopted-scribee-settings`), with the same rules as before. The TranscriBee step is gone: that name was never published.
  - **Theme:** prefs.json goes to version 2. `upgrade()` maps `scribee` → `earbee` and `scribee-light` → `earbee-light` in `choice`, `dark` and `light`, before the values are normalized (an unknown id would fall back to the default).
  - **Sidebar and video window:** the page reads its new localStorage key and falls back to the old one (`scribee.sidebarHidden`, `scribee.videoPopped`), which the copied folder brings along.
  - Not done: `site/img/screenshot.webp` still shows an older wordmark ("TranscriBee") and needs a new screenshot.
- **Where:** 73 files, the main ones being `package.json`, `electron/main.js` (`adoptOldSettings`), `electron/prefs-store.js` (`upgrade`, `RENAMED_THEMES`), `src/features/layout.js`, `src/features/video-window/index.js`, `src/project/format.js`, `src/themes/palettes.js`, `index.html`, `electron/splash.html`, `site/`, `.github/`, `README.md` and the tests.
- **Verified by:** `npm run check` and the full `npm test` (264 unit, 455 e2e, 28 smoke), with a new unit test for the version 1 → 2 theme step. `adoptOldSettings` was run on its own against temporary folders: it does nothing with `--user-data-dir`, copies once, and leaves later changes alone. `git grep -i -e scribee -e sbee` finds the old names only in this CHANGELOG's history and in the migration code above.

## 2026-10-17: Loop by bar, phrase by phrase; snapping to beats

- **What:**
  - **`\`** loops the bar the cursor is in, or what's being heard while playing. Without bars (the simple beat finder) it loops the beat. Without beats it asks for them (B).
  - **`=` / `-`** double or halve the loop from its start.
  - **Shift+`]` / Shift+`[`** move the loop on or back by its own length: the next or previous phrase. Playing, playback jumps straight into it; paused, the cursor goes to its start.
  - **Snapping:** while the beat lines show, loop edges and marks snap to a beat close by:
    - a Shift+drag drawing the loop, dragging a loop edge, and dragging a mark (a point, a region's edge, or a whole mark by its start), within 8 px;
    - `[` `]` M and R, within a quarter of a beat.
    - Off-beat spots stay where you put them. Hold Alt while dragging to place freely, and hide the lines (B) to stop snapping altogether.
  - **Loop drags take effect live:** while you drag a loop edge or draw a loop, playback already uses the loop where the pointer is. Pull the end in while it plays and it wraps there at once, not only once the mouse is released.
- **Why:** to make the section-by-section routine of transcribing quick: loop a bar, grow it to a phrase, then step phrase by phrase without placing loop edges by hand. The user chose the keys (next to `[` `]`), magnetic snapping, and snapping tied to the beat lines.
- **How:**
  - **On the grid:** a loop whose ends lie on bar lines (within 30 ms), or else on beats, is counted in bars or beats. Doubling, halving and moving use the music's real beat and bar times, so a drifting tempo is followed.
    - Halving a one-bar loop goes on to its beats.
    - A one-beat loop, and a loop off the grid, change by time.
    - Past the last beat, or before the first, the grid goes on by its average spacing.
    - The track's ends cut a loop.
  - **Drags:** `waveform.js` and `timeline.js` can't read the beats (layering), so they take a `snap(time, pxPerSecond)` option, wired in `app.js` to `features/beats.js`. Each tracks the pointer's `altKey`.
  - **Live loop drags:** `onLoopChange` fires from the per-frame pointer update whenever the drafted loop changes, not only at the drag's end. The transport sends a seamless segment and jumps into the loop if the playhead is now outside it, as dragging the speed slider already does on every input. A Shift+click that never made a loop still only seeks.
- **Where:**
  - `core/beats.js` (`snapTo`, `gridTime`, `spanAt`, `onGrid`, `resizeLoop`, `moveLoop`).
  - `features/beats.js` (`snapToBeat`, `snapForDrag`, `beatGrids`).
  - `features/playback.js` (`loopThisBar`, `resizeLoopBy`, `moveLoopBy`; `setLoopStart` / `setLoopEnd` snap), `features/marks.js` (`markPoint`, `markRegion`).
  - `waveform.js` (`bindPointerSeek`), `timeline.js` (`bindDrags`, the marks lane's `draftAt`).
  - `app.js` (the shortcuts, the `snap` options), `config.js` (`beats.snapPx`, `beats.snapKeyFraction`), `README.md`.
- **Verified by:**
  - Unit tests in `tests/unit/beats.test.mjs`: snapping; the grid past its ends; the bar a time is in (including the pickup and past the last); whether a loop lies on the grid; doubling and halving by bars, beats and time, with a drifting grid and the track's end; moving, including past the last bar and at both ends.
  - `tests/e2e/20-beats.cjs`:
    - `\` → 4.26–6.26; `=` → 4.26–8.26; `-` → 4.26–6.26; `-` → 4.26–5.26.
    - Shift+`]` → 5.26–6.26 with the cursor there; Shift+`[` back.
    - A Shift+drag snaps, but not with Alt.
    - `[` near a beat snaps, `[` off the beat doesn't; M snaps.
    - Nothing snaps with the lines hidden; `\` without beats asks for them.
  - `tests/e2e/03-audio-and-loop.cjs`: while playing, the loop end is pulled from 4 s to 2 s with the mouse still held. The loop is already 0.49–2.00 and playback wraps at 2 s before the release, which keeps it.
  - `npm run check` and `npm test`.

## 2026-10-17: Beats by a beat-tracking model, with bars

- **What:**
  - **B** now finds the beats with **Beat This!**, a beat-tracking model trained on many kinds of music. It's much more reliable than the simple finder on soft attacks, swing, rubato, classical and sparse arrangements.
  - It also finds the **first beat of each bar**, drawn as a stronger line.
  - A new step size, **"1 bar"**, sits among the others by its length (↑ / ↓), so ← / → can jump bar to bar. The beat click is **higher on the 1**.
  - **Progressive results:** the model works through the track 30 s at a time, starting around the cursor, so the part you're on has its beats within a few seconds. The chip shows the tempo with the progress ("♩ 120 BPM · 43 %") until the whole track is done.
  - When the model can't run (an Intel Mac, which ONNX Runtime has no build for, or outside Electron), the **simple beat finder** is used as before, without bars. The chip's tooltip says which one found the beats.
- **Why:** the user wanted beat detection that holds up across many kinds of music, with downbeats ("where is the 1").
- **How:**
  - **The model:** Beat This! (CPJKU, ISMIR 2024); its code and weights are MIT, unlike madmom's (non-commercial) or Essentia (AGPL). Its small checkpoint is exported to ONNX once by `scripts/export-beat-model.py`, which also writes reference values from the Python original for the tests.
  - **Its input must match the original's exactly:** mono at 22,050 Hz (our own polyphase resampler, its cut-off tuned to match soxr's top bands), a 1024-point STFT every 441 samples with reflect padding, a slaney mel filterbank (128 bands, 30 Hz to 11 kHz), and log(1 + 1000·x).
  - **Its windows and post-processing** are ported line for line: 1500-frame windows overlapping by 6 frames, joined keeping the earlier one; peaks are maxima within ±3 frames above 0, neighbours merged, and downbeats snapped to beats.
  - **Where it runs:** WebAssembly in the page took about 4 s per window, and WebGPU (about 0.15 s) works on Linux only with Chromium's Vulkan switched on, which is risky for the whole app. So the model runs on the **native ONNX Runtime in an Electron utility process**, on 4 threads: about 1 s per 30 s of sound. The process starts on the first window and stops after a minute idle.
  - **A crash to know about:** ONNX Runtime's memory-pattern planning crashed the utility process (SIGTRAP) on its second run, though not in plain Node. It's turned off, at the same speed.
  - **Speed:** the model's time is in attention over 1500 frames (profiled), so quantizing the weights wouldn't help.
  - **Data flow:** the worker decodes the file once and makes both the spectrogram and the simple finder's answer. The page sends the windows nearest the cursor first through the preload's `beatWindow` and re-picks the beats after each one.
  - **Packaging:** the model and ONNX Runtime's native files are unpacked from the asar. Only the target platform and architecture's binary ships, and no CUDA (about 46 MB on Linux). A project `.npmrc` stops ONNX Runtime's install from downloading its CUDA libraries (about 270 MB).
- **Where:**
  - New `src/core/beat-this.js` (`windowStarts`, `windowInput`, `joinWindows`, `pickPeaks`, `beatsFromLogits`), `src/core/melspec.js`, `src/core/resample.js`, and `src/core/fft.js` (moved out of `core/beats.js`).
  - New `electron/beat-model.js` and `beat-model-process.js`; `electron/preload.js` (`beatWindow`), `electron/main.js`.
  - `src/audio/beat-worker.js` (prepares the spectrogram and the fallback), `src/features/beats.js` (`runModel`, `take`).
  - `context.js` (`downbeat`, `bars`, `barLength`, `method`, `complete`), `core/beats.js` (`stepSizes` with "bar", `beatClockTimes` with indices, `medianGap`).
  - `ui/controls.js`, `ui/dom.js`, `features/playback.js` (the "bar" step), `timeline.js` (`.guide-beat.downbeat`), `audio/engine.js` (the accented click).
  - New `models/beat-this-small.onnx` and `scripts/export-beat-model.py`; `package.json` (`onnxruntime-node` 1.30.0, `asarUnpack`, file patterns), `.npmrc`, `THIRD_PARTY_NOTICES.md`, `README.md`.
- **Verified by:**
  - New `tests/unit/beat-this.test.mjs`, against the Python original's output for the same test clip:
    - the mel filterbank and the spectrogram (within 0.001);
    - **the model's logits, beats and downbeats on our spectrogram, exactly the original's**;
    - at 44.1 kHz through our resampler, the beats within one frame of the original's (with soxr);
    - windows run in any order give the same result;
    - window cutting and joining, peak picking and downbeat snapping, and the resampler (five rates, the length, the low-pass, chunking).
  - `tests/e2e/20-beats.cjs` with a new music-like `bars.wav`: 120 BPM by the model, a line per beat, bars every 2 s, ← / → by beat and by bar, and the simple finder when the model is unavailable (no bars). The same topic passes against a packaged Linux build (`TB_APP_PATH`).
  - A 90 s file fills in progressively: the tempo after about 5 s, and all of it after about 8 s.
  - `npm run check` and `npm test`.

## 2026-10-17: A click on each beat

- **What:** a new switch, Settings › General › **Click on each beat** (off by default), or **Shift+B** while listening. Once the beats are found, a short click plays on each one during playback, so you can hear whether the beat lines sit on the beat. It follows the speed, loops and seeks. A notification confirms Shift+B, and says to find the beats first if they aren't found yet.
- **Why:** the user asked for a way to check the beat detection by ear.
- **How:**
  - Every 25 ms while playing, the clicks for the next 0.12 s are put on the AudioContext clock. The transport's timeline gives the track position at both ends of that span (`positionAtOutput`, the graph's time, before the output delay), and `beatClockTimes` turns the beats between them into clock times, including a span where the A–B loop wraps.
  - The clicks go into the master volume, so they reach the speakers with the same delay as the track. What you hear is the detection's own accuracy, not a scheduling offset.
  - A seek, a loop change (the transport's "jump" and "loop" events) or a new speed cancels the clicks not yet played and works them out again. Pausing, a new file or turning the switch off stops them.
- **Where:**
  - `features/beats.js` ("The beat click": `scheduleClicks`, `cancelClicks`, `updateClicks`, `toggleBeatClick`).
  - `core/beats.js` (`beatClockTimes`), `audio/engine.js` (`click`), `audio/transport.js` (`positionAtOutput`, `loop`).
  - `prefs/index.js` (`general.beatClick`), `config.js` (`beats.click`, `clickLookaheadSeconds`, `clickTickMs`), `app.js` (Shift+B).
- **Verified by:**
  - Unit tests for `beatClockTimes` (any speed, back-to-back spans giving each beat once, a loop wrap), and the General section's new default.
  - `tests/e2e/20-beats.cjs`: Shift+B turns the pref on and off, and playing with it on raises no errors.
  - `npm run check` and `npm test`. The sound itself is checked by ear.

## 2026-10-17: Finding the beats

- **What:**
  - A new **♩ Find the beats** chip in the transport bar, or **B**, finds the open track's beats. While it works the chip shows the progress; a click or B stops it.
  - Once found, faint lines mark each beat over the waveform, and the chip shows the tempo: "♩ 120 BPM", plus the tempo heard at another speed ("· 60 at 0.50×").
  - The step size becomes **"1 beat"**, so ← / → jump to the next or previous beat. ↑ / ↓ still pick seconds sizes; "beat" sits among them by its length.
  - The chip or B then hides or shows the lines (the chip dims while they're hidden). A track with no steady beat says "♩ No steady beat".
  - A new file forgets the beats, and a "1 beat" step goes back to 1 s. Beats aren't saved in projects yet.
- **Why:** knowing where the beats fall makes it easier to find your place while transcribing, and to step through a passage beat by beat.
- **How:**
  - Our own algorithm, with no library: essentia.js and aubio are AGPL/GPL, and `web-audio-beat-detector` only gives one constant tempo.
  - **Onset envelope:** spectral flux of the log magnitude up to 8 kHz, every ~11.6 ms with a 23 ms Hann window, minus its 0.5 s moving mean. The spectrum of the real samples comes from a half-length complex FFT with precomputed tables, which takes about 0.4 s per 4 minutes of audio.
  - **Tempo:** autocorrelation over 40–240 BPM, weighted by a log-Gaussian around 120 BPM (σ = 1 octave) to avoid double or half tempo. A pulse below 0.1 "clarity" (the weighted peak as a share of the envelope's energy) counts as no steady beat: click tracks score ~0.9, white noise ~0.05, a steady tone ~0.
  - **Beats:** Ellis 2007's dynamic programming (as in librosa's `beat_track`, tightness 100), which follows tempo drift. Weak beats at either end are trimmed.
  - The player's samples are handed to the audio thread when a file opens, so the page can't read them anymore. The beat worker decodes the file again and streams it in mono through the detector, so only the small envelope is kept.
  - The beat lines are drawn only for the visible range plus a screen either side, like the ruler's ticks, and are hidden when beats would be under 5 px apart.
  - Stepping by beats lands on the next beat beyond 30 ms, so a step taken just after a beat doesn't land on it again. Before the first beat or after the last, a step is one average beat.
- **Where:**
  - New `src/core/beats.js` (`createOnsetDetector`, `createSpectrum`, `createFft`, `estimateTempo`, `trackBeats`, `detectBeats`, `visibleBeats`, `beatStep`, `stepSizes`).
  - New `src/audio/beat-worker.js`, and `src/audio/open-track.js` (`openTrack`, `DecodeError`), which was moved out of `decode-worker.js` so both workers share it.
  - New `src/features/beats.js` (`beatsAction`, `resetBeats`, `bindBeats`).
  - `context.js` (`beats`, `beatLength`; `settings.stepSize` can be "beat").
  - `ui/controls.js` (step sizes through `stepSizes`, the tempo redrawn when the speed changes), `ui/dom.js` (`renderBeatInfo`, `renderStepSize`).
  - `features/playback.js` (`step`), `features/open-file.js` (`resetBeats` on load), `timeline.js` (`setBeats`, `renderBeats`).
  - `app.js` (the B shortcut, the file map), `config.js` (`beats.minSpacingPx`), `index.html` (`#beatInfo`), `style.css` (`.guide-beat`), `eslint.config.js` (worker globals for the new files).
- **Verified by:**
  - New `tests/unit/beats.test.mjs`: synthetic click tracks at a steady 120 BPM, at 90 BPM (not read as double or half), and speeding up from 100 to 110 BPM; noise, a steady tone and silence (no beats); chunking; the real spectrum against the full FFT; stepping and step sizes.
  - New `tests/e2e/20-beats.cjs` with a `clicks.wav` fixture: B finds 120 BPM, about 40 lines are drawn, → / ← land within 3 ms of the clicks, the tempo heard at 0.5× is shown, the lines hide and show, and a new file resets everything; a steady tone has no steady beat.
  - `tests/e2e/06-zoom.cjs` now skips the beats' layer in its lanes-in-sync check.
  - `npm run check` and `npm test`.

## 2026-10-17: A splash window while the app starts

- **What:** starting ScriBee first shows a small frameless window with the bee and its pulsing aura, "ScriBee" and the 4-bar loader, in the current theme's colours. The main window appears, already built, once the page is ready, and the splash closes. On a fast start the splash stays up for at least 600 ms, so it doesn't blink.
- **Why:** the main window used to open straight away as an empty, theme-coloured rectangle and stay that way until the page had loaded. On a slow start that looked broken.
- **How:**
  - The main window is made with `show: false`. `showAfterSplash` opens the splash, centred on where the main window will be. When the page calls `scribee.ready()` at the end of `start()` (IPC `app:ready`), the main window is shown and the splash is destroyed.
  - Fallbacks: the main window shows at once if its page fails to load or its process dies (registered before `handleRendererCrash`, whose dialog needs a visible parent). It also shows after 15 s if the page never says it is ready.
  - Closing the splash (Alt+F4) before the hand-over closes the main window too.
  - `maximize()` moved into the hand-over, because it shows a hidden window.
  - The splash gets its colours as URL query parameters, which `splash.js` sets as CSS variables. It has no preload, its own strict CSP, and its own copy of the few rules it needs from `style.css`.
  - A hidden window's page still reports `document.visibilityState` as "visible", so the smoke test watches for the splash's DevTools target to disappear instead.
- **Where:**
  - `electron/windows.js`: "The splash" (`showAfterSplash`, `handleSplash`).
  - New files `electron/splash.html`, `splash.css` and `splash.js`.
  - `electron/main.js` (`createWindow`, `whenReady`).
  - `electron/preload.js` (`ready`).
  - `src/app.js` (`start`).
  - `eslint.config.js` (`splash.js` is a browser script).
  - `tests/smoke.cjs` (every session checks that the splash closes within 10 s, under the fallback).
- **Verified by:**
  - `npm run check` and the full `npm test` (211 unit, 411 e2e, 28 smoke).
  - The smoke test run against a `build:dir` build, whose asar contains the splash files and the Righteous font.
  - The splash rendered offscreen in a dark and a light theme.

## 2026-10-17: Version 0.1.1

- **What:** ScriBee 0.1.1, a small release on top of 0.1.0. Details are in the three entries below.
  - **New:** Enter plays from where playback last stopped (Space plays from where it last started). The windows no longer have a menu bar.
  - **Better:** the continuous waveforms (Continuous, Peak + loudness, the minimap) have a smooth outline instead of a blocky one.
  - **Fixed:** a newly opened file starts at 0, not where the previous one was left. After saving a project with the media inside, Save As no longer offers to link the media, which failed. Ctrl+S while renaming a mark saves the new name. A download's time left never reads "0:60".
- **Why:** the user asked for a very minor release of what was on `testing`. It is 0.1.1 rather than 0.2.0 because the new keys and the missing menu bar are small.
- **How:** `npm version 0.1.1 --no-git-tag-version`, then `main` moved up to `testing` and tagged `v0.1.1`, which builds the release (docs/maintaining.md, "Putting out a new version").
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** the full `npm test` before `main` moved; the release builds; the smoke test run against the built Linux AppImage.

## 2026-10-17: Enter plays from the stop point; no menu bar

- **Enter plays from where playback last stopped.**
  - **What:** Enter (or the keypad's Enter) pauses while playing, as Space does. Otherwise it plays from the red stop point, wherever the cursor is. Space plays from where you last started. Before the first stop, Enter plays from the cursor. It is listed in the shortcuts dialog, and the ■ readout's tooltip mentions it. In text fields Enter stays Enter. On a button, link or menu item reached with Tab, Enter still activates it; a clicked one gives its focus back, so after a click Enter is the shortcut.
  - **Why:** the user asked for a key to replay from the end point, as Space does from the start point.
  - **How:** `replayFromStopOrPause` seeks to `stopPoint` (already kept for the ■ marker and readout), then plays. The transport still has the last word, so with a loop on, playback starts inside it. Shortcuts skip Enter on a control (`isEnterForControl`): the full test run caught Enter no longer opening the theme menu from the keyboard.
  - **Where:** `src/features/playback.js` (`replayFromStopOrPause`); the `SHORTCUTS` table in `src/app.js`; `src/ui/shortcuts.js` (`isEnterForControl`); `#stopPoint`'s title in `index.html`; README.
- **No menu bar.**
  - **What:** the main window and the video window no longer show Electron's File/Edit/View/Window/Help bar, which the app never used. (The video window used to show it on Alt.) A Mac's menu, at the top of the screen, is unchanged.
  - **Why:** the user asked; everything is in the page.
  - **How:** `win.removeMenu()` (Linux and Windows). This also drops that menu's keys: Ctrl+Shift+I (DevTools), Ctrl+R (reload), Ctrl+W, and Ctrl +/−/0 (zoom). Copy and paste in text fields still work, since Chromium handles them itself.
  - **Where:** `electron/main.js` (`createWindow`); `electron/windows.js` (`allowVideoWindow`, `did-create-window`).
- **Verified by:** e2e `04-space-replay`: Enter plays from the stop point with the cursor elsewhere, and Enter again pauses. Topics 01–04 and 18 (120 pass) and the smoke test (21 pass, the real `main.js`) pass, as do `npm run check` and `npm run test:unit` (211 pass). The missing menu bar was not checked by a test; the smoke test only drives the page.

## 2026-10-17: A smoother continuous waveform

- **What:** the Continuous and Peak + loudness shapes, and the minimap, have smooth sloping outlines instead of a blocky, pixelated edge. Zoomed in past the drawn detail, they slope between levels instead of stepping. Bars are unchanged.
- **Why:** the user found the continuous waveform blocky and low-resolution.
- **How:** the canvases were already at the screen's full resolution. The edge itself was the problem: every pixel column was drawn as a flat step, with a sharp vertical jump to the next column on a pixel boundary. Nothing was anti-aliased, so the edge looked like a staircase. Zoomed in, a level was repeated across several columns, making wider steps. Now:
  - the outline is a line through the middle of each column, which the canvas smooths;
  - when a column holds less than one level, `columnLevels` interpolates between the two nearest levels instead of repeating one;
  - each canvas also draws one column past either edge, read from the whole track, so the line runs on into the next canvas without a jump. `columnLevels` therefore takes fractional `start`/`count` and reads past the slice, repeating the first or last value beyond the track's ends.
- **Where:** `src/waveform-draw.js` (`drawWaveform`, `fillShape`); `src/core/waveshape.js` (`columnLevels`, `levelAt`).
- **Verified by:** `waveshape.test.mjs`: interpolated columns with no flat runs, and a fractional start with columns past the ends. `waveform-draw.test.mjs`: the shape's edge meets within 1 px at every seam, at 100, 125 and 200 %, with several levels per pixel and with fewer than one, and slopes from column to column. All of these fail on the old code. `npm run test:unit` (211 pass) and `npm run check` pass, as do the waveform e2e tests (topic 17).

## 2026-10-17: Bug hunt: four fixes

A read-through of the risky code (transport, marks, timeline, projects, opening files, decoder, main process, downloader) for real bugs.

- **The start point no longer carries over to the next file.**
  - **What:** if you clicked or stepped somewhere in a song without playing it and then opened another, Space played the new one from the old spot, and the ▶ readout showed it. Now a new file always starts at 0.
  - **How:** `returnPoint` (and the stop point) is reset by the transport's `"state"` event, but `setState` stays quiet when the state doesn't change. A song that was never played stays `"ready"` (a seek doesn't change that), so loading the next one sent no event. `transport.load()` now always sends `"state"`. Every listener is safe to run twice.
  - **Where:** `src/audio/transport.js` (`load`); the listener in `features/playback.js` (`bindPlayback`).
- **After Save As with the media inside, linking is no longer offered when it can't work.**
  - **What:** after Save As → "put it inside", the next Save As still offered "link to the media", and choosing it failed with "This song or video is inside its project…". Now that choice is disabled, with its usual note, as it is when you reopen that project.
  - **How:** `save()` worked out `linkable` before pointing the page's media URL at the copy inside the new project, so it answered `true` for a URL that now names an embedded slice. It now answers `linkable && !embed`.
  - **Where:** `electron/project-files.js` (`save`).
- **Ctrl+S while renaming a mark saves the new name.**
  - **What:** typing a mark's name and pressing Ctrl+S without leaving the field saved the old name, and the • came back once you clicked away.
  - **How:** the name field commits on `"change"`, which only fires on blur or Enter, while Ctrl shortcuts work inside text fields. `writeProject` now dispatches `"change"` on a focused text field before it captures, so the field keeps its focus.
  - **Where:** `src/features/project/index.js` (`writeProject`).
- **A download's time left never reads "0:60".**
  - **What / How:** `formatEta` rounded the seconds after splitting off the minutes, so 59.6 s showed as "0:60". It now rounds first.
  - **Where:** `src/core/format.js` (`formatEta`).
- **Why:** the user asked for a bug hunt.
- **Verified by:** new unit tests: a reload while `"ready"` still announces the state (`transport.test.mjs`); the embedded save answers `linkable: false`, and a link save from that URL is refused (`project.test.mjs`); `formatEta(59.6)` (`core.test.mjs`). `npm run test:unit` (203 pass) and `npm run check` pass. The e2e topics 02, 03, 04, 14 and 16 (156 pass) and the smoke test (21 pass) also pass.

## 2026-10-13: Issue forms: feature request and bug report

- **What:** **New issue** on GitHub now offers two forms. The website is offered as a link next to them, and blank issues are still allowed.
  - **Feature request:** what ScriBee should do, when you'd use it, how it might work, and your system. It gets the `enhancement` label.
  - **Bug report:** what happened, how to make it happen, the ScriBee version, and your system. It gets the `bug` label.
- **Why:** the user asked for a feature-request form; a bug report form goes with it.
- **How:** GitHub issue forms (`.github/ISSUE_TEMPLATE/*.yml`). They take effect from `main`.
- **Where:** `.github/ISSUE_TEMPLATE/feature_request.yml`, `bug_report.yml`, `config.yml`.
- **Verified by:** the YAML parses, and `npm run check` (Prettier).

## 2026-10-13: A maintainer's guide

- **What:** `docs/maintaining.md` explains how to keep working on ScriBee now that it's on GitHub:
  - the two branches (`testing` to work on, `main` stable and public) and what runs on GitHub when;
  - the everyday loop: pull, change and try, commit and push, then move `main` up to `testing`;
  - putting out a version: `npm version`, the tag, the draft release, checking and publishing it;
  - the website, what to do when CI fails, undoing things, working from another computer, other people's issues and pull requests, and updating libraries.
- **Why:** the user asked for a guide to updating the code base, pulling and pushing, so they can keep maintaining it.
- **Where:** `docs/maintaining.md`, linked from README.md's Development section and its file list.
- **Verified by:** the commands are the ones used to publish 0.1.0. `npm run check`.

## 2026-10-13: A shorter README

- **What:** README.md's "What it does" is now nine one-line points instead of a detailed manual of every feature, its keys and the layout.
- **Why:** the user found it too extensive for a README.
- **How:** the details were dropped, not moved. The app's **?** dialog lists every key, and this CHANGELOG has the full behaviour. Download, Build from source, Licence and the Development docs are unchanged.
- **Where:** `README.md`.
- **Verified by:** `npm run check`.

## 2026-10-13: The landing page says plainly that ScriBee is free and open source

- **What:** the landing page makes clear that ScriBee is fully free and open source:
  - **Under the download button:** "Free, for good, and open source. No trial, no subscription, no account, no ads."
  - **A new section, "Free. The whole thing.", before Download:**
    - every feature is in the download;
    - no trial, nothing expires;
    - no subscription and no paid "Pro" version;
    - no account, no ads, no tracking;
    - open source under the MIT licence, with links to the code and the licence.
  - **The download section and the footer** say "free and open source" too.
- **Why:** the user asked for the page to stress that the program is fully free to use, with no trials or subscriptions, and open source.
- **How:**
  - `site/index.html`: the `.free-line` in the hero, and `section#free` with a `.free-list` of four items in two columns (one on phones), each marked by a short amber bar like the waveform's.
  - `site/download.js` links `data-link="licence"` to the repository's `LICENSE`, and its release text says "Free and open source, for good."
- **Where:** `site/index.html`, `site/style.css`, `site/download.js`.
- **Later the same day:** the user asked for the "Free. The whole thing." section near the top. It now comes right after the hero, before the screenshot (`main > section.free` sits 32 px under the hero; `.shot` gets 72 px above it).
- **Verified by:** renders at 1280 px (dark) and 390 px (light); `npm run check`.

## 2026-10-13: Release builds for Windows, macOS and Linux, and CI

- **What:**
  - **Release builds:** pushing a version tag (`v0.1.0`) builds ScriBee on GitHub for Windows (portable `.exe`), macOS (`.dmg` for Apple Silicon and for Intel) and Linux (`.AppImage`), and puts them in a draft GitHub Release to check and publish.
  - **CI:** every push and pull request runs `npm run check` and the unit tests. On `main` (and on demand) the e2e and smoke tests run too, in a virtual display.
  - **The landing page:** it offers the new file names, and on the macOS card an Apple Silicon button and an Intel link, with how to open an app Apple hasn't signed. The Mac builds say they haven't been tried on a Mac yet.
- **Why:** to publish the project. The user chose all three systems and has no Mac to test on.
- **How:**
  - **`package.json`:**
    - `build.artifactName` is `${productName}-${version}-${os}-${arch}.${ext}`, which gives `ScriBee-0.1.0-linux-x86_64.AppImage`, `…-win-x64.exe`, `…-mac-arm64.dmg` and `…-mac-x64.dmg`. The landing page's `FILES` match these.
    - A `mac` target: dmg for arm64 and x64, `identity: "-"` (ad-hoc signing, which Apple Silicon needs to run it at all) and `hardenedRuntime: false` (which ad-hoc signing needs, per electron-builder).
    - `publish: null`, since the workflow uploads the files.
    - `desktopName` with `linux.syncDesktopName`, so Linux desktops tie the window to its icon.
    - A `build:mac` script.
  - **`release.yml`:**
    - a matrix over ubuntu, windows and macos;
    - the checks and unit tests run on Linux only (some tests assume POSIX);
    - `codesign --verify` checks the Mac apps;
    - a final job writes the notes and makes the draft release (`softprops/action-gh-release`).
  - **`ci.yml`:**
    - the e2e job installs ffmpeg and xvfb, and caches `tests/fixtures` by the hash of `make-fixtures.sh`;
    - it lifts Ubuntu's block on the user namespaces Chromium's sandbox needs;
    - it keeps the screenshots of a failed run.
- **Pushes didn't start workflows at first:** only manual runs worked, from the Actions tab or `gh workflow run`, until the user turned on an Actions setting in the repository on GitHub. Until then, `release.yml` was given `workflow_dispatch`, so a release can also be built by hand on its tag (`gh workflow run release.yml --ref v0.1.0`); v0.1.0 was built that way.
- **The first CI run on GitHub:** the quick checks passed. In the e2e job, 408 of 409 e2e checks passed. The one failure was `02-welcome`'s "…and they move", which compared the bee's and aura's computed `transform` 700 ms apart. On the runner's virtual display (no compositor) that stays at the first keyframe while the animations run. It now compares the animations' own clocks (`currentTime`), which is what "they move" means. A second run showed those clocks at 0 too: on the runner, the page draws its first frames late, and the clocks wait for them. So the check waits up to 5 s for them to advance, and "the entrance played once, and is done" waits up to 5 s for the entrance to end, instead of fixed delays. Both pass twice in a row locally. The third run passed those, but "moving the pointer shows the video window's controls" (`18-video-window`), which had passed twice before, failed once. Its fixed 0.3 s wait after the mouse moves now polls up to 3 s, since input reaches an offscreen window late on the runner.
- **Where:** `package.json`, `.github/workflows/release.yml`, `.github/workflows/ci.yml`, `site/download.js` (`FILES`, `issues`), `site/index.html` (the macOS card), `site/style.css` (`.alt`), `README.md`.
- **Verified by:**
  - `npm run build:linux` made `ScriBee-0.1.0-linux-x86_64.AppImage`.
  - `tests/smoke.cjs` passed against the packaged app (`TB_APP_BINARY=dist/linux-unpacked/scribee`, 21 checks).
  - The landing page was tried against a fake release with the four file names: each button got its file and size, and the Linux visitor got the AppImage.
  - `npm run check` and `npm run test:unit`.
  - The workflows themselves run once the repository is on GitHub.

## 2026-10-13: A licence, third-party notices and a README for the public

- **What:** ScriBee is MIT-licensed (`LICENSE`). `THIRD_PARTY_NOTICES.md` lists what it's built on, with each licence. README.md now starts with what a visitor needs: the logo, what the app is, a screenshot, Download (with the first-run steps for the unsigned Windows and macOS builds), the feature list, Build from source and Licence. The developer docs follow under "Development".
- **Why:** to publish the project on GitHub. The user chose MIT.
- **How:**
  - **Licences:** all are compatible with MIT. Signalsmith Stretch (MIT) is vendored with one fix. Mediabunny (MPL-2.0) is used unmodified from npm, so its file-level copyleft asks nothing more. wavesurfer.js is BSD-3-Clause, and Righteous and Nunito are OFL-1.1. yt-dlp (the Unlicense) isn't shipped: it's downloaded on first use.
  - **README links:** they point at `github.com/wiktor-rocks/scribee` and `wiktor-rocks.github.io/scribee`, as do the landing page's `REPO` and `package.json`'s `homepage`, `repository` and `bugs`.
- **Where:** `LICENSE`, `THIRD_PARTY_NOTICES.md`, `README.md`.
- **Verified by:** `npm run check`; the README read through as it renders.

## 2026-10-13: TranscriBee is now ScriBee (0.1.0)

- **What:** the app is called **ScriBee** everywhere: window titles, the wordmark (Scri**Bee**, with "Bee" in the accent colour), the theme names (ScriBee, ScriBee Light), messages, the landing page and the docs. Project files are now `.sbee`; existing `.tbee` files don't open any more (rename them: the content is the same). The version is 0.1.0, the first one meant for publishing, under the MIT licence. On its first start under the new name, the app copies its old settings folder (prefs.json, window positions, the page's storage). So the window opens where it was and the settings stay, except the colour theme and the sidebar and video-window choices, whose ids changed.
- **Why:** before publishing on GitHub. "TranscriBee" sat close to bugbakery's transcribee (a speech-to-text editor) and Seventh String's Transcribe!. The user chose ScriBee: scribe + bee, the bee logo unchanged. A search found no app, music software or GitHub project with that name. The user chose `.sbee` only, without keeping `.tbee`.
- **How:**
  - Every name was changed by rule (the history entries below keep the old ones): `TranscriBee` → `ScriBee`, `transcribee` → `scribee`, `.tbee` → `.sbee`.
  - So also:
    - the bridge (`window.scribee`) and the media URL scheme (`scribee-media://`);
    - the video window's frame name;
    - the localStorage keys and the temp-folder prefixes;
    - the theme ids (`scribee`, `scribee-light`) and the project format id (`scribee-project`);
    - the package (`name`, `appId: com.scribee.app`, `executableName`);
    - the default download folder (`~/Downloads/ScriBee`);
    - `assets/scribee-source.png`.
  - `electron/main.js` `adoptOldSettings()` copies `…/TranscriBee` over the new settings folder once, before the app is ready (nothing has opened those files yet), and leaves a marker file, `adopted-transcribee-settings`. It does this even when a first start already made the new folder: on this machine, `npm start`'s auto-reload restarted the app under the new name during the rename. It's skipped for a folder given with `--user-data-dir`, so the smoke test's throwaway profile never gets the real settings. A copy, so an older version still finds its own.
- **Where:** 51 files, the main ones being `package.json`, `src/project/format.js` (`PROJECT_EXTENSION`), `src/themes/palettes.js`, `electron/preload.js`, `electron/media-files.js`, `index.html`, `site/`, `README.md` and the tests.
- **Verified by:** the full `npm test` (202 unit, 409 e2e, 21 smoke) and `npm run check`. `adoptOldSettings` was run on its own against temporary folders: it does nothing with `--user-data-dir`, copies once over a fresh folder, and leaves later changes alone. `git grep -i -e transcribee -e tbee` finds the old names only in this CHANGELOG's history and in the vendored Signalsmith code (where "tbee" is part of minified code).

## 2026-10-13: Clean-up before main: small bugs, dead code, docs

- **What:** a general clean-up of the whole codebase before `testing` went to `main`. Small bugs fixed, unused code removed, a few duplicated helpers merged, and out-of-date docs and comments brought up to date. Visible changes:
  - toasts and search pictures fade again;
  - the × on a mark row has its intended size;
  - the welcome screen's corner buttons react to hover;
  - long theme names and the start and stop chips end in "…" when cut off;
  - in the shortcuts dialog only the list scrolls;
  - a short window's minimap is smaller for videos too.
- **Why:** the user asked for a general clean-up and check before committing to `main`. It came from a read-only audit in three parts: `src/`; `electron/`, tests and tooling; and the markup and CSS. The user chose to fix the bugs, remove the dead code, fix the docs, and merge only the mechanical duplicates.
- **How (bugs):**
  - **The test launcher** (`tests/launch.cjs`) didn't list `long-counter.webm`, so a checkout with the older fixtures never made it and topic 08 failed. It also ran the smoke test after a failed e2e run, and took a crashed run (`null` status) for a pass.
  - **The yt-dlp setup** (`electron/downloader.js` `prepare`) ran as the job of whoever started it. So a new search, which cancels the old one, also canceled the setup the new search was waiting for. It now runs as a job of its own: canceling only stops waiting, and its progress reaches everyone waiting. The update stamp is still written after a failed update, so that offline every search doesn't retry it, with a 60 s timeout.
  - **Main process** (`electron/main.js`):
    - a failed `shell.openExternal` is caught;
    - theme changes no longer repaint the video window's black background (only `mainWindows`);
    - the video window's `alwaysOnTop` no longer leaks into the main window's options;
    - `electron-reload` ignores `dist/`, `site/`, `tests/output/` and `tests/fixtures/`.
  - **Opening files** (`features/open-file.js`): a file chosen or dropped while another loads is ignored before it asks about unsaved changes or opens a project. The memory message says "its sound and picture need" for videos, whose figure includes the proxy.
  - **The page:**
    - a search whose bridge call itself fails shows an error instead of staying on "Searching…" (`features/download.js`);
    - a failed settings save puts the old values back, and one failing settings listener no longer stops the rest (`ui/prefs.js`, now on `createEmitter`);
    - the shortcut and focus state (`clickedElement`, `tabbing`) is kept per window, not shared between the main window and the video window (`ui/shortcuts.js`);
    - a parallel decode whose parts don't join ends its workers before decoding again in one part (`audio/decoder.js`).
  - **CSS** (`style.css`):
    - The toast and thumbnail transitions now get past the base rule that cancels all animations (`!important`, as the other exceptions have).
    - `button.mark-remove` now beats `button.small`.
    - `.welcome-corner .theme-button:hover`.
    - `.welcome-message.notice` keeps 14 px.
    - A short-window rule for `.stage.has-video`, placed so big video and the popped-out layout still win.
    - The shortcuts dialog is a flex column.
    - `.chip-button` is a block, and `.theme-name > span` has its own ellipsis.
  - **Diagnostics:** `profile-load.cjs` registers `handleSystem`, so measurements include the memory check.
- **How (dead code and duplicates):**
  - **The project "Open" dialog** was unused end to end. Removed: the preload's `openDialog`, the `project:open-dialog` handler, `openDialog`, `dialogs.open` and the harness stub.
  - **Unused exports:** `export` was dropped from 26 functions only used in their own file. `ui/theme.js` `currentTheme`, `engine.sampleRate()` and `waveform.view` were removed.
  - **Shared helpers:**
    - `src/ui/storage.js` (`readStored`, `store`) replaces three localStorage try/catch copies.
    - `core/format.js` `clamp` replaces three hand-written clamps.
    - `createEmitter` replaces the listener lists in `ui/prefs.js`, `ui/theme.js` and `waveform.js`.
    - `hasAudio` and `eqGains` from `context.js` are used where they were copied.
    - One `describeDownload` gives the downloader status for searches too.
    - The proxy's `EPSILON` and `covers` come from `proxy-plan.js`.
  - **Test helpers:** `setFiles`, `slide` and `near` live in the harness.
  - **`features/download.js`:** one bridge constant and typedef, no unreachable `!bridge` checks.
  - **Small items:** a few shadowed names were renamed.
- **How (docs):**
  - README.md: the file list, the layers, the unit tests and the e2e topics.
  - The CHANGELOG header's file list.
  - The `src/app.js` file map and notes (settings saved in projects; `SOUND_SLIDERS` for a new slider).
  - The `style.css` section index and comments.
  - Stale comments in `marks/index.js`, `context.js`, `features/marks.js` (`drawWaveform` is now `drawMarks`), `transport.js`, `shortcuts.js`, `palettes.js`, `windows.js`, `proxy.js` and `open-file.js`.
  - `tests/run.cjs`, the fixture sizes, and `docs/diagnostics/long-file-loading.md`.
- **Left as is, on purpose:**
  - the four time formatters and the icon builders;
  - merging CSS rules and renaming the Save dialog's `download-*` classes;
  - the `$()` lookups outside `dom.js`;
  - a shared decode error class (errors cross the worker boundary as plain data);
  - the two `require("./windows")` lines in `main.js`: the second carries the "Video window (" removal marker.
- **Where:** see the lists above. The new files are `src/ui/storage.js` and the setup test in `tests/unit/search.test.mjs`.
- **Verified by:**
  - **The new unit test** "a new search doesn't cancel the setup the one it replaces started": it fails with the old `downloader.js` and passes now.
  - **The full `npm test`:** 202 unit and 409 e2e checks passed. The smoke test's known-flaky theme check failed once and passed twice on its own.
  - **`npm run check`.**
  - **Screenshots:** the mark row's ×, a toast, the transport chips and the theme menu.

## 2026-10-13: A landing page for GitHub Pages

- **What:** a one-page site for TranscriBee in `site/`. It covers what the app does, its keys and its colour themes, and has download buttons for Windows, macOS and Linux. The visitor's own system comes first ("Download for Linux"), marked "your system" among the three.
- **Why:** the user wanted a landing page that can offer the built program from GitHub, in the app's look, that doesn't read as generated.
- **How:**
  - Plain HTML, CSS and one script, with no build step.
  - **Look:** the app's own colours (TranscriBee, or TranscriBee Light on a light system), its fonts (Righteous for the wordmark and headings, Nunito for text; self-hosted copies in `site/fonts/`), its bee logo (large next to the wordmark in the top bar, smaller in the hero, where it hovers: a 5 s drift up and down with a slight tilt, while its round glow breathes; both stop with `prefers-reduced-motion`), a screenshot, and keycaps and waveform bars in the app's style. The theme swatches use each theme's real `bg` and `accent` from `src/themes/palettes.js`.
  - **Dark or light:** the page follows the system (TranscriBee or TranscriBee Light). A sun/moon button in the top bar switches between the two and remembers the choice in `localStorage`; a small script in the head applies it before the page shows, so it doesn't flash. The light colours are in `style.css` twice, under the system's light mode and under `[data-theme="light"]`, so the page still follows the system without JavaScript.
  - **Downloads:** `download.js` asks the GitHub API for the latest release of `REPO` and points each button at the first asset matching that system's pattern in `FILES` (`.exe`, `.dmg`, `.AppImage`), with its size.
    - With no release (a 404), it says so and points to building from source.
    - When GitHub can't be reached, or a release lacks a system's file, the buttons open the releases page.
  - **Publishing:** `.github/workflows/pages.yml` publishes `site/` on GitHub Pages when it changes on `main`. This needs Settings › Pages › Source set to "GitHub Actions".
- **Where:** `site/index.html`, `site/style.css`, `site/download.js` (`REPO` and `FILES` at the top: the only things to edit), `site/README.md`, `site/fonts/`, `site/img/` (the logo, the favicon from `assets/icon-512.png`, and `screenshot.webp`: the user's screenshot of a live concert video at 0.6× with a looped region, 1017 × 912, never shown wider than that), `.github/workflows/pages.yml`, `eslint.config.js` (browser globals for `site/`).
- **Still to do:**
  - Set `REPO` to the real repository.
  - Add a macOS build target: `package.json` has none yet, so there is no `.dmg` to offer.
- **Verified by:**
  - Rendered in Electron at 1280 px (dark and light) and 390 px, with no sideways scrolling.
  - The theme switch, in Electron: a click switches dark to light (colours, icon, `theme-color`), the choice survives a reload, and with no choice a light system gets the light theme.
  - A copy pointed at a real Electron app's releases (`laurent22/joplin`): all three buttons got the right file and size, and Linux was detected.
  - `npm run check`.

## 2026-10-13: A picture anywhere right after loading (proxy overview, parallel builders)

- **What:** right after a video loads, dragging anywhere in it shows a blurry picture at once. That picture can be off by up to one keyframe gap (about 2 s in a typical YouTube H.264 download), until the full proxy reaches there. Loading takes a little longer for this: at most `overview.waitMs` (3 s) more. The full proxy now starts building while the file still loads, by up to three builders spread over the video.
- **Why:** after the fix below, the first jump to a new spot still waited for the sharp frame. The user was willing to trade a little loading time for a better experience, and chose this option: the overview plus parallel building.
- **How:**
  - **The overview:**
    - The proxy's first job is to encode one low-res frame per keyframe of the video, each as a keyframe of its own. That's at most one per `spacingSeconds` and `maxFrames` in all, about 10 KB each.
    - Keyframes decode without the frames before them, so this is cheap: the timestamps come from `EncodedPacketSink.getKeyPacket(…, { metadataOnly: true })` and the frames from `VideoSampleSink.samplesAtTimestamps`.
    - It's built coarse to fine (every 32nd spot first, then the ones halfway between, …), so whatever is done when loading stops waiting is spread over the whole video.
    - `frameAt` answers with the overview's frame at or before the time when no run covers it, and still sets the focus, so a builder moves there.
    - `serveProxy` only draws a proxy frame that is nearer to the wanted time than the frame on screen, so a coarse frame never replaces a closer sharp one.
  - **Starting during loading:** the proxy is created in `prepare`, not `show`, so it builds while the sound decodes. Loading then waits for the overview, up to `waitMs`, with "Preparing the picture N %". Its builder only gives way to its own video's sharp decoding. A canceled or failed load disposes it as before.
  - **Parallel builders:**
    - `nextRange` moved to the pure `proxy-plan.js`. A focus goes first, unless a builder reaches it within `leadSeconds`. Otherwise the biggest stretch nothing builds yet is taken: a free gap from its start, or the second half of a busy builder's part (shortening that builder's `to`, which it reads live).
    - Runs that meet are joined even while one is still being built: a builder writes through its job's `run`, which `join` repoints.
    - A range that finds no frames is kept as a blank, so it isn't planned again.
- **Measured** (30 min of 720p H.264 with a keyframe every 2 s, 8 threads):
  - Loading took 8.1 s instead of about 5 s: the sound decoded in 4.9 s, then the 3 s wait for the overview. By then 692 of its 900 frames were done; the rest followed within about 10 s.
  - The full proxy took 210 s with 3 builders, against 234 s with 1. Parallel building gains little here: CPU was about 60% idle and the page's main thread too, so the shared limit is probably Chromium's per-page media pipeline. What the builders do add is coverage spread over the video early on. Moving them into Workers might scale better; that hasn't been tried.
- **Where:** `src/video/proxy.js` (`buildOverview`, `overviewReady`, `overviewProgress`, `overviewCount`, `claim`, `builder`, `reachedEnd`, `join`, `frameAt`), the new `src/video/proxy-plan.js` (`nextRange`, `covers`, `reachedSoon`), `src/video/view.js` (`startProxy`, `overviewReady`, `serveProxy`, `markBuilt`/`showBuilt` with `data-proxy-overview`), `src/features/open-file.js` (`loadMediaFile`'s "overview" phase, `checkMemory`), `src/config.js` (`video.proxy.builders`, `video.proxy.overview`).
- **Verified by:**
  - The new `tests/unit/proxy-plan.test.mjs` (14 tests).
  - New checks in `tests/e2e/08-video.cjs`: loading builds the overview (12 frames for `long-counter.webm`); the proxy is built in several places at once; a far drag right after loading shows a proxy picture within a keyframe gap 100% of the time. The earlier drag checks still pass.
  - `tests/e2e/12-resources.cjs`: no codec leak with several builders.
  - `npm test` in full (201 unit, 409 e2e, 21 smoke) and `npm run check`.
  - The measurements above, from a temporary e2e topic (since removed).

## 2026-10-13: The low-res picture while dragging, far into long videos

- **What:** dragging on the waveform of a long video, far from its start, shows the blurry low-res picture (the proxy) again, so the picture follows the drag instead of lagging behind in sharp frames. The first jump to a new spot still waits for the sharp frame. After that, the proxy there is built within seconds, so scrubbing around that spot (including a few seconds back) is smooth. The rest of the video fills in afterwards.
- **Why:** the user saw only laggy sharp frames when dragging, "sometimes". This wasn't a regression in the recent commits (the video code there only had renames), which is why going back to `main` didn't help. Measured in a test: every proxy request during a drag at 150–200 s of a 4-minute video failed with "not built yet", because the proxy was only built up to 30–50 s. It was built strictly from the start, and only while the sharp decoder was idle, so that never happens during a drag or playback. On a long video that takes minutes. So it worked near the start, or after waiting, and not elsewhere.
- **How:**
  - The proxy's chunks are now kept in runs: stretches built in one go, each starting with a keyframe, so decoding never crosses runs. Runs that come to touch are joined.
  - A frame asked for where nothing is built becomes the builder's next focus. Once the asking settles (150 ms without a new miss, so a drag in progress doesn't restart decoding at a keyframe on every move), the builder stops the current stretch and builds from `CONFIG.video.proxy.leadSeconds` (5 s) before that spot. With no focus, it fills the first gap, front to back.
  - Each stretch has its own encoder, and reads its frames with `sourceSink.samples(from, to)`.
  - Two small fixes in reading: after a 250 ms timeout, the next request starts again at the keyframe (before, it could answer "already the latest frame" with nothing shown). A failed proxy decoder no longer clears a newer one.
  - `dispose()` now ends the builder's sample reader and closes its encoder. A read of a disposed file throws, which ends `for await` without ending Mediabunny's reader, whose decoder then stayed open; the new test sequence exposed this.
- **Where:** `src/video/proxy.js` (`nextRange`, `buildRange`, `join`, `runAt`, `built`, `frameAt`, `restartDecoder`, `dispose`), `src/video/view.js` (`show`: `onProgress` → `markBuilt`, the `data-proxy-built` attribute, kept across `attach`), `src/config.js` (`video.proxy.leadSeconds`), `tests/make-fixtures.sh` (`long-counter.webm`: 4 min, a keyframe every 20 s), `tests/preload.cjs` (`__sampleCanvas`), `tests/e2e/08-video.cjs` (the four new checks).
- **Not changed, but noted:** the proxy is built on the main window's page, paced by `setTimeout`, and Electron's `backgroundThrottling` is on. While that window is minimized or hidden, the build slows to a crawl.
- **Verified by:** the new checks in `TB_TOPICS=08` (the proxy is built where a drag went; dragging back there shows the proxy; the picture follows within 0.5 s 100% of the time; the sharp frame takes over after). With the old `src/`, the first failed ("not built", built only to ~30–50 s). `TB_TOPICS=08,12` four times without a codec leak, `npm test` in full, and `npm run check`.

## 2026-10-10: The welcome card no longer lifts on drag

- **What:** dragging a file over the window no longer lifts the welcome card by 2 px. It stays in place. The soft shadow and the marching amber border still appear.
- **Why:** the user found the small "pop" distracting and wanted the card to keep still.
- **How:** removed `transform: translateY(-2px)` from `body.dragging .welcome-drop`, and dropped `transform` from the card's transition. Without the lift, the reduced-motion override for the card isn't needed; `.drop-card` keeps its own.
- **Where:** `style.css` (`.welcome-drop`, `body.dragging .welcome-drop`, the reduced-motion block), `tests/e2e/02-welcome.cjs` (now checks the card has no transform).
- **Verified by:** `npm run check`, and `TB_TOPICS=02 npm test` (25 e2e and 21 smoke, all passing).

## 2026-10-10: More room above the welcome hint

- **What:** on the welcome screen, "or drop a file anywhere in this window, or paste a YouTube link" sits further below the Open buttons: 18 px instead of 10 px. The "Drop to open…" prompt that replaces it while a file is dragged over gets the same gap, so nothing jumps.
- **Why:** the user asked for more top margin on the hint.
- **How:** an 8 px `margin-top` on top of the card's 10 px flex gap.
- **Where:** `style.css` (`.welcome-hint`, `.welcome-drop-prompt`).
- **Verified by:** `npm run check`.

## 2026-10-10: Open, Save and From YouTube in one File menu

- **What:** the top bar no longer has the **Open…**, **Save** and **YouTube…** buttons. In their place is one quiet **File ▾** button with no fill or border and muted text, like the tool icons on the right. It opens a menu with **Open…**, **Save**, **Save as…** and **From YouTube…**, each showing its keys (Ctrl+O, Ctrl+S, Ctrl+Shift+S). Save and Save as… appear only in Electron, as Save did before. The menu has a divider before From YouTube…, which is hidden when that item isn't there. The accent dot for unsaved changes is now on File as well as on Save. Picking an item closes the menu first. The keyboard works the same as in the theme menu: ↑/↓/Home/End move between items and Escape closes it.
- **Why:** the user found the three file buttons too prominent in the editor's top bar.
- **How:** the theme menu's popover logic moved from `features/settings.js` into a shared helper, `bindMenu` in `src/ui/menu.js`. It covers anchoring to the button, the press-then-click guard, the arrow keys and `aria-expanded`; `closeOnPick` closes the menu in the capture phase, before the item's handler runs. Both menus use it now. Save and From YouTube kept their ids (`saveButton`, `downloadButton`), so `bindProject`, `bindDownloads` and the tests didn't change. The file input `#file` stays in the top bar, hidden, for Ctrl+O, Open… and the e2e harness. `isFileMenuOpen` blocks shortcuts while the menu is open, as `isThemeMenuOpen` does. In CSS, the menu rules are shared as `.menu` / `.menu-item`, with `.theme-menu` and `.file-menu` adding their own anchor and width. `.menu-button` is the File button. The `.open-button` rules are gone.
- **Where:** `index.html` (top bar, `#fileMenu`, the `i-chevron` icon), `src/ui/menu.js` (new), `src/features/file-menu.js` (new: `bindFileMenu`, `isFileMenuOpen`), `src/features/settings.js` (`bindThemePicker`), `src/features/project/index.js` (`bindProject`, `renderTitle`), `src/ui/dom.js`, `src/app.js`, `style.css` (controls, the unsaved dot, menus, top bar), `tests/e2e/16-projects.cjs` (new File menu checks), `README.md`.
- **Verified by:** `npm run check`, and `TB_TOPICS=01,02,09,10,13,16 npm test` (159 e2e and 21 smoke, all passing; 10-themes covers the theme menu after the refactor). The screenshot `tests/output/file-menu.png` shows the result.

## 2026-10-10: A compact timeline and transport in big video

- **What:** in big video, the waveform strip is 26 px (was 32 px) and the transport is compact: 41 px tall instead of about 49 px. It keeps the same controls, just smaller:
  - a 28 px Play button (was 40 px)
  - a 26 px Stop button
  - 22 px step arrows and step size
  - a 16 px time (was 22 px)
  - 11 px chips
  - 14 px icons

  There is still room around them: 6 px above and below, 16 px from the window's sides, and 14 px between groups. A first try with 3 px / 8 px looked squashed. At 1200×800 the picture takes 92 % of the height (was 90 %). The usual layout is unchanged.

- **Why:** the user asked for a slightly compacted timeline and playback controls for big video specifically.
- **How:** CSS only. The "Big video" section of `style.css` overrides the transport's existing selectors, each prefixed with `.app.big-video`, so they outweigh the base rules without `!important`. `--big-video-wave` goes to 26 px. Leaving the mode drops the class, and the usual sizes come back by themselves.
- **Where:** `style.css` ("Big video"), `tests/e2e/19-big-video.cjs` (new check "…and a compact transport": ≤ 44 px), `README.md`.
- **Verified by:** `npm run check`, and `TB_TOPICS=19 npm test` (22 e2e and 21 smoke, all passing). The screenshot `tests/output/big-video.png` shows the result.

## 2026-10-10: Leaving big video shows where playback is

- **What:** coming back from big video, the waveform has the zoom it had before, scrolled to the current position: the cursor sits at the left edge, as when the view pages along during playback. Following playback continues from there. It used to return to the scroll it had before big video, which could be far from where playback was by then.
- **Why:** the user asked for the waveform view to be on the current time when coming back from big video.
- **How:** `lockFit(false)` used to call `setView(saved)`. It now calls `setView({ seconds: saved.seconds, start: waveSurfer.getCurrentTime() })` and clears `followPaused`, which `setView` sets, so following carries on. Near the end of the track WaveSurfer's scroll limit keeps the view full, so the cursor sits further right. Opening a project in big video still restores its zoom on leaving, at the current time.
- **Where:** `src/waveform.js` (`lockFit`, its comment), `src/features/big-video.js` (header), `README.md`, `tests/e2e/19-big-video.cjs` (new check "…showing where playback is now": seek to 15 s in big video, leave, the cursor is in view).
- **Verified by:** `npm run check`, and `TB_TOPICS=19 npm test` (21 e2e and 21 smoke, all passing).

## 2026-10-10: Big video: edge to edge, a YouTube-style timeline

- **What:** in big video the picture now runs to the window's edges, with square corners and no gaps. At 1200×800 it takes 90 % of the height, up from 80 %. Under it is a 32 px waveform strip that always shows the whole track, like a video player's timeline: click or drag to seek, and the wheel doesn't zoom it. Under that is the transport, square too, with a hairline above it. Leaving big video gives the waveform back the zoom and scroll it had. The mode now carries over from one video to the next. An audio file or a restart still ends it.
- **Why:** the user wanted the waveform fully zoomed out and lower still, working like a YouTube timeline. They also wanted the containers to reach the viewport's edges without rounded corners, so the video fills as much space as possible.
- **How:**
  - **`waveform.lockFit(on)`.** On, it saves the user's view (`getView`) and zooms to fit (`zoom(0)`, scroll 0). While locked:
    - The wheel is swallowed.
    - `load()` stays at fit and saves the usual starting view (`initialViewSeconds`) for later.
    - `getView` / `setView` read and write the saved view, so a project saved or opened in big video keeps the real zoom.

    Off, it calls `setView(saved)`.

  - **Lock before the layout changes, unlock after.** A view is saved as "seconds in view", measured on the waveform's width. Saving it after the big layout had widened the waveform brought the zoom back wrong (1910 → 1366 px in the test).
    - `big-video.js` `render()` therefore locks _before_ adding the class and unlocks _after_ removing it.
    - The `big-video` class on `#app` now means "big layout on screen": on, and a video on the stage. A `MutationObserver` on `#stage`'s class re-runs `render()` when the video goes to its own window and comes back. While the video is out, the waveform is unlocked with its own zoom.
    - The CSS no longer needs `:has(.stage.has-video)`.
  - **Edge to edge.** In big video, `.app` loses its padding and gaps, and so do the workspace and the stage. The picture, timeline and transport lose their borders, corners and shadows; the timeline and transport keep a top hairline. The strip's height is one variable, `--big-video-wave` (32 px).
- **Where:**
  - `src/waveform.js` (`fitLocked`, `lockedView`, `lockFit`; `wheel`, `load`, `getView`, `setView`; header)
  - `src/features/big-video.js` (`render`, the observer, header)
  - `style.css` ("Big video")
  - `tests/e2e/19-big-video.cjs`:
    - edges at 0 / `innerWidth` and a 0 px radius
    - the picture ≥ 85 %
    - a strip ≤ 40 px at fit, which the wheel doesn't zoom
    - the zoom restored on leaving
    - the usual zoom while the video is in its own window
    - video → video stays big
  - `README.md`
- **Verified by:** `npm run check`, and `TB_TOPICS=19 npm test` (20 e2e and 21 smoke, all passing). The full suite wasn't run, at the user's request. The screenshot `tests/output/big-video.png` shows the result.

## 2026-10-10: Big video

- **What:** with a video open, **F**, a new button over the picture (on hover, left of the pop-out button) or a double-click on the picture switches to "big video". This is not fullscreen. The picture takes almost all the window: 80 % of its height at 1200×800, against 32 % before.
  - **Put away:** the top bar, the marks sidebar, the Sound dock, the minimap, and the timeline's ruler and marks lane.
  - **Left:** a 64 px waveform strip (click to seek, as ever) and the transport.

  The same toggles go back. Every key still works. The mode isn't remembered across restarts, and an audio file turns it off (a next video keeps it; see the next entry). With the video in its own window (V), the main window keeps its usual layout. Bringing the video back makes it big again.

- **Why:** the user wanted a mode where the video is clearly the largest part of the UI when they want the image bigger, with the other parts small or minimised, without breaking the app. They chose the slim waveform strip over a short full timeline or the minimap alone. They also chose to hide both the dock and the top bar, the F / button / double-click toggles, and not remembering the mode.
- **How:**
  - **One class, `big-video` on `#app`.** `style.css` does the layout. Every rule is scoped to `.app.big-video:has(.stage.has-video)`, so the mode applies only while a video is on the stage. With an audio file, or the video in its own window (`video-window` takes `has-video` off), the usual layout returns with no wiring between the two features.
  - **No sizing code changed.** The picture's canvas and the waveform already follow their containers (their ResizeObservers in `video/view.js` and `waveform.js` `bindResizeClamp`). A paused frame is redrawn, the waveform is redrawn at its new height, and the fit-to-width zoom is re-clamped for the wider stage.
  - **Ruler and marks lane collapse to 0 height, not `display: none`.** Their rows go to 0 with `visibility: hidden`, so they keep their width. `timeline.js` `renderRuler` reads `ruler.clientWidth`, and leaving the mode needs no re-render.
  - **Sidebar hidden by CSS only.** The remembered choice (`transcribee.sidebarHidden`, `features/layout.js`) is never touched.
  - **F only works while a video is docked.** `toggleBigVideo` does nothing unless `#stage.has-video` is set. `bigVideoPictureChanged(false)` (from the video view's `onVisibilityChange`) turns the mode off when the picture goes.
  - **Self-contained.** Removing it means deleting `src/features/big-video.js`, the "Big video" section of `style.css`, and the lines marked `Big video (` (`src/app.js`, the `i-enlarge` / `i-shrink` sprite symbols in `index.html`, `tests/run.cjs`).
- **Where:**
  - New: `src/features/big-video.js` (`bindBigVideo`, `toggleBigVideo`, `bigVideoPictureChanged`) and `tests/e2e/19-big-video.cjs`.
  - Changed:
    - `src/app.js` (import, `onVisibilityChange`, the F entry in `SHORTCUTS` under "Video", `start()`, the header's `features/` list)
    - `style.css` ("Big video", before "Smaller windows")
    - `index.html` (sprite: `i-enlarge`, `i-shrink`)
    - `tests/run.cjs` (`TOPICS`)
    - `README.md`
- **Verified by:** `npm run check`, and the full `npm test`: 187 unit, 391 e2e and 21 smoke, all passing. Topic 19 checks:
  - F hides the top bar, dock, sidebar and minimap. The picture is ≥ 75 % of the height, and the waveform strip is drawn at its height. The sidebar's stored choice is unchanged.
  - F again restores the usual layout.
  - The button and a double-click both toggle.
  - V gives the usual layout, and bringing the video back is big again.
  - An audio file turns it off, and F then does nothing.
  - The next video opens normally.

  The screenshot `tests/output/big-video.png` shows the result.

## 2026-10-10: Notifications

- **What:** small messages ("toasts") at the bottom centre of the window confirm that something worked:
  - "Project saved", with the path
  - "Downloaded “…”", with the path
  - "Opened “…”" for a file or a project
  - "Added N chapters as marks"

  Each fades after 4 s, and a click dismisses it sooner. A new tab, **Settings › General**, has **Show notifications** (on by default) to turn them off.

- **Why:** the user asked for a simple, modular, non-critical notification system, for things like where a file was saved, with a setting to turn it off. They chose "file / project opened" as the only extra event. They also asked to take notifications out of places they didn't belong: the "Saved as …" messages and the chapters notice sat in the transport bar's message line until something replaced them.
- **How:**
  - **`src/ui/toast.js`** has one export, `notify(text, detail?)`. On first use it adds a `.toasts` host (`role="status"`, `aria-live="polite"`) to `<body>`, so no markup is in `index.html`. It shows at most `CONFIG.notifications.max` (3) toasts, the oldest leaving first, for `CONFIG.notifications.showMs` (4000 ms). It reads `getPrefs("general").notifications`. The whole body is in `try/catch` (a `console.warn` at most), so a notification can never break the save, download or open that asked for it.
  - **Split of duties:** notifications only confirm. The message line (`showNotice` / `reportError`) keeps errors and "works only partly" notices. With notifications off, nothing that matters is lost. I checked every other message: the Settings dialog's error line, the download dialog's search status, the loading screens and Electron's message boxes (unsaved changes, crashed page). All are errors, progress or real decisions in the right place, so they stay.
  - **Settings:** `generalSection` comes first in `SECTIONS`, so the dialog opens on General. It has one boolean field, `notifications`. The main process normalises it like any section, so an old `prefs.json` gets the default.
  - **Styles:** `.toasts` / `.toast` use theme tokens only, sit at `z-index: 30` (above the loading overlay), and take clicks only on the toasts. They fade and slide in and out, with no motion under `prefers-reduced-motion`.
- **Where:**
  - New: `src/ui/toast.js`.
  - Changed:
    - `src/config.js` (`notifications`)
    - `src/prefs/index.js` (`generalSection`)
    - `src/features/project/index.js` (`writeProject`, `loadMedia`, `openFile`, `openProjectFile`)
    - `src/features/download.js` (the download's end)
    - `src/ui/dom.js` (`showMessage`'s comment)
    - `style.css` ("Notifications" before the shortcuts dialog; the reduced-motion block)
    - `src/app.js` (header: `ui/` list, "A new notification")
    - `README.md`
  - Tests:
    - `tests/e2e/harness.cjs` (`toasts()`, `clearToasts()`)
    - `tests/e2e/13-settings.cjs` (the General tab first; the switch saves off and on)
    - `tests/e2e/16-projects.cjs` (save → "Project saved" with the path and no "Saved" in the transport bar, plus a screenshot; opening a project → "Opened “Tone session.tbee”"; with the setting off, saving shows none)
    - `tests/e2e/09-downloads.cjs` (the download's toast and path, an empty message line, the chapters toast)
    - `tests/unit/prefs.test.mjs` (General's default; a non-boolean falls back to on)
- **Verified by:** `npm run check`, and the full `npm test`: 187 unit, 376 e2e and 21 smoke, all passing. A new screenshot, `tests/output/project-saved-toast.png` (from `16-projects.cjs`), shows the "Opened" and "Project saved" toasts stacked at the bottom centre.

## 2026-10-10: Fewer, larger files

- **What:** the app's JavaScript went from 81 files to 50 (`src/` 71 → 42, `electron/` 10 → 8), and the tests from 41 to 40. No behaviour changed. Code was moved, not rewritten.
- **Why:** the user felt the program had more files than its features justify. An audit found the amount of code fits the features, but the file count was inflated: 17 theme files of about 24 lines each, and many small modules with a single importer.
- **How (old → new):**
  - `src/themes/palettes/*.js` (17 themes) → `src/themes/palettes.js`, which also holds the `THEMES` list (menu order unchanged). `src/themes/mark-colors.js` → `src/themes/index.js`. `DEFAULT_THEME` is now looked up by id.
  - `src/prefs/sections/{theme,waveform,downloads}.js` → `src/prefs/index.js` (`themeSection`, `waveformSection` (exported, for `waveform.js`), `downloadsSection`).
  - `src/marks/format.js` → `src/marks/index.js` (same exports).
  - `src/core/{files,memory,peaks,parts}.js` → `src/core/media.js`. It is still pure, so the decode workers import it.
  - `src/features/loop.js` → `src/features/playback.js`; `src/features/search.js` → `src/features/download.js`; `src/features/theme-picker.js` → `src/features/settings.js` (its `opener` renamed `menuOpener`); `src/features/video-window/popup.js` → `src/features/video-window/index.js` (`ICONS`, `icon` and `buildVideoWindow` no longer exported).
  - `src/ui/focus.js` → `src/ui/shortcuts.js`.
  - `electron/theme-store.js` → `electron/prefs-store.js` (exports `createThemeView`). `electron/window-state.js` + `electron/video-window.js` → `electron/windows.js`. The state files (`window-state.json`, `video-window-state.json`) are unchanged.
  - Tests: `tests/unit/parts.test.mjs` + `decoding.test.mjs` → `tests/unit/media.test.mjs`. `tests/e2e/10-themes.cjs` compares the theme menu with `THEMES.length` instead of counting files in `palettes/`. `tests/e2e/11-parallel.cjs` imports `setLoopRegion` from `playback.js`.
  - Kept apart on purpose: `features/project/sections.js` (the one place that says what a project saves), `waveform-draw.js` and `video/proxy.js` (split off very large files), `decode-worker.js` and `preload.js` (must be their own files), `electron/system.js` (its unit test `require`s it; `main.js` would start the app), and the e2e topic files (`TB_TOPICS` picks them).
- **Where:** the files above, plus every importer and every comment that named an old path: `src/app.js` (header map and "common changes"), `README.md` (Files, "Adding a setting", "Marks", "Adding a colour theme"), `index.html`, `style.css`, `docs/diagnostics/long-file-loading.md`, `tests/e2e/harness.cjs`, `tests/diagnostics/profile-load.cjs`, and the then/now table above.
- **Verified by:** `npm run check`, and the full `npm test`: 185 unit, 370 e2e and 21 smoke, all passing. A `git grep` for every old path finds only this changelog's history.

## 2026-10-10: The loop's end line sits where B is

- **What:** both edge lines of the A–B loop on the waveform are now centred on A and B, like the cursor and the hover line. The end line used to sit about 2 px left of where B was set.
- **Why:** the user reported that the loop end looked off from where they placed it. The loop itself (the transport) was right; only the drawing was off.
- **How:** the region (`::part(loop-region)`) is `box-sizing: border-box` (since "Setting a loop no longer resizes the waveform"), so its 2 px borders were drawn inside `start`..`end`: A's line to the right of A, B's line to the left of B. `renderLoop` now sets `--loop-start` (A in percent) and `--loop-after` (B's distance from the end, in percent) instead of `left`/`width`. The CSS places the box with `left: max(0px, calc(var(--loop-start) - 1px))` and `right: max(0px, calc(var(--loop-after) - 1px))`, half a border past each time. The `max(0px, …)` keeps a loop at 0 or at the end inside the wrapper, so it still doesn't widen `scrollWidth`. Grabbing an edge needed no change: its zone was already centred on the exact time.
- **Where:** `src/waveform.js` (`renderLoop`); `style.css` (`.waveform ::part(loop-region)` and its comment); `tests/e2e/03-audio-and-loop.cjs` (new check "loop edges centred on A and B": the box reaches about 1 px past A and past B).
- **Verified by:** `npm run check`, and `TB_TOPICS=03 npm test` (all e2e pass, edges measured at −0.99 px and +1.03 px; the loop-at-the-end track-width checks still pass). The smoke check "saved theme applied on the next start" failed once and passed on the rerun; it's unrelated. The `loop-early.png` screenshot shows B's line on the hover line.

## 2026-10-10: Click the step size to change it

- **What:** clicking "Step 1 s" between the step arrows picks the next larger step size, going round from 10 s back to 0.01 s. Shift+click picks the one before. ↑ / ↓ still work as before, stopping at either end. On hover the step size shows a soft pill and its tooltip says so.
- **Why:** the user asked for a click on the step chip's text to cycle through the step sizes.
- **How:** `#stepSize` is now a `<button>` (it was an `<output>`), styled to read as plain text (`button.step-size`: transparent, no border, round hover tint). A new `cycleStepSize(direction)` wraps around `CONFIG.step.sizes`, where `changeStepSize` (↑ / ↓) clamps.
- **Where:** `index.html` (`#stepSize`); `src/ui/controls.js` (`cycleStepSize`); `src/features/playback.js` (`bindTransportButtons`); `style.css` (`button.step-size`); `tests/e2e/05-stepping.cjs` (new checks: click wraps 10 → 0.01 → 0.05; Shift+click goes back round to 10).
- **Verified by:** `npm run check`, and `TB_TOPICS=01,02,03,04,05,14,16 npm test` (e2e 176 pass, smoke 21 pass).

## 2026-10-10: Dialogs close with an ✕

- **What:** the "Close" buttons in Settings, From YouTube and Keyboard shortcuts are now an ✕ icon, with a "Close (Esc)" tooltip.
- **Why:** the user asked for an x icon wherever there was a Close button.
- **How:** a new `i-close` symbol in the SVG sprite (two crossed strokes, like the other 16×16 line icons). The buttons became `icon-button`s (transparent, round, the top bar's style) and kept their `aria-label`s. Being 34 px, they're pulled into the header's padding (`margin-block: -6px; margin-inline-end: -8px`) so the headers don't grow, and they line up with the right edge. Esc already closed these dialogs (native `<dialog>`).
- **Where:** `index.html` (`i-close`; `#shortcutsClose`, `#downloadClose`, `#settingsClose`); `style.css` (`.settings-head > .icon-button`).
- **Verified by:** `npm run check`, and `TB_TOPICS=01,02,09,13 npm test` (e2e 106 pass, smoke 21 pass). The Settings and From YouTube screenshots show the ✕ in place.

## 2026-10-10: The transport bar spans the whole width

- **What:** the transport bar (Play, Stop, the step control, the time and the chips) now runs the full width of the window, under the marks sidebar too. The sidebar is shorter and ends level with the minimap. Hiding the sidebar works as before.
- **Why:** the user asked for the bar to extend under the sidebar so the chips have room.
- **How:** the `.main` wrapper (stage + transport) is gone. The stage, the transport and the sidebar are now direct children of `.workspace`, placed by `grid-template` areas: `"stage sidebar"` above `"transport transport"`, or one column when the sidebar is hidden. The DOM order (stage, transport, sidebar) is unchanged, so Tab order is the same.
- **Where:** `index.html` (the `#workspace` children); `style.css` (`.workspace`, `.workspace.sidebar-hidden`, the new `.stage`/`.transport`/`.sidebar` grid areas, the section 5 comment).
- **Verified by:** `npm run check`, and `TB_TOPICS=01,02,03,04,05,06,08,14 npm test` (e2e 175 pass, smoke 21 pass), including the sidebar-at-half-a-screen and loop-size checks. A screenshot confirms the layout.

## 2026-10-10: A snugger step control

- **What:** the step arrows in the transport sit closer to the step size between them, and are slightly smaller, so the start, stop and loop chips have more room before they get cut off.
- **Why:** the user asked for less space between the arrows, so the chips aren't squished.
- **How:** `.step-size` loses its fixed `min-width: 58px` (wider than "Step 1 s" needs) for `padding-inline: 2px`. `.step-group`'s gap goes from 2 px to 0, and its arrow buttons from 30 px to 28 px. The control is about 20 px narrower at "Step 1 s". Its width now follows the text, so it changes a little as ↑ / ↓ pick another size.
- **Where:** `style.css` (`.step-group`, `.step-group .icon-button`, `.step-size`).
- **Verified by:** `npm run check`.

## 2026-10-10: Setting a loop no longer resizes the waveform

- **What:** setting an A–B loop leaves the waveform's size alone. The transport bar stays on one row, and the loop chip is shorter (`↻ 0:12.345–0:20.000`, like the ▶ and ■ chips), with the full text in its tooltip. If the chips still don't fit, the message area gives way first, then the chips cut off with "…".
- **Why:** the user reported that applying a loop changed the size of the waveform container.
- **How:** two causes, both fixed:
  - The loop region (`::part(loop-region)`, inside WaveSurfer's shadow DOM) was `content-box`, so a loop reaching the end (e.g. `[`, which sets B to the end) stuck out of the wrapper by its 4 px of borders. That widened the wrapper's `scrollWidth`, which `waveform.js` uses as the track width (`view().trackWidth`, the ruler, the lanes, zooming and the cursor). It's now `box-sizing: border-box`. (The page's global `box-sizing` rule doesn't reach into the shadow DOM.)
  - In narrower windows, the extra loop chip wrapped the transport's chips onto a second row. `.main`'s `auto` row then took that height from the stage, and the waveform redrew shorter. `.transport` is now `flex-wrap: nowrap`, and `.transport-chips` and `.chip-button` can shrink (`min-width: 0`, `overflow: hidden`, `text-overflow: ellipsis`).
- **Where:** `style.css` (`.waveform ::part(loop-region)`, `.transport`, `.transport-chips`, `.chip-button`, the "Smaller windows" comment); `src/ui/dom.js` (`renderLoopInfo`: the shorter text and a `title`); `tests/e2e/harness.cjs` (`loopRange` parses the new text); `tests/e2e/03-audio-and-loop.cjs` (new checks: a loop, including one reaching the end, keeps the waveform's height, the track width and the transport's height).
- **Verified by:** `npm run check`, and `TB_TOPICS=01,02,03,04,05,06,07,08,16,17 npm test` (e2e 204 pass, smoke 21 pass). With `box-sizing` removed, the new "reaching the end" check fails (track 862 px instead of 858).

## 2026-10-10: The theme menu keeps its size and place

- **What:** the palette button's theme menu no longer changes size or moves while you pick themes. It always stays attached to the button that opened it, including after a window resize, and a short window scrolls it inside. The checked theme shows the accent colour and a ✓ but is no longer bold. A long Automatic line ("follows the system: X or Y") is cut short with "…", and the full pairing shows on hover.
- **Why:** the user asked for a sturdier theme menu that doesn't resize itself and keeps its position when the theme changes.
- **How:** the menu had only a `min-width`, so its width followed the longest line. That line changed with every pick (Automatic's text, the bold checked item, the ✓ only on the checked item). It was also placed once with pixel `left`/`top` from `getBoundingClientRect`. Now it has a fixed `width: 300px`, a `max-height` with `overflow-y: auto`, every item keeps room for the ✓ (`visibility: hidden` unless checked), and labels have ellipsis. It's placed by CSS anchor positioning (`position-anchor: --theme-open`, flipping near edges), the same way the EQ popover is. Because the menu opens from either the top bar or the welcome screen, `openFrom` gives `anchor-name` to whichever button opened it.
- **Where:** `style.css` (`.theme-menu`, `.theme-item`, `.theme-name`); `src/features/theme-picker.js` (`openFrom`, `buttons`, `renderMenu`'s `title`, and the label wrapped in a span in `item`); `tests/e2e/10-themes.cjs` (a new check that the menu keeps its size and place).
- **Verified by:** `npm run check`, and `TB_TOPICS=01,02,03,10,13 npm test` (e2e 114 pass, smoke 21 pass). The new check confirms the menu's box stays at 300×640 in the same place across Automatic, Catppuccin Mocha, Tokyo Night Day and Nord.

## 2026-10-10: Six more colour themes

- **What:** three new dark themes (**Solarized Dark**, **Catppuccin Mocha**, **Tokyo Night**) and three new light ones (**One Light**, **Tokyo Night Day**, **Everforest Light**). The menu now has 9 dark and 8 light themes. Four of them complete pairs that already existed: Solarized, Catppuccin, One Dark/Light, Tokyo Night/Day.
- **Why:** the user brainstormed popular editor themes and picked these six.
- **How:** one palette file each, built from the theme's official palette. Where a colour failed the readability or "too alike" checks in `tests/unit/themes.test.mjs`, only its lightness changed (or it was swapped for another colour from the same palette):
  - Solarized Dark: the text is base1 a touch lighter (`#9aa8a8`) to read on the hover shade, and the red is lightened to `#e56765`.
  - Catppuccin Mocha: the loop is Sapphire `#74c7ec`, because Latte's Teal sat too near Mauve.
  - Tokyo Night: the start point is teal `#73daca`, because the default green sat too near the green loop. No other colour changed.
  - One Light: the blue accent is darkened to `#3a6cda` so the light text on it reads, and the muted grey is a little darker. The loop is purple `#a626a4`, because green sat too near the start point.
  - Tokyo Night Day: the palette is pale, so the text (`#3358b0`), muted grey (`#575c77`, darkened from the comment colour), blue (`#2565bd`) and red (`#b01e49`) are darkened, and the background is a lighter `#d6d8e1`. The start point is teal `#118c74`, apart from the green loop.
  - Everforest Light: the palette is soft, so the text (`#56646b`), grey (`#636e62`), green accent (`#687701`) and red (`#bc413e`) are darkened.
- **Where:** `src/themes/palettes/` (`solarized-dark.js`, `catppuccin-mocha.js`, `tokyo-night.js`, `one-light.js`, `tokyo-night-day.js`, `everforest-light.js`); `src/themes/index.js` (imports, `THEMES`: the dark ones after Gruvbox Dark, the light ones after Gruvbox Light); `README.md` (the list of themes).
- **Verified by:** unit tests (185 pass), `npm run check`, and `TB_TOPICS=01,02,03,10 npm test` (e2e 87 pass, smoke 21 pass). The e2e theme test counts the palette files, so it covers the new themes.

## 2026-10-10: A Gruvbox Dark theme

- **What:** a new dark theme, **Gruvbox Dark**, listed after One Dark in the theme menu and in Settings. It's the dark counterpart of Gruvbox Light: warm grey-brown panels, cream text, the bright orange accent, a blue A–B loop.
- **Why:** the user asked for a dark Gruvbox theme.
- **How:** colours from morhetz's Gruvbox palette: `bg0_h` `#1d2021` for the background, `bg0` `#282828` for the panels, `fg` `#ebdbb2` for text, `#a89984` for muted text, `#fe8019` for the accent, and `#83a598` for the loop. Three colours differ from what the theme test would otherwise get:
  - The error red is `#fb5a44`, a touch lighter than Gruvbox's `#fb4934`, which is 4.29:1 on the panels (text needs 4.5).
  - The start point is Gruvbox's green `#b8bb26`, because the shared default green sat too near the blue-green loop.
  - The stop point is Gruvbox's red `#fb4934`, set explicitly. Otherwise it would take the lightened error red, which sat too near the orange accent.
- **Where:** `src/themes/palettes/gruvbox-dark.js` (new); `src/themes/index.js` (import, `THEMES`); `README.md` (the list of themes).
- **Verified by:** `node --test tests/unit/*.mjs` (179 pass) and `npm run check`. The e2e theme test counts the files in `palettes/`, so it covers the new theme without changes, but it was not run here.

## 2026-10-10: TranscriBee Light uses the dark theme's yellow

- **What:** the TranscriBee Light theme's amber (played waveform, primary buttons, focus rings, and their hover) is now the same yellow as TranscriBee's: `#f5b301`, hovering to `#ffc52e`. Before, it was a darker `#b97e00` / `#cf9000`.
- **Why:** the user wanted the yellow to be the same in both TranscriBee themes.
- **How:** only the two colours changed; the minimap's played part is derived from the accent, so it follows. On the pale panels the yellow is about 1.8:1 against the surface, below the 3:1 the theme test asks of the accent, so that one check now skips `transcribee-light` (on purpose: one brand colour). The dark text on the accent (`accentInk`) still passes 4.5:1.
- **Where:** `src/themes/palettes/transcribee-light.js`; `tests/unit/themes.test.mjs` ("readable").
- **Verified by:** `node --test tests/unit/themes.test.mjs` and `npm run check`.

## 2026-10-10: The From YouTube dialog looks like Settings

- **What:** the From YouTube dialog (download a link, or search by words) has a new look, built the way Settings is:
  - A header bar: the download icon on an amber tile, the title **From YouTube** with "Paste a link, or search by words" under it, and **Close** on the right. The Cancel button at the bottom is gone.
  - One large search bar: a magnifier, the box, the site picker as a pill (only shown for words, as before) and **Download** / **Search** inside the bar. It gets an amber ring when focused.
  - The options are cards, side by side (one under the other in narrow windows). **Get** has Audio / Video tiles, with "Sound only" and "up to 1080p" (the best quality from Settings) in small type. **Chapters as marks** is an on/off switch with a line of help.
  - The search results are the only part that scrolls. A result under the mouse is shown as a card, and the pictures are a little larger.
  - The footer says where downloads are saved, with the folder in a chip, and the rights note.
  - A click outside the dialog closes it, as in Settings.
- **Why:** the user asked for a more appealing From YouTube dialog, modelled on how Settings is structured, with changes that suit this dialog.
- **How:**
  - What it takes from Settings: the `.settings-head` header bar, the `.pref-field` cards with `.pref-head`, `.pref-label` and `.pref-help`, the `.pref-options-row` tiles (the radio is still there, hidden from view but focusable), the `.pref-switch`, the `.pref-path` chip, a scrolling middle with `scrollbar-gutter: stable`, and closing on a backdrop click. These are the same classes, not copies of the rules.
  - What is its own: the search bar (`.youtube-search`), the icon tile (`.youtube-badge`), the cards' grid (`.youtube-options`), the footer, and the height. The dialog fits its content until results show. From then on (`.youtube-dialog:has(#searchResults:not([hidden]))`) it takes Settings' fixed height, so more pages of results never move the frame. With nothing to show, the results area is hidden, so there is no empty strip.
  - Every id stays the same (`downloadUrl`, `searchSource`, `downloadSubmit`, `downloadChapters`, the `downloadKind` radios…), so `features/download.js` and `features/search.js` needed no logic changes. `#downloadVideoLabel` is now the Video tile's detail ("up to 720p"), not the whole label.
  - The Save project dialog still uses the plain `.download-dialog` / `.download-form` look, and those shared rules are unchanged. Rules that only the old From YouTube layout used were removed: `.download-field`, `.download-check`, `.search-row`. A new `i-search` icon was added to the sprite. The misplaced comment above the Save dialog in index.html now describes that dialog.
- **Where:** `index.html` (`#downloadDialog`, `i-search`); `style.css` ("From YouTube dialog" section, `.search-results` / `.search-result` / `.search-thumb` in "Searching"); `src/features/download.js` (`openDownloadDialog`, `bindDownloads`); `tests/e2e/09-downloads.cjs` (backdrop check), `tests/e2e/13-settings.cjs` (the Video detail text).
- **Verified by:** `npm run check`; e2e topics 01, 02, 03, 09, 13 (141 pass), including a new check that a click on the backdrop closes the dialog. I looked at the `download-dialog.png` and `search-results.png` screenshots (dark theme).

## 2026-10-10: The hover line stays under the mouse, and keeps up with it

- **What:**
  - The hover line on the waveform (and its time) now stays under a still mouse when the view moves beneath it: the view paging to follow playback, zooming, scrolling, the minimap, a resize. Its time changes instead. Before, it moved along with the waveform and only came back under the mouse once the mouse moved.
  - It also comes back right after a click or drag, without moving the mouse, and the resize cursor at a loop edge updates when the view or the loop changes.
  - The line trails the mouse less on quick moves.
- **Why:** the user had to nudge the mouse after the view shifted, and asked for the line to follow the mouse more closely.
- **How:**
  - The waveform remembers the hovering mouse's x (`hoverX`; null while dragging or outside). `emitView`, which already runs on every scroll, zoom, redraw and resize, places the line there again (`refreshHover`). So does `setLoop`, and so does the end of a drag if the mouse is still over the waveform.
  - Faster: the hover path listens to `pointerrawupdate` where there is one (Chromium; it comes as soon as the mouse moves, without waiting for the next frame as `pointermove` does), falling back to `pointermove`. Drags still use `pointermove` and one update per frame. `renderHoverLine` measures everything before changing anything, so it never forces a layout. It moves the line with `transform: translateX(px)` (`will-change: transform` in style.css) instead of `left: %`. It only rewrites the label's text and `part` when they change.
- **Where:** `src/waveform.js` (`renderHoverLine`, `refreshHover`, `emitView`, `bindPointerSeek`, `setLoop`), `style.css` (`::part(hover-line)`), `tests/e2e/03-audio-and-loop.cjs`.
- **Verified by:** `npm run check`; e2e topics 03 and 06 (55 pass). Two new checks in topic 03: the line is back after a click without the mouse moving, and after zooming in and scrolling sideways under a still mouse, it is still within 1 px of the mouse, with a new time. Topic 03 now zooms back to fit when it finishes, because topic 06 measures its zoom from the view it starts with. The smoke check "saved theme applied on the next start" failed on some runs and passed on others; it doesn't involve the waveform.

## 2026-10-10: The video in a window of its own

- **What:**
  - A video can be popped out into its own window: the button that appears over the picture on hover (top right), or **V** (V again brings it back). Useful on a second screen, or as a small window beside an editor.
  - Meanwhile the main window looks as it does for a song (the full-height timeline), with a slim strip on top: "The video is in its own window · **Bring back**".
  - Moving the pointer over the video window shows the time, a **pin** (keep the window on top) and **Bring back**; they and the pointer hide after 2 s still. All keyboard shortcuts work there too.
  - Remembered: once out, the next video (also after a restart) opens in the window too. A song closes the window; the next video reopens it. Bringing it back, or closing the window, ends that. The window's size, place and pin are kept between runs.
  - Fixed on the way: a window made only taller or shorter (or the timeline given more room) now redraws the waveform at its new height; it used to keep the old height until the width changed.
- **Why:** the user asked for a video pop-out, with the main window like an audio file's plus a way back. They chose the strip as the indicator, hover controls and "always on top" as extras, remembering the choice, and closing the window for a song. They asked for it to be modular and easy to remove later.
- **How:**
  - There is no `<video>`: `video/view.js` draws decoded frames on a canvas. The page opens an empty same-origin window (`window.open("", "transcribee-video")`), which shares its process, so the page builds that window's DOM and the video view draws into a canvas there through a new `attach({ pane, canvas })`. Nothing is decoded twice; the picture stays frame-exact. `attach` takes the ResizeObserver and `devicePixelRatio` from the pane's own window.
  - The main window's animation frames (the transport's position events) stop while it is minimised, or covered on some systems. While the page is hidden and playing, the feature drives the picture from the video window's own frames (`followWhileHidden`), treating a backward step as a loop jump.
  - Electron: `electron/video-window.js` replaces the deny-all `setWindowOpenHandler` with one that allows only that empty window (every other `window.open` is still refused, and the video window itself can't navigate or open windows). It closes the window when the main window closes or its renderer dies, so quitting still works, and a canceled close leaves it. Bounds and pin are saved through `window-state.js` (now named state files, with `alwaysOnTop`) in `video-window-state.json`. The pin goes through `window.transcribee.videoWindow` (preload).
  - The waveform fix: WaveSurfer with `height: "auto"` only re-renders when its scroll container resizes, and that container's height follows its content. `bindResizeClamp` now re-renders (`setOptions({ height: "auto" })`, debounced 100 ms) when the container's height changes.
- **Modularity (removing the feature):**
  1. Delete `src/features/video-window/`, `electron/video-window.js` and `tests/e2e/18-video-window.cjs`.
  2. `grep -rn "Video window ("` lists every wiring line (app.js, index.html's stylesheet link, main.js, preload.js, the e2e harness, run.cjs, smoke.cjs, and the expected shortcut groups in topic 01); delete them, or take "Video" out of topic 01's list. In `electron/main.js`, put back `win.webContents.setWindowOpenHandler(() => ({ action: "deny" }))` (it's quoted in the marked line), and in app.js drop the `videoPictureChanged` call from `onVisibilityChange`.
  3. The generic hooks can stay; they do nothing unused: `videoView.attach`, the `target` window of `bindShortcuts` / `bindFocus`, and `window-state.js`'s `name` and `alwaysOnTop`. So can the waveform height fix (it's tested in topic 17).
  4. The leftover `localStorage["transcribee.videoPopped"]` and `video-window-state.json` are harmless.
- **Where:** `src/features/video-window/` (`index.js`: out and back, remembering, the strip and hover button, `followWhileHidden`; `popup.js`: the window's page and controls; `video-window.css`), `src/video/view.js` (`attach`, `observePane`), `src/ui/shortcuts.js` (`bindShortcuts`), `src/ui/focus.js` (`bindFocus`), `src/waveform.js` (`bindResizeClamp`), `src/app.js` (wiring, the V shortcut in a new "Video" group, `keysBlocked`), `index.html`, `electron/video-window.js`, `electron/window-state.js`, `electron/main.js`, `electron/preload.js`, `tests/e2e/18-video-window.cjs`, `tests/e2e/17-waveform.cjs`, `tests/e2e/harness.cjs`, `tests/run.cjs`, `tests/smoke.cjs`, `README.md`.
- **Verified by:**
  - A spike in Electron 44 (sandbox, context isolation) first: the empty child window is scriptable, a `VideoFrame` draws on its canvas, its ResizeObserver and animation frames run, a relative stylesheet loads, `pagehide` fires on close, and `window.open("https://example.com")` is still refused.
  - New e2e topic 18 (19 checks): V opens the window; the main stage loses `has-video`, shows the strip and hides the pane; the waveform fills the taller timeline; the title; the picture follows a seek and playback; Space in the video window plays; the pointer wakes the controls; the pin sets always-on-top and is saved; a song closes the window and the next video reopens it, still pinned; closing the window brings the video back and the next video stays; other windows are refused. In the harness the video window is hidden rather than offscreen (an offscreen `window.open` window gets no size).
  - A new check in topic 17: a taller and then shorter window redraws the waveform at its height. It failed before the fix (the waveform stayed 430 px in a 630 px timeline).
  - `tests/smoke.cjs` (the real main.js) opens the video window, and the app still quits when the main window closes (21 pass).
  - Screenshots: the main window with the strip; the video window with its controls.
  - `npm run check`; `npm test`: 178 unit, 360 e2e (after updating topic 01's expected shortcut groups for the new "Video" group), 21 smoke, all pass.

## 2026-10-10: The Settings dialog stays put, and looks better

- **What:**
  - The Settings dialog has one size. Switching tabs, or a field appearing (Automatic theme adds two pickers), no longer moves the dialog or its tabs. Fields that don't fit scroll inside it.
  - The side tabs have icons (palette, waveform, download), and the open tab has an amber bar on its left.
  - Choices without colour swatches are tiles: Shape, Show, Scale, Stereo, Download, Search on, Best video quality. The chosen tile is outlined in amber, with its detail in small type. Themes stay a list, with the chosen row tinted.
  - Each setting is a card.
  - On/off settings ("Add a video's chapters as marks") are a switch on the right of their label.
  - The Height slider shows its value in an amber chip ("100 %").
- **Why:** the user asked for a more appealing Settings dialog, above all one that doesn't shift as it changes. They chose the fixed size and all four visual ideas.
- **How:**
  - Before: the `<dialog>` was as tall as its content and centred, so every height change re-centred it (the test saw its top at 204, 38, 63 and 24 px across tabs).
  - `.settings-dialog` now has a fixed width and height (`min(720px, 100vw − 32px)` × `min(760px, 100vh − 48px)`), and `.settings-panels` scrolls with `scrollbar-gutter: stable`.
  - Sections can name an `icon` (a sprite id); `build()` in settings.js adds it to the tab, with a new `#i-wave` symbol.
  - The `choice` renderer uses the list only for options with swatches; the rest are `.pref-options-row` tiles, whose radio stays in the DOM, visually hidden, so keyboards, screen readers and `input.click()` work as before. `:has(input:checked)` and `:has(input:focus-visible)` style the chosen and focused tile.
  - `renderField` puts boolean controls in the field's head. `.pref-switch` is drawn with `appearance: none`, and its knob's slide is another `!important` exception to the base rule, off for reduced motion.
  - Number fields have an optional `unit` (Height: "%", so its label lost the "(%)").
- **Where:** `style.css` (the Settings dialog block, section 2's comment, the reduced-motion block), `index.html` (`#i-wave`), `src/features/settings.js` (`spriteIcon`, `build`), `src/ui/pref-fields.js` (`choice`, `number`, `renderField`), `src/prefs/fields.js` (`icon`, `unit` documented), `src/prefs/sections/*.js` (icons, Height's unit), `tests/e2e/13-settings.cjs`.
- **Verified by:**
  - A new check in `tests/e2e/13-settings.cjs` that the dialog's rect and the first tab stay identical through Theme → Waveform → Downloads → Theme → Automatic → Reset. It failed before the change and passes now (the dialog stays at 720 × 752 in the test window).
  - `npm run check`, `npm run test:unit` (178 pass), e2e topics 13 and 17 (53 pass), and screenshots of each tab.

## 2026-10-10: No slogan on the welcome screen

- **What:** the line under the title ("Slow down, loop and transcribe the music you're learning") is gone.
- **Why:** the user asked to remove it.
- **How:** the `.welcome-tagline` paragraph and its style were removed. The title now carries the 32 px gap to the drop card the tagline used to give.
- **Where:** `index.html` (the welcome screen), `style.css` (`.welcome-title`).
- **Verified by:** `npm run check`. No tests were run (as the user asked).

## 2026-10-10: The welcome screen's animations actually run; From YouTube… back beside Open

- **What:** the bee now floats and its aura breathes, the entrance plays, and the drop card's lift, the marching border and the player's drop overlay fade all move, as the previous entry intended. From YouTube… is back to the right of the Open button.
- **Why:** the user saw no animation at all, and preferred the buttons side by side. The longer Open label had pushed From YouTube… onto its own row.
- **How:**
  - The base rule in style.css (section 2) sets `animation: none !important; transition: none !important` on every element. The loader bars and the loading screen's pulse get past it with `!important`, but the new welcome animations and transitions didn't. They now carry `!important` too, and the base comment lists every exception.
  - The reduced-motion block's selectors are prefixed with `html`, so they still win over those `!important` rules wherever they sit in the file.
  - `.welcome-content` is 640 px wide instead of 560, so both buttons fit on one row.
- **Where:** `style.css` (section 2's comment; section 4's welcome animations, `.drop-ring`, `.welcome-drop`; section 5's `.drop-overlay`, `.drop-card`; the reduced-motion block), `tests/e2e/02-welcome.cjs`.
- **Verified by:** new checks in `tests/e2e/02-welcome.cjs`:
  - From YouTube… is on the same row, right of Open.
  - `bee-float` and `aura-breathe` are running, and their transforms change over 0.7 s.
  - The entrance is done once `.settled` is set.
  - With reduced motion emulated, the bee and aura stand still.
  - While a song is dragged over, the card is lifted, the ring shows, `drop-march` runs, and its dash offset moves.
  - E2E topics 01 and 02: 33 pass. `npm run check`.

## 2026-10-10: A livelier welcome screen, and a drop indicator

- **What:**
  - **Dragging a file over the window** says what a drop will open: "Drop to open this song / video / file", with the matching icon (and "(the first of N)" for several files). On the welcome screen, the drop card lifts a little with an amber glow, its dashed border becomes amber dashes that slowly move round it, and the prompt takes the hint's place. Over the player, the page dims and a card with the same prompt and moving border fades in, replacing the old dashed outline. Dragged text or links no longer light anything up.
  - **Gentle motion on the welcome screen:** the content rises in once on launch, and the bee floats by a few pixels while its glow breathes (6 s per cycle). All of it is off when the system asks for reduced motion.
  - **Projects:** the Open button reads "Open a song, video or project…" with a Ctrl+O chip. The plain formats line became chips (Audio, Video, and, in the app, Project .tbee).
  - The welcome screen's corner gear is the new gear from the top bar, at the same size.
- **Why:** the user asked for a more appealing welcome screen, with tiny, non-irritating animations and an indicator for a file dragged over the window. The welcome screen didn't mention .tbee projects and still had the old gear. They picked all four ideas (drag indicator, breathing bee, entrance, format chips) and the player overlay.
- **How:**
  - `bindFileDrop` reacts only when `dataTransfer.types` has `"Files"`. It reads the first file item's MIME type (`audio/*` → song, `video/*` → video, else file; the name can't be read before the drop, so a .tbee is "file") into `body.dataset.dropKind`, and writes the prompt into both prompts.
  - CSS shows the prompt, its icon (`#i-note`, `#i-film`, new `#i-project`) and the ring from `body.dragging` and `[data-drop-kind]`. The ring is an SVG `rect` with `rx` whose `stroke-dashoffset` animates only while it shows, so it follows the rounded corners.
  - The entrance runs until app.js adds `#welcome.settled` (1 s after start), so a failed first file doesn't replay it.
  - `bindProject` shows the Project chip in Electron, as it does the Save button.
  - The style.css comments no longer count the animations ("1 of 2"); they describe each one, and the reduced-motion block covers the new ones.
- **Where:** `index.html` (the welcome screen, `.drop-overlay`, `#i-project`, the corner icons), `style.css` (section 4: the welcome animations, `.drop-ring`, `.drop-prompt`, `.welcome-formats`, `.welcome-open kbd`; section 5: `.drop-overlay`, `.drop-card`; the reduced-motion block), `src/features/open-file.js` (`dragged`, `bindFileDrop`), `src/ui/dom.js`, `src/features/project/index.js` (`bindProject`), `src/app.js` (`start`), `tests/e2e/02-welcome.cjs`.
- **Verified by:**
  - `npm run check`.
  - Screenshots from a scratch script: the welcome screen at rest; dragging a song; dragging two .tbee files ("Drop to open this file (the first of 2)"); dragging a video over the player. With reduced motion emulated, the bee and glow animations are `none`.
  - No tests were run, as the user asked. The one welcome check that relied on the old look (an amber border on a file-less `dragover`) was updated to the new behaviour: a song's `dragover` shows "Drop to open this song". It hasn't been run.

## 2026-10-10: Lines between the top bar's sections, no bee there, a clearer gear

- **What:**
  - Thin lines now separate every section of the top bar: the name | Open… / Save / YouTube… | the open file | the tools.
  - The bee picture is gone from the top bar and is only on the welcome screen. The name stays first.
  - The Settings gear has 8 even, centred teeth and is drawn a little bigger (18 px), so it reads like the icons beside it.
- **Why:** the user asked for no bee in the main UI and separators between the sections. The gear looked small and not properly aligned: the old one was an uneven 6-tooth outline. (For a moment the name sat between the file buttons and the open file; the user preferred it back in front.)
- **How:**
  - `.topbar > * + *` gives every section after the first `padding-left` and a `border-left` hairline. This replaces the open file's own border.
  - The `.brand` span lost its `<img>`, and `.brand-logo` was removed.
  - The `#i-gear` symbol is a new path (outer radius 7, inner radius 5.3, centre circle 2.2), and `.settings-button .icon` is 18 px.
- **Where:** `index.html` (the top bar, `#i-gear`), `style.css` (`.topbar > * + *`, `.brand`, `.file-info`, `.settings-button .icon`).
- **Verified by:** `npm run check`, and a screenshot of the top bar. No tests were run (as the user asked).

## 2026-10-10: Waveform code tidied up (no change in behaviour)

- **What:** nothing changes for the user. The waveform code written this session is simpler, and the waveform test runs faster (topic 17: 122 s → 86 s).
- **Why:** the user asked to clean up the code from the waveform redesign and the bar seam fix, which had grown in steps.
- **How:**
  - `core/waveshape.js`: `rangeLevel` (one range of values as their max or RMS) is used by `columnLevels` and by the bars, which no longer allocate an array per bar. `combineFor(kind)` decides RMS for loudness and max for peaks in one place. One `louderOf` replaces two ways of taking the louder channel. `referenceLevel` takes a `floor`, so the overview no longer makes a masked copy to find its quiet level. Constants sit at the top, helpers at the end, and the `Shaped` type is named.
  - `waveform-draw.js`: bars always get the track (`trackWidth`, `pixelRatio`), so the guess from the canvas's values is gone. There's one pixel ratio, and the header describes the track-wide bar grid.
  - `waveform.js`: `renderFrom(levels, look, track)` makes both renderFunctions (`renderWaveform`, `renderMinimap`). `MINIMAP_LOOK` is a plain constant, and `shapeOptions` became `loudnessWindow`.
  - Tests: topic 17's helpers sit at the top, it uses `wc`/`win`/`key` directly, and it restores the defaults without a `try/catch`. The seam scan uses 3 zoom levels (fit, middle, deep) instead of 5, reaching the same depth. Topic 11 lost its guard from the red run. New unit tests cover `rangeLevel` and `referenceLevel`'s `floor`.
- **Where:** `src/core/waveshape.js`, `src/waveform-draw.js`, `src/waveform.js`, `tests/e2e/17-waveform.cjs`, `tests/e2e/11-parallel.cjs`, `tests/unit/waveshape.test.mjs`.
- **Verified by:**
  - `npm run check` and `npm run test:unit` after each step (178 pass).
  - E2E topics 03, 06, 10, 11, 13 and 17: 132 pass, the same checks as before the cleanup, in 142 s instead of 179 s.
  - The screenshots (`tests/output/waveform-*.png`) look the same.

## 2026-10-10: No gaps in the bar waveform where its canvases meet

- **What:** the bars no longer have a strip of background cutting the waveform in two, or a bar drawn at two heights. Every gap between bars is the same, at any zoom, scroll and display scaling.
- **Why:** the user reported a gap where the background showed through. It first showed in both shapes (in the old drawing, and in other apps using WaveSurfer), and in the bars only after the redesign.
- **How:**
  - WaveSurfer draws a zoomed-in track on several canvases side by side (858 CSS px each here), at whole CSS pixels.
  - The old drawing let WaveSurfer draw bars, and it rounds each canvas's width down to the bar spacing (`clampWidthToBarGrid` in its `renderer-utils.js`). That can leave a strip at the seams. Since the redesign WaveSurfer doesn't know about bars, which fixed the continuous shape.
  - Our own first bar code then spread each canvas's bars over that canvas alone, with fractional widths. Gaps doubled at seams (2 px where the gap is 1 px).
  - Under display scaling (125 %), a canvas also starts on a fraction of a pixel, and each canvas's own idea of its values drew a bar cut by a seam at two heights (105 px vs 94 px).
  - Now `fillBars` lays the bars out on the **whole track**, in whole pixels of WaveSurfer's ratio (`max(1, devicePixelRatio)`, as it sizes its canvases): slot `round(3·ratio)`, bar `round(2·ratio)`. They are mapped onto each canvas exactly, with no rounding of where it starts. A canvas draws the bar cut by its edge too, and every bar takes its values from the whole track (`trackWidth`, passed by `render`), so both halves of a cut bar match.
- **Where:** `src/waveform-draw.js` (`fillBars`, `drawWaveform`'s new `track` argument), `src/waveform.js` (`render` passes `trackWidth` and `pixelRatio`).
- **Verified by:** tests run red first.
  - New `tests/unit/waveform-draw.test.mjs`: canvases laid out as WaveSurfer does, at 100, 125, 150 and 90 %. Checks one even grid with no bar missing at a seam, and a cut bar as tall on both sides. It failed at 125 % before the fix.
  - The seam check in `tests/e2e/17-waveform.cjs` (`longestGap`): real screenshots of a steady 90 s sound along the middle, 5 zooms × 5 scrolls, paging a view-width at a time read at once, at 100, 125, 150 and 90 % (a page zoom changes `devicePixelRatio` as display scaling does). The continuous shape may show no background; bars only their own gap, `round(3s) − round(2s)`. It failed at 100 % and 90 % with the first bar code, and at 125 %/150 % with a whole-pixel grid that rounded where each canvas starts.
  - After: `npm run test:unit` (176 pass), `npm run check`, e2e topics 03, 06, 10 and 17 (99 pass).

## 2026-10-10: The minimap exaggerates loud and quiet parts

- **What:** the minimap stretches each song's quiet and loud parts apart. The quietest sound is a thin band (12 % of the height), the loudest fills it, and silence is empty. Choruses, drops and breaks stand out, which makes the song easier to find your way around. It is always drawn as one filled shape, whatever Settings › Waveform says. The main waveform is unchanged.
- **Why:** the user asked for exaggerated peaks and valleys in the minimap, to make navigating easier.
- **How:** `shapeOverview` smooths the loudness of both channels (louder of the two) over about 60 ms, three loudness windows. It then maps the 1st to the 99.5th percentile, in dB, onto 12–100 % of the height. A range under 3 dB is widened (`OVERVIEW_MIN_DB`), so a steady sound isn't blown up from its own wobbles. Anything 80 dB below the loudest counts as silence. The minimap's `renderFunction` is `renderOverview`, which draws the overview with the continuous shape.
- **Where:** `src/core/waveshape.js` (`shapeOverview` and the `OVERVIEW_*` constants), `src/waveform.js` (`renderOverview`, `overview`, `minimapOptions`, `load`).
- **Verified by:** tests written first and run red. In e2e, the minimap's column-height variation matched the waveform's (0.22 vs 0.24). After: three new unit tests in `waveshape.test.mjs` (exaggeration vs the waveform, the same at any volume, silence and floor, a steady sound); 168 pass. A new check in `tests/e2e/17-waveform.cjs` on the new fixture `verse-chorus.wav` (minimap variation 0.69 vs the waveform's 0.24), and it stays inside its card. `npm run check`, and e2e topics 03, 06, 10 and 17 (91 pass). Screenshot: `tests/output/waveform-minimap.png`.

## 2026-10-10: The waveform is scaled alike for every song; Settings › Waveform

- **What:**
  - The waveform fills its card about the same way from song to song. A quiet song with one loud click is no longer a thin line, and a loud, mastered song is no longer a solid block: its beats and gaps show. Nothing is ever drawn outside the card.
  - It shows **loudness** (RMS) by default instead of peaks, and stereo is drawn **combined** (the louder channel, mirrored) instead of left on top and right below.
  - A new **Settings › Waveform** tab (also in a plain browser): **Shape** (Bars, the default; Continuous, one filled shape; Peak + loudness, pale peaks around a solid loudness core), **Show** (Loudness or Peaks; hidden for Peak + loudness, which shows both), **Scale** (Linear, or Logarithmic in dB, which brings out quiet parts), **Stereo** (Combined, or Left above and right below) and **Height** (50–300 %). A change redraws at once, keeping the zoom and scroll, and the minimap follows.
- **Why:** the user reported that on some tracks the waveform looked compressed with few peaks, on others it was very small, and on some it went out of bounds. They wanted it consistent and suited to transcribing, plus a choice of shape (bars or continuous). Shapes, the default and the stereo setting were chosen with them.
- **How:**
  - Decoding now keeps two values per slice: the peak magnitude and the RMS (`downsampleLevels`, in the same single pass as before).
  - Shaping is pure (`core/waveshape.js`). The scale comes from the 99.5th percentile of the drawn measure (`referenceLevel`, a log-spaced histogram in one pass), not the loudest sample, so one spike can't shrink the rest. The reference fills 90 % of each half, and every value is clamped to 0…1, which is why nothing can spill out. Loudness is a sliding ~20 ms RMS (`slicesPerWindow`). Without it, a short track, which has only a few samples per slice, measured its "RMS" on the wave itself and drew lower than a long one. Two-tone scales both layers by the peak reference and keeps the core under the outline.
  - WaveSurfer no longer scales or draws. It gets an "index channel" (`(i + 0.5) / N`, always ≤ 1, so its own normalising leaves it alone) and our `renderFunction`. The slice of that channel each lazily drawn canvas receives says which levels to draw (`waveform-draw.js`). The minimap draws the same way. Columns combine as max for peaks and as RMS for loudness, so a single loud slice doesn't fill a zoomed-out column. The progress canvas is WaveSurfer's `source-in` copy, so the played part keeps the shape and both tones.
  - `waveform.setAppearance` re-shapes and redraws through the shared `redraw()`, which `refreshColors` now uses too.
- **Where:** `src/core/peaks.js` (`downsampleLevels`, replacing `downsamplePeaks`), `src/core/parts.js` (`joinParts` joins `levels`), `src/audio/decode-worker.js`, `src/audio/decoder.js` (`Decoded.levels`), `src/features/open-file.js`, new `src/core/waveshape.js`, new `src/waveform-draw.js`, `src/waveform.js` (`render`, `indexChannel`, `redraw`, `setAppearance`, `load`), new `src/prefs/sections/waveform.js` (listed in `src/prefs/index.js`), `src/app.js` (follows the `waveform` prefs).
- **Verified by:** the tests were written first and run before the change. Before: quiet-spike drew at 3 % of the height, loud-beats as a block (column variation 0), and stereo as left-only on top. After: new `tests/unit/waveshape.test.mjs`, levels tests in `core.test.mjs` and `parts.test.mjs`, the waveform section in `prefs.test.mjs` (`npm run test:unit`: 165 pass). New e2e topic `tests/e2e/17-waveform.cjs`, which measures the drawn canvases column by column on three new fixtures (`quiet-spike.wav`, `loud-beats.wav`, `stereo-left.wav`, made by `make-fixtures.sh`), plus the shapes, saving, the kept view and the minimap. `13-settings.cjs` and `11-parallel.cjs` were updated. `npm run check`, and e2e topics 03, 06, 10, 11, 13 and 17 (122 pass). The full `npm test` was not run. Screenshots: `tests/output/waveform-*.png`.

## 2026-10-10: The view follows the cursor when stepping with the arrows

- **What:** when zoomed in, stepping with ← / → (or jumping to a mark with Shift+← / →) past the edge of the view now pages the view to the cursor, paused or playing. Stepping back off the left edge while paused puts the cursor at the right edge, so the next steps back stay in view.
- **Why:** the user reported that the view stayed put while the arrows moved the cursor out of it.
- **How:** the view was only paged from the transport's `position` event while playing. The `jump` listener (every seek) now also calls `waveform.follow(time, { backward: !transport.playing })` after `resumeFollow()`. `follow`'s new `backward` option scrolls so a cursor that left on the left is at the right edge; otherwise it pages to the left edge as before. While playing, the left edge is kept, since playback moves right.
- **Where:** `src/waveform.js` (`follow`), `src/app.js` (the `jump` listener).
- **Verified by:** `npm run check`. Not yet tried by hand in `npm start`.

## 2026-10-10: A downloaded video's chapters become regions

- **What:**
  - When a downloaded video has chapters from its uploader ("0:00 Intro, 1:23 Verse…"; common on full albums, lessons and live sets), the file opens with one **region** per chapter. Each is named after its chapter, and the colours alternate through the mark colours so neighbouring chapters are told apart.
  - The notice adds "Added 6 chapters as marks." The regions are part of what was opened, so they aren't an unsaved change; editing or deleting them is.
  - A checkbox in the download dialog, "Add the video's chapters as marks", turns it off. It is remembered as a new setting, Settings › Downloads (on by default).
- **Why:** the user asked to import the uploader's timestamps as regions.
- **How:**
  - The download's existing yt-dlp run also prints `before_dl:[tb-chapters] %(chapters)j`, so there's no extra request. For a video download it prints once per part, so the first is kept.
  - `parseChapters` reads it. `NA` (no chapters) or anything unreadable gives `[]`. Entries without finite times, with a negative start, or with an end not after the start are dropped. Empty titles become "Chapter n". There are at most 500, sorted by start.
  - The result reaches the page with the download's answer (`chapters`). `loadMedia(media, signal, { chapters })` adds them through the new `importChapters` after the file loads and before the session's saved state is taken.
  - The marks store clamps their times to the track and drops regions that are too short.
- **Where:**
  - `electron/downloader.js` (`parseChapters`, `fetchParts`, `download` now returns `{ file, chapters }`, `handleDownloads`).
  - `src/features/marks.js` (`importChapters`), `src/features/project/index.js` (`loadMedia`).
  - `src/features/download.js` (the checkbox, `downloadLink`), `src/prefs/sections/downloads.js` (`chapters`).
  - `index.html` (`#downloadChapters`), `src/ui/dom.js`, `style.css` (`.download-check`), `README.md`.
- **Verified by:**
  - `npm run check`.
  - `tests/unit/downloader.test.mjs` (`parseChapters`: the real shape, `NA` and garbage, bad entries, the cap).
  - `tests/e2e/09-downloads.cjs`: no chapters adds no marks; `/chapters` gives Intro, Verse and Outro at their times in 3 colours, with the notice and no •; a video's two parts give 3, not 6; unticked gives none and is remembered. The fake yt-dlp prints `[tb-chapters]` for `https://fake.test/chapters`, else `NA`.
  - `tests/unit/prefs.test.mjs` updated for the new default.
  - Full `npm test`: unit 146/146, e2e 306/306, smoke 20/20.
  - A live download with the real yt-dlp of a chaptered full album (its 5 tracks came back with the file). Not yet tried by hand in `npm start`.

## 2026-10-09: Search by keywords in the download dialog

- **What:** the download dialog ("Download or search", from YouTube… / From YouTube…) takes a link **or** words.
  - With words, the button reads **Search** and a site picker (YouTube, SoundCloud) appears. 8 results are listed, each with its picture, title, "channel · length · views", and an arrow that opens its page in the system browser. **Show more** adds the next 8.
  - Clicking a result closes the dialog and downloads it (Audio/Video as chosen), exactly like a pasted link.
  - The status line says "Searching YouTube…", shows the downloader's first-time setup progress, says "No results for “…” on YouTube.", or explains a failure. Changing site searches the same words there.
  - A new search, or closing the dialog, stops one still running.
  - The last site is remembered as a new setting, Settings › Downloads › "Search on".
- **Why:** the user asked for downloading by keywords, with a few results to choose from. They picked thumbnails, Show more, opening a result in the browser, and other sites to search.
- **How:**
  - **Searching:** yt-dlp's flat search (`ytsearchN:` / `scsearchN:`, `--flat-playlist --dump-json --playlist-items a:b`): one JSON line per result, without opening each video, about 2 s a page against the real sites. Page 2 asks for 16 items and keeps 9–16. The words go through `cleanQuery` (one line, no control characters, at most 200 characters) and come after `--`, so they can never be read as an option.
  - **Results:** `normalizeResult` keeps a result only if its link is https on the source's hosts. For SoundCloud that is `webpage_url`, since its `url` is the API. It picks the smallest picture at least 160 px wide, else the widest; a YouTube result without one gets `i.ytimg.com/vi/<id>/mqdefault.jpg`.
  - **Pictures:** fetched in the main process with `net.fetch`, 4 at a time. Only https and jpeg/png/webp/gif up to 300 KB are accepted, within 10 s. Each is sent to the page as a `data:` URL (`download:thumbnail { searchId, index, src }`). The page's CSP is unchanged and the page still never touches the network. Pictures for a list no longer shown are ignored, and ones that arrive before their list are held until it's drawn.
  - **Opening in the browser:** `download:open-external` calls `shell.openExternal` only for an https link on a source's hosts (`isResultLink`).
  - **Downloader:** `run()`, the yt-dlp setup and the GitHub fetches now take their job explicitly, so a search has its own job and cancel and never touches a download's. Setup is shared through one in-flight promise.
  - **YouTube Music is not offered:** checked against the real site, its search results through yt-dlp have only a title (no artist, length or picture), so the rows can't be told apart. If yt-dlp starts returning more, adding it is one entry in `SEARCH_SOURCES`.
- **Where:**
  - New: `src/search/sources.js` (`SEARCH_SOURCES`, `PAGE_SIZE`, `cleanQuery`, `normalizeResult`, `isLinkOn`, `isResultLink`; a new lint layer above `prefs/`) and `src/features/search.js` (`searchFor`, `bindSearch`, `resetSearch`, `updateSearchMode`, `cancelSearch`).
  - `electron/downloader.js`: `search`, `cancelSearch`, `fetchThumbnail`, the `download:search` / `download:cancel-search` / `download:open-external` handlers, `sendThumbnails`; `run(job, …)`, `prepare(job, …)`.
  - `electron/preload.js` (`search`, `cancelSearch`, `onThumbnail`, `openExternal`), `electron/main.js` (`shell.openExternal`).
  - `src/features/download.js` (words search, a result downloads), `src/prefs/sections/downloads.js` (`searchSource`), `src/core/format.js` (`formatCount`), `src/ui/dom.js`.
  - `index.html` (the box is a text field with the site picker, `#searchStatus`, `#searchResults`, `#searchMore`, the `i-external` icon; the title "Download or search").
  - `style.css` (the dialog is 640 px wide and only the results scroll), `eslint.config.js`, `src/app.js` header, `README.md`.
- **Verified by:**
  - `npm run check`.
  - `tests/unit/search.test.mjs` (12): sources, `cleanQuery`, host checks, `normalizeResult` for YouTube and SoundCloud, and against the fake yt-dlp: pages 1 and 2 and their arguments, words that look like options, no results, a failure explained, cancel by a new search and by `cancelSearch`, and picture size, type and https limits.
  - `tests/e2e/09-downloads.cjs`: Search mode, 8 rows with titles, meta and data: pictures, Show more to 12, opening in the browser, switching to SoundCloud (remembered in prefs), no results, a failure, closing during a slow search, a link back to Download, and picking a result downloads and opens it. The harness has a stand-in `fetch` and browser; the fake yt-dlp learned `ytsearchN:` / `scsearchN:`.
  - `tests/unit/prefs.test.mjs` updated for the new default.
  - Full `npm test`: unit 142/142, e2e 298/298. Smoke: the same theme checks as before failed in some runs; that flakiness is already there on a clean checkout, see the previous entry.
  - A live search with the real yt-dlp (YouTube pages 1 and 2, SoundCloud, pictures fetched). Not yet tried by hand in `npm start`.

## 2026-10-09: Project files (.tbee): save a session and open it back

- **What:** **Save** (button in the top bar, Ctrl+S) writes a `.tbee` project with the marks (points and regions), speed, semitones, cents, volume, the EQ gains and on/off, the A–B loop (and whether it's on), the step size, the cursor position and start point, and the zoom and scroll. The first save (and Ctrl+Shift+S, Save As) asks whether to **link** to the song or video or put it **inside** the project, then shows the native Save dialog. A project opens like any file: Open… (which now accepts `.tbee`), Ctrl+O, or drag and drop. Everything comes back as saved. A linked file that moved is looked for relative to the project, then where it was; if both fail, the user is asked where it is (saving again remembers the new place). Unsaved changes show a • in the title and a dot on Save. Opening another file, downloading, or closing the window with unsaved changes asks Save / Don't save / Cancel. Moving the cursor or zooming doesn't count as an unsaved change.
- **Why:** the user asked to save and load everything about a session, with a file format that is modular and easy to extend.
- **How:**
  - **File:** a UTF-8 JSON header `{ format: "transcribee-project", version: 1, savedWith, media, sections }`, optionally followed by one NUL byte and the media's raw bytes. A linked project is plain, readable JSON. JSON never contains a raw NUL, so the reader scans to the first one (capped at 16 MB) and never reads the media to get the header.
  - **Extension point:** `SECTIONS` (sections.js), one entry per part of the session, each with its own `version`, `capture()`, `restore(data, { duration })` and `dirties`. Restoring runs after the media has loaded, from the defaults a new file gets. Every value is clamped (`setSetting`, `parseMarks`, times clamped to the track). A section that fails, or was saved by a newer version, is skipped with a notice; unknown sections are ignored. The frame's `version` is refused if it's newer.
  - **Unsaved changes:** the sections with `dirties` are captured as JSON and compared with the last save, on the next animation frame after any input, click, pointer-up or key-up and after every marks change. A new section needs no event wiring.
  - **Media:** the page names its media only by the `transcribee-media://` URL the main process gave it. For a file the user opened, the preload finds its path from the `File` (`webUtils.getPathForFile`) and registers it. `media-files.js` can now serve a slice of a file, so media inside a project streams straight from the `.tbee` with the usual range requests. After saving with the media inside, the page's URL is pointed at the new file and offset (`update`), so a project saved over itself keeps playing. Media that is only inside a project can't be saved as a link: the dialog disables that choice and the main process refuses it.
  - **Writing:** to `<target>.<pid>-<time>.tmp`, then renamed over the target (retried briefly on Windows, where a file still being read can't be replaced), so a crash never leaves half a file.
  - **Closing:** `guardClose` keeps each page's unsaved state (sent with `project:dirty`). On close with unsaved changes it shows the native box. Save sends `project:save-then-close` to the page, which saves and then asks to close.
  - **Keys:** `Shortcut` gains `ctrl` (Ctrl or Cmd; these also work in text fields) and `anytime` (allowed before a track is loaded). The legend shows "Ctrl+" and a new "File" group.
- **Where:** new `src/project/format.js` (pure, a new lint layer next to `marks/`), `src/features/project/index.js` (save, open, sessions, unsaved changes, the Save dialog), `src/features/project/sections.js`, and `electron/project-files.js` (`createProjectFiles`, `handleProjects`, `guardClose`, `readHeader`, `mediaCandidates`). Changed: `electron/media-files.js` (slices, `lookup`, `update`, `sliceSize`), `electron/main.js` (native dialogs, wiring), `electron/preload.js` (`transcribee.project`), `src/features/open-file.js` (`openFile` moved to features/project; `bindFileInput` and `bindFileDrop` take the opener), `src/features/download.js` (asks first; `loadMedia`), `src/features/marks.js` (`resetMarks(duration, saved)`), `src/features/loop.js` (`getLoopRegion`), `src/features/playback.js` (`getStartPoint`), `src/ui/controls.js` (`setStepSize`), `src/waveform.js` (`getView` and `setView`, in seconds in view and the start time, so a view means the same in any window size), `src/ui/shortcuts.js`, `src/ui/dom.js`, `src/app.js` (File shortcuts, header docs), `index.html` (Save button, `i-save` icon, `#saveDialog`), `style.css`, `eslint.config.js`, `README.md`.
- **Verified by:** `npm run check`; `tests/unit/project.test.mjs` (the format's round trip and refusals; saving linked and with the media inside; serving and range requests from the slice; saving over itself; finding moved media; asking for missing media); new e2e topic `tests/e2e/16-projects.cjs` (23 checks: a full session saved linked and with the media inside and reopened identically, including the exact zoom and scroll; Ctrl+S in place; •; Cancel and Don't save; moved and missing media; the legend), with stand-in dialogs in `tests/e2e/harness.cjs`. Full `npm test`: unit 130/130, e2e all pass (01-static-ui updated for the new "File" group). Smoke: the theme checks ("saved theme applied on the next start" / "theme.json … imported") fail about half the time, and do the same on a clean checkout of HEAD, so this is existing flakiness and not from this change. Not yet tried by hand in `npm start`.

## 2026-10-09: Hide the marks sidebar

- **What:** a sidebar button in the top bar (left of ?) hides the marks sidebar, and the timeline, minimap and transport take its width. Pressing it again brings the sidebar back. The choice is remembered on this computer.
- **Why:** the user asked to bring back a way to put the marks away, with a visible button. The old drawer (narrow windows only, removed in "Layout tweaks") isn't restored; this works at any width.
- **How:** `showSidebar()` sets `#sidebar`'s `hidden`, a `sidebar-hidden` class on `#workspace` (one grid column instead of two), and the button's `aria-pressed` and title. The waveform re-fits through its existing ResizeObserver. The choice is in `localStorage` (`transcribee.sidebarHidden`), read and written inside try/catch; without storage the sidebar shows.
- **Where:** `index.html` (`#sidebarToggle`, `id="workspace"`), `src/features/layout.js` (`bindSidebarToggle`, `showSidebar`), `src/ui/dom.js`, `style.css` (`.workspace.sidebar-hidden`).
- **Verified by:** `npm run check` (no tests run, at the user's request).

## 2026-10-09: The sound dock's groups line up

- **What:** the titles of the dock's groups (Speed, Pitch, Volume, EQ) sit on one line, and each group's first row of controls starts at the same height below it.
- **Why:** the user saw "Pitch" sitting lower than the others and asked for the dock's widgets to line up.
- **How:** each `.dock-group` was centred vertically on its own content (`justify-content: center`), so shorter groups started lower. Now they start at the top, and `.dock-head` has a fixed `height: 26px` (was `min-height: 24px`, which Pitch's 26 px reset button stretched). In Speed, the slider aligns with the presets' first row (`align-items: flex-start`, plus a 4 px nudge) rather than the middle of both rows.
- **Where:** `style.css` (`.dock-group`, `.dock-head`, `.speed-controls`).
- **Verified by:** `npm run check` (no tests run, at the user's request).

## 2026-10-09: The timeline flush with its border, with small corners

- **What:** the ruler, the marks lane and the waveform reach the timeline card's border with no gap, and the card's corners are small (4 px instead of 12 px), so little at their edges hides behind them.
- **Why:** a first try padded the card by 6 px (with the ruler's top corners rounded). The user found it didn't help much and asked for no visible gap between the border and the waveform, so the padding was removed.
- **How:** `.timeline` has `border-radius: 4px`, overriding the cards' `--radius`. It still clips its contents (`overflow: hidden`).
- **Where:** `style.css` (`.timeline`).
- **Verified by:** `npm run check` (no tests run, at the user's request).

## 2026-10-09: The minimap fits its card

- **What:** the minimap's waveform and its view box now fit inside the minimap's card, with 4 px of padding, in normal and short windows. Before, their bottom was cut off.
- **Why:** the user saw that the waveform and the view box on the minimap didn't fit.
- **How:** the minimap was drawn at a fixed 46 px, but the stage's grid row gives its card 44 px (34 px in short windows), border included, and the card hides overflow. Now the card has padding (`--minimap-pad`), the plugin's `[part~="minimap"]` element (in the light DOM) is `height: 100%`, and the minimap is drawn at `height: "auto"`, which WaveSurfer reads from that element and re-reads on resize. The marks' layer (`.minimap-marks`) is inset by the same padding, so it lines up with the drawing.
- **Where:** `style.css` (`.waveform-minimap`, `.minimap-marks`), `src/waveform.js` (`minimapOptions`).
- **Verified by:** `npm test` (261 e2e pass), and the `timeline-zoomed.png` screenshot.

## 2026-10-09: Files open zoomed in on their start; more zoom

- **What:** a newly opened file shows its first 15 seconds on the waveform (the whole track if it is shorter), scrolled to the start, instead of the whole track. The wheel can now zoom in to 48× fit-to-width (was 32×).
- **Why:** the user asked for the waveform to start zoomed in at the beginning, and for a little more zoom.
- **How:** `load()` sets `zoomLevel` to the waveform's width / `initialViewSeconds` px per second, clamped between fit-to-width and the maximum zoom (null, i.e. fit, if that isn't more than fit), then scrolls to 0 and clears `followPaused`. The peaks' density (`peaksPerSecondFor`) follows `maxZoomMultiplier`, so the deeper zoom stays sharp up to `maxPeaksPerSecond`.
- **Where:** `src/config.js` (`CONFIG.waveform.maxZoomMultiplier`, new `initialViewSeconds`), `src/waveform.js` (`load`).
- **Verified by:** `npm test` (261 e2e pass). The harness's `openFile` now records the view a file opens with (`h.opened.view`) and then zooms all the way out, since the topics assume the whole track in view. **`06-zoom.cjs`:** a file opens with 15 s in view at its start; max zoom is 48× fit. **`02-welcome.cjs`:** the dropped 20 s file is drawn at 20/15 of the container's width (was: at full width).

## 2026-10-09: A visible view box on the minimap

- **What:** the box on the minimap that shows which part of the song is in view now has a clear frame (2 px, in the text colour) and a light fill, on every theme.
- **Why:** the user could barely see it. It was the accent at 12% opacity, drawn over the minimap's played part, which is also accent-coloured.
- **How:** `--minimap-overlay` is now the text colour at 16% (the plugin sets it inline as the box's fill), and a new `--minimap-overlay-edge` (text colour at 85%) frames it. The text colour contrasts with the background on every theme, so this works without per-theme values. The overlay element (`[part~="minimap-overlay"]`) is in the light DOM, so plain CSS can style it.
  It is also raised to `z-index: 6 !important` (over the plugin's inline 2): the minimap's waveform layers (z-index 2, cursor 5) were covering it.
- **Where:** `style.css` (`:root` colours; the rule after `.waveform-minimap:active`).
- **Verified by:** `npm run check`.

## 2026-10-09: Green Play, red Stop

- **What:** the round Play button is green (dark icon) and the Stop button's icon is red, on every colour theme.
- **Why:** the user asked for Play and Stop to be green and red regardless of theme.
- **How:** fixed colours (not theme variables, so no palette can override them): `button.play-button` gets a `#2fbf71` fill (hover `#45d486`), outweighing `button.primary`'s accent; `.transport-buttons #stop` gets `#e5484d` (hover `#ff6369`), outweighing `.transport-buttons .icon-button`.
- **Where:** `style.css` (section 5, next to `button.play-button`).
- **Verified by:** `npm run check`.

## 2026-10-09: Keys never focus or ring buttons

- **What:** a button, slider, chip or menu item clicked with the mouse gives its focus back at once. So later keys (Space, the arrows, any shortcut) go to the shortcuts and never draw a focus ring on what was clicked. When a dialog or menu (Settings, the shortcuts, From YouTube, the theme menu, the EQ bands) closes, focus isn't left on the button that opened it. Text fields keep their focus, and so do controls inside an open dialog or menu. **Keyboard navigation is unchanged:** after a Tab, focus is left alone until the next mouse press, so Tab, Enter and Esc still bring you back to the button. The welcome screen's Open button is still focused on purpose, so Enter opens a file.
- **Why:** the user found buttons and sections lighting up after key presses confusing. Chromium shows `:focus-visible` on the focused element as soon as a key is pressed, so a clicked Play button got a ring when Space was pressed.
- **How:**
  - **`src/ui/focus.js` (new):** `bindFocus()`, called from `app.js`, works like this:
    - on `pointerup`, and on every dialog's `close` and every popover's closing `toggle`, it blurs the focused element after a `setTimeout`, unless that element is a text field (`isTextField`), sits inside an open dialog or popover, or the user is navigating with Tab;
    - a Tab key sets the "navigating with Tab" state, and a pointer press clears it.
  - The theme menu's and Settings' own "focus back to the opener" stays for keyboard use, and runs first.
- **Where:** `src/ui/focus.js`, `src/app.js`.
- **Verified by:**
  - **`14-marks.cjs`:** after a real mouse click on Play and then Space, nothing is focused and nothing matches `:focus-visible`. After clicking ? and then Esc, the same holds.
  - **`05-stepping.cjs`:** a clicked slider gives its focus back (was: it kept it).
  - **`10-themes.cjs`:**
    - the menu opened by mouse and closed with Esc leaves nothing focused;
    - new: Tab to the palette button, Enter (sent with its `char` event, which activates buttons), then Esc puts focus back on the button.
  - **`13-settings.cjs`:** Esc leaves no focus on the gear when Settings was opened by a click.
  - **Runs:** the full `npm test` gave unit 120 and e2e 260, all passing.
  - **Smoke:** a theme-at-startup check failed once in ten runs (`saved theme applied on the next start`, once also `theme.json … is imported`); the other nine passed. It concerns the main process saving and applying the theme, which this change doesn't touch, so it looks like an existing timing flake to look into.

## 2026-10-09: No text highlighting anywhere in the app

- **What:** text can't be selected anywhere: labels, times, buttons, dialogs, the marks list, and the welcome and loading screens. Dragging on the page no longer highlights it in blue. Text fields (mark names, the YouTube link) still select normally, since editing needs that. Images (the bee) can't be dragged out either.
- **Why:** the user found highlighting confusing. It showed up while dragging around the player.
- **How:**
  - `body { user-select: none }`, with `input, textarea { user-select: text }` back on;
  - `img { -webkit-user-drag: none }`;
  - the rules are in `style.css`, section 2 (Base).
- **Where:** `style.css`.
- **Verified by:**
  - `tests/e2e/01-static-ui.cjs`: the body, the welcome title and the track time have `user-select: none`, and the link field has `text`;
  - topic 14's renaming checks still select a mark's name in its field;
  - `TB_TOPICS=01,02,03,04,14` passes 122/122.

## 2026-10-09: Layout tweaks: no mark lines, a stop-point readout, icon-only Play, sidebar always in view

- **What** (six small changes the user asked for):
  1. **Marks no longer draw lines over the waveform.** They stay in their lane and on the minimap. The start and stop points keep their faint guide lines.
  2. **A red `■ 0:20.784` readout** for where playback last stopped sits beside the green start point's in the transport. A click goes there.
  3. **The Play button shows only its icon:** a 40 px round button. "Play"/"Pause" stays as a visually hidden label for screen readers, and the e2e `playing()` helper still reads it.
  4. **The step size sits between the step arrows** (`← Step 1 s →`, one rounded control), after Play and Stop.
  5. **The marks sidebar stays in view at half a screen.** The drawer for narrow windows is gone. Under 1100 px the sidebar is 240 px wide (from 300) and its Point/Region buttons show only their icons (with `aria-label`s). The transport wraps its chips to a second row when they don't fit.
  6. **The dock has more bottom padding:** 18 px, from 10 (12 px in short windows).
- **Why:** the user's requests. They want to put the app on one half of the screen and still see the marks.
- **How:**
  - **Mark lines:** `timeline.js` no longer creates `.guide-mark` elements, and the CSS for them is gone.
  - **The stop readout:** `features/playback.js` keeps `stopPoint` and renders `#stopPoint` in `setStopPoint`.
  - **The transport:** `index.html` rearranges it into Play and Stop, then `.step-group`, then the time and the chips.
  - **The Play button:** `button.play-button` (it needs the element selector to outweigh `button.primary`'s minimum width) and a `.visually-hidden` utility.
  - **The drawer:** its toggle, badge, CSS and `layout.js` code are removed. `layout.js` now only handles the shortcuts dialog.
- **Where:** `src/timeline.js`, `src/features/playback.js`, `src/features/layout.js`, `src/features/marks.js`, `src/ui/dom.js`, `index.html`, `style.css`, `src/app.js` (header), `README.md`.
- **Verified by:**
  - **E2E, `04-space-replay.cjs`:** the ■ readout shows the stop point, and a click on it goes there.
  - **E2E, `14-marks.cjs`:**
    - a mark draws no line over the waveform;
    - Play is 40 px with a 1 px hidden label, and the step size lies between the arrows. This check caught `button.primary` keeping Play 112 px wide;
    - at 960 px wide the sidebar is visible beside the timeline, inside the window, with nothing spilling sideways. This replaces the drawer check.
  - **Runs:** `TB_TOPICS=01,02,03,04,14` passes 121/121, the full e2e run passed with one failure (the Play-width check above), which is now fixed, and `npm run check` is clean.
  - **Screenshots:** 1200×800 and 960×1000, looked at.

## 2026-10-09: A new look and layout: marks sidebar, sound dock, no page scrolling

- **What:**
  - **Layout:**
    - **The page never scrolls.** It's the top bar, then the workspace, then the dock.
    - **The workspace** has the stage (video, timeline, minimap) and the transport on the left, and the **marks sidebar** on the right.
    - **The sound dock** along the bottom holds speed, pitch, volume and EQ in one row. The EQ's on/off switch is in the dock, and its bands open in a popover from **Bands**.
    - **The waveform takes all the spare height:** about 450 px at 1200×800, where it was about 115.
  - **Marks sidebar:**
    - the list scrolls inside it, so marks no longer push the page down;
    - each row shows the colour and the name on one line and the time under it, with × on hover or selection;
    - **Point** and **Region** buttons do what M and R do;
    - an empty state explains how to start.
  - **Look ("refined and calm"):**
    - the cards (timeline, transport, sidebar, dock) are set apart by surface and a soft shadow, with a hairline instead of strong borders;
    - one radius and spacing scale throughout;
    - soft buttons with the accent kept for the primary actions (Play, Open, Download);
    - the waveform is drawn as rounded bars with gaps (`barWidth 2, barGap 1, barRadius 2`) instead of a solid slab;
    - guide lines are fainter (38 %).
  - **One icon set:** an SVG sprite in `index.html` (`<symbol id="i-…">`) with play, pause, stop, step, gear, palette, help, sidebar, reset, open, download, point, region, sliders, note and film. The Play button swaps play and pause icons, and tooltips name each button's key.
  - **Top bar:** Open… and YouTube… with icons; the open file shown with an audio or video icon, its name, and its length and kind (`1:30 · M4A`); then the tools (?, Settings, theme).
  - **Transport:** the position is large and the duration small (`0:15.003 / 1:30.023`), and the start point, loop and step size are rounded chips on the right.
  - **The shortcut legend became a "?" dialog,** grouped by Playback, Moving around, A–B loop, Marks and Help, in two columns. It opens from the ? button or the `?` key.
  - **Small windows:**
    - under 1280 px wide, the speed presets take two rows;
    - under 1100 px wide, the sidebar becomes a drawer over the timeline, opened from a top-bar button that shows the marks count. Esc or a click outside closes it;
    - under 720 px tall, the dock and minimap get more compact;
    - at the 900×640 minimum, the waveform still gets about 300 px.
- **Why:** the user asked for a modern, inviting, clear look, and for the space problems to be fixed: the marks section grew with every mark and pushed the page into scrolling. An audit with screenshots at 1000×700, 1200×800, 1440×900 and 1920×1080, with 13 marks and with a video, also found:
  - the waveform squeezed to about 115 px;
  - mostly empty control panels;
  - very long sparse rows on wide screens;
  - borders around everything;
  - a dominant solid amber waveform;
  - scattered readouts, and mixed text symbols and icons.

  The user chose the layout (sidebar plus dock), the style, all four extras (bars, icons, the ? overlay, the top bar and readouts) and adaptive small windows.

- **How:**
  - **Markup:** `index.html` is restructured. Every element id the code and tests use is kept: `#speed`, `#speedChips`, `#eqFaders`, `#marksList`, `#trackTime` and the rest.
  - **Styles:** `style.css` gains tokens (`--radius`, `--radius-sm`, `--hairline`, `--shadow`, `--shadow-lifted`, `--sidebar-width`) and a rewritten section 5 (layout, cards, top bar, transport, sidebar, dock, EQ popover, shortcuts dialog, media queries). The EQ popover is placed with CSS anchor positioning (`anchor-name` and `position-area`), with no script.
  - **Behaviour:**
    - `src/features/layout.js` (new) handles the shortcuts dialog and the sidebar drawer;
    - each `SHORTCUTS` entry (`app.js`) has a `group`, and `renderShortcutLegend` (`ui/shortcuts.js`) renders sections;
    - `ui/dom.js` renders the play label and icon state (`.playing`) and the time as two spans. Its text is unchanged, so `textContent` still reads `pos / dur`;
    - `features/open-file.js` fills `#fileMeta` with `formatDuration` (new in `core/format.js`) and the extension;
    - `features/marks.js` wires the Point and Region buttons and the drawer button's count.
  - **The ▶ now sits above the ■ on the ruler.** With the narrower waveform, a start and stop point a few pixels apart overlapped, and the ■ took the press meant for dragging the ▶. The e2e test caught it.
- **Where:**
  - `index.html`, `style.css`;
  - `src/features/layout.js` (new), `src/app.js`, `src/ui/dom.js`, `src/ui/shortcuts.js`;
  - `src/features/marks.js`, `src/features/open-file.js`, `src/core/format.js`, `src/waveform.js`;
  - `README.md`.
- **Verified by:**
  - **Unit:** `formatDuration` in `tests/unit/core.test.mjs`.
  - **E2E, topic 01:** the shortcuts are grouped, and the dialog starts closed.
  - **E2E, topic 14:**
    - ? (button and key) opens the shortcuts and Esc closes them;
    - with 25 marks the list scrolls inside the sidebar and the page height stays the window's;
    - the Point button adds a mark;
    - in a 1000 px window the sidebar is hidden, opens as a fixed drawer from the top bar, closes on Esc, and the button shows the count.
  - **E2E, topic 04:** the click tolerance is now 0.03 s, since a pixel is 0.023 s on the narrower waveform.
  - **Runs:** the full `npm test` passes: unit 120, e2e 256, smoke 20. `npm run check` is clean.
  - **Screenshots,** looked at:
    - 1000×700, 1200×800, 1920×1080 and 900×640 (with the drawer open);
    - a video;
    - TranscriBee Light;
    - the EQ popover, the shortcuts dialog, the theme menu and Settings.

## 2026-10-09: Markers on their own lanes above the waveform (the timeline)

- **What:**
  - **The markers moved off the waveform.** They now sit on lanes above it, in one column with it:
    - **a new time ruler,** whose ticks and labels adapt to the zoom (`0:05`, `0:05.5`, `0:05.25`). A click or drag on it seeks. It carries the green start point's ▶ (drag to move, click to go there) and the red stop point's ■ (click to go there);
    - **a marks lane:**
      - a point is a line with a flag holding its name, and a region is a coloured bar with its name;
      - dragging moves a mark, and dragging a region's end resizes it;
      - a click selects it and goes there, and a double-click renames it;
      - an empty spot seeks.
  - **Guide lines:** each marker continues as a faint line over the waveform: marks in their colour (stronger when selected, dashed while a region is being marked), start in green, stop in red.
  - **What the waveform keeps:** the sound, the playback cursor, the hover line and the A–B loop.
  - **The wheel over the lanes** zooms and scrolls as it does over the waveform.
- **Why:**
  - **For the user:** the user wanted markers on a separate substrate, not painted on the waveform, but always in sync with it. Flags covered the top of the sound, handles its bottom, and region tints coloured it.
  - **In the code:** waveform.js mixed drawing the sound with drawing and dragging every kind of marker. Its pointer code had five priorities, styling went through `::part()`, and tests reached into WaveSurfer's shadow DOM.
- **How:**
  - **The view:** `waveform.js` publishes its view with `onView(fn)`: `{ duration, width, offset }`, the whole zoomed waveform's width and its left edge, which is the scroll.
    - It's sent on WaveSurfer's `scroll`, `zoom`, `redraw` and `resize` events, from a `ResizeObserver`, on `load()`, and **synchronously by every scroll the waveform makes** (`setScroll` / `scrollTo`).
    - That last part matters. Following playback scrolls from inside an animation frame, after that frame's scroll events, so WaveSurfer's event arrives a frame late. For that one painted frame, the waveform had paged and the lanes hadn't. The new every-frame check caught it, at up to 1167 px.
  - **`src/timeline.js` (new, at the waveform's layer):**
    - Each lane, and the guides layer, holds one `.timeline-track` as wide as the zoomed waveform and moved by `translateX(offset)`. Markers are placed in percent of it, so a zoom changes only the track widths and a scroll only their transforms, whatever the number of marks.
    - The ruler's ticks (`rulerTicks` and `formatRulerTime` in the new `src/core/ruler.js`, pure) are rendered for the visible range plus one screen either side, and redrawn only when the view leaves that range or the zoom changes.
    - The marks' drag logic (`draftAt`, the minimum region length, `markEdgeAt`), the start point's drag and the minimap ticks moved here from `waveform.js`.
  - **Alignment:** `index.html` wraps `#waveform` in `.timeline` (ruler, marks lane, then `.timeline-wave` holding the waveform and the `#timelineGuides` layer). The column has the border and the children have no side borders, so x = 0 is the same pixel in all of them.
  - **`waveform.js` slimmed down:** it lost the marks, start/stop and minimap-tick drawing, the mark, flag and handle pointer modes, and four options. Its pointer code is back to seek, draw-loop and loop-edge. It gained `view`, `onView`, `timeAtClientX`, `clientXAt`, `wheel`, `scrollNearEdge` and `holdFollow`, for the lanes.
  - **Wiring:**
    - `player.timeline` (`context.js`, created in `app.js`) takes the mark and start-point callbacks;
    - `features/marks.js` and `features/playback.js` draw through it;
    - `eslint.config.js` puts `timeline.js` at the waveform's layer.
  - **Video layout:** with a video, the timeline row is now at least 160 px (from 110), so the waveform keeps about 110 px under the 48 px of lanes.
- **Where:**
  - `src/timeline.js` and `src/core/ruler.js` (new);
  - `src/waveform.js`, `src/app.js` (the wiring and header), `src/context.js`, `src/features/marks.js`, `src/features/playback.js`;
  - `index.html`, `style.css` (the "Timeline" section replaces the `::part(mark…)`, `::part(start-…)` and `::part(stop-…)` rules);
  - `eslint.config.js`, `README.md`.
- **Verified by:**
  - **Unit:** `tests/unit/core.test.mjs` has 4 new ruler tests: the step leaves room for labels at any zoom, ticks stay in range with labels on whole steps, minor ticks are at least 6 px apart, and labels are as precise as the step.
  - **E2E, `tests/e2e/06-zoom.cjs`:** 5 new sync checks. Every ruler tick, marker and guide line in view is within 1 px of where the waveform has its time, measured in the same frame:
    - at fit;
    - after a wheel zoom;
    - in the frame of a scroll;
    - in **every frame for 2.5 s while playing and following**;
    - after a window resize.

    All were 0.02 px or less.

  - **E2E, `14-marks.cjs` and `04-space-replay.cjs`:** these now use the lanes instead of the shadow DOM. Topic 14 also checks that the waveform's shadow DOM holds no markers, and that guide lines are drawn.
  - **Stale test fixed:** `05-stepping.cjs` still pressed R in a check from before marks ("R / C do nothing"), which left a half-marked region for later topics. It now presses only C.
  - **Runs:** the full `npm test` passes: unit 120, e2e 254, smoke 20. `npm run check` is clean.
  - **Screenshots:** `marks.png`, `timeline-zoomed.png`, the light themes and the video layout, looked at.

## 2026-10-09: The stop point: a red marker for where playback last stopped

- **What:**
  - **Where it shows:** where playback last stopped is now drawn in red. On the waveform it's a 2 px line with a ■ handle at its bottom; on the minimap it's a tick.
  - **What counts as stopping:** a pause (Space, comma, releasing Z), Stop, and reaching the end. For Stop it's where you stopped, not 0, where the cursor goes.
  - **Clicking the ■** goes there. It can't be dragged.
  - **When it moves:** it stays put while playing again until the next stop, and a new file clears it.
- **Why:** the user wanted to see where they last stopped, next to the green start point. It's the same kind of line, in red.
- **How:**
  - **Drawing:** in `src/waveform.js`, the start point's drawing became two shared helpers. `pointElements(kind, title)` makes `<div part="<kind>-point">` with `<span part="<kind>-handle" data-handle="<kind>">` and a `.minimap-<kind>` tick; `placePoint` positions them in percent. `setStopPoint(time)` draws the red one.
  - **Handles:** `handleOf(event)` (which was `onStartHandle`) returns `"start"`, `"stop"` or null. A press on the ■ is the drag mode `"stop"`, which seeks on release.
  - **Recording:** in `src/features/playback.js`, the `"paused"` and `"ended"` states set the stop point to the position, and `"ready"` (a new file) clears it. `stop(event)` records `transport.positionAt(event.timeStamp)` itself before the cursor goes back to 0.
  - **The handles don't overlap:** the ■ sits left of its line and the ▶ right of its own, so both show when the two points meet.
  - **The colour:** a new optional theme role, `stop` → `--stop`. By default it's the theme's error red. Nord's error red, a pale pink, was too close to its yellow loop, so Nord gets `#ff7b85`.
- **Where:**
  - `src/waveform.js`, `src/features/playback.js`;
  - `src/themes/index.js`, `src/themes/palettes/nord.js`;
  - `style.css` (`::part(stop-point)`, `::part(stop-handle)`, `.minimap-stop`, `--stop`);
  - `src/app.js` (COMMON CHANGES), `README.md`.
- **Verified by:**
  - **Unit,** `tests/unit/themes.test.mjs`, in every theme:
    - `--stop` has at least 3:1 contrast on `--surface`;
    - `--stop` is at least 70 from `--loop` and 60 from `--accent` (Gruvbox Light's accent is an orange-red);
    - `--start` is at least 70 from `--stop`;
    - 116 unit tests pass.
  - **E2E,** in `tests/e2e/04-space-replay.cjs`, 7 new checks:
    - a pause marks the spot, and it's on the minimap too;
    - it stays while playing again;
    - Stop marks where it was stopped, not 0;
    - clicking the ■ goes there;
    - reaching the end marks the end.
  - **Test fix:** two of the start-point checks were racy, because they read the first sample after Space, which can come before the key is handled. They now compare with the position before the key.
  - **Runs:** `TB_TOPICS=01,02,03,04` passed twice, `TB_TOPICS=01,02,03,04,05,06,10,13,14` passes 191/191, and `npm run check` is clean.
  - **Screenshot:** `tests/output/stop-point.png`.

## 2026-10-09: The start point: a green marker for where Space plays from

- **What:**
  - Space replays from where you last started listening. That spot (the **start point**) is now shown in green:
    - **on the waveform:** a 2 px line with a ▶ handle at its bottom;
    - **on the minimap:** a tick;
    - **in the transport bar:** a readout, `▶ 0:05.000`.
  - **Dragging the handle** moves the start point without moving the cursor; a click on the handle goes there.
  - **Clicking the readout** goes there.
  - **New key, S:** "Space plays from here next time". While playing it takes what is being heard, without stopping; while paused, the cursor.
- **Why:** after a pause the cursor stays where it paused, so where Space would go was invisible and had to be remembered. The user asked for a green indicator, plus dragging it, the minimap tick, the readout and the key.
- **How:**
  - **One rule:** `transport.playStartFor(from)` holds the rule `play()` uses: from the top after the end, the loop start outside an active loop. `play()` and the marker both use it, so the marker always shows where playback really starts. `setLoop` now emits a `"loop"` event, so the marker follows loop changes.
  - **The owner:** `returnPoint` stays in `features/playback.js`.
    - `startPoint()` is `playStartFor(returnPoint ?? position)`;
    - `showStartPoint()` redraws the three views on `state`, `jump` and `loop`;
    - `setStartPoint(time)` is called by the drag;
    - `startHere(event)` is S, and uses `transport.positionAt(event.timeStamp)`.
  - **The waveform:** `waveform.setStartPoint(time)` draws `<div part="start-point">` with `<span part="start-handle" data-start-handle>` inside WaveSurfer's wrapper, positioned in percent like the loop and marks, plus `.minimap-start`.
    - **Pointer priority:** the handle now comes first. A drag draws a draft, and its end calls the new option `onStartPointChange`; a click without moving seeks.
    - **Hovering:** over the handle the hover line hides, and the pointer is `grab`.
    - **The handle sits at the bottom**, because mark flags are at the top and Space often starts at a mark.
    - **The line has a faint `--surface` outline**, so it reads over the played waveform (green in Monokai).
  - **The colour:** a new optional theme role, `start` → `--start`. By default it's derived from the marks' green for the scheme. One Dark, whose loop is green, gets `#3ddc84`.
- **Where:**
  - `src/audio/transport.js`, `src/features/playback.js`, `src/waveform.js`;
  - `src/app.js` (the S shortcut, the option, COMMON CHANGES);
  - `src/themes/index.js`, `src/themes/palettes/one-dark.js`;
  - `src/ui/dom.js`, `index.html` (`#startPoint`), `style.css`, `README.md`.
- **Verified by:**
  - **Unit:**
    - `tests/unit/transport.test.mjs`: `playStartFor` and the `"loop"` event;
    - `tests/unit/themes.test.mjs`: `--start` has at least 3:1 contrast on `--surface` in every theme, and is at least 70 away from `--loop` and `--accent`;
    - 116 unit tests pass.
  - **E2E,** in `tests/e2e/04-space-replay.cjs`, 10 new checks:
    - a click puts the line, the tick and the readout there;
    - it stays after playing and pausing;
    - S takes what's heard without stopping, and Space plays from there;
    - dragging the handle moves it but not the cursor;
    - the readout seeks;
    - with a loop on, it shows the loop start, which is where Space starts;
    - Stop moves it to 0.
  - **Runs:** `TB_TOPICS=01,02,03,04,05,06,10,13,14` passes 185/185, and `npm run check` is clean.
  - **Screenshots:** `tests/output/start-point.png`, plus Monokai and GitHub Light, looked at.

## 2026-10-09: A 1 px playback cursor and a hover line, for precise placing

- **What:**
  - the playback cursor on the waveform is now 1 px wide instead of 2;
  - a faint 1 px line follows the mouse over the waveform, with the time at its bottom (for example "0:05.008"). It's exactly where a click would seek to;
  - the mouse pointer over the waveform is a crosshair (the resize and grab pointers over loop edges, mark edges and flags are unchanged).
- **Why:** the user wanted more precise placing. A 2 px cursor covers two pixels, and WaveSurfer shifts it left by `progress × cursorWidth` (`translateX` in its `renderProgress`), so it was off its time by up to 2 px. Before clicking, there was no sign of where a click would land.
- **How:**
  - `cursorWidth: 1` in `WaveSurfer.create` (the minimap already used 1);
  - `renderHoverLine(x)` in `src/waveform.js` draws a `<div part="hover-line">` with a `<span part="hover-time">` inside WaveSurfer's wrapper, positioned in percent like the loop and the marks. It's styled from `style.css` with `::part()`;
  - its time is `timeAtClientX(x)`, the same function a click uses, and the text is `formatTrackTime`;
  - it's updated on `pointermove` while nothing is pressed, and hidden during a drag (the cursor or draft shows the spot), on `pointerleave` and on `load()`;
  - near the right edge the time moves to the line's left (`hover-time-flip`), so it isn't cut off.
- **Where:** `src/waveform.js` (the option, `renderHoverLine` and the pointer handlers), `style.css` (`.waveform` crosshair, `::part(hover-line)`, `::part(hover-time)`, `::part(hover-time-flip)`), `README.md`.
- **Verified by:**
  - `tests/e2e/03-audio-and-loop.cjs`, four new checks:
    - the cursor is 1 px;
    - the hover line is within 1 px of the mouse and shows its time;
    - a click there seeks to that time (±0.01 s);
    - the line goes when the mouse leaves;
  - `TB_TOPICS=01,02,03,04,05,06,14` passes 132/132, and `npm run check` is clean;
  - the screenshot `tests/output/hover-line.png`.

## 2026-10-09: The shortcut legend is collapsible, closed by default

- **What:** the legend at the bottom of the player is now a "▸ Keyboard shortcuts" heading. Clicking it (or Enter on it when focused) opens the list of keys, and clicking again closes it. It starts closed on every launch.
- **Why:** the marks keys made the legend long, and the page scrolled at small window heights. Most of the time the keys don't need to be on screen.
- **How:**
  - a native `<details>`/`<summary>`, so no script is needed and keyboard and screen-reader support come with it;
  - the summary is styled like the panel headings, with a ▸ marker that turns when open (the browser's own marker is hidden);
  - `renderShortcutLegend` still fills `#shortcutList`, which stays in the DOM while closed;
  - Space on the focused summary stays the play shortcut and doesn't toggle it, because the shortcut handler already calls `preventDefault`.
- **Where:** `index.html` (the footer), `style.css` ("Shortcut legend"), `README.md`.
- **Verified by:**
  - `tests/e2e/01-static-ui.cjs`: starts closed, a click opens it, a second click closes it, and Space on the summary doesn't toggle it;
  - `14-marks.cjs`: the keys show only while it's open. This uses `checkVisibility()`, because Chromium keeps `offsetParent` set inside a closed `<details>`;
  - `TB_TOPICS=01,14` passes 38/38, and `npm run check` is clean;
  - the screenshot `tests/output/marks.png`: the player fits at 800 px again.

## 2026-10-09: Marks: points and regions on the waveform

- **What:**
  - **Making marks:** `M` marks a **point** where you hear it (tap along while it plays); `R` starts a **region** (drawn dashed, growing with the cursor) and `R` again ends it. Esc stops marking a region, or deselects.
  - **On the waveform:** a point is a line, a region a tinted band, each with a **flag** at the top showing its name; the minimap shows them as ticks and bands. Dragging a flag moves the whole mark; dragging a point or a region's edge moves just that; clicking a flag selects the mark and goes to it; double-clicking it edits its name. A plain click anywhere else (even inside a region) still seeks, and Shift+drag still draws the loop.
  - **Keys:** Shift+← / Shift+→ go to the previous / next mark (while playing, "previous" skips the mark just passed, so pressing it twice goes back two). Delete or Backspace deletes the selected mark. The legend lists them.
  - **The Marks list,** under the controls: each mark's colour (click for the next of six), its name (edit in place; Enter keeps it, Esc puts the old one back), its time (click to go there) and × to delete it. Empty, it says how to make marks.
  - Marks last until another file is opened.
- **Why:** the user wants to mark points and regions on the waveform. They chose labelled points and regions with colours, made with keys at the cursor, edited on the waveform and in a list; session-only for now, but **easy to connect to future TranscriBee files** that save them.
- **How:**
  - **`src/marks/`**, a new pure layer beside `prefs/` (it may use `core` and `themes`; added to the ESLint layer zones).
    - `format.js`: the `Mark` type `{ id, start, end, label, color }` (`end: null` for a point); `normalizeMark` (times clamped to the track, region ends ordered, a too-short region becomes a point, labels trimmed and capped at 200, unknown colours become the default); the versioned saved form, `serializeMarks` → `{ version: 1, marks }` and `parseMarks` (drops bad entries and duplicate ids, refuses newer versions with `MarksFormatError`).
    - `index.js`: `createMarks({ minSeconds })`, the store: `reset(duration, saved?)`, `list`, `get`, `addPoint`, `addRegion` (null if too short), `update` (null if it would make a region too short), `remove`, `previous(time, tolerance)`, `next(time)`, `toJSON`, and one `"change"` event per edit. Default labels count up ("Mark 3", "Region 2"). Marks are frozen objects.
    - **Where TranscriBee files plug in:** `marks.toJSON()` is what to save; `marks.reset(duration, saved)` brings marks back with their track (called from `resetMarks` in `features/marks.js`, which `loadMediaFile` calls); `marks.on("change")` says when to save. `src/marks` is pure, so the main process can `parseMarks` a file it reads.
  - **Colours:** `src/themes/mark-colors.js` (`MARK_COLORS`: rose, orange, green, blue, violet, grey, each with a dark and a light shade). `cssVariables()` sets them as `--mark-<id>` in the theme's scheme, so the preload and theme switching apply them with everything else; the `style.css` `:root` defaults have the dark shades. Flags show the name in `--text` on `--surface-2` with a coloured edge, so names stay readable on every theme.
  - **The store's home:** `marks` in `context.js`, next to `settings`.
  - **Heard position:** `transport.positionAt(eventTime)` exposes `positionHeardAt` (the resting position when paused); M, R and the jumps pass the key's `timeStamp`.
  - **Waveform (`waveform.js`):** `setMarks(list, { selected, pending })` and `renderMarks()`, drawing into a `part="marks"` layer in WaveSurfer's wrapper (z-index 4: above the loop, below the playback cursor) and a `.minimap-marks` layer in `#waveform-minimap` (ours, so replacing the minimap plugin for a theme keeps it). Each mark's elements are kept by id between renders. In `bindPointerSeek`, a press goes to (in order) a mark's flag (found with `composedPath()`; the shadow root is open), a loop edge, a mark's edge (`markEdgeAt`, within `CONFIG.loop.edgeGrabPx`), or seeks; the new drag mode `"mark"` draws a draft and reports `onMarkChange` at the end, `onMarkSelect` on press, `onMarkRename` on a double-click. **Gotcha:** while pressed, the pointer is captured by the container, so `dblclick` lands on the container, not the flag; the flag is remembered from the last press (`pressedFlag`).
  - **Feature (`features/marks.js`):** the selection, the region being marked, the actions (`markPoint`, `markRegion`, `previousMark`, `nextMark`, `deleteSelectedMark`, `cancelMarking`, `moveMark`, `renameMark`, `selectMark`, `resetMarks`) and the list (`renderList`, rows kept by id and only reordered when the order changes, so typing in a name isn't interrupted). It redraws on every store change, and the waveform on each position while a region is pending. Keys in `SHORTCUTS` (`app.js`). Name fields are text inputs, so shortcuts are off while typing (`isTextField`).
  - **Page:** a full-width "Marks" panel in `.panels` (`index.html`; `dom.marksList`, `marksEmpty`, `marksCount`); styles under "Marks list" and the `::part(mark…)` rules in `style.css`.
  - **`CONFIG.marks`:** `minSeconds` (shortest region) and `jumpBackSeconds` (0.5 s).
- **Where:** `src/marks/format.js`, `src/marks/index.js`, `src/themes/mark-colors.js`, `src/themes/index.js` (`cssVariables`), `src/config.js`, `src/context.js`, `src/audio/transport.js` (`positionAt`), `src/waveform.js`, `src/features/marks.js`, `src/features/open-file.js` (`loadMediaFile`), `src/app.js`, `src/ui/dom.js`, `index.html`, `style.css`, `eslint.config.js`; docs in `src/app.js` (header) and `README.md`.
- **Verified by:**
  - `tests/unit/marks.test.mjs` (12 tests: the store, ordering, clamping, labels, updates, events, previous/next, the saved form round trip, bad and newer data); `tests/unit/themes.test.mjs` checks every mark colour at 3:1 against every theme's background and surface, and that the shade follows the scheme.
  - New e2e topic `tests/e2e/14-marks.cjs` (28 checks): M at the cursor and while playing; R…R with the pending region; Esc; too short; dragging a flag, an edge and a whole region; a click inside a region still seeks; clicking and double-clicking a flag; Shift+← / →; renaming (and keys typed there aren't shortcuts), colour and time in the list; Delete and ×; marks follow the zoom; a new file clears them. Screenshot `tests/output/marks.png` checked by eye. `14-security` became `15-security` (it must stay last).
  - `npm run check` clean; full `npm test`: unit 115, e2e 223, smoke 20, all passing.

## 2026-10-09: Settings: a modular preferences system, with a Settings dialog

- **What:**
  - **A gear button** next to the palette (in the top bar and on the welcome screen) opens **Settings**: a dialog with one tab per section. Changes apply at once and are saved; each setting has a **Reset** that shows when it isn't at its default. Esc, Close or a click outside closes it.
  - **Theme:** the colour theme (the palette menu stays as a shortcut to it; the two always agree), and for Automatic which theme dark and light mode use (shown only when Automatic is chosen).
  - **Downloads:**
    - **Save downloads in:** a folder, chosen with the system's folder picker (by default `~/Downloads/TranscriBee`);
    - **Download:** whether From YouTube starts on audio or video. Before, the dialog remembered its last choice for the session; now it starts on this setting.
    - **Best video quality:** 480p to 2160p (default 1080p).
      The From YouTube dialog shows the folder and the quality it will use.
- **Why:** the user asked for a basic, extendable and modular settings system. They chose a preferences screen (the player's controls still reset each run), a modal dialog, changes that apply instantly, and Theme and Downloads as the first sections.
- **How:**
  - **Declared, not hand-built.**
    - **Sections:** each section is one file in `src/prefs/sections/`, declared with `defineSection({ id, title, fields, onSet? })`, and listed in `SECTIONS` (`src/prefs/index.js`).
    - **Fields:** a field has a `type` (`choice`, `boolean`, `number`, `folder`), a label, help, a default and optional `visibleWhen`.
    - **What's generated from them:** the dialog's tabs and controls, the checks and the defaults. Nothing about a particular setting is written anywhere else.
    - **New field types:** one entry in `TYPES` (`src/prefs/fields.js`) and a renderer in `ui/pref-fields.js`.
    - **Shared:** `src/prefs/` is pure, with no DOM, so the main process uses the same declarations. It's a new layer in the ESLint layering, between `themes` and `config`.
  - **The main process keeps the copy that counts** (`electron/prefs-store.js`):
    - **The file:** `prefs.json` in the user-data folder, `{ version: 1, theme, downloads }`, checked on load and on every change, and written atomically (a temporary file, then a rename).
    - **Unreadable files:** an unreadable file gives the defaults.
    - **The old theme file:** on the first run, the old `theme.json` is imported, and left in place.
    - **IPC:** `prefs:initial` (synchronous, for the preload, which still applies the theme before the first paint), `prefs:set`, `prefs:reset` and `prefs:choose-folder`; every change is broadcast as `prefs:changed`.
    - **Reading per download:** `downloader.js` reads the folder and the quality at the start of each download (`videoFormat(maxHeight)`). A folder it can't create gives a message that says so and points to Settings.
  - **Security:**
    - **Checks:** the main process checks every value the page sends against the declarations: unknown sections and keys and invalid values are refused.
    - **Folders:** a folder can't be sent by the page at all (`fromPage: false`), only reset; it's set only through the native folder picker. So the page can't point downloads at an arbitrary path.
  - **The page side** (`src/ui/prefs.js`):
    - **The API:** `getPrefs`, `onPrefsChange`, `setPref`, `resetPref` and `chooseFolder`.
    - **Updates:** a change shows at once and is put back if the main process refuses it.
    - **Who listens:** `ui/theme.js` applies the theme from it, the palette menu sets it, and the dialog listens, so a change from anywhere (including another window) shows everywhere.
    - **Outside Electron:** the values go to localStorage, and the Downloads section is hidden.
  - **Naming:** in the code these are "prefs", so they aren't confused with `settings` in `context.js`, the player's controls.
  - **Removed:**
    - `theme:initial` and `theme:save`; `transcribee.theme` in the preload is now `transcribee.prefs`.
    - `normalizePrefs` in `src/themes/index.js`: the theme section does that job now.
    - The download dialog's session memory (`downloadKind`).
- **Where:**
  - **New:** `src/prefs/` (`fields.js`, `index.js`, `sections/theme.js`, `sections/downloads.js`); `electron/prefs-store.js`; `src/ui/prefs.js`; `src/ui/pref-fields.js`; `src/features/settings.js`.
  - **Changed:**
    - the main process: `electron/theme-store.js` (now `createThemeView`, a view on the store), `electron/main.js`, `electron/preload.js`, `electron/downloader.js`;
    - the page: `src/ui/theme.js` (`followThemePrefs`), `src/features/theme-picker.js`, `src/features/download.js`, `src/ui/dom.js`, `src/app.js`, `index.html` (the gear buttons, `#settingsDialog`, the download dialog's folder and quality), `style.css` (`.settings-*`, `.pref-*`, `.welcome-corner`);
    - the tooling: `eslint.config.js`.
  - **Tests:**
    - `tests/e2e/13-settings.cjs` (new);
    - `13-security` renamed `14-security`, so it stays last;
    - `tests/e2e/harness.cjs` (the prefs store, a stand-in folder picker: `folderChoice`);
    - `tests/fake-yt-dlp.cjs` (records its arguments);
    - `09-downloads.cjs` and `10-themes.cjs`;
    - `tests/smoke.cjs` (the `theme.json` import);
    - `tests/diagnostics/profile-load.cjs`;
    - `tests/unit/prefs.test.mjs` and `prefs-store.test.mjs` (new), and `themes.test.mjs`.
  - **Docs:** README ("Adding a setting", the file map), the `src/app.js` header (prefs, COMMON CHANGES: new setting, section or kind of setting) and the `electron/main.js` header.
- **Verified by:**
  - `npm run check`; the full `npm test` (unit 102, e2e 195, smoke 20); the same on the packaged build (`npm run build:dir`, `TB_APP_PATH`/`TB_APP_BINARY`).
  - **The new e2e topic** checks:
    - the gear and the tabs, with shortcuts held off while the dialog is open;
    - choosing, saving and Reset; the Automatic pairings showing and hiding;
    - the palette menu and the dialog agreeing both ways, and a change made in the main process showing in the open dialog;
    - Escape returning focus to the gear;
    - the folder picker, both canceled and chosen;
    - the From YouTube dialog starting on the kind, quality and folder from Settings, yt-dlp being asked for `height<=720`, and the file landing in the chosen folder;
    - the main process refusing a folder path, an invalid value, an unknown key or section, and a folder picker for a non-folder setting, with `prefs.json` unchanged;
    - the values being kept over a reload.
  - **Screenshots:** `tests/output/settings-theme.png` and `settings-downloads.png`.

## 2026-10-09: TranscriBee Light theme

- **What:** a new light theme, **TranscriBee Light**: the app's own amber on warm honey paper, with the cyan loop of the dark theme in a darker shade. It's listed first among the light themes, and it's now what **Automatic** uses in light mode, unless a light theme was picked before. That makes Automatic TranscriBee in dark mode and TranscriBee Light in light mode out of the box; before, it used Solarized Light.
- **Why:** the user asked for a TranscriBee light theme.
- **How:**
  - **The accent:** the dark theme's amber (`#f5b301`) is too pale on light panels, so the accent is a darker amber (`#b97e00`, 3.4:1 on the panels).
  - **The hover:** it goes lighter (`#cf9000`) rather than darker, as other light themes do, so the dark text on the accent stays readable (6.7:1).
  - **Every pair** meets the contrast the unit tests require.
  - **Saved choices are kept.** A saved Automatic pairing keeps its light theme; only new users and stored prefs without one get the new default.
- **Where:** `src/themes/palettes/transcribee-light.js` (new); `src/themes/index.js` (`THEMES`, `DEFAULT_PREFS.light`); `README.md`.
- **Verified by:** `npm run check`; the unit tests (80 pass, including the contrast checks for the new theme); `TB_TOPICS=02,10` (37 pass). A look at its screenshot, `tests/output/theme-transcribee-light.png`.

## 2026-10-09: Clicking the palette button again closes the theme menu

- **What:** with the theme menu open, clicking the palette button closes it. Before, the menu closed and opened again at once.
- **Why:** the user asked for it: the button should toggle the menu.
- **How:**
  - **The cause:** the menu is a popover with light dismiss. Pressing the button counts as a press outside the menu, so the menu closes when the mouse button comes up, before the `click` event. The click then found the menu closed and opened it again.
  - **What didn't work:** the first attempt passed the button as the popover's `source` (`showPopover({ source })`), expecting presses on it not to light-dismiss. Chromium 152 still dismissed the menu (seen in an event log: `pointerdown` open, `pointerup` closed, then `click`, then the menu opened again).
  - **The fix:** each palette button notes on `pointerdown` whether the menu is open (`closedByPress`). If it was, the click that follows does nothing more, because the press already closed the menu. A click from the keyboard (`detail` 0) has no press and just toggles. Clicks anywhere else still close the menu.
  - **Running one topic:** the e2e runner now takes `TB_TOPICS` (for example `TB_TOPICS=02,10`) to run only some topics. That's how this was tested without the whole suite.
- **Where:** `src/features/theme-picker.js` (`bindThemePicker`, `openFrom`); `tests/e2e/10-themes.cjs`; `tests/run.cjs` (`TB_TOPICS`); `README.md`.
- **Verified by:**
  - `npm run check`;
  - `TB_TOPICS=02,10` (37 checks, all pass), including a new check that clicks the button with real mouse input (press and release, which light dismiss reacts to; the existing checks used `element.click()`, which it ignores). A second click must close the menu and a third must open it.
  - The new check failed before the fix, with the `source` approach as well.

## 2026-10-09: The wheel zooms on the waveform and scrolls on the minimap

- **What:** the mouse wheel over the waveform zooms in and out at the mouse, with no Ctrl needed. The wheel over the minimap scrolls the view. Ctrl + wheel is no longer a separate shortcut (a touchpad pinch, which arrives as Ctrl + wheel, still zooms). A touchpad's sideways swipe on the waveform still scrolls.
- **Why:** the user asked for it: each area gets one simple wheel action, and no modifier shortcuts.
- **How:** on the waveform, a mostly vertical wheel goes to `zoomBy`, and a mostly sideways one scrolls. On the minimap, a new `wheel` listener scrolls the main waveform by the wheel's delta and pauses following the cursor, like dragging the minimap.
- **Where:** `src/waveform.js` (`bindWheelZoom`, `bindMinimapScrubbing`, the header comment); the comment in `src/config.js` (`waveform.maxZoomMultiplier`); `README.md`.
- **Verified by:** `npm run check`, and `tests/e2e/06-zoom.cjs`, which now zooms with a plain wheel and checks that the wheel on the minimap scrolls without zooming and pauses following. All of its checks pass. The rest of the suite wasn't run again, because the change is small.

## 2026-10-09: Long files decode in parallel

- **What:**
  - **About 3× faster.** Long files load about 3× faster:
    - an hour of MP3 in 7.4 s instead of 19.1 s (2 h: 13.0 s instead of 38.6 s);
    - an hour of AAC (like a YouTube download) in 5.4 s instead of 15.2 s;
    - a 1-hour video in 5.4 s instead of 16.3 s;
    - an hour of WAV in 2.2 s instead of 5.8 s.
  - **Opus wins back its loss:** an hour takes 7.7 s, against 25.1 s since the last change and 15.2 s before it.
  - **Playback is unchanged:** no clicks where the parts meet.
  - **Memory:** the peak is 1–12 % higher (an hour of MP3: 1.77 GB instead of 1.68 GB). Every memory-limited run of the diagnostic still loads.
- **Why:**
  - **The user asked for it**, as the follow-up in the long-file report: decoding in parallel could cut decoding time severalfold for every format and win back the Opus loss.
  - **The risk:** a click where the parts join, so it needed careful testing.
- **How:**
  - **Splitting.**
    - A track of at least `CONFIG.audio.parallel.minDuration` (60 s) is split into `min(cores − 1, 4)` parts. Each part is decoded by its own Worker, reading the file in its own pieces, so nothing is read whole.
    - Inner boundaries are multiples of the peak factor, so the parts' waveform peaks put end to end are the whole track's.
  - **Warming up.**
    - A decoder started mid-stream needs earlier audio to warm up, and Mediabunny starts exactly where asked. So each part but the first starts 1 s early (`preRoll`) and drops the warm-up.
    - Without it, the spike measured errors of up to 0.25 at every join for MP3, AAC and Opus.
  - **Joining by the samples.**
    - Timestamps aren't always sample-exact: in WebM, every Opus part was 48 frames (1 ms) late, because WebM rounds to the millisecond and Opus's codec delay isn't applied mid-stream.
    - So each part decodes a little past its end. The next part is placed where its first 2,048 samples equal the earlier part's, within ±50 ms of where its timestamps say (`findJoin`, tolerance 1e-4). A silent start trusts the timestamps.
    - If nothing matches, or a part came back nearly empty, the whole track is decoded again in one part: slower, never wrong.
  - **No copying.**
    - The parts aren't copied into one array, which would need twice the memory for a moment. The engine hands them to the time stretcher one after the other (`loadPieces`).
    - That exposed a bug in Signalsmith Stretch 1.3.2 (the latest on npm): reading a block that spans two buffers advanced the wrong position, giving garbage and a `RangeError` in the worklet.
    - The app now uses a copy with a two-line fix in `src/vendor/signalsmith-stretch/`. Its README describes the fix and how to upgrade. The npm dependency is removed, and the folder is excluded from Prettier, ESLint and type checking (`@ts-nocheck`).
  - **How many workers:** measured with 1, 2, 3, 4 and 6 workers on an hour of MP3: 20.6, 10.1, 7.1, 6.1 and 5.6 s. Six cost 270 MB more for half a second, so the maximum is 4.
  - **AAC at low bitrates isn't bit-exact** after a join. It differs by about −96 dB (SNR 79 dB on the 32 kb/s test chirp), most likely because its noise filling depends on where decoding started, as after any seek. The joins themselves have no step. At YouTube-like bitrates it was identical.
- **Where:**
  - `src/core/parts.js` (new: `splitFrames`, `workerCount`, `findJoin`, `joinParts`);
  - `src/audio/decode-worker.js` (decodes `{ from, to, preRoll }` of the track; progress in frames);
  - `src/audio/decoder.js` (`decodeInWorkers`: one worker opens the file and `prepare` runs, then the others open it; `findJoins`; the one-part fallback; the result is `pieces`);
  - `src/audio/engine.js` (`loadPieces` replaces `loadChannels`; imports the vendored Signalsmith);
  - `src/features/open-file.js` (`prepare` returns `{ peakFactor, workers }`);
  - `src/config.js` (`audio.parallel`);
  - `src/vendor/signalsmith-stretch/` (new);
  - `src/app.js` header, `README.md`, `docs/diagnostics/long-file-loading.md` (new section "After parallel decoding").
- **Verified by:**
  - `npm run check`;
  - **unit:** 79 pass. `tests/unit/parts.test.mjs` (new) covers splitting, worker counts, finding joins (off by ±48 and ±100 frames, silence, no match, a repeating tone), and that parts cut at their joins give back the whole track and its peaks;
  - **e2e:** 168 pass. New topic `tests/e2e/11-parallel.cjs`:
    - the patched stretcher renders three pieces exactly like one;
    - 90 s chirps (new fixtures `long-chirp.mp3/.m4a/.webm`, from `make-fixtures.sh`) decoded in 3 parts and in 1 are identical for MP3 and Opus, and have no step at the joins and an SNR above 60 dB for AAC;
    - the app uses several workers and none are left;
    - playing across a join runs at normal speed;
    - a loop over a join stays in it and wraps;
    - `11-resources.cjs` / `12-security.cjs` were renumbered to `12-` / `13-` to stay last;
  - **smoke:** 19 pass;
  - **diagnostics:**
    - new modes `workers` and `seams` in `tests/diagnostics/profile-load.cjs`, with runs in `run.cjs`'s PLAN;
    - every format's hour (MP3, AAC, Opus, WAV, video) decoded in 4 parts is **identical, sample for sample**, to the one-part decode, with the Opus lag of −48 frames corrected at every join; so is the 10-minute MP3 in 8 parts;
    - the full diagnostic was re-run for the load times above;
  - **the spike before it** (scratch code): parts with and without pre-roll compared against one worker; Signalsmith rendered offline from one and from three buffers;
  - **packaged build:** `npm run build:dir` plus the packaged test run.

## 2026-10-09: Downloads are read from disk, not sent to the page whole

- **What:**
  - **Less memory for downloads.** A downloaded song or video is now read from disk in pieces, like a file opened from disk.
  - **The numbers (1-hour 720p video, 736 MB, opened as a download):** the page's memory settles at 1.6 GB instead of 2.3 GB, with a peak of 1.6 GB instead of 2.4 GB. The load takes 15.5 s instead of 19.1 s.
  - **Nothing else changes for the user.**
- **Why:**
  - **The user asked for it**, as a follow-up of the long-file report ("What could come next").
  - **The cause:**
    - the main process read the whole saved file and sent it over IPC (`bytes`);
    - the page wrapped it in a `File` that lived in memory;
    - the video view keeps reading that `File` while the video is open, so for a video the whole file stayed in the page's memory for the whole session.
  - **Files opened from disk never had this problem:** their `File` is backed by the disk.
- **How:**
  - **The private URL.**
    - The sandboxed page can't turn a path into a disk-backed `File`. So the main process serves each download under a private URL: `transcribee-media://<random token>/<name>`.
    - The scheme is registered as privileged: fetchable, also from Workers, and streamed.
    - Mediabunny's `UrlSource` reads it with HTTP byte ranges (206 Partial Content) as it needs them, with a cache of at most 64 MiB per source.
  - **Only what the app shares is served.**
    - Only files the app itself shares are served, each under a fresh random token. An unknown token, or anything looking like a path, gets 404.
    - It answers GET and HEAD only.
    - It sends `Access-Control-Allow-Origin: *` and exposes `Content-Range`, because the page's `file://` origin fetches as `null`.
  - **The CSP** allows `connect-src transcribee-media:`.
  - **On the page**, something to open is now a `Media`: a `File`, or `{ name, url }` for a download. The decoder worker and the video view build their Mediabunny source from it (`mediaSource`), so both read the download by URL. The decoding fallback for formats Mediabunny can't read fetches the bytes whole, as it reads a `File` whole.
  - **The spike before it:** a `fetch` with a `Range` header, and `UrlSource` decoding the whole sound of the 1-hour video, both worked from the page and from a module Worker. The audio decoded in 12.2 s.
- **Where:**
  - `electron/media-files.js` (new: `registerMediaScheme`, `createMediaFiles` → `share`, `handle`, `respond`; `parseRange`);
  - `electron/main.js` (registers the scheme before ready, passes `share` to the downloader);
  - `electron/downloader.js` (`handleDownloads` returns `url` instead of `bytes`);
  - `electron/preload.js` (comment);
  - `index.html` (CSP);
  - `src/core/files.js` (the `Media` type, `mediaSource`, `readWhole`; `isVideoFile` works without a `type`);
  - `src/audio/decode-worker.js`, `src/audio/decoder.js`, `src/video/view.js` (`prepare(media)`);
  - `src/features/open-file.js` (`loadMediaFile(media)`), `src/features/download.js`.
- **Verified by:**
  - `npm run check`;
  - **unit:** 70 pass. New tests: `tests/unit/media-files.test.mjs` (range parsing, 200/206/416/404/405, HEAD, the CORS headers, a file gone since sharing), and `Media` in `core.test.mjs`;
  - **e2e:** 160 pass. New checks:
    - a downloaded video is read through the scheme (the harness counts reads);
    - unknown or path-like media URLs get 404 (`12-security.cjs`);
  - **the e2e harness** registers the scheme as `main.js` does and allows it in its request filter;
  - **smoke:** 19 pass;
  - **memory:** measured with a scratch script that opens the 1-hour video in the real page, both ways, each in a fresh process (the numbers above).

## 2026-10-08: Long files open reliably

- **What:**
  - **Long files open.** Files of an hour or two load, including hour-long YouTube downloads and videos, which failed before with "isn't an audio file".
  - **Faster, less memory.** A 1-hour MP3 loads in 19 s instead of 26 s, with a peak of 1.7 GB instead of 2.8 GB. A 1-hour WAV takes 6 s instead of 21 s.
  - **Progress and Cancel.** Loading shows a percentage and a Cancel button; Cancel leaves the current file as it was.
  - **Honest refusals.** A file whose sound wouldn't fit in the available memory is refused with a message that says so. A file without sound says so too.
  - **No more blank window.** If the page's process dies anyway, a dialog explains and the page reloads.
  - **No video size limit.** The 2 GB limit for videos is gone.
  - **The UI no longer freezes** for 2 s per hour of audio at the end of a load.
  - **One regression:** Opus files load slower (an hour: 25 s instead of 15 s).
- **Why:**
  - the user reported that hour-long files load very slowly or fail;
  - `docs/diagnostics/long-file-loading.md` measured the cause: one `decodeAudioData` call with a size limit, 2× peak memory and a full resampling pass;
  - the user approved fixing it along the report's recommendations 1–5.
- **How:**
  - **Decoding** (`audio/decoder.js` + `audio/decode-worker.js`):
    - a module Worker opens the file with Mediabunny (`BlobSource`: read in pieces, never whole) and decodes it with WebCodecs (`AudioSampleSink`);
    - the samples go into one preallocated `Float32Array` per channel at the file's own rate;
    - the peaks are computed in one pass at the end (`downsamplePeaks`; per chunk it cost 2–4 s per hour instead of 0.6);
    - the result is transferred to the page without a copy.
  - **The protocol** is open → info → (page checks memory, picks the peak factor) → decode → progress → done/error. Errors come in kinds (`no-audio`, `cannot-decode`, `out-of-memory`, `failed`).
  - **Fallback:** files the worker can't read fall back to `decodeAudioData` on the whole file, at 48 kHz (`CONFIG.audio.fallbackSampleRate`).
  - **Sample rate:** Signalsmith reads buffers at the context's rate, so `engine.useSampleRate(rate)` rebuilds the `AudioContext` at the file's rate when it differs. The browser converts to the device's rate as it plays, and `transport.load` restarts the timeline on the new clock.
  - **Memory check:**
    - the estimate is decoded bytes plus, for video, the proxy at its bitrate (`core/memory.js`);
    - it's compared with 80 % of what the system has available (`CONFIG.audio.maxMemoryShare`);
    - the main process answers `system:available-memory` (`electron/system.js`): MemAvailable on Linux, `os.freemem()` on Windows, unknown on macOS (where free memory is unreliable), in which case the check is skipped.
  - **Cancel:**
    - `withLoading` gives its task an AbortSignal, which the loading screen's and overlay's Cancel buttons abort (`bindLoadCancel`);
    - downloads cancel through the same signal;
    - an AbortError is not an error.
  - **Crash handler:** `handleRendererCrash` listens to `render-process-gone`, shows a dialog and reloads.
- **Where:**
  - **Page:** `src/audio/decoder.js`, `src/audio/decode-worker.js` (new); `src/audio/engine.js` (`useSampleRate`, `sampleRate`; `decode` removed); `src/core/memory.js` (new); `src/core/format.js` (`formatMemory`; `formatGigabytes` removed); `src/config.js` (`audio.fallbackSampleRate`, `audio.maxMemoryShare`; `maxFileBytes` removed); `src/features/open-file.js` (`loadMediaFile`, `withLoading`, `cancelLoading`, `bindLoadCancel`; `computePeaks` removed); `src/features/download.js` (cancels through the signal); `src/app.js` (header, `bindLoadCancel`).
  - **Main process:** `electron/system.js` (new), `electron/main.js`, `electron/preload.js` (`availableMemory`).
  - **Config:** `eslint.config.js` (worker globals).
  - **Tests:** `tests/preload.cjs` (`__workers`; `__slowDecode` also holds back the worker's result; `__nodes.at(-1)`), `tests/e2e/harness.cjs` (the memory handler, `h.memory.available` to fake low memory), `tests/e2e/07-errors.cjs`, `08-video.cjs`, `11-resources.cjs`, `tests/unit/decoding.test.mjs`, `tests/unit/system.test.mjs`.
  - **Diagnostics and docs:** `tests/diagnostics/run.cjs` (more app runs), `docs/diagnostics/long-file-loading.md` ("After the fix"), `README.md`.
- **Verified by:**
  - **Spike:** a module Worker from the `file://` page under the CSP decodes WAV, Opus and AAC; a 44.1 kHz context starts.
  - **Unit tests:** 58 (new: the memory estimate and formatting; the crash handler: OOM, other crash, clean exit; available memory).
  - **End-to-end:** 158 (9 new):
    - the context runs at 44.1 kHz for `tone.wav` and at 48 kHz for the Opus video, and plays at 1×;
    - loading shows "Loading N %" and Cancel;
    - Cancel keeps the file and its settings, with no error and no worker left;
    - a faked low-memory system refuses with the memory message;
    - a video without sound says so;
    - no decode worker is left after the run.
  - **Smoke:** 19.
  - **Packaged:** the full suite passes against the packaged build (the worker loads from `app.asar`).
  - **Diagnostics:** `npm run diagnose:loading` before and after, in the report's "After the fix". One smoke run failed once on "saved theme applied on the next start", then passed three times, also on the previous commit: a timing flake, not this change.

## 2026-10-08: Diagnostic of slow and failing long-file loads

- **What:** a measured report on why opening an hour-long file is slow or fails, with recommendations: `docs/diagnostics/long-file-loading.md`. Also the tools that produced it, so it can be re-run after a fix: `npm run diagnose:loading`. No app behaviour changed.
- **Why:** the user asked why loading a one-hour file takes very long or fails, and wanted a proper diagnostic to base the fix on.
- **Findings** (details and numbers in the report):
  - `decodeAudioData` (in `loadMediaFile`) is 96 % of the load time and peaks at 2.1× the decoded size.
  - Most of that time is resampling from 44.1 to 48 kHz: 14.5 of 24.4 s for a 1-hour MP3.
  - It fails with a generic `EncodingError` on AAC from about 45–60 min and MP3 from about 90–120 min, with gigabytes still free. AAC is what YouTube downloads use, so hour-long downloads and videos don't open.
  - The app then wrongly says the file "isn't an audio file".
  - With 2–3 GB free, the whole app dies with no message.
  - Streaming decode with mediabunny opened every file tested, at about half the peak memory.
- **How:**
  - each measurement runs in a fresh Electron process with the real page and preload;
  - the file goes into the app's file input over the DevTools protocol;
  - memory is sampled from `/proc` every 50 ms;
  - a page heartbeat measures freezes;
  - low-memory machines are simulated with `systemd-run --user --scope -p MemoryMax=…`.
- **Where:**
  - `docs/diagnostics/long-file-loading.md` (the report);
  - `tests/diagnostics/make-long-media.sh` (synthetic long media, into `tests/output/long-media/`), `profile-load.cjs` (one measurement), `run.cjs` (the plan and summary);
  - `package.json` (`diagnose:loading`), `README.md`.
- **Verified by:**
  - the full run: 25 measurements plus 3 threshold runs;
  - `npm run check`.

## 2026-10-08: A new file starts with default sound settings

- **What:** when a file opens, speed, pitch (semitones and cents), volume and the EQ (band gains and On/Off) go back to their defaults, as the A–B loop already did. The step size stays, since it's how you move around rather than how it sounds, and so does the theme. A file that fails to open changes nothing, so the current song keeps its settings.
- **Why:** the user asked for it: settings made for one song (e.g. slowed down to 0.5×) shouldn't carry over to the next.
- **How:**
  - `resetSoundSettings()` in `ui/controls.js` sets every slider in `SLIDERS` to its `range.initial` (from `CONFIG`) through `setSetting`, so the readouts, speed chips and audio all follow, and sets the EQ back to `CONFIG.eq.enabledInitially`.
  - `loadMediaFile` calls it right after the loop is cleared, once the new file has loaded.
- **Where:** `src/ui/controls.js` (`resetSoundSettings`; `SliderSpec.range` now includes `initial`), `src/features/open-file.js` (`loadMediaFile` and its header), `tests/e2e/07-errors.cjs`.
- **Verified by:** `tests/e2e/07-errors.cjs`, 4 new checks:
  - all sound settings and the step size are changed as a user would;
  - a bad file keeps them all;
  - a good file resets speed, pitch, volume and EQ, the step size stays, and the speed slider and 1× chip show the reset.

  All tests pass: 52 unit, 149 end-to-end, 19 smoke.

## 2026-10-08: Three light themes

- **What:** **Catppuccin Latte**, **GitHub Light** and **Gruvbox Light** join Solarized Light in the theme menu, listed after the dark themes. Any of them can be Automatic's light theme: Automatic uses the last light theme chosen.
- **Why:** the user asked for a couple more light themes.
- **How:**
  - **Catppuccin Latte:** Mantle/Base/Crust backgrounds, Mauve accent, Teal loop.
  - **GitHub Light (Primer):** white panels, blue accent, purple loop.
  - **Gruvbox Light:** bg0/bg1, orange accent, blue loop.

  Each is one palette file, mapped onto the roles from the official colours. The contrast tests passed all three except Catppuccin's red, which was a shade too light as error text on its background (4.46:1). It is now `#c80e36` (4.83:1).

- **Where:** `src/themes/palettes/catppuccin-latte.js`, `github-light.js`, `gruvbox-light.js`; `THEMES` in `src/themes/index.js` (now ordered dark, then light); `tests/e2e/10-themes.cjs`; `README.md`.
- **Verified by:**
  - **Unit tests:** 52, all passing; the contrast checks cover every theme.
  - **End-to-end:** 145, with two checks made independent of the theme list:
    - the menu must list every file in `palettes/`, so a theme file missing from `THEMES` fails;
    - Automatic's expected themes are taken from the menu order.
  - **Smoke:** 19.
  - **Screenshots:** `tests/output/theme-*.png`.

## 2026-10-08: Colour themes

- **What:**
  - **Six themes:** TranscriBee (the original look, still the default), Monokai, Dracula, Nord, One Dark and Solarized Light.
  - **Automatic:** follows the system's dark or light mode, using the last dark and the last light theme chosen.
  - **The picker:** a palette button at the right of the top bar (and in the top-right corner of the welcome screen). It opens a menu listing Automatic and each theme with a four-colour swatch (background, panel, accent, loop).
  - **Choosing:** applies the theme at once. The menu stays open so themes can be compared, and ↑/↓, Enter and Escape work.
  - **Remembered:** the choice is restored on the next start without a flash of the old colours.
- **Why:** the user asked for a robust, modular colour-theme system with the classic editor themes.
- **How:**
  - **Themes are data.** One ES module per theme in `src/themes/palettes/`, giving colours for a fixed set of **roles** (`ROLES` in `src/themes/index.js`).
    - **Required roles:** bg, surface, surface2, border, text, muted, accent, accentInk, danger, loop, wave, cursor.
    - **Optional roles** are derived when absent: surfaceHover, accentHover, minimapWave, minimapProgress.
    - **Mapping editor palettes onto roles:** e.g. Dracula: purple accent, cyan loop; Nord: Frost accent, Aurora yellow loop. Each file notes its source.
  - **Independent.** `src/themes/` imports nothing from the app (a lint zone enforces it), and no other code imports a palette. The page's styles keep reading the same CSS variables. The theme only changes their values (`ui/theme.js` sets them on `<html>`, with `color-scheme` and `data-theme`).
  - **Literal colours.** `cssVariables(theme)` turns roles into variables, deriving the optional ones in JavaScript, because the waveform draws on canvases, which can't resolve `var()` or `color-mix()`. The glows, overlays and loop fills in `style.css` are `color-mix()`es of the base tokens, so they follow automatically.
  - **The waveform** gets a generic `refreshColors()`, called by `app.js` on `onThemeChange`. It recolours WaveSurfer with `setOptions()` and replaces the minimap plugin, which copies its options when made and can't be recoloured. Its scrubbing looks the minimap up on each drag, so it keeps working.
  - **Saving and no flash:**
    - `electron/theme-store.js` keeps `theme.json` in the user-data folder and sets the window's background colour from the theme;
    - the main process loads the palettes with `require()` of ES modules (Electron 44 / Node 24; a spike confirmed this, and the packaged build too);
    - the preload asks for the theme synchronously (`sendSync("theme:initial")`) and sets the variables the moment `<html>` exists (a `MutationObserver`; `<html>` doesn't exist yet when a preload runs). That's before any page CSS or script runs.
    - Outside Electron, `localStorage` is used instead.
  - **Robustness:**
    - unknown, removed or mismatched theme ids fall back to the defaults (`normalizePrefs`);
    - an unreadable `theme.json` means the defaults;
    - the `theme:initial` handler always answers, even if something inside it fails. Found while testing: a missing answer makes `sendSync` wait forever, so the handler must be registered before any window exists.
  - **Contrast was checked, and fixed where needed.** The unit tests require, for every theme:
    - text ≥ 4.5:1 on every background;
    - muted labels, error text and the cursor ≥ 4.5:1;
    - accent and loop ≥ 3:1;
    - the unplayed waveform ≥ 1.5:1;
    - the loop clearly different from the accent.

    They caught dim error text in Monokai, Nord and One Dark, Nord's green loop being too close to its blue accent, and Solarized Light's muted text and cyan accent; those shades were adjusted, keeping each palette's hues.

  - A unit test also keeps the `:root` fallback in `style.css` equal to the TranscriBee theme.
- **Where:**
  - `src/themes/` (`index.js`, `palettes/*.js`), `src/ui/theme.js`, `src/features/theme-picker.js`, `src/app.js` (first statement, the waveform wiring, `bindThemePicker`, the shortcut blocker);
  - `src/waveform.js` (`refreshColors`, `minimapOptions`, `waveColors`);
  - `electron/theme-store.js`, `electron/main.js`, `electron/preload.js`;
  - `index.html` (the palette buttons, `#themeMenu`); `style.css` §4 "Colour-theme menu";
  - `eslint.config.js` (the themes zone; browser globals for the preload).
- **Verified by:**
  - **Unit tests:** `tests/unit/themes.test.mjs`, 15 checks (49 unit tests in all).
  - **E2E:** `tests/e2e/10-themes.cjs`, 16 checks:
    - the menu, keyboard and Escape;
    - shortcuts blocked while it's open;
    - Nord's variables on the page;
    - both waveform canvases checked pixel by pixel for the theme's colours;
    - the minimap overlay intact;
    - the choice saved;
    - Automatic under an emulated system mode;
    - a screenshot per theme in `tests/output/theme-*.png`.
  - **Smoke test:** a saved theme is applied on the next start of the real app.
  - **Totals:** 145 end-to-end and 19 smoke checks pass, on the project and on a packaged Linux build.

## 2026-10-08: Modules (ready for large changes)

A structural refactor with no behaviour change: the code is split into files with enforced layers, and gains fast unit tests.

- **What:** nothing the user can see changes. For whoever works on the code:
  - `script.js` (2,739 lines) is now 21 modules in `src/`;
  - the main process lives in `electron/`;
  - `npm test` starts with 34 unit tests that run in plain Node in about a second;
  - the end-to-end tests are split into a harness plus 11 topic files.
- **Why:** to make large changes safer and easier. A single file of numbered sections had no boundaries, so any part could reach any other. And every test had to start Electron.
- **How:**
  - **No build step.** The page was already an ES module, so the split uses plain `import`s from `file://`, as before.
    - `src/package.json` (`"type": "module"`) lets Node's test runner import the same files.
    - The library imports keep their `node_modules` paths, adjusted for depth.
  - **Layers.** A file in `src/` only imports from the layers above it: `core` → `config` → `audio` / `video` / `waveform` → `context` → `ui` → `features` → `app.js`. `eslint-plugin-import-x` enforces this (`no-restricted-paths`) and forbids import cycles (`no-cycle`). It was checked with deliberately wrong imports.
  - **Shared state** lives in `context.js`: `settings`, and `player`, the components that `app.js` creates and puts there before anything binds.
  - **Callbacks across layers** are wired in `app.js`: engine errors, waveform loop drags, video notices. So the components never import the UI.
  - **Small moves so the layering holds:**
    - `peaksPerSecondFor` and `isVideoFile` take their `CONFIG` values as arguments, so `core/` imports nothing outside itself;
    - the `Loop` and `LoopRegion` types join `Segment` in `core/timeline.js`;
    - `bindControls` became `bindTransportButtons` (`features/playback.js`) and `bindSettingControls` (`ui/controls.js`);
    - the `SHORTCUTS` table moved to `app.js`, while the key handling stays in `ui/shortcuts.js` (`bindShortcuts(shortcuts, isBlocked)`);
    - the `returnPoint` listeners moved into `bindPlayback()`;
    - `window-state.js` came out of `main.js`.
  - **Unit tests** (`tests/unit/*.test.mjs`, `node:test`):
    - `core/`: formatting, peaks, timeline and loop maths, emitter, file types;
    - the transport against a fake engine and clock: speed, pausing at what was heard, seeking, the end of the track, the loop rules;
    - the downloader's link checks, failure messages and file names.

    A mutation check showed they catch real breakage: breaking the loop-end rule, then the heard-position pause, each failed exactly the matching test.

  - **End-to-end tests:** `tests/e2e/harness.cjs` holds the setup and helpers; `01-static-ui.cjs` … `11-security.cjs` run in the same order and window as before, and `tests/run.cjs` is a short runner. The check names and order are identical (compared by script).
  - The architecture comment moved to the top of `src/app.js`, with a file map in place of the section list. The table at the top of this file maps the old `§` sections to files.
- **Where:**
  - `src/**`, `electron/**`, `index.html` (loads `src/app.js`);
  - `package.json` (`main`, `build.files`, `test:unit`), `jsconfig.json`, `eslint.config.js`;
  - `tests/unit/`, `tests/e2e/`, `tests/run.cjs`, `tests/launch.cjs`;
  - `README.md`, `style.css` (two comments).
- **Verified by:**
  - after every step (8 commits), `npm run check` and `npm test`: 34 unit + 129 end-to-end + 16 smoke checks;
  - the full suite against a packaged Linux build.

## 2026-10-08: Download from YouTube

- **What:**
  - **Where to start a download:** a **From YouTube…** button on the welcome screen and in the top bar, or pasting a link anywhere outside a text field.
  - **The dialog:** a field for the link, an **Audio / Video (up to 1080p)** choice, which is remembered for the session, and **Download**.
  - **While it downloads:** the loading screen (first file) or the overlay (later files) shows the stage and the video's title.
    - **Stages:** "Setting up the downloader (first time only)… 42 %", "Updating the downloader…", "Downloading… 42 % · 0:12 left" (for video: "the picture", then "the sound"), "Joining picture and sound…".
    - **Cancel** stops the download and returns to what was open, with no error and no files left behind.
  - **The result:** saved to `~/Downloads/TranscriBee/` as "Title [video id].m4a" (or `.mp4`, `.ogg`) and opened like any other file. A notice says where it was saved.
  - **A playlist or search page** downloads only its first video.
  - **Errors:** no internet connection, a private or unavailable video, YouTube refusing the stream (HTTP 403) and links that aren't videos are explained in the usual red error line. Whatever was open stays open.
- **Why:** to get a song into TranscriBee straight from its YouTube link.
- **How:**
  - **Choosing yt-dlp.** Pure-JS libraries (ytdl-core and its forks) break whenever YouTube changes, and web APIs (Cobalt, RapidAPI) add a third party that can vanish or log downloads. yt-dlp is the standard tool and gets fixes within days.
  - **The page never touches the network.** It stays sandboxed under its CSP. `preload.js` exposes only `window.transcribee` (`download`, `cancelDownload`, `onDownloadProgress`). `downloader.js`, in the main process, does the work, and the file returns to the page as bytes over IPC.
  - **yt-dlp itself:**
    - downloaded on first use from its GitHub releases into `<userData>/bin` (about 40 MB) and checked against the release's `SHA2-256SUMS`;
    - updated with `yt-dlp -U` at most once a day; a failed update keeps the old copy;
    - fetches abort on Cancel and after 30 s without data.
  - **JavaScript runtime.** YouTube now needs yt-dlp to have one. TranscriBee hands it **Electron's own binary** (`--js-runtimes node:<execPath>`, with `ELECTRON_RUN_AS_NODE=1`), so nothing else needs installing. This was confirmed in a spike and in the packaged build.
  - **No ffmpeg.**
    - Video is downloaded as two files (`-f "bv[vcodec^=avc1][height<=1080]/…,ba[ext=m4a]/ba"`) and joined by **Mediabunny** in Node, copying packets without re-encoding.
    - Audio is rewritten the same way, because YouTube's `.m4a` is a fragmented "DASH" file that not every player opens.
    - `--fixup never` makes the result the same whether or not ffmpeg is installed.
  - **Safety:**
    - only `http(s)` links are accepted, and the link goes after `--`, so it can never be read as an option;
    - `--playlist-items 1`, plus stopping yt-dlp if a second video's title appears;
    - one download at a time;
    - yt-dlp runs in its own process group, so Cancel stops all of it (`taskkill /T` on Windows);
    - work folders in the temp directory are removed afterwards, and ones a killed app left behind are removed after a day.
  - **HTTP 403.** YouTube sometimes refuses a stream link. The download is retried once with a fresh yt-dlp run, which gets new links.
  - **Progress.** yt-dlp prints tagged lines (`--print before_dl:[tb-title] …`, `after_move:[tb-file] …`, `--progress-template download:[tb-progress] …`). `downloader.js` parses them into `{ stage, part, parts, fraction, eta, title }`.
- **Where:**
  - `downloader.js` (`createDownloader`, `handleDownloads`) and `preload.js`; `main.js` registers the handlers and sets the preload;
  - `script.js`:
    - §9: `setLoading(name)`, `setLoadingStatus`, and the new elements in `dom`;
    - §11: `withLoading` (shared with `openFile`), `downloadLink`, `describeDownload`, `openDownloadDialog`, `bindDownloads`; `loadMediaFile` now returns its notices instead of showing them;
    - §13: no shortcuts while the dialog is open;
  - `index.html`: the buttons, `#downloadDialog`, and a status, Cancel and title line on the loading screen and overlay; `style.css` §4: "Download dialog";
  - `package.json` `build.files`; `eslint.config.js`.
- **Found by real use (fixed):**
  - a YouTube search link downloaded every result (fixed with `--playlist-items 1`);
  - a GitHub fetch that never answered left setup stuck at 0 % with Cancel unable to stop it;
  - a "no network" message on Linux ("Temporary failure in name resolution") wasn't recognised.
- **Verified by:**
  - **Offline tests:** `npm test`, 129 + 16 checks. `tests/fake-yt-dlp.cjs` stands in for yt-dlp and serves two new fixtures shaped like YouTube's (a fragmented AAC `.m4a`, a video-only VP9 `.webm`). `run.cjs` drives the real `preload.js` and `downloader.js` through:
    - the dialog, refusing a non-link, Escape, and pasting;
    - audio and video downloads that open, play and show a picture;
    - the saved files and the "saved as" notice;
    - private, offline and 403 errors, and a one-off 403 being retried;
    - Cancel with no files or temp folders left;
    - the title on the overlay.

    The smoke test checks that the real app exposes the bridge.

  - **Real network:**
    - first-use setup, the daily update, audio and video downloads, a search link, Cancel during setup and during download, and no stray processes afterwards;
    - downloaded H.264/AAC files open in the app with picture, waveform and full length;
    - the packaged Linux build does the same.

## 2026-10-08: Tidy-up

A general clean-up after the feature rounds, done in phases. Each phase leaves the tests green and is its own git commit. Apart from the items marked as deliberate changes, nothing should behave differently.

### Phase 1: Git and tests in the repository

- **What:**
  - **Git.** The project is under git, with a baseline commit of the state before any cleanup.
  - **Tests.** The end-to-end test suite (99 checks) now lives in `tests/` and runs with `npm test`. It used to live in a temporary folder outside the project.
- **Why:** a safety net before cleaning up: every change can be diffed and reverted, and every phase can be re-tested.
- **How:**
  - `.gitignore` excludes `node_modules/`, `dist/`, the generated test media and screenshots, and local assistant settings.
  - `tests/launch.cjs`:
    - generates the test media if it's missing (`tests/make-fixtures.sh`, using ffmpeg; about 6 MB, so not committed);
    - removes `ELECTRON_RUN_AS_NODE`, which VS Code's terminal sets and which would make Electron run as plain Node;
    - runs `tests/run.cjs` in Electron with a throwaway profile.
  - The header of `run.cjs` explains how the suite works: an offscreen window at 60 fps, real input events, focus emulation, the instrumentation in `preload.cjs`, all network requests blocked. It also says that a display server is required and how to add a check.
  - `TB_APP_PATH` lets the suite test another copy of the app, such as a packaged build.
- **Where:** `.gitignore`; `tests/` (`launch.cjs`, `run.cjs`, `preload.cjs`, `make-fixtures.sh`); the `test` and `test:fixtures` scripts in `package.json`.
- **Verified by:** `npm test` from a clean checkout generates the media and passes 99/99.

### Phase 2: Leftovers removed, package metadata filled in

- **What:**
  - **Deleted:** `dist/`, a 100 MB Windows build from Sep 26 that predates almost every feature, and the empty `transcribee_prototype.code-workspace`.
  - **`package.json` now describes the real app:**
    - name `transcribee`, product name `TranscriBee`, app ID `com.transcribee.app`;
    - a description, keywords, the author, and `private: true`;
    - the placeholder `test` script is gone, and the scripts are grouped (start, test, build).
- **Why:** leftovers mislead (an old `.exe` looks like a current build), and the metadata ends up in the packaged app.
- **Note:** because the product name changed, Electron keeps its profile folder (cache and the like) under a new name. The app stores no user data there, so nothing is lost.
- **Where:** `package.json`, `package-lock.json`.
- **Verified by:** `npm test`, 99/99.

### Phase 3: Formatter, linter, type checking

- **What:** code-quality tooling, with no build step:
  - `npm run format` (Prettier) and `npm run lint` (ESLint);
  - `npm run typecheck` (TypeScript checking `script.js` from its JSDoc);
  - `npm run check`, which runs all three.

  Prettier has been run once over every file.

- **Why:** style stays uniform without effort, and mistakes such as unused variables, typos in property names and wrong argument types are caught before running the app.
- **How:**
  - **Prettier** (`.prettierrc.json`) matches the existing style: 2 spaces, double quotes, 120 columns, trailing commas. So the one-off reformat changed little in `script.js`, mostly indentation in `index.html`, and moved `main.js` from 4 to 2 spaces.
  - **ESLint** (`eslint.config.js`) uses the recommended rules with browser globals for `script.js` and Node globals for `main.js` and `tests/`. It checks for mistakes only; style is left to Prettier.
  - **TypeScript** (`jsconfig.json`, plus `// @ts-check` at the top of `script.js`) checks only the app's own code. `maxNodeModuleJsDepth: 0` keeps it from type-checking the libraries' JavaScript: without it, over 300 errors came from Mediabunny and Signalsmith internals.
  - **Test fix:** the step-button test now trims text, because the reformatted markup puts the arrow icons on their own lines. The whitespace doesn't render.
- **Where:** `.prettierrc.json`, `.prettierignore`, `eslint.config.js`, `jsconfig.json`, and the new scripts in `package.json`. The dev dependencies are `prettier`, `eslint`, `@eslint/js`, `globals` and `typescript`.
- **Verified by:** `format:check` and `lint` are clean; `npm test` passes 99/99. Ten type errors in the app's code remain, and Phase 4 fixes them.

### Phase 4: Code audit, consistent naming, JSDoc types

- **What:** `script.js` was read end to end and cleaned up, with no behaviour change. It now type-checks cleanly.
- **Why:** after many feature rounds some comments had drifted, a few pieces were unused, and names didn't match the UI. Types document the shapes that get passed around and catch mistakes.
- **How:**
  - **Naming: "skip" is now "step" everywhere,** matching the UI ("Step 1 s", "Step back"):
    - `CONFIG.step.sizes`, `settings.stepSize`, `step()` / `stepBack()` / `stepForward()`, `changeStepSize()`, `renderStepSize()`, `formatStepSize()`;
    - element ids `#stepBack`, `#stepForward`, `#stepSize`, and the class `.step-size`.
  - **Removed unused API:** `videoView.hasVideo`, `videoView.proxyFrameCount` (with the proxy's `frameCount`), and the `transport.loop` getter.
  - **Comments fixed:**
    - a sentence broken across lines in the §7 header;
    - an oddly wrapped §6 header;
    - a stale mention of the removed empty-waveform hint;
    - a drag-state comment that listed a field that doesn't exist.
  - **Duplication:** converting a track time to a pointer x is now one helper, `clientXAt`, next to `timeAtClientX`. Loop-edge grabbing and zoom anchoring both use it.
  - **Consistency:**
    - `$` is defined at the start of §8 and used for the instances too (they had used `document.getElementById`);
    - `changeStepSize` moved out from between the two reset functions;
    - the play-while-held code moved ahead of the A–B loop block;
    - the button bindings use a small `onClick(element, handler)` helper.
  - **JSDoc types:**
    - typedefs for `Segment`, `TransportState`, `Loop`, `LoopRegion`, `SliderSpec` and `Shortcut`;
    - `AudioEngine`, `Transport`, `Waveform` and `VideoView`, defined as the return types of their factories;
    - parameter types on the factories and the main functions;
    - element casts where specific element properties are used (inputs, buttons, the canvas).
  - **Real fix found by the type checker:** the proxy's codec probe fell back to `{}` on error and then read `.supported` from it. It now falls back to `{ supported: false }`. The behaviour was the same, since `undefined` is falsy, but the intent is now explicit.
- **Where:** `script.js` (every section), `index.html` (step ids), `style.css` (`.step-size`), `tests/run.cjs` (step ids).
- **Verified by:** `npm run check` is clean (format, lint, 0 type errors); `npm test` passes 99/99.

### Phase 5: Error paths and resource cleanup

- **What:**
  - **Deliberate change:** if part of a video can't be decoded during use, a notice now says so ("…the picture may stop updating. The audio is unaffected."), once per file. Before, the picture just froze, with only a console warning.
  - **Small fix:** the video view's pending "head start" timer is now cancelled when a file is closed or replaced. It was harmless before, but it was left running.
  - **New tests** for leaks and unhandled errors.
- **Why:** to make sure every failure either reaches the user or is clearly harmless, and that opening file after file doesn't leak decoders.
- **Review findings** (no change needed):
  - **Opening a new file releases the old one:** the decode cursor and its frames, the proxy's encoder and decoder and its encoded chunks, the Mediabunny input, the Signalsmith buffers (`dropBuffers`), and the transport's timer and animation frame.
  - **Every other `console.warn` is either reported another way or harmless:**
    - an unreadable video becomes the "picture can't be shown" notice;
    - a waveform failure becomes the "waveform couldn't be drawn" notice;
    - a warm-up failure is retried, and reported if the file load then fails;
    - a proxy failure only makes seeking slower.
  - The policy is written in the §7 header.
- **How:**
  - `createVideoView` takes an `onProblem(message)` callback, wired to `showNotice` in §8.
  - `reset()` clears `heldRun` and `sharpHeldUntil`. `heldRun` moved up to the view's other state variables.
- **Test instrumentation** (`tests/preload.cjs`):
  - counts live `VideoDecoder` / `VideoEncoder` objects (created minus closed, or failed);
  - records unhandled promise rejections, uncaught errors and Content-Security-Policy violations.
- **Where:** `script.js` §7 (header, `createVideoView`, `reset`, `run`) and §8; `tests/preload.cjs`; `tests/run.cjs`.
- **Verified by:** 3 new checks, 102 in total, all passing:
  - opening the video three times in a row keeps exactly 1 live codec each time;
  - switching to an audio file leaves 0;
  - the whole run produces no unhandled error, rejection or CSP violation.

### Phase 6: Stylesheet tidy, smaller logo, app icon

- **What:**
  - **The page looks the same.** `style.css` was reorganised: its sections now follow the page, and colours that were written out by hand are tokens.
  - **Smaller logo:** 33 KB instead of 560 KB.
  - **App icon:** the bee is now the window and taskbar icon, and the packaged app's icon, instead of Electron's default.
- **Why:** the stylesheet had grown feature by feature: the screens came last, colour values were repeated, and six separate `[hidden]` overrides existed. The logo file was 865 px wide and shown at 150 px at most.
- **How:**
  - **Section order:** tokens → base → controls → screens (welcome, loading screen, overlay, loader bars) → player (top bar, stage, transport, panels, EQ, shortcuts). A table of contents sits at the top of the file.
  - **Derived colours:** amber glows, loop fills and the overlay background are computed from the base tokens with `color-mix()` (`--screen-glow`, `--aura-core`, `--aura-mid`, `--aura-shadow`, `--overlay-bg`, …). `--wave-progress` and `--loop-edge-off` reference `--accent` and `--muted` instead of repeating their values. Changing `--accent` now recolours every glow.
  - **One `[hidden] { display: none !important }` rule** in Base replaces the six per-element overrides. They were needed because elements set their own `display`.
  - **Comments:** the stale "the one animation in the app" comment is fixed; the two animations are labelled "1 of 2" and "2 of 2".
  - **Images:**
    - the original moved to `assets/transcribee-source.png` and is kept as the master;
    - `scripts/make-images.py` (Pillow) generates `assets/logo.webp` (300 px, 33 KB: WebP keeps the soft glow far smaller than PNG), `assets/icon-512.png` and `assets/icon.ico`;
    - the page uses `logo.webp` for all three logos;
    - `main.js` sets the window icon; `package.json` sets `build.icon` and `build.win.icon`.
- **Where:** `style.css`, `index.html` (image paths), `main.js` (`icon`), `package.json` (`build.icon`), `assets/`, `scripts/make-images.py`.
- **Verified by:**
  - `npm run check` is clean; `npm test` passes 102/102.
  - Screenshots compared pixel by pixel before and after (welcome, error, drag, loading, player, loop): the only differences are inside the logo, from the resampled image. The video screenshot differs only by which frame was captured.

### Phase 7: Electron hardening, window niceties, packaged build

- **What:**
  - **Security:**
    - the page has a Content-Security-Policy and runs sandboxed;
    - it can't navigate away or open other windows;
    - Electron's "Insecure Content-Security-Policy" console warning is gone.
  - **Window:**
    - the title names the open file ("TranscriBee — song.mp3");
    - the window can't be made smaller than 900 × 640;
    - it remembers its size, position and maximised state between runs;
    - it opens with the app's dark background instead of a white flash.
  - **Packaging:**
    - `npm run build:dir` (unpacked Linux build) and `npm run build:linux` (AppImage) join `build:win`;
    - the package ships only what the app needs.
- **Why:**
  - Electron's defaults allow far more than this app uses.
  - The window niceties were requested.
  - No packaged build had been checked since the app started loading its libraries from `./node_modules` paths, which must work from inside the app archive.
- **How:**
  - **CSP** (a `<meta>` in `index.html`): only the app's own files may load. The exceptions are commented in place, each needed by a library:
    - `blob:` scripts and workers: Signalsmith's audio worklet and Mediabunny's workers are created from Blob URLs;
    - `'wasm-unsafe-eval'`: Signalsmith is WebAssembly;
    - inline styles: WaveSurfer writes `<style>` into its shadow DOM.
  - **`main.js`:** `sandbox: true`; `will-navigate` is always prevented; `setWindowOpenHandler` denies.
  - **Window state:** stored in `window-state.json` in the user-data folder.
    - On load, it's ignored if malformed or if the saved position doesn't overlap a connected display by at least 100 px (a monitor unplugged since), and it's raised to the minimum size.
    - It's written in the window's `closed` event, from bounds remembered on every resize, move or maximise. The `close` event alone turned out not to fire when the page itself closes the window, which the smoke test caught.
  - **Title:** `loadMediaFile` sets `document.title`, which Electron uses as the window title.
  - **Build:**
    - `build.files` lists the app files and the two images. The runtime libraries are added by electron-builder, so the archive is 12.7 MB, with no tests, change log or dev tools.
    - Linux targets AppImage with the executable `transcribee`; Windows stays portable, with `icon.ico`.
- **New test, `tests/smoke.cjs`:** it starts the real app (main.js included, which `run.cjs` never exercises) and drives it over the Chrome DevTools Protocol, using Node's built-in WebSocket. It checks:
  - the title;
  - that the CSP blocks an injected inline script (DevTools' own evaluation is exempt, so it can't be probed with `eval`);
  - that pop-ups and navigation are blocked;
  - that the state is saved on close;
  - restore, an off-screen position, the minimum size and a corrupt state file.

  Under tiling window managers (i3, sway), which size every window themselves, the size assertions are reported as SKIP and only a clean start is checked.

- **`run.cjs`** now uses a sandboxed window like the app. It checks that the CSP is in force (eval is blocked), that no Electron security warnings appear, and the window title. It passes dropped-file bytes from Node instead of fetching a `file://` URL, which the CSP rightly blocks.
- **Packaged-build testing:** `TB_APP_PATH=<…>/resources/app.asar TB_APP_BINARY=<…>/transcribee npm test` runs both suites against a build.
- **Where:** `main.js`, `index.html` (CSP), `script.js` §11 (title), `package.json` (`build`, the build scripts), `tests/smoke.cjs`, `tests/run.cjs`, `tests/launch.cjs`.
- **Verified by:**
  - In the project: `npm test` gives 105/105 plus 15/15 in the smoke test.
  - Against the unpacked Linux build (`npm run build:dir`): also 105/105 and 15/15, with fonts, WaveSurfer, Mediabunny, Signalsmith, video and the window state all working from inside `app.asar`.
  - On this machine (i3) the window-size assertions are skipped.
  - The Windows build wasn't built or run here.

### Phase 8: README

- **What:** a `README.md`. It covers:
  - what the app does;
  - requirements (Node 22+; ffmpeg and a display server for the tests; Pillow for the image script);
  - every npm command, and how to test a packaged build;
  - the file layout;
  - pointers to the `script.js` header and this change log.

  This log's file list is updated for `assets/`, `scripts/` and `tests/`.

- **Why:** there was no entry point for someone opening the project for the first time.
- **Where:** `README.md`, the header of `CHANGELOG.md`.

---

## 2026-10-08: Loading screen and stronger aura

### Stronger aura behind the logo

- **What:** the amber glow behind the bee on the welcome screen is clearly stronger.
- **Why:** the user asked for a more intense "aura".
- **How:**
  - A `.logo-aura` wrapper draws a radial glow in its `::before`: 35% alpha at the centre, out to about 2.2× the logo size.
  - The logo also gets an amber `drop-shadow`, so the glow hugs the bee's outline.
  - The page-wide background glow went from 10% to 14% alpha.
  - The same wrapper is used on the loading screen.
- **Where:** `index.html` (`.logo-aura` around both logos), `style.css` (`.logo-aura`, `.welcome-logo`, `.welcome`).

### A loading screen for the first file

- **What:**
  - **First file:** opening a file from the welcome screen swaps it for a full loading screen. It shows the bee with a **pulsing aura**, the animated equalizer bars with "Loading", and the file name.
    - If the file fails, the welcome screen comes back with the error and the Open button focused.
    - If it loads, the player appears.
  - **Later files,** opened from inside the player, keep the translucent overlay over the player (the user's choice).
- **Why:** the user didn't want an overlay over the welcome screen; loading should feel like its own screen.
- **How:**
  - **One function.** `setLoading(file)` / `setLoading(null)` replaces `setLoadingVisible`. It picks the screen form while the player has never been shown (`dom.app.hidden`), and the overlay otherwise.
  - **The player loads underneath.** During the first load, `showPlayer()` still runs before the waveform draws, because WaveSurfer measures its container when drawing. The player is therefore laid out under the opaque, fixed-position loading screen, which keeps it out of sight until `setLoading(null)` removes the screen.
  - **Errors** go to the welcome screen through `showMessage`'s existing routing (the player is still hidden), and `setLoading(null)` restores the welcome screen.
  - **Animation.** The pulse animates only `opacity` and `transform`, over 1.8 s. It is the second exception to the app's no-animations rule, after the loader bars. Like them, it needs `!important` to beat the global `animation: none !important`, and it is turned off under `prefers-reduced-motion`.
- **Where:**
  - `index.html`: `#loadingScreen`.
  - `style.css`: the "Loading screen (first file)" block, `@keyframes aura-pulse`, the reduced-motion rule.
  - `script.js`: §9 `setLoading`, `dom.loadingScreen`, `dom.loadingFileName`; §11 `openFile`; the header comment.
- **Verified by:** 6 new end-to-end checks, using an opt-in slowed decode in the test harness so the mid-load state can be observed. 99 checks in total, all passing:
  - the loading screen replaces the welcome screen, with no overlay;
  - it shows the file name and the aura pulses;
  - a failed first load returns to the welcome screen with the Open button focused;
  - a later load from the player uses the overlay, not the screen.
  - Screenshots compare the aura before and after, and show the loading screen.

---

## 2026-10-08: Welcome screen

- **What:**
  - Until a file is loaded, the window shows a welcome screen instead of an empty player. It has:
    - the bee logo over a soft amber glow;
    - the large "TranscriBee" wordmark and a tagline;
    - a dashed drop zone with an **Open audio or video…** button, "or drop a file anywhere in this window", and the main supported formats.
  - **Opening a file:**
    - The Open button has focus at startup, so Enter or Space opens the file chooser.
    - Dragging a file over the window turns the drop zone amber.
  - **Errors:** if the first file fails to load, the error appears under the drop zone and the welcome screen stays.
  - **After the first successful load,** the player replaces the welcome screen for the rest of the session. Later files are opened from the top bar, as before.
- **Why:** the user asked for a decent-looking start screen instead of a player full of disabled controls with nothing loaded.
- **How:**
  - `#welcome` and `#app` are sibling screens, and `#app` starts `hidden`. `showPlayer()` swaps them, once.
  - **Order matters:** `showPlayer()` is called in `loadMediaFile` right after the new file has decoded, _before_ the waveform draws. WaveSurfer measures its container when it draws, and a hidden container measures 0 px wide. This is the same reason the video layout switch happens before drawing.
  - **Messages:** `showMessage()` writes to whichever screen's message line is visible, so `reportError`, `showNotice` and `clearMessage` work unchanged on both screens.
  - **While loading,** both screens are made `inert` under the loading overlay.
  - **Shared file input:** the welcome button calls `click()` on the existing hidden file input, so there is only one.
  - **Drag state:** the `dragging` class moved from `#app` to `body`, so both screens can react to it.
  - **CSS:** both screens set `display: grid`, which overrides the `hidden` attribute, so `.app[hidden]` and `.welcome[hidden]` restore `display: none`.
  - **Markup:** the player's `#stage` changed from `<main>` to `<div>`, so the page has one `<main>` landmark (the welcome screen).
- **Removed:** the old empty-waveform hint (`.waveform:empty::before`), which the welcome screen replaces.
- **Where:**
  - `index.html`: `#welcome`, and `#app` starting `hidden`.
  - `style.css`: the "Welcome screen" block, the `[hidden]` override and `body.dragging`.
  - `script.js`: §9 `dom.welcome*`, `showMessage`, `setLoadingVisible`, `showPlayer`; §11 `loadMediaFile`, `bindFileInput`, `bindFileDrop`; §14 `start` (focus); the header comment.
- **Verified by:** 11 new end-to-end checks, 93 in total, all passing:
  - the welcome screen shows at startup, with the logo loaded and the Open button focused;
  - the button opens the file chooser;
  - a bad first file stays on the welcome screen with a red error;
  - dragging highlights the drop zone, and leaving clears it;
  - a dropped file opens the player;
  - the waveform is drawn at full width (1166 px wrapper in a 1166 px container);
  - the welcome error doesn't carry over into the player.

---

## 2026-10-08: Bee logo after the title

- **What:** the bee logo (`transcribee.png`) sits to the right of the "TranscriBee" wordmark in the top bar. It was first placed on the left, then moved at the user's request.
- **Why:** the user asked for it.
- **How:**
  - The `.brand` element is now a flex row holding the image and the wordmark.
  - The logo is drawn at 40 × 40 px with `object-fit: contain`.
  - A negative vertical margin lets its soft glow overhang a little without making the top bar taller.
  - `alt=""`, because the wordmark next to it already names the app.
- **Where:** `index.html` (`.brand`, `.brand-logo`) and `style.css` (`.brand`, `.brand-logo`).
- **Verified by:** a screenshot of the top bar; the 82 existing checks still pass.

---

## 2026-10-08: Deeper zoom (16× → 32×)

- **What:** Ctrl + wheel can zoom in twice as far as before: 32× the fit-to-width view instead of 16×.
- **Why:** the user wanted more detail for finding exact note onsets.
- **How:**
  - One number changed: `CONFIG.waveform.maxZoomMultiplier`.
  - The waveform's peak resolution is derived from it (`peaksPerSecondFor`: 2 peaks per device pixel at maximum zoom), so the drawing stays sharp at the new depth. It is still capped at `maxPeaksPerSecond` (8000/s), which only limits very short clips.
  - Long tracks need far fewer peaks per second, so memory stays small. For example, a 10-minute song on a 4K-wide screen needs about 410 peaks per second.
- **Where:** §1 `CONFIG.waveform.maxZoomMultiplier`.
- **Verified by:** a new check that zooming all the way in reaches exactly 32× fit and zooming all the way out returns to fit. 82 checks in total, all passing.

---

## 2026-10-08: Arrow icons on the step buttons

- **What:** the step-back and step-forward buttons show ← / → arrow icons instead of the interval (e.g. "−0.25s"). The interval is shown only in the "Step … s" readout next to them. The hover titles name the arrow keys.
- **Why:** the user asked for it. The interval was shown twice, and the button width jumped as the label changed.
- **How:**
  - The icons are inline SVG in `index.html`. They use `stroke="currentColor"`, so they follow the button's text colour, including the disabled state.
  - The buttons have an `aria-label` ("Step back" / "Step forward"), since they have no text.
  - `renderSkipStep()` now updates only the readout.
- **Where:** `index.html` (`#skipBack`, `#skipForward`), `style.css` (`button .icon`), §9 `renderSkipStep`.
- **Verified by:** the step checks now expect icon buttons with no text. 81 checks in total, all passing.

---

## 2026-10-08: Wheel scrolls, Ctrl + wheel zooms

- **What:** the mouse wheel now scrolls the waveform sideways, and Ctrl + wheel zooms at the mouse. This swaps the earlier mapping. A touchpad's sideways swipe also scrolls, and a pinch zooms, because Chromium reports a pinch as Ctrl + wheel.
- **Why:** the user asked for it. Moving through the song is the more frequent action, so it gets the plain wheel.
- **How:** both the scroll and the zoom pause following during playback, as described in the next entry. Plain-wheel scrolling uses `deltaY`, or `deltaX` when that is zero.
- **Where:** §6 `bindWheelZoom`, the §6 header comment, and the comment on `CONFIG.waveform.maxZoomMultiplier`.
- **Verified by:** the zoom checks now use Ctrl + wheel. A new check confirms a plain wheel scrolls without changing the zoom. 81 checks in total, all passing.

---

## 2026-10-08: Zoom where the mouse is

### Wheel zoom keeps the spot under the mouse in place

- **What:**
  - **Zoom:** zooming in or out with the mouse wheel keeps the moment under the pointer where it is, so you can zoom straight into the bar you're pointing at. Before, the zoom stayed centred on the playback cursor.
  - **While playing:** after you zoom or scroll by hand (wheel zoom, Ctrl+wheel, dragging the minimap), the view stays where you put it. So you can look ahead at the bar that's coming up.
  - **When following resumes:**
    - when the playing cursor comes back into view (from then on, the view pages along with it as usual);
    - after a deliberate move of the playhead: click, arrow step, step button, Space replay or loop wrap.
- **Why:** the user asked for zoom at the mouse position. The rule for following during playback was their choice: stay until the cursor arrives.
- **How:**
  - **Anchoring.** WaveSurfer's `zoom()` re-renders synchronously and shifts the scroll to keep its _progress cursor_ in place. So `zoomBy` reads the time under the pointer first, zooms, then corrects the scroll so that time is back under the pointer. It measures the wrapper after the re-render, so WaveSurfer's own shift is already accounted for.
  - **Repeated wheel steps.** Scroll positions are whole pixels, so re-reading the anchor after every step would drift about half a pixel each time. While the pointer stays put, `zoomAnchor` keeps the original time across steps. A new pointer x, or a view that has moved by more than 2 px, takes a new anchor.
  - **WaveSurfer auto-scroll is now off** (`autoScroll: false`, `autoCenter: false`). WaveSurfer scrolled to its cursor on every `setTime()` whenever the cursor was off-screen. That silently overrode the app's own `follow()`, so a view moved away from the cursor snapped straight back. Following is now done only by `follow()`.
  - **Pausing.** `followPaused` is set on a hand zoom or scroll, cleared in `follow()` once the cursor is visible, and cleared by `resumeFollow()`, which §8 calls on every transport `"jump"`.
- **Where:**
  - §6 `createWaveform`: the WaveSurfer options, `zoomBy`, `zoomAnchor`, `bindWheelZoom`, `bindMinimapScrubbing` (end of a drag), `follow`, `resumeFollow`.
  - §8: the `"jump"` listener.
- **Verified by:** 12 new end-to-end checks with real wheel events, 80 in total, all passing:
  - the anchor stays within 1 px over 5 zoom-in steps (worst 0.48 px) and 4 zoom-out steps (worst 0.34 px);
  - zooming all the way out returns to fit-to-width;
  - zooming at the left edge works;
  - zooming at 15 s with the cursor at 2 s stays at 15 s;
  - during playback the view holds after zooming away, a step brings it back, and a look-ahead view holds until the cursor arrives, then pages on;
  - Ctrl+wheel also pauses following.

---

## 2026-10-08: Arrow-key stepping

### ← / → move the cursor by a step; ↑ / ↓ change the step

- **What:**
  - **← / →** move the cursor back or forward by the current step. Holding a key repeats it, which works as rewind or fast-forward.
  - **↑ / ↓** pick a larger or smaller step from 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5 and 10 s. The default is 1 s, and the step stops at either end of the list. Holding ↑ / ↓ changes the step only once.
  - **Display:** the transport bar shows "Step 0.25 s", and the step buttons relabel to match (−0.25s / +0.25s).
  - **R / C are removed;** the arrows replace them.
  - A step is a seek, so everything that follows seeks applies: the video, the loop (stepping past B while looping lands at A) and Space replay (stepping while paused moves the replay start).
- **Why:** the user asked for arrow-key stepping, with an adjustable interval for fine nudging (finding a note's onset) as well as moving around the song.
- **How the focus rule works:**
  - A slider you **clicked** doesn't keep the arrow keys. After dragging the speed, ← / → still step the cursor.
  - A slider reached with **Tab** keeps its arrows, so it can still be used with the keyboard alone.
  - `:focus-visible` can't tell these apart, because Chromium turns it on for the focused element as soon as any key is pressed. So the app remembers the element last pressed with the pointer (`clickedElement`) and clears it when Tab is pressed.
- **Where:**
  - §1 `CONFIG.skip` (replaces `skipSeconds`).
  - §2 `formatStep`.
  - §3 `settings.skipStep`.
  - §9 `renderSkipStep`.
  - §10 `changeSkipStep`.
  - §12 `skip(direction)`.
  - §13: the `SHORTCUTS` arrow entries, `isKeyboardFocusedSlider`, and the `clickedElement` tracking in `bindShortcuts`.
  - `index.html`: `#skipStep` and the button titles.
  - `style.css`: `.skip-step`.
- **Verified by:** 17 new end-to-end checks in the harness, 68 in total, all passing:
  - step sizes and their limits;
  - key repeat;
  - R / C removed and the legend updated;
  - a clicked slider vs a Tab-focused slider, with real window focus emulated through DevTools (`Emulation.setFocusEmulationEnabled`);
  - stepping past B while looping, and Space after stepping.

---

## 2026-10-08: Polish round (A–B loop, Space replay, offline, messages)

### A–B loop

- **What:**
  - **Drawing and adjusting:**
    - Shift+drag on the waveform draws a loop. A plain click still seeks.
    - Dragging within 6 px of a loop edge moves that edge; the pointer shows a resize cursor there.
    - A Shift+drag shorter than 50 ms counts as a plain click.
  - **Keys:**
    - `[` sets the loop start at the cursor.
    - `]` sets the loop end at the cursor.
    - `L` turns the loop on and off.
    - `Shift+L` clears it.
  - **Display:**
    - The loop is a cyan region on the waveform: solid when on, dashed and grey when off.
    - A cyan readout next to the track time shows "Loop 0:12.300 – 0:18.900".
  - **Playback with the loop on:**
    - Playback starts inside the loop.
    - Seeking past its end goes to its start.
    - Drawing or enabling a loop while playing somewhere else jumps into it.
    - A new file clears the loop. A file that fails to load keeps the old one.
- **Why:** looping a passage is the core of transcribing (Transcribe!'s main feature).
- **How:**
  - **Audio.** It uses Signalsmith Stretch's own looping, which is gapless: each timeline segment carries `loopStart` / `loopEnd`, and the audio worklet moves the input time back by the loop length once it reaches `loopEnd`. This was checked against the 1.3.2 source. Two constraints follow from that source:
    1. A new segment copies the previous segment's loop fields. So the transport _always_ sends `loopStart` / `loopEnd`, with `0, 0` meaning no loop.
    2. A playing segment that starts at or after `loopEnd` would be pulled back one loop length per audio block. So the transport never starts a playing segment there; it starts at the loop start instead.
  - **Cursor.** The transport's mirror of the timeline (`timelinePositionAt`) applies the same wrap, so the cursor, the clock and the video follow the loop exactly.
  - **Video.** When the position goes backwards during playback (a wrap), the transport emits `"jump"`, so the video restarts decoding at the loop start.
  - **End of track.** While looping, no end-of-track timer is planned, because a looping track never ends.
  - **Where the state lives.** The loop's state `{ start, end, enabled }` lives in the playback actions (`loopRegion`), not the transport, because a disabled loop is still drawn. The transport only knows about the loop while it is enabled.
  - **Drawing.** The region is a `<div part="loop-region">` inside WaveSurfer's wrapper, styled from `style.css` with `::part()`, since WaveSurfer uses a shadow DOM. It is positioned in percent, so zoom and scroll need no code. WaveSurfer's Regions plugin was avoided: its pointer handling would fight the app's own seeking, the same class of bug as the earlier cursor desync.
- **Where:**
  - §1 `CONFIG.loop` (`minSeconds`, `edgeGrabPx`).
  - §2 `timelinePositionAt`.
  - §5 `createTransport`: `apply`, `play`, `setLoop`, `draw` (wrap detection), the `loop` getter.
  - §6 `createWaveform`: `timeAtClientX`, `loopEdgeAt`, `bindPointerSeek` (seek / draw / edge modes), `renderLoop`, `setLoop`.
  - §8: the `onLoopChange` wiring.
  - §9 `renderLoopInfo`.
  - §11 `loadMediaFile` (clears the loop).
  - §12: `loopRegion`, `setLoopRegion`, `setLoopStart`, `setLoopEnd`, `toggleLoop`, `clearLoop`.
  - §13 `SHORTCUTS`.
  - `style.css`: the `--loop*` tokens, `::part(loop-region)`, `.loop-info`.

### Space plays again from where you started listening

- **What:**
  - Space pauses, and the cursor stays where it paused.
  - Space again plays from where that playback started.
  - If you clicked, skipped or pressed Stop while paused, Space plays from there instead.
  - After the track ends, Space replays from where you started.
  - The Play button behaves like Space. `,` still pauses and resumes from the current spot.
- **Why:** the user asked for it; it matches Transcribe!'s Play/Stop. Listening to a phrase again is the most common action when transcribing.
- **How:**
  - `returnPoint` is updated by transport listeners in §8:
    - the position when playback starts;
    - the target of every `"jump"` (seek, skip, loop wrap);
    - 0 on Stop or a new file.
  - `replayOrPause` reads `returnPoint` before seeking, because its own seek also emits `"jump"`.
- **Where:**
  - §8: the `returnPoint` listeners.
  - §12: `returnPoint`, `replayOrPause`; the Play button binding.
  - §13: the Space and `,` entries.

### Keyboard: Shift shortcuts

- **What:** shortcuts can now be Shift + key (`shift: true` in `SHORTCUTS`). The legend shows them as `Shift + L`.
- **How:** key _releases_ match by key alone, ignoring Shift. Otherwise, pressing Shift while holding the play-while-held key (Z) would miss the release and leave it playing. Releases of every shortcut are still matched and `preventDefault`ed, because a focused button "clicks" on Space _release_.
- **Where:** §13 `findShortcut`, `renderShortcutLegend`.

### Works offline

- **What:** the app no longer needs the internet. Before, the audio engine came from the jsDelivr CDN (no internet meant no sound) and the fonts from Google Fonts.
- **How:**
  - `signalsmith-stretch` comes from npm, pinned to exactly `1.3.2`. The transport mirrors its internal behaviour, so an upgrade needs re-checking against its source. The npm file is byte-identical to the CDN file the app used before.
  - The fonts come from Fontsource: `@fontsource/righteous` and `@fontsource-variable/nunito` (family name "Nunito Variable").
- **Where:** `package.json` dependencies, the `import` at the top of `script.js`, the `<link>`s in `index.html`, `--sans` in `style.css`.

### Errors vs notices; tidy UI

- **What:**
  - **Messages.** The message line in the transport bar distinguishes two kinds:
    - **errors** (something failed): red monospace;
    - **notices** (something works only partly, e.g. "the picture can't be shown, but its audio plays"): neutral grey.
  - **Status text.** The "Playing." / "Paused." status text in the top bar is removed, because the Play/Pause button already shows the state.
  - **Scale labels.** The labels under the speed and volume sliders are generated from `CONFIG`, so they can't go out of date.
- **Where:**
  - §9: `showMessage`, `showError`, `showNotice`, `clearMessage`, `reportError`, `buildScales`.
  - §11: the notices in `loadMediaFile`.
  - `index.html`: `#message` replaces `#error`; `#status` is removed.
  - `style.css`: `.message`, `.message.notice`.

### Verified by

**Logic checks**

- 8 unit checks of `timelinePositionAt`: no loop, before B, a wrap at B, multiple wraps, a start before A, half speed, inactive, zero loop fields.

**End-to-end harness**
51 checks in an offscreen Electron window, using real key and mouse input, with every network request blocked:

- **Loop at 1× and 0.5×:**
  - the cursor stays inside the loop and wraps;
  - the audio thread's own input time also stays inside it;
  - there are no forward jumps.
- **Loop editing:** the drag, edge, key, short-drag and new-file rules.
- **Space, Stop and comma:**
  - Space and comma behave as described above;
  - the cursor holds still on pause;
  - the waveform cursor stays within 1 ms of the clock.
- **Video loop:**
  - the picture follows each wrap within 3 frames;
  - it stays within 100 ms of the audio 96% of the time.
- **Fonts:** load with no network access.
- **Messages:** a bad file shows a red error and keeps the previous song.

---

## Before 2026-10-08: Groundwork

A summary of the earlier rounds, so this log has a starting point.

- **Structure.**
  - `script.js` was refactored into one modular file with numbered sections, a CONFIG block that holds every tunable number, a single `settings` object, and a table of slider settings (`SLIDERS`).
  - A small event emitter isolates listener errors.
- **Transport (§5).**
  - Playback state and position mirror Signalsmith's timeline, so the position of what is _heard_ (allowing for the output delay) is computed exactly.
  - Signalsmith's `schedule()` discards every segment that starts before a new one. So segments are never scheduled in the future; the end of the track is a timer instead. Breaking this rule once caused "no sound at all".
  - `pendingJump` keeps a seek target on screen until it becomes audible.
- **Audio graph.** Signalsmith (speed and pitch) → 5-band EQ (off by default) → volume → a brick-wall limiter.
- **Shortcuts.** Modelled on Transcribe!: Space, `,`, `.`, Z/`;` hold-to-play, R/C skip with key repeat (later replaced by the arrow keys). A legend is generated from `SHORTCUTS`.
- **UI.**
  - A dark, waveform-first layout with no animations, except the loading indicator (a full-window overlay that blocks input while a file loads).
  - Fonts: Righteous (display) and Nunito (text).
  - More slowdown presets.
- **Electron.** GPU acceleration is enabled (`npm run start:gpu-info` shows its status, `start:no-gpu` turns it off).
- **Faster loading.** The engine and libraries warm up at startup, the waveform gets adaptive peak counts, and decoded audio is handed to the audio thread without copying.
- **Video (§7).**
  - Frames are decoded with WebCodecs through Mediabunny and drawn on a canvas at the transport position. There is no `<video>` element and no second clock, so it can't drift.
  - Decoding reuses its position where it can and skips ahead when it falls behind.
  - A low-resolution proxy is built in the background (VP8, 320 px) and fills in instantly after distant seeks, until the sharp frame arrives.
- **Waveform seeking (§6).** WaveSurfer is used for drawing only; clicking and dragging are handled by the app. WaveSurfer's own delayed `seekTo` had made the cursor drift from playback.
- **Pausing.** Playback pauses at what was being heard when the key was pressed (the event's timestamp), not where the audio engine already was. That had made the cursor jump about 45 ms forward on every pause.
