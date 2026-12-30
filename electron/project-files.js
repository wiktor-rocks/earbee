// Project files (.ebee) on the main-process side: reading, writing, and
// finding the media they belong to. What a project file is, is in
// src/project/format.js (shared with the page); what goes in its sections
// is the page's business (src/features/project/).
//
// The page reaches this through the preload (window.earbee.project):
//   register-media  a media file the user opened (the preload finds its path
//                   from the File itself), so a project can link to it;
//                   answers its URL, as a download's (media-files.js)
//   open            a project file the user dropped or chose (path from the
//                   File, again). Its media is served by URL: a slice of the
//                   project when it's inside, else the linked file, looked
//                   for next to the project first (where it was relative to
//                   it), then where it was; if it's in neither, the user is
//                   asked where it is. On Windows, a place on another
//                   computer is asked about before it's looked at: looking
//                   already signs in there (mediaCandidates).
//   save            the header the page sends, plus the media's bytes when
//                   it goes inside, then the sections' binary data (blobs:
//                   src/project/format.js), written to a temporary file then
//                   renamed over the target, so a crash never leaves half a
//                   file. With no path yet, the native Save dialog asks for one.
//                   With one, it must be a project this window opened or
//                   saved (ownProjects, below).
//                   Opening, each blob is served by URL, as the media is.
//   choose          File › Open in a Mac's menu bar (app-menu.js): the native
//                   Open dialog, shown here. It keeps the file chosen for
//                   that window and answers only its name, so the page can
//                   ask about unsaved changes before anything is opened.
//   open-chosen     then opens it, once: a project as `open` does, else the
//                   song or video's URL (as a recent file's, recent-files.js).
//   confirm         Save / Don't save / Cancel, before unsaved changes are lost.
//   dirty, close    whether the page has unsaved changes, for guardClose().
//
// The media the page plays is always named by the URL it got from here
// or from a download, never by a path the page sends. The page does send
// the path of the project it saves to, but only one it was given by
// opening or saving it: the main process remembers those, for each window,
// and saves nowhere else. So a page that went wrong (a bug, or a page taken
// over through a flaw in the browser) can't write over any other file.
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const project = require("../src/project/format.js");
const { sliceSize } = require("./media-files");
const { networkHost, pathKey } = require("./paths");

const HEADER_CHUNK = 64 * 1024;

/**
 * The header of the project file at `file` and where its media starts
 * (null if it isn't inside). Reads only as far as the header.
 * @param {string} file
 * @returns {Promise<{ text: string, mediaOffset: number | null, fileSize: number }>}
 */
async function readHeader(file) {
  const handle = await fs.promises.open(file, "r");
  try {
    const fileSize = (await handle.stat()).size;
    const chunks = [];
    let read = 0;
    while (read < Math.min(fileSize, project.MAX_HEADER_BYTES)) {
      const chunk = Buffer.alloc(Math.min(HEADER_CHUNK, project.MAX_HEADER_BYTES - read));
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, read);
      if (bytesRead === 0) break;
      const end = project.findHeaderEnd(chunk.subarray(0, bytesRead));
      if (end !== -1) {
        chunks.push(chunk.subarray(0, end));
        return { text: Buffer.concat(chunks).toString("utf8"), mediaOffset: read + end + 1, fileSize };
      }
      chunks.push(chunk.subarray(0, bytesRead));
      read += bytesRead;
    }
    if (read < fileSize) throw new project.ProjectFormatError("This isn't a EarBee project.");
    return { text: Buffer.concat(chunks).toString("utf8"), mediaOffset: null, fileSize };
  } finally {
    await handle.close();
  }
}

/**
 * Where a linked project's media may be, in the order to try: where it was
 * relative to the project (the two moved together), then where it was.
 *
 * `elsewhere`: those on another computer (Windows' \\nas\…) than the
 * project's own, which aren't tried without asking: Windows offers the
 * user's sign-in to whatever computer a path names, and a project somebody
 * sent can name theirs.
 * @param {string} projectFile
 * @param {import("../src/project/format.js").ProjectMedia} media
 * @param {NodeJS.Platform} [platform]
 * @returns {{ here: string[], elsewhere: { file: string, host: string }[] }}
 */
