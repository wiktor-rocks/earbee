// The last session: what was open in EarBee, kept as you go, so the next
// start can offer it back on the welcome screen ("Pick up where you left
// off", src/features/project/last-session.js), after quitting or a crash,
// even if it was never saved as a project.
//
// It lives in the settings folder, in last-session/:
//   session.json   what the page sends (every section's saved form, the
//                  stems' bytes left out), plus where the song or video is
//                  and the project it belongs to, if any. Written whole to a
//                  temporary file, then renamed over the old one, so a
//                  crash never leaves half of it.
//   stems-<id>.bin the stems' Opus bytes, one after the other, written once
//                  when they're ready (a stem per message, so no message is
//                  big). session.json says which file and where each is.
//
// A saved project's file is never written here: its unsaved changes are
// kept in session.json, and reopening opens the project, then puts them
// back over it. Stems the project already has aren't copied ("project").
// So it is the project's journal too: opening the project in any other way
// (File › Open, the recent list) also gets its kept changes (changesFor),
// when EarBee closed without saving them (a crash, a kill): the file hasn't
// changed since, and the page that kept them is gone: its window closed,
// or loaded a new page (a reload, or after the page crashed), or it was an
// earlier run's. Each page load has its own id (the preload's), sent with
// each write, and a new page says it has started, so the store knows. While
// that page is still open, its changes are its own, or were thrown away
// (Don't save in the page: dropChanges).
//
// One window's session is on disk at a time. When another's takes its
// place, the first is told (`onDisplaced`): what it had kept isn't any more.
// While the window it belongs to is open (it wrote it, or reopened it),
// another window (a packaged EarBee started again opens one) isn't offered
// it, can't reopen it and doesn't get its changes: both would then edit the
// same project, and whichever saved last would throw the other's work away.
//
// Closing a window with Don't save throws its changes away here too: a
// project is offered back as last saved, a song never saved isn't.
//
// One last session per computer: whichever window wrote last. Like the
// recent files, the page never names a path: the song or video is named by
// the URL it plays it from (media-files.js), and the project is the one that
// URL belongs to.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { CONFIG } = require("../src/config.js");
const project = require("../src/project/format.js");
const { answer, isFile } = require("./project-files");
const { samePath } = require("./paths");

const FORMAT = "earbee-session";
const VERSION = 1;
const STEMS_PREFIX = "stems-";
const STEMS_SUFFIX = ".bin";
// What the page names stems by in session.json: the open project's own, or
// the ones in this folder.
const FROM_PROJECT = "project";
const FROM_FILE = "file";
// How long a stems file another EarBee made is left alone, unnamed.
const OTHERS_KEPT_MS = CONFIG.session.othersKeptMs;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isStemsName = (name) =>
  typeof name === "string" && /^stems-[0-9a-f-]{36}\.bin$/.test(name) && path.basename(name) === name;

/**
 * What can be used of a saved session.json, or null.
 * @param {any} data
 */
function parseSession(data) {
  if (!isObject(data) || data.format !== FORMAT || !Number.isInteger(data.version) || data.version > VERSION)
    return null;
  const media = data.media;
  if (!isObject(media) || typeof media.path !== "string" || !path.isAbsolute(media.path)) return null;
  const whole = (value) => Number.isInteger(value) && value >= 0;
  return {
    savedAt: Number.isFinite(data.savedAt) ? data.savedAt : 0,
    name: typeof data.name === "string" ? data.name : path.basename(media.path),
    unsaved: data.unsaved === true,
    media: {
      path: media.path,
      name: typeof media.name === "string" ? media.name : path.basename(media.path),
      offset: whole(media.offset) ? media.offset : 0,
      size: whole(media.size) ? media.size : null,
    },
    project:
      isObject(data.project) && typeof data.project.path === "string" && path.isAbsolute(data.project.path)
        ? { path: data.project.path, mtimeMs: Number(data.project.mtimeMs) || 0 }
        : null,
    sections: isObject(data.sections) ? data.sections : {},
    stems:
      isObject(data.stems) && isStemsName(data.stems.file) && isObject(data.stems.blobs)
        ? { file: data.stems.file, blobs: data.stems.blobs }
        : null,
  };
}

