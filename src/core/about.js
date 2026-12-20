// About EarBee: what Settings › About shows (features/about.js), and the
// links the app opens in the browser. Pure, and shared with the main
// process (electron/main-log.js): the page names a link (linkFor's names),
// never a URL, so it can't open anything else.
//
// The credits follow THIRD_PARTY_NOTICES.md: change them together. The
// licence follows LICENSE.

import { RELEASES_URL, releaseNotesLink, WHATS_NEW } from "./whats-new.js";

export const TAGLINE = "A free, open-source player for transcribing music.";

export const LICENCE = { name: "MIT licence", copyright: "© 2026 Wiktor Wieczorkiewicz" };

export const CONTACT_EMAIL = "contact@earbee.org";

const REPOSITORY = "https://github.com/wiktor-rocks/earbee";

/**
 * What EarBee is built on, as THIRD_PARTY_NOTICES.md lists it.
 * @typedef {{ id: string, name: string, by?: string, usedFor: string, licence: string, url: string }} Credit
 * @type {Credit[]}
 */
export const CREDITS = [
  {
    id: "signalsmith-stretch",
    name: "Signalsmith Stretch",
    by: "Signalsmith Audio",
    usedFor: "Changing speed and pitch",
    licence: "MIT",
    url: "https://signalsmith-audio.co.uk/code/stretch/",
  },
  {
    id: "mediabunny",
    name: "Mediabunny",
    by: "Vanilagy",
    usedFor: "Reading media files; decoding audio and video",
    licence: "MPL-2.0",
    url: "https://mediabunny.dev",
  },
  {
    id: "wavesurfer",
    name: "wavesurfer.js",
    by: "katspaugh and contributors",
    usedFor: "The waveform",
    licence: "BSD-3-Clause",
    url: "https://wavesurfer.xyz",
  },
  {
    id: "beat-this",
    name: "Beat This!",
    by: "Francesco Foscarin, Jan Schlüter and Gerhard Widmer (JKU Linz)",
    usedFor: "Finding beats and downbeats",
    licence: "MIT",
    url: "https://github.com/CPJKU/beat_this",
  },
  {
    id: "onnx-runtime",
    name: "ONNX Runtime",
    by: "Microsoft",
    usedFor: "Running the beat and stem models",
    licence: "MIT",
    url: "https://onnxruntime.ai",
  },
  {
    id: "demucs",
    name: "Demucs",
    by: "Alexandre Défossez, Simon Rouard and Francisco Massa (Meta AI)",
    usedFor: "Separating a song into stems (a separate download)",
    licence: "Code MIT; the model likely CC BY-NC 4.0",
    url: "https://github.com/adefossez/demucs",
  },
  {
    id: "yt-dlp",
    name: "yt-dlp",
    usedFor: "Downloading and searching (a separate download)",
    licence: "The Unlicense",
    url: "https://github.com/yt-dlp/yt-dlp",
  },
  {
    id: "electron",
    name: "Electron",
    usedFor: "The app around the page, with Chromium and Node.js",
    licence: "MIT",
    url: "https://www.electronjs.org",
  },
  {
    id: "electron-updater",
    name: "electron-updater",
    by: "the electron-builder contributors",
    usedFor: "Updating the Windows installer and the AppImage",
    licence: "MIT",
    url: "https://github.com/electron-userland/electron-builder",
  },
  {
    id: "righteous",
    name: "Righteous",
    by: "Astigmatic",
    usedFor: "The logo and headings",
    licence: "SIL Open Font License 1.1",
    url: "https://fonts.google.com/specimen/Righteous",
  },
  {
    id: "nunito",
    name: "Nunito",
    by: "the Nunito Project Authors",
    usedFor: "Everything else",
    licence: "SIL Open Font License 1.1",
    url: "https://github.com/googlefonts/nunito",
  },
];

// The links by name. "release-notes" is the version What's new names.
const LINKS = {
  website: "https://earbee.org/",
  email: `mailto:${CONTACT_EMAIL}`,
  source: REPOSITORY,
  licence: `${REPOSITORY}/blob/main/LICENSE`,
  notices: `${REPOSITORY}/blob/main/THIRD_PARTY_NOTICES.md`,
  releases: RELEASES_URL,
};

/**
 * The URL a link's name stands for: one of LINKS, "release-notes", or
 * "credit:<id>" for a credit; null for anything else.
 * @param {unknown} name
 * @returns {string | null}
 */
export function linkFor(name) {
  const text = String(name);
  if (text === "release-notes") return releaseNotesLink(WHATS_NEW.version);
  if (Object.hasOwn(LINKS, text)) return LINKS[/** @type {keyof typeof LINKS} */ (text)];
  const credit = text.startsWith("credit:") && CREDITS.find((item) => item.id === text.slice("credit:".length));
  return credit ? credit.url : null;
}