function mediaCandidates(projectFile, media, platform = process.platform) {
  const system = platform === "win32" ? path.win32 : path.posix;
  const folder = system.dirname(projectFile);
  const candidates = [];
  if (media.relativePath) candidates.push(system.resolve(folder, media.relativePath));
  if (media.path && system.isAbsolute(media.path)) candidates.push(media.path);
  // Last, a file of the same name next to the project.
  candidates.push(system.join(folder, system.basename(media.name)));

  const own = networkHost(projectFile, platform);
  const here = [];
  const elsewhere = [];
  for (const file of new Set(candidates)) {
    const host = networkHost(file, platform);
    if (host === null || (host && host === own)) here.push(file);
    else if (host) elsewhere.push({ file, host }); // ("": a device, never a song)
  }
  return { here, elsewhere };
}

async function isFile(file) {
  try {
    return (await fs.promises.stat(file)).isFile();
  } catch {
    return false;
  }
}

/** The target with the .ebee extension. @param {string} file */
const withExtension = (file) => (project.isProjectName(file) ? file : `${file}.${project.PROJECT_EXTENSION}`);

/** The name a new project is offered under: the media's, as .ebee. @param {string} name */
const projectNameFor = (name) => `${path.parse(name).name || "Untitled"}.${project.PROJECT_EXTENSION}`;

