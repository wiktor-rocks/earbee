// A Mac's menu bar (electron/app-menu.js): File › Open, Open Recent, Save,
// Save As…, From YouTube…, Edit › Undo and Redo, Settings…, Keyboard
// Shortcuts and Report a Bug… arrive here as commands by name, and run what
// the page's own buttons and keys run, so unsaved changes are asked about
// first as usual. Windows and Linux have no menu bar; outside Electron there's no
// bridge, and nothing here runs.
//
// Not over a dialog or while a file loads, as the page's own keys (a
// Mac's menu bar can be used whatever the window is showing), and one
// command at a time: a second waits for nothing, it's dropped (the main
// process drops them too while a native dialog is up; this covers the
// moments between, such as Save As's own dialog closing before the system's
// Save dialog opens). One of the page's own menus open (File, the beats, a
// right-click menu) closes first: a click there should always do something.
//
// The keys the menu bar has too (⌘O, ⌘S, ⇧⌘S, ⌘Z, ⇧⌘Z) come only from
// here: the page leaves them to the menu bar (a shortcut's menuBar,
// src/core/shortcut-match.js), so each runs once.
//
// Undo and Redo in a text field (a mark's name, a search) are the field's
// own, whatever else is open, as on a Mac a text field's undo always comes
// from the menu bar.
import { openShortcuts } from "./layout.js";
import { isChoosingFile, isLoading } from "./open-file.js";
import { openDownloadDialog } from "./download.js";
import { openChosen, openRecent, saveProject, saveProjectAs } from "./project/index.js";
import { reportBug } from "./report-bug.js";
import { openSettings } from "./settings.js";
import { redo, undo } from "./undo.js";
import { guarded } from "../ui/dom.js";
import { isTextField } from "../ui/shortcuts.js";

/** @type {{ onMenuCommand?: (callback: (message: { command: string, id?: string }) => void) => () => void } | undefined} */
const bridge = /** @type {any} */ (window).earbee;

/** @type {Record<string, (id?: string) => unknown>} */
const COMMANDS = {
  open: () => openChosen(),
  recent: (id) => id && openRecent(id),
  save: () => saveProject(),
  "save-as": () => saveProjectAs(),
  download: () => openDownloadDialog(),
  undo: () => undo(),
  redo: () => redo(),
  settings: () => openSettings(),
  shortcuts: () => openShortcuts(),
  "report-bug": () => reportBug(),
};

let running = false; // a command hasn't finished yet

// Busy: a command still running, a file loading, a dialog open, or the
// page's own file picker up (a second Open would go over it).
const busy = () => running || isLoading() || isChoosingFile() || document.querySelector("dialog[open]") !== null;

// (A side menu closes with its menu: each is checked again before it's closed.)
const closeMenus = () => {
  for (const menu of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(".menu:popover-open")))
    if (menu.matches(":popover-open")) menu.hidePopover();
};

export function bindAppMenu() {
  bridge?.onMenuCommand?.(({ command, id }) => {
    const run = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : null;
    if ((command === "undo" || command === "redo") && document.activeElement && isTextField(document.activeElement))
      return void document.execCommand(command);
    if (!run || busy()) return;
    closeMenus();
    running = true;
    guarded(run)(id).finally(() => (running = false));
  });
}