/**
 * The stems' audio in a section's saved form: `audio` is "project" or "file"
 * (what the page writes), or holds the bytes or URLs. Replaces it with what
 * `resolve(marker)` gives; left as it is where that's undefined.
 * @param {Record<string, any>} sections
 * @param {(marker: string) => any} resolve
 */
function resolveStemsAudio(sections, resolve) {
  const stems = sections?.stems?.stems;
  if (!isObject(stems) || typeof stems.audio !== "string") return sections;
  const audio = resolve(stems.audio);
  if (audio === undefined) return sections;
  return { ...sections, stems: { ...sections.stems, stems: audio === null ? null : { ...stems, audio } } };
}

/**
 * Whether the last session's kept changes go over the project at `file`,
 * opened as anything but Reopen: it is that project, with unsaved changes;
 * the file is as it was when they were kept (`mtimeMs`, now); and the
 * window that kept them is gone (`writerGone`).
 * @param {ReturnType<typeof parseSession>} saved
 * @param {{ file: string, mtimeMs: number, writerGone: boolean }} now
 */
function keptChangesApply(saved, { file, mtimeMs, writerGone }) {
  if (!saved?.project || !saved.unsaved || !writerGone) return false;
  return samePath(saved.project.path, file) && saved.project.mtimeMs === mtimeMs;
}

/**
 * @param {string} folder Where the last session is kept (userData/last-session).
 * @param {object} options
 * @param {ReturnType<typeof import("./media-files").createMediaFiles>} options.mediaFiles
 * @param {ReturnType<typeof import("./project-files").createProjectFiles>} options.projectFiles
 * @param {() => number} [options.now]
 * @param {(id: number) => void} [options.onDisplaced] Window `id`'s session was on disk, and another's is now.
 */
