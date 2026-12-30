// The app's own links (src/core/about.js's linkFor: earbee.org, the release
// notes, a credit's page…), for Settings › About and What's new. The main
// process opens each by its name (app:open-link), in the browser or the
// mail app. One that couldn't be opened isn't silent: what to say, with the
// address to go to by hand, is the answer.

import { CONTACT_EMAIL, linkFor } from "../core/about.js";

/** @type {{ openLink?: (name: string) => Promise<boolean> } | undefined} */
const bridge = /** @type {any} */ (window).earbee;

/** Whether links can be opened (not in a plain browser). */
export const canOpenLinks = Boolean(bridge?.openLink);

/**
 * Opens the link called `name`.
 * @param {string} name
 * @returns {Promise<string>} "" once it's open, else what to tell the user.
 */
export async function openLink(name) {
  if (await bridge.openLink(name)) return "";
  return name === "email"
    ? `Couldn't open your mail app. Write to ${CONTACT_EMAIL}.`
    : `Couldn't open your browser. Go to ${linkFor(name)}.`;
}