// Renames `from` over `to`. On Windows a file still open for reading (the
// page reading the media inside the old project) can't be replaced at
// once, so it is retried for a moment.
async function replaceFile(from, to) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fs.promises.rename(from, to);
    } catch (error) {
      if (attempt >= 20 || !["EPERM", "EBUSY", "EACCES"].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}

/**
 * @typedef {object} ProjectDialogs The native dialogs, passed in (the tests answer them themselves).
 * @property {(sender: any, defaultPath: string) => Promise<string | null>} save Save as: a path, or null if canceled.
 * @property {(sender: any, name: string, defaultPath: string) => Promise<string | null>} locate Where a missing media file is, or null.
 * @property {(sender: any, name: string, host: string) => Promise<"look" | "choose" | "cancel">} [network] The
 *   media is on another computer, `host`: look there, choose the file, or don't open.
 * @property {(sender: any, name: string) => Promise<"save" | "discard" | "cancel">} confirm Unsaved changes: what to do.
 * @property {(sender: any) => Promise<string | null>} [choose] Open: a song, video or project, or null if canceled.
 */

/**
 * @param {object} options
 * @param {ReturnType<typeof import("./media-files").createMediaFiles>} options.mediaFiles
 * @param {ProjectDialogs} options.dialogs
 * @param {string} [options.appVersion]
 * @param {NodeJS.Platform} [options.platform] Whose paths the projects name (the tests: Windows').
 */
function createProjectFiles({ mediaFiles, dialogs, appVersion, platform = process.platform }) {
  let saving = /** @type {Promise<unknown>} */ (Promise.resolve()); // the save going, if any (save())

  // The projects each window (its webContents) has opened or saved, as
  // pathKey()s: the only files save() writes to without asking. More than
  // one, so a page that kept its project after another failed to open
  // can still save it. Gone with the window (a WeakMap).
  /** @type {WeakMap<object, Set<string>>} */
  const ownProjects = new WeakMap();
  const own = (sender, file) => {
    if (!ownProjects.has(sender)) ownProjects.set(sender, new Set());
    ownProjects.get(sender)?.add(pathKey(file));
  };
  const isOwn = (sender, file) => ownProjects.get(sender)?.has(pathKey(file)) === true;

  // The media `mediaUrl` names, and whether a project can link to it.
  function sourceOf(mediaUrl, embed) {
    const source = mediaFiles.lookup(mediaUrl);
    if (!source) throw new Error("The song or video being played isn't one the project can name.");
    const linkable = source.offset === 0 && source.size === null;
    if (!embed && !linkable)
      throw new project.ProjectFormatError(
        "This song or video is inside its project, so a new project must have it inside too.",
      );
    return { source, linkable };
  }

  /**
   * @param {{ file: string, mediaUrl: string, embed: boolean, duration: number, sections: object }} request
   */
  async function saveNow({ file: target, mediaUrl, embed, duration, sections }) {
    // Looked up now, in its turn: a save before it may have moved the media.
    const { source, linkable } = sourceOf(mediaUrl, embed);
    if (path.resolve(target) === path.resolve(source.path) && linkable)
      throw new project.ProjectFormatError("A project can't be saved over its own song or video.");

    const size = await sliceSize(source);
    const media = {
      name: source.name,
      path: embed ? null : source.path,
      relativePath: embed ? null : path.relative(path.dirname(target), source.path),
      size,
      duration,
      embedded: embed,
    };
    // The sections' binary data goes after the media, each at its place.
    const { sections: plain, blobs } = project.extractBlobs(sections);
    let at = embed ? size : 0;
    const places = Object.fromEntries(
      blobs.map(({ id, bytes }) => {
        const place = { offset: at, size: bytes.byteLength };
        at += bytes.byteLength;
        return [id, place];
      }),
    );
    const header = project.serializeProject({ media, sections: plain, blobs: places, appVersion });
    const headerBytes = Buffer.from(header, "utf8");

    const temporary = `${target}.${process.pid}-${Date.now()}.tmp`;
    try {
      await fs.promises.writeFile(temporary, headerBytes);
      if (embed || blobs.length) await fs.promises.appendFile(temporary, Buffer.from([project.MEDIA_SEPARATOR]));
      if (embed && size > 0) {
        await pipeline(
          fs.createReadStream(source.path, { start: source.offset, end: source.offset + size - 1 }),
          fs.createWriteStream(temporary, { flags: "a" }),
        );
      }
      for (const { bytes } of blobs) await fs.promises.appendFile(temporary, bytes);
      await replaceFile(temporary, target);
    } catch (error) {
      await fs.promises.rm(temporary, { force: true });
      throw error;
    }
    // The page goes on reading its media by the same URL; once it's
    // inside the new file, from there (the old one may have been replaced).
    // Then it is only inside a project, and a later save can't link to it.
    if (embed) mediaFiles.update(mediaUrl, { path: target, offset: headerBytes.length + 1, size, name: source.name });
    // Either way, it's this project's song or video now (the last session,
    // session-store.js, comes back to the project).
    mediaFiles.belongsTo(mediaUrl, target);
    return { ok: true, path: target, name: path.basename(target), embedded: embed, linkable: linkable && !embed };
  }

  async function findLinkedMedia(sender, projectFile, media) {
    const { here, elsewhere } = mediaCandidates(projectFile, media, platform);
    for (const file of here) if (await isFile(file)) return { file, relinked: false };
    // Each other computer named is asked about once.
    for (const host of new Set(elsewhere.map((place) => place.host))) {
      const choice = (await dialogs.network?.(sender, media.name, host)) ?? "choose";
      if (choice === "cancel") return null;
      if (choice !== "look") break;
      for (const place of elsewhere)
        if (place.host === host && (await isFile(place.file))) return { file: place.file, relinked: false };
    }
    const located = await dialogs.locate(sender, media.name, path.dirname(projectFile));
    if (!located) return null;
    return { file: located, relinked: true };
  }

  return {
    /**
     * Opens the project at `file`: its sections, and its media's URL.
     * @param {any} sender
     * @param {string} file
     */
    async open(sender, file) {
      if (!project.isProjectName(file)) throw new project.ProjectFormatError("This isn't a EarBee project.");
      const header = await readHeader(file);
      const { media, sections: saved, blobs } = project.parseProject(header.text);
      const payload = header.mediaOffset; // where the media and blobs start
      // Each blob, as a slice of the project to read it from.
      const sections = project.attachBlobs(saved, (id) => {
        const place = blobs[id];
        if (!place || payload === null || payload + place.offset + place.size > header.fileSize) return null;
        return {
          url: mediaFiles.share(file, { offset: payload + place.offset, size: place.size, name: id }),
          size: place.size,
        };
      });
      const opened = { ok: true, path: file, name: path.basename(file), sections, embedded: media.embedded };
      own(sender, file);
      // The media inside is served as a slice of the project; a linked file whole.
      if (media.embedded) {
        if (payload === null)
          throw new project.ProjectFormatError("This project should have its song or video inside, but it's missing.");
        // With blobs after it, the media ends at its size; before blobs, at the end of the file.
        const size = Object.keys(blobs).length ? media.size : header.fileSize - payload;
        const slice = { offset: payload, size, name: media.name, project: file };
        const url = mediaFiles.share(file, slice);
        return { ...opened, media: { name: media.name, url }, linkable: false, relinked: false };
      }
      const found = await findLinkedMedia(sender, file, media);
      if (!found) return { ok: false, canceled: true };
      const name = path.basename(found.file);
      return {
        ...opened,
        media: { name, url: mediaFiles.share(found.file, { project: file }) },
        linkable: true,
        relinked: found.relinked,
      };
    },

    /**
     * Writes a project, after any other save still going (one at a time,
     * whichever window asks: a save reads the media from where the one
     * before may have just moved it). `mediaUrl` names the media being
     * played (from share()); `file` is where to write, or null to ask,
     * which is done first, so a Save dialog left open holds up no other
     * window's saves. A `file` given must be a project this window opened
     * or saved (ownProjects).
     * @param {any} sender
     * @param {{ file: string | null, mediaUrl: string, embed: boolean, duration: number, sections: object }} request
     */
    async save(sender, request) {
      let file = request.file;
      if (file && (!project.isProjectName(file) || !isOwn(sender, file)))
        throw new project.ProjectFormatError("EarBee can only save over the project that's open. Use Save as.");
      if (!file) {
        const { source } = sourceOf(request.mediaUrl, request.embed);
        const chosen = await dialogs.save(sender, path.join(path.dirname(source.path), projectNameFor(source.name)));
        if (!chosen) return { ok: false, canceled: true };
        file = withExtension(chosen);
      }
      const turn = saving.then(() => saveNow({ ...request, file }));
      saving = turn.catch(() => {});
      const saved = await turn;
      own(sender, saved.path);
      return saved;
    },
  };
}

// Answers the page: { ok: true, … } or { ok: false, error }.
async function answer(work) {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof project.ProjectFormatError) && error?.code !== "ENOENT")
      console.error("Project file failed:", error);
    const message =
      error?.code === "ENOENT"
        ? "That file isn't there any more."
        : error?.code === "EACCES" || error?.code === "EPERM"
          ? "EarBee isn't allowed to write there."
          : String(error?.message ?? error);
    return { ok: false, error: message };
  }
}