function createSessionStore(folder, { mediaFiles, projectFiles, now = Date.now, onDisplaced = () => {} }) {
  const file = path.join(folder, "session.json");
  // Each window's stems file (its name) and where each stem is in it.
  /** @type {Map<number, { file: string, blobs: Record<string, { offset: number, size: number }> }>} */
  const stemsOf = new Map();
  // Stems files being written, by their token: the window, the name, where each is.
  /** @type {Map<string, { owner: number, file: string, at: number, blobs: Record<string, { offset: number, size: number }>, done: Promise<void> }>} */
  const writing = new Map();
  // The stems files this EarBee made: only those go as soon as nothing
  // names them. (Another EarBee using this folder, `npm start` beside the
  // installed one, may still be using its own, or still writing one: even
  // a packaged EarBee, which holds the lock, isn't the only one.)
  const made = new Set();
  // The stems file the session.json this EarBee wrote last names (null:
  // none; undefined: not known yet, read once). A write needn't read the
  // file back to know whether an older copy is left unnamed.
  /** @type {string | null | undefined} */
  let named;
  // The page whose session session.json is (the last write that landed):
  // its window and its page load (null: nobody's, or an earlier run's); each
  // window's page now (pageStarted); and the windows whose changes were
  // thrown away as they closed (Don't save): nothing more of theirs is
  // kept, not even a write already on its way.
  /** @typedef {{ id: number, page: string }} Writer */
  /** @type {Writer | null} */
  let onDisk = null;
  /** @type {Map<number, string>} */
  const pages = new Map();
  const discarded = new Set();
  // The page that last reopened the last session (Reopen): until its own
  // first write lands, the session is already that page's.
  /** @type {Writer | null} */
  let reopenedBy = null;
  // Don't save in a window that goes on (dropChanges): the number of the
  // last write it had sent by then, so none of those lands afterwards.
  /** @type {Map<number, number>} */
  const dropped = new Map();
  // Whether `writer`'s page is the one its window shows now.
  const isCurrent = (writer) => writer !== null && pages.get(writer.id) === writer.page;
  // The page still open whose session the last session is (null: none):
  // another window doesn't reopen it, nor take its changes (it may still
  // save them, or throw them away).
  const heldBy = () => (isCurrent(onDisk) ? onDisk : isCurrent(reopenedBy) ? reopenedBy : null);
  const heldByOther = (sender) => {
    const holder = heldBy();
    return Boolean(sender) && holder !== null && holder.id !== sender.id;
  };

  function read() {
    try {
      return parseSession(JSON.parse(fs.readFileSync(file, "utf8")));
    } catch {
      return null;
    }
  }

  // Each write has its number; a write that a newer one has overtaken
  // doesn't land (the final write, synchronous, overtakes any still going).
  // `queue` never stays failed: one write that fails (a full disk, a file
  // held by a virus scanner) fails only for its caller, and the next write
  // still runs.
  let latest = 0;
  let queue = /** @type {Promise<unknown>} */ (Promise.resolve());
  // Whether write `number` of `owner` is no longer wanted: overtaken, or its
  // window threw its changes away (as it closed, or as something else opened).
  const stale = (number, owner) =>
    number !== latest || discarded.has(owner?.id) || number <= (dropped.get(owner?.id) ?? 0);

  // The main process also serves the song or video to the page, so a write
  // never holds it up: asynchronous, one after the other. Except the last
  // one as a window closes (`final`), done before the app can quit. `owner`:
  // the page it's the session of (null: nobody's). Resolves to whether it
  // landed (not overtaken by a newer write, nor thrown away).
  function writeFile(data, final, owner) {
    const number = ++latest;
    const text = JSON.stringify(data);
    const temporary = `${file}.${process.pid}-${number}.tmp`;
    if (final) {
      try {
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(temporary, text);
        fs.renameSync(temporary, file);
      } finally {
        fs.rmSync(temporary, { force: true }); // left only if it failed
      }
      landed(owner, data);
      return Promise.resolve(true);
    }
    const step = queue.then(async () => {
      if (stale(number, owner)) return false;
      try {
        await fs.promises.mkdir(folder, { recursive: true });
        await fs.promises.writeFile(temporary, text);
        // The check and the rename in one go (renameSync, quick): an
        // asynchronous rename could land after a final write that came
        // meanwhile, and put this older copy over it.
        if (stale(number, owner)) return false;
        fs.renameSync(temporary, file);
        landed(owner, data);
        return true;
      } finally {
        await fs.promises.rm(temporary, { force: true });
      }
    });
    queue = step.catch(() => {});
    return step;
  }

  // `owner`'s session is on disk now.
  function landed(owner, data) {
    const before = onDisk;
    onDisk = owner;
    reopenedBy = null; // whoever reopened it, it's `owner`'s now
    named = data.stems?.file ?? null;
    if (before && !(owner && before.id === owner.id && before.page === owner.page)) displaced(before);
  }

  // What `writer` kept isn't on disk any more: told, if its page is still
  // open (and not thrown away), so it writes it again at its next change.
  function displaced(writer) {
    if (isCurrent(writer) && !discarded.has(writer.id)) onDisplaced(writer.id);
  }

  // The last session as `saved`, but as last saved: a project with nothing
  // unsaved, or (a song never saved, a project that has gone) none at all.
  // For Don't save. `owner`: whose session it is now.
  function writeAsSaved(saved, owner) {
    if (!saved?.project) return forgetFile();
    let mtimeMs;
    try {
      mtimeMs = fs.statSync(saved.project.path).mtimeMs;
    } catch {
      return forgetFile(); // the project has gone too
    }
    writeFile(
      {
        format: FORMAT,
        version: VERSION,
        savedAt: now(),
        name: saved.name,
        unsaved: false,
        media: saved.media,
        project: { path: saved.project.path, mtimeMs },
        sections: {},
        stems: null,
      },
      true,
      owner,
    );
    tidy();
  }

  // No last session: the page that kept it, if still open, is told.
  function forgetFile() {
    fs.rmSync(file, { force: true });
    named = null;
    if (onDisk) displaced(onDisk);
    onDisk = null;
    reopenedBy = null;
    tidy();
  }

  // The stems in this folder that `saved` names, each as a slice to read it
  // from (null: none, or not all there).
  function stemsFromFile(saved) {
    const stemsFile = saved.stems && path.join(folder, saved.stems.file);
    if (!saved.stems || !stemsFile || !fs.existsSync(stemsFile)) return null;
    const audio = {};
    for (const [id, place] of Object.entries(saved.stems.blobs)) {
      if (!isObject(place) || !Number.isInteger(place.offset) || !Number.isInteger(place.size)) return null;
      const stem = id.split("/").at(-1) ?? id;
      audio[stem] = { url: mediaFiles.share(stemsFile, { ...place, name: id }), size: place.size };
    }
    return audio;
  }

  // The stems file `saved` names is `sender`'s from now on (its session
  // names it again without copying the stems once more).
  function keepStems(sender, saved) {
    if (saved.stems && fs.existsSync(path.join(folder, saved.stems.file)))
      stemsOf.set(sender.id, { file: saved.stems.file, blobs: saved.stems.blobs });
  }

  // A project's kept changes, for `sender`, which has just opened it
  // (`opened`, what project-files.js open() answered): `session`, the
  // sections, their stems named by URL (the project's own, or the copy here),
  // and `stemsFrom`, where those stems are.
  function projectChanges(sender, saved, opened) {
    const projectAudio = opened.sections?.stems?.stems?.audio;
    const session = resolveStemsAudio(saved.sections, (marker) =>
      marker === FROM_PROJECT ? (isObject(projectAudio) ? projectAudio : null) : stemsFromFile(saved),
    );
    keepStems(sender, saved);
    const marker = saved.sections?.stems?.stems?.audio;
    const stemsFrom = marker === FROM_FILE && !stemsOf.has(sender.id) ? null : marker;
    return { session, stemsFrom: typeof stemsFrom === "string" ? stemsFrom : null };
  }

  // Stems files nobody uses any more: not in session.json, not a window's,
  // not being written. Those this EarBee made go at once; any other (an
  // earlier run's, or another EarBee's, maybe still in use: one being
  // written is touched with each stem) once it's a day old. session.json
  // is read here, not taken from `named`: another EarBee may have written
  // it since.
  function tidy() {
    const kept = new Set([read()?.stems?.file, ...[...stemsOf.values()].map((stems) => stems.file)]);
    for (const { file: name } of writing.values()) kept.add(`${name}.tmp`);
    let names;
    try {
      names = fs.readdirSync(folder);
    } catch {
      return; // no folder yet
    }
    for (const name of names) {
      if (!name.startsWith(STEMS_PREFIX) || kept.has(name)) continue;
      const full = path.join(folder, name);
      try {
        if (made.has(name.replace(/\.tmp$/, "")) || now() - fs.statSync(full).mtimeMs > OTHERS_KEPT_MS) fs.rmSync(full);
      } catch {
        // gone already
      }
    }
  }

  // Opens `saved`, the last session, for `sender` (open(), once it's
  // known no other window holds it).
  async function openSaved(sender, saved) {
    // Moved or renamed since: asked where it is (null: Cancel, and the
    // session stays as it is, to be offered again).
    const find = async (file) =>
      (await isFile(file)) ? file : projectFiles.locate(sender, path.basename(file), path.dirname(file));
    if (saved.project) {
      const projectFile = await find(saved.project.path);
      if (!projectFile) return { ok: false, canceled: true };
      const opened = await projectFiles.open(sender, projectFile);
      if (!opened.ok) return opened;
      const changedSince = (await fs.promises.stat(projectFile)).mtimeMs !== saved.project.mtimeMs;
      if (changedSince) return { ...opened, session: {}, changedSince, stemsFrom: null };
      return { ...opened, ...projectChanges(sender, saved, opened), changedSince };
    }

    const mediaFile = await find(saved.media.path);
    if (!mediaFile) return { ok: false, canceled: true };
    const whole = saved.media.offset === 0 && saved.media.size === null;
    const url = mediaFiles.share(
      mediaFile,
      whole ? {} : { offset: saved.media.offset, size: saved.media.size, name: saved.media.name },
    );
    keepStems(sender, saved);
    const sections = resolveStemsAudio(saved.sections, (marker) =>
      marker === FROM_FILE ? stemsFromFile(saved) : null,
    );
    const stemsFrom = sections.stems?.stems && saved.sections?.stems?.stems?.audio === FROM_FILE ? FROM_FILE : null;
    return {
      ok: true,
      kind: "media",
      media: { name: whole ? path.basename(mediaFile) : saved.media.name, url },
      sections,
      stemsFrom,
    };
  }

  return {
    /**
     * What the welcome screen offers `sender`: the name, when, the
     * project's name (null: none) and whether it had unsaved changes; null
     * if there's nothing to offer, or it's another open window's session
     * (a second window of a running EarBee). Without `sender`, whatever
     * there is.
     * @param {any} [sender]
     */
    summary(sender) {
      if (heldByOther(sender)) return null;
      const saved = read();
      if (!saved) return null;
      return {
        name: saved.project ? path.basename(saved.project.path) : saved.name,
        savedAt: saved.savedAt,
        project: saved.project ? path.basename(saved.project.path) : null,
        unsaved: saved.unsaved,
      };
    },

    /**
     * Keeps what `sender`'s page has open; resolves to whether it was kept.
     * With `final` (as a window closes), done before it returns. Nothing is
     * kept for media the app didn't share (a dropped file with no place on
     * this computer).
     * @param {any} sender
     * @param {{ mediaUrl: string, sections: Record<string, any>, unsaved: boolean, page?: string }} request
     *   `page`: the page load it's from (the preload's id).
     * @param {{ final?: boolean }} [options]
     */
    async write(sender, { mediaUrl, sections, unsaved, page = "" }, { final = false } = {}) {
      if (discarded.has(sender.id)) return false;
      const source = mediaFiles.lookup(mediaUrl);
      if (!source || !isObject(sections)) return false;
      const projectFile = source.project && project.isProjectName(source.project) ? source.project : null;
      let mtimeMs = 0;
      if (projectFile) {
        try {
          mtimeMs = fs.statSync(projectFile).mtimeMs;
        } catch {
          return false; // the project has gone: nothing to come back to
        }
      }
      const stemsMarker = sections.stems?.stems?.audio;
      const stems = stemsMarker === FROM_FILE ? (stemsOf.get(sender.id) ?? null) : null;
      // Stems said to be in a file there isn't: none (they'll be written again).
      const kept = stemsMarker === FROM_FILE && !stems ? resolveStemsAudio(sections, () => null) : sections;
      if (named === undefined) named = read()?.stems?.file ?? null;
      const before = named;
      const written = writeFile(
        {
          format: FORMAT,
          version: VERSION,
          savedAt: now(),
          name: source.name,
          unsaved: unsaved === true,
          media: { path: source.path, name: source.name, offset: source.offset, size: source.size },
          project: projectFile ? { path: projectFile, mtimeMs } : null,
          sections: kept,
          stems,
        },
        final,
        { id: sender.id, page },
      );
      const isOnDisk = await written;
      // An older copy of the stems isn't named any more: it goes.
      if (before && before !== stems?.file) tidy();
      return isOnDisk;
    },

    /**
     * Starts writing `sender`'s stems to a new file; answers its token.
     * @param {any} sender
     */
    beginStems(sender) {
      fs.mkdirSync(folder, { recursive: true });
      const token = crypto.randomUUID();
      const name = `${STEMS_PREFIX}${token}${STEMS_SUFFIX}`;
      fs.writeFileSync(path.join(folder, `${name}.tmp`), "");
      made.add(name);
      writing.set(token, { owner: sender.id, file: name, at: 0, blobs: {}, done: Promise.resolve() });
      return token;
    },

    /**
     * One stem's bytes, after the ones before.
     * @param {any} sender
     * @param {string} token
     * @param {string} id the blob's id (src/project/format.js, extractBlobs)
     * @param {Uint8Array} bytes
     */
    async addStem(sender, token, id, bytes) {
      const stems = writing.get(token);
      if (!stems || stems.owner !== sender.id || typeof id !== "string" || !ArrayBuffer.isView(bytes))
        throw new Error("Not a stems file being written.");
      const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      stems.blobs[id] = { offset: stems.at, size: data.byteLength };
      stems.at += data.byteLength;
      stems.done = stems.done.then(() => fs.promises.appendFile(path.join(folder, `${stems.file}.tmp`), data));
      await stems.done;
    },

    /**
     * The stems file is complete: from now on, `sender`'s session names it.
     * @param {any} sender
     * @param {string} token
     */
    async endStems(sender, token) {
      const stems = writing.get(token);
      if (!stems || stems.owner !== sender.id) throw new Error("Not a stems file being written.");
      await stems.done;
      // Its window closed, or it was aborted, meanwhile: not wanted any more.
      if (writing.get(token) !== stems) {
        await fs.promises.rm(path.join(folder, `${stems.file}.tmp`), { force: true });
        throw new Error("The stems file isn't wanted any more.");
      }
      writing.delete(token);
      fs.renameSync(path.join(folder, `${stems.file}.tmp`), path.join(folder, stems.file));
      stemsOf.set(sender.id, { file: stems.file, blobs: stems.blobs });
      tidy();
    },

    /**
     * The stems file being written isn't wanted after all: it goes.
     * @param {any} sender
     * @param {string} token
     */
    async abortStems(sender, token) {
      const stems = writing.get(token);
      if (!stems || stems.owner !== sender.id) return;
      writing.delete(token);
      await stems.done.catch(() => {});
      await fs.promises.rm(path.join(folder, `${stems.file}.tmp`), { force: true });
    },

    /**
     * The user closed `id`'s window with Don't save: what it threw away
     * isn't offered back. If the last session is that window's (it wrote
     * it, or reopened it and hasn't written it yet), a project is kept as
     * it was last saved (no changes, no place), and a song never saved is
     * forgotten. Nothing more from that window is kept.
     * @param {number} id
     */
    discard(id) {
      discarded.add(id);
      if (onDisk?.id !== id && reopenedBy?.id !== id) return;
      writeAsSaved(read(), null); // nobody's session now
    },

    /**
     * Don't save in `sender`'s page, as something else opens: what it threw
     * away isn't offered back, nor brought back when the project opens
     * again. As discard(), but the window goes on, and its next session is
     * kept as usual. Only if the last session is that window's.
     * @param {any} sender
     */
    dropChanges(sender) {
      // Its writes still on their way don't land, whoever's session is on disk.
      dropped.set(sender.id, latest);
      // Its session: written by it, or reopened by it and not written yet.
      const mine = onDisk?.id === sender.id ? onDisk : reopenedBy?.id === sender.id ? reopenedBy : null;
      if (!mine) return;
      writeAsSaved(read(), mine);
    },

    /**
     * A page has started in `sender`'s window (its first, or a reload, after
     * a crash too), `page` its id: the window's page before it is gone.
     * @param {any} sender
     * @param {string} page
     */
    pageStarted(sender, page) {
      pages.set(sender.id, page);
    },

    /**
     * Opens the last session for `sender`: { ok: true, kind: "media",
     * media, sections } or, with a project, what project-files.js open()
     * answers plus `session` (its sections) and `changedSince` (the
     * project was saved since: its unsaved changes are left out).
     * @param {any} sender
     */
    async open(sender) {
      if (heldByOther(sender)) return { ok: false, error: "That session is open in another EarBee window." };
      const saved = read();
      if (!saved) return { ok: false, error: "There's no last session to open." };
      const reopened = await openSaved(sender, saved);
      if (reopened.ok) reopenedBy = { id: sender.id, page: pages.get(sender.id) ?? "" };
      return reopened;
    },

    /**
     * The kept changes of the project `sender` has just opened, other than
     * by Reopen (`opened`, what project-files.js open() answered): { session,
     * stemsFrom }, as open() gives them; or null if they don't apply
     * (keptChangesApply).
     * @param {any} sender
     * @param {any} opened
     */
    async changesFor(sender, opened) {
      const saved = read();
      if (!saved?.project || !opened?.ok || typeof opened.path !== "string") return null;
      let mtimeMs;
      try {
        mtimeMs = (await fs.promises.stat(opened.path)).mtimeMs;
      } catch {
        return null;
      }
      if (!keptChangesApply(saved, { file: opened.path, mtimeMs, writerGone: heldBy() === null })) return null;
      return projectChanges(sender, saved, opened);
    },

    /** The last session's song or video (its file), or null. */
    mediaPath() {
      return read()?.media?.path ?? null;
    },

    /** Forgets the last session (the offer's ×); the page that kept it, if still open, is told. */
    forget() {
      forgetFile();
    },

    /** A window has closed: its stems file is no longer its. @param {number} id */
    // (A discarded window stays discarded: a write of its may still be on
    // its way, and a window's id is never used again.)
    closed(id) {
      stemsOf.delete(id);
      pages.delete(id); // what it kept is a page's that's gone
      for (const [token, stems] of writing) {
        if (stems.owner !== id) continue;
        writing.delete(token);
        // Once what's being appended is done, or the append would make it again.
        stems.done
          .catch(() => {})
          .then(() => fs.promises.rm(path.join(folder, `${stems.file}.tmp`), { force: true }))
          .catch(() => {});
      }
    },

    tidy,
  };
}

