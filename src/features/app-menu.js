// A Mac's menu bar (electron/app-menu.js): File › Open, Open Recent, Save,
// Save As…, From YouTube…, Settings…, Keyboard Shortcuts and Report a
// Bug… arrive here as commands by name, and run what the page's own
// buttons and keys run, so unsaved changes are asked about first as
// usual. Windows and Linux have no menu bar; outside Electron there's no
// bridge, and nothing here runs.
//
// Not over a dialog or while a file loads, as the page's own keys (a
// Mac's menu bar can be used whatever the window is showing).
import { openShortcuts } from "./layout.js";
import { isLoading } from "./open-file.js";
import { openDownloadDialog } from "./download.js";
import { openChosen, openRecent, saveProject, saveProjectAs } from "./project/index.js";
import { reportBug } from "./report-bug.js";
import { openSettings } from "./settings.js";
import { guarded } from "../ui/dom.js";

/** @type {{ onMenuCommand?: (callback: (message: { command: string, id?: string }) => void) => () => void } | undefined} */
const bridge = /** @type {any} */ (window).earbee;

/** @type {Record<string, (id?: string) => unknown>} */
const COMMANDS = {
  open: () => openChosen(),
  recent: (id) => id && openRecent(id),
  save: () => saveProject(),
  "save-as": () => saveProjectAs(),
  download: () => openDownloadDialog(),
  settings: () => openSettings(),
  shortcuts: () => openShortcuts(),
  "report-bug": () => reportBug(),
};

const busy = () => isLoading() || document.querySelector("dialog[open]") !== null;

export function bindAppMenu() {
  bridge?.onMenuCommand?.(({ command, id }) => {
    const run = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : null;
    if (run && !busy()) guarded(run)(id);
  });
}