/**
 * Answers the preload (see preload.js).
 * @param {import("electron").IpcMain} ipcMain
 * @param {ReturnType<typeof createProjectFiles>} projectFiles
 * @param {object} options
 * @param {ReturnType<typeof import("./media-files").createMediaFiles>} options.mediaFiles
 * @param {ProjectDialogs} options.dialogs
 * @param {Map<number, { dirty: boolean, name: string }>} options.state Each page's unsaved state, by webContents id.
 * @param {ReturnType<typeof import("./recent-files").createRecentFiles>} options.recentFiles A saved project goes on its list.
 * @param {(sender: any, file: string) => Promise<any>} [options.open] Opens a project: projectFiles.open, or
 *   that with more (main.js: the last session's kept changes).
 * @param {(file: string) => void} [options.mediaKept] A project saved linking to the media at `file`.
 */
function handleProjects(
  ipcMain,
  projectFiles,
  { mediaFiles, dialogs, state, recentFiles, open = projectFiles.open, mediaKept = () => {} },
) {
  ipcMain.handle("project:register-media", async (_event, file) =>
    answer(async () => {
      if (typeof file !== "string" || !path.isAbsolute(file) || !(await isFile(file)))
        return { ok: false, error: "Not a file." };
      return { ok: true, url: mediaFiles.share(file) };
    }),
  );
  ipcMain.handle("project:open", (event, file) => answer(() => open(event.sender, String(file ?? ""))));
  // File › Open: the dialog first, then (the page asks about unsaved changes
  // in between) opening what it chose. The path comes from the dialog, here,
  // never from the page; it waits in `chosen`, by window, until opened.
  /** @type {Map<number, string>} */
  const chosen = new Map();
  const watched = new WeakSet(); // windows whose closing forgets their choice
  ipcMain.handle("project:choose", (event) =>
    answer(async () => {
      const { sender } = event;
      chosen.delete(sender.id);
      const file = dialogs.choose ? await dialogs.choose(sender) : null;
      if (!file) return { ok: false, canceled: true };
      if (!watched.has(sender)) {
        watched.add(sender);
        sender.once?.("destroyed", () => chosen.delete(sender.id));
      }
      chosen.set(sender.id, file);
      return { ok: true, name: path.basename(file) };
    }),
  );
  ipcMain.handle("project:open-chosen", (event) =>
    answer(async () => {
      const file = chosen.get(event.sender.id);
      chosen.delete(event.sender.id);
      if (!file) return { ok: false, error: "Nothing was chosen." };
      if (project.isProjectName(path.basename(file))) return open(event.sender, file);
      if (!(await isFile(file))) return { ok: false, error: "Not a file." };
      return { ok: true, media: { name: path.basename(file), url: mediaFiles.share(file) } };
    }),
  );
  ipcMain.handle("project:save", (event, request) =>
    answer(async () => {
      // The media as it is before the save (put inside, it's the project after).
      const source = mediaFiles.lookup(String(request?.mediaUrl ?? ""));
      const saved = await projectFiles.save(event.sender, {
        file: typeof request?.file === "string" && path.isAbsolute(request.file) ? request.file : null,
        mediaUrl: String(request?.mediaUrl ?? ""),
        embed: request?.embed === true,
        duration: Number(request?.duration) || 0,
        sections: request?.sections && typeof request.sections === "object" ? request.sections : {},
      });
      if (saved.ok) recentFiles.add("projects", saved.path);
      // A project links to it now: kept (main.js: an unsaved download no more).
      if (saved.ok && !saved.embedded && source) mediaKept(source.path);
      return saved;
    }),
  );
  ipcMain.handle("project:confirm", (event, name) => dialogs.confirm(event.sender, String(name ?? "")));
  ipcMain.on("project:dirty", (event, dirty, name) => {
    state.set(event.sender.id, { dirty: dirty === true, name: String(name ?? "") });
  });
}