/**
 * Opens a project as `projectFiles.open` does, with the changes the last
 * session kept of it when they apply (changesFor): for File › Open, a drop
 * and the recent list (main.js gives it to project-files.js and
 * recent-files.js, which know nothing of the last session). A failure to
 * read them only leaves them out.
 * @param {ReturnType<typeof import("./project-files").createProjectFiles>} projectFiles
 * @param {ReturnType<typeof createSessionStore>} sessions
 * @returns {(sender: any, file: string) => Promise<any>}
 */
function openWithKeptChanges(projectFiles, sessions) {
  return async (sender, file) => {
    const opened = await projectFiles.open(sender, file);
    if (!opened.ok) return opened;
    const kept = await sessions.changesFor(sender, opened).catch((error) => {
      console.warn("Couldn't read the last session's changes:", error);
      return null;
    });
    return kept ? { ...opened, ...kept } : opened;
  };
}

/**
 * Answers the preload (see preload.js).
 * @param {import("electron").IpcMain} ipcMain
 * @param {ReturnType<typeof createSessionStore>} sessions
 */
function handleSessions(ipcMain, sessions) {
  const plain = (request) => ({
    mediaUrl: String(request?.mediaUrl ?? ""),
    sections: isObject(request?.sections) ? request.sections : {},
    unsaved: request?.unsaved === true,
    page: String(request?.page ?? ""),
  });
  ipcMain.on("session:page-started", (event, page) => sessions.pageStarted(event.sender, String(page ?? "")));
  const failed = (error) => {
    console.warn("Couldn't keep the session:", error);
    return false;
  };
  ipcMain.handle("session:write", (event, request) => sessions.write(event.sender, plain(request)).catch(failed));
  // As the page goes (closing, reloading): answered once it's written. (A
  // final write does its file work before its promise is made.)
  ipcMain.on("session:write-final", (event, request) => {
    sessions.write(event.sender, plain(request), { final: true }).catch(failed);
    event.returnValue = true;
  });
  ipcMain.handle("session:summary", (event) => sessions.summary(event.sender));
  ipcMain.handle("session:open", (event) => answer(() => sessions.open(event.sender)));
  ipcMain.handle("session:forget", () => sessions.forget());
  ipcMain.handle("session:drop-changes", (event) => sessions.dropChanges(event.sender));
  ipcMain.handle("session:stems-begin", (event) =>
    answer(async () => ({ ok: true, token: sessions.beginStems(event.sender) })),
  );
  ipcMain.handle("session:stems-add", (event, token, id, bytes) =>
    answer(async () => (await sessions.addStem(event.sender, String(token), String(id), bytes), { ok: true })),
  );
  ipcMain.handle("session:stems-end", (event, token) =>
    answer(async () => (await sessions.endStems(event.sender, String(token)), { ok: true })),
  );
  ipcMain.handle("session:stems-abort", (event, token) =>
    answer(async () => (await sessions.abortStems(event.sender, String(token)), { ok: true })),
  );
}

module.exports = {
  createSessionStore,
  handleSessions,
  parseSession,
  resolveStemsAudio,
  keptChangesApply,
  openWithKeptChanges,
  FROM_PROJECT,
  FROM_FILE,
};
