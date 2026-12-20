/* =====================================================================
 * WHAT'S NEW
 * A card on the welcome screen, under the drop area, that says what this
 * version brings (src/core/whats-new.js, bundled with the app: no
 * network): "What's new in 0.5.0", the owner's note (when there is one),
 * one line per change, then "Tell me…" (Report a bug's dialog: an email
 * or a GitHub issue) and "All changes…" (the release notes of the version it names, in
 * the browser, opened by the main process: app:open-link, "release-notes").
 *
 * It shows until its ✕ puts it away; then "What's new" in the welcome
 * screen's corner brings it back. Closing it remembers the version
 * (localStorage, "whatsNewClosed"), so the next version's card shows again.
 * Outside Electron, "Tell me…" and "All changes…" stay hidden.
 * ===================================================================== */

import { WHATS_NEW } from "../core/whats-new.js";
import { $, element, onClick } from "../ui/dom.js";
import { readStored, store } from "../ui/storage.js";
import { canReportBug, reportBugFrom } from "./report-bug.js";

const CLOSED_KEY = "whatsNewClosed";

export function bindWhatsNew() {
  const card = $("welcomeNews");
  const reopen = $("welcomeNewsButton");
  const close = $("welcomeNewsClose");
  /** @type {{ openLink?: (name: string) => Promise<boolean> } | undefined} */
  const bridge = /** @type {any} */ (window).earbee;

  $("welcomeNewsTitle").textContent = `What's new in ${WHATS_NEW.version}`;
  const note = $("welcomeNewsNote");
  note.textContent = WHATS_NEW.note.trim();
  note.hidden = !note.textContent;
  $("welcomeNewsList").replaceChildren(...WHATS_NEW.items.map((item) => element("li", {}, item)));

  // The foot: what this window can open.
  const canOpenNotes = Boolean(bridge?.openLink);
  $("welcomeNewsTell").hidden = !canReportBug;
  $("welcomeNewsAll").hidden = !canOpenNotes;
  $("welcomeNewsSep").hidden = !(canReportBug && canOpenNotes);
  onClick($("welcomeNewsReport"), () => reportBugFrom($("welcomeNewsReport")));
  onClick($("welcomeNewsAll"), () => bridge.openLink("release-notes"));

  /** @param {boolean} shown */
  function show(shown) {
    card.hidden = !shown;
    reopen.hidden = shown;
  }
  onClick(close, () => {
    store(CLOSED_KEY, WHATS_NEW.version);
    show(false);
    reopen.focus();
  });
  onClick(reopen, () => {
    store(CLOSED_KEY, "");
    show(true);
    close.focus();
  });
  show(readStored(CLOSED_KEY) !== WHATS_NEW.version);
}
