/* =====================================================================
 * SETTINGS › ABOUT
 * A tab of the Settings dialog that isn't a setting (like Notifications):
 * EarBee itself, from src/core/about.js.
 *   - The bee, the name, what EarBee is, and its version.
 *   - Version and system (from the main process, as a copied log starts),
 *     with Copy, for a bug report or a question.
 *   - Links: earbee.org, the source code, the release notes What's new
 *     names, the contact address, and Report a bug….
 *   - Built with: what EarBee is built on, as THIRD_PARTY_NOTICES.md lists
 *     it, each name a link to its site; then all the notices.
 *   - The licence.
 * The main process opens every link, by its name (open-link.js); outside
 * Electron they're plain text. One that couldn't be opened says so right
 * under it: a message in the window's corner would be behind this dialog.
 * ===================================================================== */

import { CONTACT_EMAIL, CREDITS, LICENCE, TAGLINE } from "../core/about.js";
import { WHATS_NEW } from "../core/whats-new.js";
import { element, guarded, onClick } from "../ui/dom.js";
import { appInfoLine, copyText } from "./notification-log.js";
import { canOpenLinks, openLink } from "./open-link.js";
import { reportBugButton } from "./report-bug.js";

const SYSTEMS = { linux: "Linux", win32: "Windows", darwin: "macOS" };

/** @type {{ appInfo?: () => Promise<any> } | undefined} */
const bridge = /** @type {any} */ (window).earbee;

/**
 * A link the main process opens (src/core/about.js's linkFor names it);
 * plain text where nothing can open it.
 * @param {string} name @param {string} text
 */
function link(name, text) {
  if (!canOpenLinks) return element("span", {}, text);
  const button = element("button", { type: "button", className: "link-button" }, text);
  button.dataset.link = name;
  onClick(button, async () => {
    const failed = await openLink(name);
    button.closest(".settings-panel").querySelector(".about-link-failed")?.remove();
    if (failed)
      button.closest("li, p").append(element("span", { className: "about-link-failed", role: "alert" }, failed));
  });
  return button;
}

/** A card with a heading, like a setting's. @param {string} title @param {...(Node | string)} children */
const card = (title, ...children) =>
  element(
    "div",
    { className: "pref-field about-card" },
    element("div", { className: "pref-head" }, element("span", { className: "pref-label" }, title)),
    ...children,
  );

/**
 * The tab's panel.
 * @param {string} id the panel's id (the tab points at it)
 */
export function buildAbout(id) {
  const version = element("p", { className: "about-version" });
  const head = element(
    "div",
    { className: "pref-field about-head" },
    element("img", { className: "about-logo", src: "assets/logo.webp", alt: "" }),
    element(
      "div",
      {},
      element("h3", { className: "about-name" }, "Ear", element("b", {}, "Bee")),
      element("p", { className: "about-tagline" }, TAGLINE),
      version,
    ),
  );

  // Version and system, filled in once the main process answers.
  const rows = element("dl", { className: "about-system" });
  const copy = element("button", { type: "button", className: "small about-copy" }, "Copy");
  copy.title = "EarBee's version and your system, as one line, for a bug report or a question";
  onClick(copy, async () => {
    await copyText(await appInfoLine());
    copy.textContent = "Copied";
    setTimeout(() => (copy.textContent = "Copy"), 1500);
  });
  const system = card("Version and system", rows);
  system.querySelector(".pref-head").append(copy);
  guarded(async () => {
    const info = await bridge?.appInfo?.();
    if (!info) {
      system.hidden = true;
      return;
    }
    version.textContent = `Version ${info.version}`;
    const row = (/** @type {string} */ term, /** @type {string} */ value) => [
      element("dt", {}, term),
      element("dd", {}, value),
    ];
    rows.append(
      ...row("EarBee", info.version),
      ...row("System", `${SYSTEMS[info.platform] ?? info.platform} ${info.osRelease} (${info.arch})`),
      ...row("Electron", info.electron),
      ...row("Chromium", info.chrome),
    );
  })();

  const report = reportBugButton(); // null in a plain browser
  const links = card(
    "Links",
    element(
      "ul",
      { className: "about-links" },
      element("li", {}, link("website", "earbee.org"), " · the website, with the downloads and the blog"),
      element("li", {}, link("source", "The source code on GitHub")),
      element("li", {}, link("release-notes", `Release notes for ${WHATS_NEW.version}`)),
      element(
        "li",
        {},
        "Questions, ideas, problems: ",
        link("email", CONTACT_EMAIL),
        ...(report ? [" or ", report] : []),
      ),
    ),
  );

  const credits = card(
    "Built with",
    element("p", { className: "pref-help" }, "EarBee is built on these, each under its own licence."),
    element(
      "ul",
      { className: "about-credits" },
      ...CREDITS.map((credit) =>
        element(
          "li",
          {},
          element(
            "span",
            { className: "about-credit-name" },
            link(`credit:${credit.id}`, credit.name),
            ...(credit.by ? [element("span", { className: "about-credit-by" }, ` by ${credit.by}`)] : []),
          ),
          element("span", { className: "about-credit-what" }, `${credit.usedFor} · ${credit.licence}`),
        ),
      ),
    ),
    element("p", { className: "about-more" }, link("notices", "All the notices")),
  );

  const licence = card(
    "Licence",
    element(
      "p",
      { className: "about-text" },
      `EarBee is free and open source, under the ${LICENCE.name}. ${LICENCE.copyright}.`,
    ),
    element("p", { className: "about-more" }, link("licence", "Read the licence")),
  );

  return element("section", { className: "settings-panel", id }, head, system, links, credits, licence);
}
