// Leaving EarBee: what happens once its last window has closed.
//   Quitting    Everywhere but on a Mac, the last window closing quits. On a
//               Mac EarBee goes on without one, unless a quit was asked for
//               (Cmd+Q, logging out): a window that asks about unsaved
//               changes stops that quit, so it's remembered here, and goes
//               on once the last window has closed.
//   Updating    "Restart and update now" (updates.js) closes the windows,
//               then installs and starts the new EarBee. If that fails, a
//               window opens again, and says why.
//   Staying     Cancel in any window's question means none of it: both are
//               forgotten (stayed(), from guardClose in project-files.js).
//               So does a window opened meanwhile.

/**
 * @param {Pick<Electron.App, "on" | "quit" | "releaseSingleInstanceLock" | "requestSingleInstanceLock">} app
 * @param {object} options
 * @param {string} options.platform
 * @param {() => { restartPending: () => boolean, forgetRestart: () => void, restart: () => string | null } | null} options.updates
 * @param {(problem: string) => void} options.openAgain Opens a window that says why the update wasn't installed.
 * @returns {{ stayed: () => void }}
 */
function handleLeaving(app, { platform, updates, openAgain }) {
  let quitting = false;
  const stayed = () => {
    quitting = false;
    updates()?.forgetRestart();
  };
  app.on("before-quit", () => (quitting = true));
  app.on("browser-window-created", stayed);
  app.on("window-all-closed", () => {
    const update = updates();
    if (update?.restartPending()) {
      // The new one starts while this one is still quitting: it mustn't
      // find the lock held, or it would quit too.
      app.releaseSingleInstanceLock();
      const problem = update.restart();
      if (problem === null) return;
      app.requestSingleInstanceLock();
      return openAgain(problem);
    }
    if (quitting || platform !== "darwin") app.quit();
  });
  return { stayed };
}

module.exports = { handleLeaving };
