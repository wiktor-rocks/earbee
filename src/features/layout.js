/* =====================================================================
 * LAYOUT
 * The keyboard shortcuts dialog: opened by the ? button and the ? key,
 * closed by its Close button, Esc, or a click on the backdrop. The panel
 * (the sound, then the marks; beside the stage or in a bar above or below
 * it): hidden and shown again by its button in the top bar (the choice is
 * remembered on this computer).
 * ===================================================================== */

import { dom, onClick } from "../ui/dom.js";
import { readStored, store } from "../ui/storage.js";

export function openShortcuts() {
  if (!dom.shortcutsDialog.open) dom.shortcutsDialog.showModal();
}

const SIDEBAR_KEY = "earbee.sidebarHidden";
const OLD_SIDEBAR_KEY = "scribee.sidebarHidden"; // the app's old name (ScriBee, until 0.1.1)

// Hides or shows the panel; the stage takes its room. (Its key
// keeps the name from when it held only the marks.)
function showSidebar(shown) {
  dom.panel.hidden = !shown;
  dom.workspace.classList.toggle("sidebar-hidden", !shown);
  dom.sidebarToggle.setAttribute("aria-pressed", String(shown));
  dom.sidebarToggle.title = shown ? "Hide the panel" : "Show the panel";
}

function bindSidebarToggle() {
  // Without browser storage the panel just shows.
  showSidebar((readStored(SIDEBAR_KEY) ?? readStored(OLD_SIDEBAR_KEY)) !== "true");
  onClick(dom.sidebarToggle, () => {
    const shown = dom.panel.hidden;
    showSidebar(shown);
    store(SIDEBAR_KEY, String(!shown));
  });
}

export function bindLayout() {
  bindSidebarToggle();
  onClick(dom.helpButton, openShortcuts);
  onClick(dom.shortcutsClose, () => dom.shortcutsDialog.close());
  // A click on the backdrop (outside the dialog's box) closes it.
  dom.shortcutsDialog.addEventListener("click", (event) => {
    if (event.target === dom.shortcutsDialog) dom.shortcutsDialog.close();
  });
}
