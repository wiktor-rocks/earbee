// Stem separation, the main process's part (the page's is
// src/features/stems/): the model's file (model-file.js) and the utility
// process that separates one song (process.js). The song and its stems
// don't pass through here: the page's stems worker and the process talk
// over a message channel made here, one end to each.
//
//   handleStems(ipcMain, { utilityProcess, MessageChannelMain, userData, devCopy?, fetch?, supported? })
//     "stems:model"     → { ready, bytes, supported }: whether the model is there, its
//                         size, and whether this system can run it (no ONNX Runtime on
//                         an Intel Mac: ../onnx-runtime.js; the page then has no Stems)
//     "stems:download"  → { ok: true } | { ok: false, canceled?, error }: fetches it,
//                         sending "stems:progress" { fraction } meanwhile
//     "stems:start"     → { ok: true } | { ok: false, error }: starts a process,
//                         then sends the page "stems:port" with its end of the channel
//     "stems:cancel"    stops the download or the process
//   → { stop, busy(contents) }  busy: "separate" or "download" while one runs
//     for that page, else null (closing its window asks first: guardClose
//     in project-files.js)
//   The process exits once the page has the stems (it says "close"); if it
//   stops before that, the page gets "stems:stopped" { error }. One song at
//   a time: starting another stops the one before, and the page reloading,
//   closing or crashing stops it too.
const path = require("path");
const { forwardStderr, UTILITY_STDIO } = require("../main-log");
const { createModelFile, ModelFileError } = require("./model-file");
const { onnxRuntimeAvailable } = require("../onnx-runtime");

const SCRIPT = path.join(__dirname, "process.js");

function handleStems(
  ipcMain,
  { utilityProcess, MessageChannelMain, userData, devCopy = null, fetch, supported = onnxRuntimeAvailable() },
) {
  const modelFile = createModelFile({ userData, devCopy, fetch });
  let job = null; // { child, sender, closing } while a process runs
  let download = null; // { abort: AbortController, sender }, while downloading

  function stop() {
    const stopping = job;
    job = null;
    stopping?.child.kill();
  }

  ipcMain.handle("stems:model", () => ({ ...modelFile.status(), supported }));

  ipcMain.handle("stems:download", async (event) => {
    const abort = new AbortController();
    download = { abort, sender: event.sender };
    const send = (fraction) => !event.sender.isDestroyed() && event.sender.send("stems:progress", { fraction });
    try {
      await modelFile.download(send, abort.signal);
      return { ok: true };
    } catch (error) {
      if (!(error instanceof ModelFileError)) console.error("The stem model's download failed:", error);
      return {
        ok: false,
        canceled: Boolean(error?.canceled),
        error: error instanceof ModelFileError ? error.message : `The download failed: ${error?.message ?? error}`,
      };
    } finally {
      download = null;
    }
  });

  ipcMain.handle("stems:start", (event) => {
    const model = modelFile.path();
    if (!model) return { ok: false, error: "The stem model isn't there yet." };
    stop();
    const sender = event.sender;
    // stderr piped (except on Windows): its warnings go to the page's log
    // too (main-log.js).
    const child = utilityProcess.fork(SCRIPT, [model], {
      serviceName: "EarBee stem separation",
      stdio: UTILITY_STDIO,
    });
    forwardStderr(child, "Stems");
    const started = { child, sender };
    job = started;
    // The page reloading, closing or crashing: nobody wants the stems any
    // more, so the process stops at once (it doesn't notice by itself:
    // measured, it ran on to the end of the song).
    const pageGone = () => job === started && stop();
    const navigated = (details) => details?.isMainFrame && !details.isSameDocument && pageGone();
    sender.on("did-start-navigation", navigated);
    sender.on("render-process-gone", pageGone);
    sender.on("destroyed", pageGone);
    child.on("exit", (code) => {
      if (!sender.isDestroyed()) {
        sender.off("did-start-navigation", navigated);
        sender.off("render-process-gone", pageGone);
        sender.off("destroyed", pageGone);
      }
      // Stopped here (cancelled, another song, the page gone): nobody to tell.
      if (job !== started) return;
      job = null;
      if (code !== 0 && !sender.isDestroyed()) {
        sender.send("stems:stopped", { error: `Separating the stems stopped (${code}).` });
      }
    });
    const { port1, port2 } = new MessageChannelMain();
    child.postMessage({ type: "port" }, [port1]);
    sender.postMessage("stems:port", null, [port2]);
    return { ok: true };
  });

  ipcMain.handle("stems:cancel", () => {
    download?.abort.abort();
    stop();
  });

  /** @param {any} contents */
  const busy = (contents) =>
    job?.sender === contents ? "separate" : download?.sender === contents ? "download" : null;
  return { stop, busy };
}

module.exports = { handleStems };
