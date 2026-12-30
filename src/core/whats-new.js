// What's new: the card on the welcome screen (features/whats-new.js) that
// says what this version brings, with a note from the owner, a way to
// reach them and a link to the full release notes. Bundled with the app,
// so it needs no network and always matches the version it came with.
// Pure, and shared with the main process (electron/main-log.js), which
// opens the release's page: the page only asks, it never names a link.
//
// Filled in at each release (docs/maintaining.md, "Putting out a new
// version"): the version, one plain line per change (no key names: Ctrl
// on one system is ⌘ on another), and the owner's note. A unit test
// checks the version isn't older than package.json's, so a release can't
// go out with the last one's notes. Closing the card hides it until the
// version here changes.

export const WHATS_NEW = {
  version: "0.5.0",
  // The owner's own words, one or two sentences; empty: no note on the card.
  note: "Thank you all for downloading EarBee! I never expected it to be more than a personal tool, but it's been downloaded hundreds of times. I feel it now does most of what a player like this should, so unless there's a really cool idea I haven't thought of, the next releases will mostly be about polishing what's already there and fixing bugs. Here's what's new in this one, with the full release notes linked below.",
  items: [
    "The panel can go at the top or the bottom, for more room for the waveform (Settings › Layout).",
    "Undo and redo for marks and regions.",
    "On a Mac, the menu bar has File › Open, Open Recent, Save and the rest.",
    "Shortcuts show the keys as your keyboard prints them, and you can set your own in Settings › Shortcuts.",
    "The loop has an ✕ that removes it.",
    "A new setting, Settings › Playback › Play from the loop's start.",
    "The welcome screen lists your recent files in a panel on the left.",
    "Security fixes, from a user's review.",
  ],
};

// Where every release's notes are, on GitHub.
export const RELEASES_URL = "https://github.com/wiktor-rocks/earbee/releases";

/**
 * The page of the release `version` ("0.5.0"), or the list of releases if
 * it isn't a plain version number.
 * @param {unknown} version
 */
export function releaseNotesLink(version) {
  const plain = /^\d+\.\d+\.\d+$/.test(String(version)) ? String(version) : null;
  return plain ? `${RELEASES_URL}/tag/v${plain}` : RELEASES_URL;
}
