// What the page may do, beyond what its sandbox and Content-Security-Policy
// already allow (main.js, "Security"; the tests' harness does the same).
//
// Messages: only EarBee's own page talks to the main process. Every handler
// in electron/ is registered through this stand-in for ipcMain, which first
// checks who sent the message: the top frame of a window showing the app's
// index.html. Anything else (a frame of some other page, if one ever got
// in; a frame already gone) is refused: an invoke() rejects, a send() is
// dropped, and a sendSync() gets null rather than waiting. The page is
// loaded by paths.js's fileUrl, so its URL decodes back to index.html
// wherever the app is (a folder with a % in its name too).
//
// The page never loads anything but index.html (main.js: no navigating, and
// the only window it may open is the video window, which runs no script of
// its own), so this changes nothing for it. It's one more wall, for free.
//
// Permissions: the page asks for none but writing to the clipboard (the
// notification log's Copy) and locking the pointer (dragging a knob,
// src/ui/knob.js, which goes on past the screen's edge); everything else
// (the camera, the microphone, notifications, …) is refused. A refused request is logged, so one the app
// starts needing shows up in Settings › Notifications.
const { fileURLToPath } = require("url");
const { pathKey } = require("./paths");

/**
 * Whether `event` comes from the top frame of a page showing `pageFile`.
 * @param {any} event An IpcMainEvent or IpcMainInvokeEvent.
 * @param {string} pageFile The page's file (index.html), as a path.
 */
function fromPage(event, pageFile) {
  const frame = event?.senderFrame;
  if (!frame || frame.parent) return false;
  try {
    const url = new URL(frame.url);
    return url.protocol === "file:" && pathKey(fileURLToPath(url)) === pathKey(pageFile);
  } catch {
    return false;
  }
}

/**
 * `ipcMain`, but each message must come from the page (fromPage). Has what
 * the handlers use: handle, on and removeListener.
 * @param {import("electron").IpcMain} ipcMain
 * @param {string} pageFile
 * @returns {import("electron").IpcMain}
 */
function trustedIpc(ipcMain, pageFile) {
  /** @type {WeakMap<Function, Map<string, Function>>} each listener's guarded copy, by channel */
  const guardedCopies = new WeakMap();
  const refuse = (event, channel) =>
    console.warn(`Ignored "${channel}" from ${event?.senderFrame?.url || "a frame that has gone"}: not EarBee's page.`);

  const trusted = {
    handle(channel, handler) {
      ipcMain.handle(channel, (event, ...args) => {
        if (fromPage(event, pageFile)) return handler(event, ...args);
        refuse(event, channel);
        throw new Error("Not EarBee's page.");
      });
    },
    on(channel, listener) {
      const guarded = (event, ...args) => {
        if (fromPage(event, pageFile)) return listener(event, ...args);
        refuse(event, channel);
        event.returnValue = null; // a sendSync() isn't left waiting
      };
      if (!guardedCopies.has(listener)) guardedCopies.set(listener, new Map());
      guardedCopies.get(listener)?.set(channel, guarded);
      ipcMain.on(channel, guarded);
      return trusted;
    },
    removeListener(channel, listener) {
      const guarded = guardedCopies.get(listener)?.get(channel);
      if (guarded) {
        ipcMain.removeListener(channel, /** @type {any} */ (guarded));
        guardedCopies.get(listener)?.delete(channel);
      }
      return trusted;
    },
  };
  return /** @type {any} */ (trusted);
}

const ALLOWED_PERMISSIONS = new Set(["clipboard-sanitized-write", "pointerLock"]);

/**
 * Refuses the page every permission but ALLOWED_PERMISSIONS.
 * @param {import("electron").Session} session
 */
function limitPermissions(session) {
  session.setPermissionRequestHandler((_contents, permission, callback) => {
    const allowed = ALLOWED_PERMISSIONS.has(permission);
    if (!allowed) console.warn(`Refused the page's request for the "${permission}" permission.`);
    callback(allowed);
  });
  session.setPermissionCheckHandler((_contents, permission) => ALLOWED_PERMISSIONS.has(permission));
}

module.exports = { fromPage, limitPermissions, trustedIpc };