/**
 * Before `win` closes with unsaved changes: Save / Don't save / Cancel.
 * Save asks the page to save, which closes the window once it has
 * ("project:close"), or says it couldn't ("project:save-failed"), which
 * asks again, so a project that can't be saved can still be closed with
 * Don't save. Cancel keeps it open. Don't save calls `onDiscard` first
 * (the last session forgets what was thrown away: session-store.js).
 *
 * And first, while something that closing would stop is still running
 * (`busy`: Stems (src/features/stems/), a separation or the model's
 * download): close anyway, or keep it running. Closing anyway goes on to
 * the unsaved changes; the window closing is what stops it.
 * @param {import("electron").BrowserWindow} win
 * @param {object} options
 * @param {import("electron").IpcMain} options.ipcMain
 * @param {ProjectDialogs & { confirmBusy?: (sender: any, what: string) => Promise<boolean> }} options.dialogs
 * @param {Map<number, { dirty: boolean, name: string }>} options.state
 * @param {(contents: any) => string | null} [options.busy] What is running for this page, or null.
 * @param {() => boolean} [options.autosave] Whether projects save themselves (Settings › General):
 *   then a project with unsaved changes is saved without asking (a song not
 *   yet a project still asks), unless that save fails.
 * @param {(contents: any) => void} [options.onDiscard] The user chose Don't save.
 */
function guardClose(win, { ipcMain, dialogs, state, busy = () => null, autosave = () => false, onDiscard = () => {} }) {
  const contents = win.webContents;
  const id = contents.id;
  let asking = false;
  let leaving = false; // everything asked: the next close goes through
  // A reload starts the page afresh: nothing unsaved.
  contents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) state.delete(id);
  });
  win.on("closed", () => state.delete(id));
  const leave = () => {
    leaving = true;
    win.close();
  };
  // Save / Don't save / Cancel (`askFirst` false: Save, without asking).
  async function decide(name, askFirst) {
    const choice = askFirst ? await dialogs.confirm(contents, name) : "save";
    if (choice === "save") contents.send("project:save-then-close");
    else if (choice === "discard") {
      state.delete(id);
      // The window closes whatever happens to the last session (a file
      // held by a virus scanner): Don't save always leaves.
      try {
        onDiscard(contents);
      } catch (error) {
        console.warn("Couldn't forget the last session's changes:", error);
      }
      leave();
    }
  }
  win.on("close", async (event) => {
    if (leaving) return;
    const running = busy(contents);
    const page = state.get(id);
    if (!running && !page?.dirty) return;
    event.preventDefault();
    if (asking) return;
    asking = true;
    try {
      if (running && !(await dialogs.confirmBusy?.(contents, running))) return;
      if (!page?.dirty) return leave();
      await decide(page.name, !(autosave() && page.name));
    } finally {
      asking = false;
    }
  });
  const close = (event) => {
    if (event.sender !== contents) return;
    state.delete(id);
    leave();
  };
  // The page couldn't save: ask, whether or not it was asked before.
  const saveFailed = async (event) => {
    if (event.sender !== contents || asking || leaving) return;
    asking = true;
    try {
      await decide(state.get(id)?.name ?? "", true);
    } finally {
      asking = false;
    }
  };
  ipcMain.on("project:close", close);
  ipcMain.on("project:save-failed", saveFailed);
  win.on("closed", () => {
    ipcMain.removeListener("project:close", close);
    ipcMain.removeListener("project:save-failed", saveFailed);
  });
}

module.exports = {
  createProjectFiles,
  handleProjects,
  guardClose,
  readHeader,
  mediaCandidates,
  projectNameFor,
  answer,
  isFile,
};
