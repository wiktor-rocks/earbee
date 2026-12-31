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
//                   saved (ownProjects, below), and still the version it
//                   knows: changed since, in another window or by another
//                   program, the user is asked first (a save by itself,
//                   `quiet`, only says so).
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
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const project = require("../src/project/format.js");
const { NO_SPACE, diskProblem } = require("./fetch-file.js");
const mediaFile = require("./media-files");
const { networkHost, pathKey } = require("./paths");

const HEADER_CHUNK = 64 * 1024;

/**
 * The header of the project file at `file` and where its media starts
 * (null if it isn't inside). Reads only as far as the header.
 * @param {string} file
 * @returns {Promise<Header>}
 *
 * @typedef {{ text: string, mediaOffset: number | null, fileSize: number }} Header
 */
const readHeader = (file) => withFile(file, headerOf);

/**
 * @template T
 * @param {string} file
 * @param {(handle: fs.promises.FileHandle) => Promise<T>} work
 * @returns {Promise<T>}
 */
async function withFile(file, work) {
  const handle = await fs.promises.open(file, "r");
  try {
    return await work(handle);
  } finally {
    await handle.close();
  }
}

/** @param {fs.promises.FileHandle} handle @returns {Promise<Header>} */
async function headerOf(handle) {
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
}

/* ---------- Which version of a project a file is ---------- */

/**
 * `stamp`: the file's time and size (media-files.js). `header`: its header's
 * hash, which tells whether a file with another time really is another
 * version (a sync program may only have copied it back); null if it has none.
 * @typedef {{ stamp: string, size: number, header: string | null }} Version
 */

const hashOf = (text) => crypto.createHash("sha256").update(text).digest("hex");

/** The version of the project at `file` now; null if it isn't there. @param {string} file @returns {Promise<Version | null>} */
async function versionOf(file) {
  try {
    return await withFile(file, async (handle) => {
      const stats = await handle.stat();
      const header = await headerOf(handle).then(
        ({ text }) => hashOf(text),
        () => null,
      );
      return { stamp: mediaFile.stampOf(stats), size: stats.size, header };
    });
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/**
 * The version at `file` now, if it isn't `known`; null when it is, or there
 * is nothing there to lose.
 * @param {string} file
 * @param {Version} known
 */
async function changedSince(file, known) {
  const stats = await fs.promises.stat(file).catch(() => null);
  if (stats && mediaFile.stampOf(stats) === known.stamp) return null;
  const now = await versionOf(file);
  const same = now !== null && now.header !== null && now.header === known.header && now.size === known.size;
  return same ? null : now;
}

/* ---------- The media and blobs inside a project ---------- */

const MEDIA = Symbol("media");
/**
 * Where the media, if it's inside, and each blob are in a project file. Those
 * that would be past its end are left out.
 * @param {Header} header
 * @returns {Map<string | symbol, { offset: number, size: number }>}
 */
function partsOf({ text, mediaOffset, fileSize }) {
  const parts = new Map();
  if (mediaOffset === null) return parts;
  const { media, blobs } = project.parseProject(text);
  // With blobs after it, the media ends at its size; before blobs, at the end of the file.
  if (media.embedded)
    parts.set(MEDIA, {
      offset: mediaOffset,
      size: Object.keys(blobs).length ? media.size : fileSize - mediaOffset,
    });
  for (const [id, { offset, size }] of Object.entries(blobs))
    if (mediaOffset + offset + size <= fileSize) parts.set(id, { offset: mediaOffset + offset, size });
  return parts;
}

/**
 * How `part` of a project is told from what another version of the file has
 * there, and found in it (media-files.js, sliceCheck).
 * @param {fs.promises.FileHandle} handle
 * @param {string | symbol} part
 * @param {{ offset: number, size: number }} place
 */
const checkFor = (handle, part, place) =>
  mediaFile.sliceCheck(handle, place, async (changed) => {
    try {
      return partsOf(await headerOf(changed)).get(part) ?? null;
    } catch {
      return null; // not a project any more
    }
  });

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

async function isFolder(file) {
  try {
    return (await fs.promises.stat(file)).isDirectory();
  } catch {
    return false;
  }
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
 * @property {(sender: any, name: string) => Promise<"saveAs" | "replace" | "cancel" | null>} changed The project
 *   was changed since this window opened it: what to do.
 * @property {(sender: any, name: string) => Promise<boolean | null>} replace Save as, to a name typed without
 *   .ebee: whether to replace the project that has it.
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

  // The projects each window (its webContents) has opened or saved, by
  // pathKey(), and the version it knows: the only files save() writes to
  // without asking, while they are that version. More than one, so a page
  // that kept its project after another failed to open can still save it.
  // Gone with the window (a WeakMap).
  /** @type {WeakMap<object, Map<string, Version>>} */
  const ownProjects = new WeakMap();
  /** @param {object} sender @param {string} file @param {Version} version */
  const own = (sender, file, version) => {
    if (!ownProjects.has(sender)) ownProjects.set(sender, new Map());
    ownProjects.get(sender)?.set(pathKey(file), version);
  };
  /** @param {object} sender @param {string} file */
  const ownVersion = (sender, file) => ownProjects.get(sender)?.get(pathKey(file));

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

  // The media to copy into a project, open; or why it can't be.
  async function openToCopy(source) {
    try {
      return await mediaFile.open(source);
    } catch (error) {
      if (error instanceof mediaFile.SliceGoneError)
        throw new project.ProjectFormatError(
          `“${path.basename(source.path)}” was replaced by a version without the song or video that's open, so it can't be saved from here.`,
        );
      if (error.code !== "ENOENT") throw error;
      throw new project.ProjectFormatError(
        source.size === null
          ? `“${source.name}” isn't in ${path.dirname(source.path)} any more, so it can't go inside the project. Put it back, or use Save as to save a project that links to it.`
          : `“${path.basename(source.path)}”, which has the song or video inside, isn't in ${path.dirname(source.path)} any more. Put it back, then save again.`,
      );
    }
  }

  /**
   * Writes a project. `known`: the version of `file` to replace; if there's
   * another one there, nothing is written, and it's answered as `changed`.
   * Without `known`, whatever is there is replaced.
   * @param {{ file: string, mediaUrl: string, embed: boolean, duration: number, sections: object }} request
   * @param {Version} [known]
   */
  async function saveNow({ file: target, mediaUrl, embed, duration, sections }, known) {
    // Looked up now, in its turn: a save before it may have moved the media.
    const { source, linkable } = sourceOf(mediaUrl, embed);
    if (path.resolve(target) === path.resolve(source.path) && linkable)
      throw new project.ProjectFormatError("A project can't be saved over its own song or video.");

    // Open from here on: one version of it, whatever happens to the file.
    const copied = embed ? await openToCopy(source) : null;
    try {
      const changed = known && (await changedSince(target, known));
      if (changed) return { ok: false, changed };
      return await writeNow();
    } finally {
      await copied?.handle.close();
    }

    async function writeNow() {
      // (Only noted when the project links to it: a file that has gone is as it was opened.)
      const size = copied?.size ?? source.fileSize ?? 0;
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
        if (copied && size > 0) {
          await pipeline(
            copied.handle.createReadStream({ start: copied.offset, end: copied.offset + size - 1, autoClose: false }),
            fs.createWriteStream(temporary, { flags: "a" }),
          );
        }
        await copied?.handle.close(); // (it may be the file to replace: Windows needs it closed)
        for (const { bytes } of blobs) await fs.promises.appendFile(temporary, bytes);
        const place = { offset: headerBytes.length + 1, size };
        const written = await withFile(temporary, async (handle) => {
          const stats = await handle.stat();
          return {
            version: { stamp: mediaFile.stampOf(stats), size: stats.size, header: hashOf(header) },
            check: embed ? await checkFor(handle, MEDIA, place) : undefined,
          };
        });
        // Changed while this was being written: it stays.
        const changed = known && (await changedSince(target, known));
        if (changed) {
          await fs.promises.rm(temporary, { force: true });
          return { ok: false, changed };
        }
        await replaceFile(temporary, target);
        // The page goes on reading its media by the same URL; once it's
        // inside the new file, from there (the old one may have been replaced).
        // Then it is only inside a project, and a later save can't link to it.
        if (embed) mediaFiles.update(mediaUrl, { path: target, ...place, name: source.name, check: written.check });
        // Either way, it's this project's song or video now (the last session,
        // session-store.js, comes back to the project).
        mediaFiles.belongsTo(mediaUrl, target);
        return {
          saved: { ok: true, path: target, name: path.basename(target), embedded: embed, linkable: linkable && !embed },
          version: written.version,
        };
      } catch (error) {
        await fs.promises.rm(temporary, { force: true });
        if (error.code === "ENOENT" && !(await isFolder(path.dirname(target))))
          throw new project.ProjectFormatError(
            `The folder ${path.dirname(target)} isn't there any more. Use Save as to save the project somewhere else.`,
          );
        throw error;
      }
    }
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

  // Save as: where, from the native dialog. A name typed without .ebee gets
  // it here, after the dialog asked about replacing what has the name as
  // typed: so a project that has the full one is asked about here.
  async function askWhere(sender, request) {
    const { source } = sourceOf(request.mediaUrl, request.embed);
    let offered = path.join(path.dirname(source.path), projectNameFor(source.name));
    for (;;) {
      const typed = await dialogs.save(sender, offered);
      if (!typed) return null;
      const file = withExtension(typed);
      if (file === typed || !(await isFile(file)) || (await dialogs.replace(sender, path.basename(file)))) return file;
      offered = file;
    }
  }

  return {
    /**
     * Opens the project at `file`: its sections, and its media's URL.
     * @param {any} sender
     * @param {string} file
     */
    async open(sender, file) {
      if (!project.isProjectName(file)) throw new project.ProjectFormatError("This isn't a EarBee project.");
      const { header, parts, version } = await withFile(file, async (handle) => {
        const stats = await handle.stat();
        const header = await headerOf(handle);
        // The media and each blob inside, to serve as slices of the project.
        /** @type {Map<string | symbol, { offset: number, size: number, check: import("./media-files").SliceCheck }>} */
        const parts = new Map();
        for (const [part, place] of partsOf(header))
          parts.set(part, { ...place, check: await checkFor(handle, part, place) });
        return {
          header,
          parts,
          version: { stamp: mediaFile.stampOf(stats), size: stats.size, header: hashOf(header.text) },
        };
      });
      const { media, sections: saved } = project.parseProject(header.text);
      // Each blob, as a slice of the project to read it from.
      const sections = project.attachBlobs(saved, (id) => {
        const place = parts.get(id);
        return place ? { url: mediaFiles.share(file, { ...place, name: id }), size: place.size } : null;
      });
      const opened = { ok: true, path: file, name: path.basename(file), sections, embedded: media.embedded };
      own(sender, file, version);
      // The media inside is served as a slice of the project; a linked file whole.
      if (media.embedded) {
        const place = parts.get(MEDIA);
        if (!place)
          throw new project.ProjectFormatError("This project should have its song or video inside, but it's missing.");
        const url = mediaFiles.share(file, { ...place, name: media.name, project: file });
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
     * or saved (ownProjects); if it was changed since, by another window or
     * program, the user is asked what to do, or, with `quiet` (a save by
     * itself), it's only answered.
     * @param {any} sender
     * @param {{ file: string | null, mediaUrl: string, embed: boolean, duration: number, sections: object,
     *   quiet?: boolean }} request
     */
    async save(sender, request) {
      let file = request.file;
      if (file && (!project.isProjectName(file) || !ownVersion(sender, file)))
        throw new project.ProjectFormatError("EarBee can only save over the project that's open. Use Save as.");
      /** @type {Version | undefined} */
      let agreed; // the version the user agreed to replace
      for (;;) {
        const chosen = !file; // in the Save dialog, which asked about replacing what's there
        file ??= await askWhere(sender, request);
        if (!file) return { ok: false, canceled: true };
        const target = file;
        const turn = saving.then(async () => {
          const result = await saveNow(
            { ...request, file: target },
            chosen ? undefined : (agreed ?? ownVersion(sender, target)),
          );
          if (result.saved) own(sender, target, result.version);
          return result;
        });
        saving = turn.catch(() => {});
        const { saved, changed } = await turn;
        if (saved) return saved;

        const name = path.basename(target);
        if (request.quiet)
          return {
            ok: false,
            error: `“${name}” was changed in another window or by another program since you opened it. Save it yourself to choose what to do.`,
          };
        const choice = (await dialogs.changed(sender, name)) ?? "cancel";
        if (choice === "cancel") return { ok: false, canceled: true };
        if (choice === "saveAs") file = null;
        else agreed = changed;
      }
    },

    /**
     * Where `name`, last in `folder`, is now: asked, or null (the last
     * session's song or project, session-store.js).
     * @param {any} sender
     * @param {string} name
     * @param {string} folder
     */
    locate: (sender, name, folder) => dialogs.locate(sender, name, folder),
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
          : diskProblem(error) === NO_SPACE
            ? NO_SPACE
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
        quiet: request?.quiet === true,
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
 * @param {() => void} [options.onStay] The window stays open after all: Cancel here, or in the page's
 *   Save as ("project:stay"). A quit or a restart that closed it is off (leaving.js).
 */
function guardClose(
  win,
  { ipcMain, dialogs, state, busy = () => null, autosave = () => false, onDiscard = () => {}, onStay = () => {} },
) {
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
    } else onStay();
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
      if (running && !(await dialogs.confirmBusy?.(contents, running))) return onStay();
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
  // Its Save as was canceled, or saving over a changed project.
  const stay = (event) => event.sender === contents && onStay();
  ipcMain.on("project:close", close);
  ipcMain.on("project:stay", stay);
  ipcMain.on("project:save-failed", saveFailed);
  win.on("closed", () => {
    ipcMain.removeListener("project:close", close);
    ipcMain.removeListener("project:stay", stay);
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
