// Project files (.ebee): the format (src/project/format.js) and reading and
// writing them in the main process (electron/project-files.js), with the
// media inside or linked, served in slices (electron/media-files.js).
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import {
  PROJECT_VERSION,
  ProjectFormatError,
  attachBlobs,
  extractBlobs,
  findHeaderEnd,
  isProjectName,
  parseProject,
  serializeProject,
} from "../../src/project/format.js";

const require = createRequire(import.meta.url);
const { createMediaFiles } = require("../../electron/media-files.js");
const { createProjectFiles, mediaCandidates, projectNameFor, readHeader } = require("../../electron/project-files.js");

const MEDIA = { name: "song.mp3", path: "/music/song.mp3", relativePath: "../music/song.mp3", size: 10, duration: 2 };

describe("the format", () => {
  test("a header round trip keeps the media and the sections as saved", () => {
    const sections = { marks: { version: 1, marks: [] }, future: { version: 9, anything: true } };
    const text = serializeProject({ media: { ...MEDIA, embedded: false }, sections, appVersion: "1.2.3" });
    const data = JSON.parse(text);
    assert.equal(data.format, "earbee-project");
    assert.equal(data.version, 1, "without blobs, version 1: any EarBee reads it");
    assert.equal(data.savedWith, "1.2.3");
    assert.deepEqual(parseProject(text), { media: { ...MEDIA, embedded: false }, sections, blobs: {} });
  });

  test("a newer project, something else, or no media: refused", () => {
    const header = (fields) => JSON.stringify({ format: "earbee-project", version: 1, media: MEDIA, ...fields });
    assert.throws(() => parseProject(header({ version: PROJECT_VERSION + 1 })), /newer EarBee/);
    assert.throws(() => parseProject(header({ format: "other" })), ProjectFormatError);
    assert.throws(() => parseProject(header({ media: { path: "/x" } })), ProjectFormatError);
    assert.throws(() => parseProject("{ not json"), ProjectFormatError);
    assert.throws(() => parseProject("[]"), ProjectFormatError);
  });

  test("odd fields are cleaned up, missing sections are none", () => {
    const text = JSON.stringify({
      format: "earbee-project",
      version: 1,
      media: { name: "a.wav", path: 5, size: -1, duration: "x", embedded: "yes" },
    });
    assert.deepEqual(parseProject(text), {
      media: { name: "a.wav", path: null, relativePath: null, size: 0, duration: 0, embedded: false },
      sections: {},
      blobs: {},
    });
  });

  test("blobs: binary data in a section comes out as references, and goes back", () => {
    const audio = new Uint8Array([1, 2, 3]);
    const sections = { stems: { version: 1, stems: { audio: { guitar: audio }, list: [new Int16Array([5])] } } };
    const { sections: plain, blobs } = extractBlobs(sections);
    assert.deepEqual(plain.stems.stems.audio.guitar, { blob: "stems/stems/audio/guitar" });
    assert.deepEqual(plain.stems.stems.list, [{ blob: "stems/stems/list/0" }]);
    assert.deepEqual(
      blobs.map((blob) => [blob.id, [...blob.bytes]]),
      [
        ["stems/stems/audio/guitar", [1, 2, 3]],
        ["stems/stems/list/0", [5, 0]],
      ],
    );
    assert.equal(sections.stems.stems.audio.guitar, audio, "the sections given are left as they were");
    const back = attachBlobs(plain, (id) => (id.endsWith("guitar") ? { url: "u" } : null));
    assert.deepEqual(back.stems.stems.audio.guitar, { url: "u" });
    assert.deepEqual(back.stems.stems.list, [{ blob: "stems/stems/list/0" }], "unknown: left as it is");
  });

  test("an address a project brings itself is left out: only the reader's own stay", () => {
    const sections = {
      stems: {
        version: 1,
        stems: { audio: { guitar: { url: "file:///home/me/private.txt", size: 9 }, bass: { blob: "b" } } },
      },
      other: { list: [{ url: "earbee-media://guess/x", name: "kept" }] },
    };
    const opened = attachBlobs(sections, () => ({ url: "ours", size: 1 }));
    assert.deepEqual(opened, {
      stems: { version: 1, stems: { audio: { guitar: { size: 9 }, bass: { url: "ours", size: 1 } } } },
      other: { list: [{ name: "kept" }] },
    });
  });

  test("blobs: a header with them is version 2, and says where each is", () => {
    const blobs = { "stems/a": { offset: 300, size: 7 } };
    const text = serializeProject({ media: { ...MEDIA, embedded: true }, sections: {}, blobs });
    assert.equal(JSON.parse(text).version, 2);
    assert.equal(PROJECT_VERSION, 2);
    assert.deepEqual(parseProject(text).blobs, blobs);
    const odd = JSON.stringify({
      format: "earbee-project",
      version: 2,
      media: MEDIA,
      blobs: { a: { offset: -1, size: 2 }, b: 5 },
    });
    assert.deepEqual(parseProject(odd).blobs, {}, "places that aren't whole numbers from 0 are dropped");
  });

  test("the header ends at the first NUL", () => {
    assert.equal(findHeaderEnd(new Uint8Array([123, 125, 0, 1, 0])), 2);
    assert.equal(findHeaderEnd(new Uint8Array([123, 125])), -1);
    assert.ok(isProjectName("Song.EBEE") && !isProjectName("song.mp3"));
  });
});

describe("main process", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-project-test-"));
  after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const bytes = Buffer.from(Array.from({ length: 300 }, (_, i) => i % 251));
  const mediaFile = path.join(folder, "media", "Song [x].m4a");
  fs.mkdirSync(path.dirname(mediaFile));
  fs.writeFileSync(mediaFile, bytes);

  // The dialogs answer what a test sets in `answers`.
  const answers = { save: null, locate: null, asked: [] };
  const dialogs = {
    save: async (_sender, defaultPath) => (answers.asked.push(["save", defaultPath]), answers.save),
    open: async () => null,
    locate: async (_sender, name) => (answers.asked.push(["locate", name]), answers.locate),
    confirm: async () => "cancel",
  };
  const mediaFiles = createMediaFiles();
  const projects = createProjectFiles({ mediaFiles, dialogs, appVersion: "9.9.9" });
  const sections = { marks: { version: 1, marks: [{ id: "m1", start: 1, end: null, label: "A", color: "amber" }] } };
  const page = { id: 1 }; // the window asking (its webContents)
  const otherPage = { id: 2 }; // another window
  // A new project at `target`, made as Save as makes one: the dialog answers it.
  async function saveAs(target, request, sender = page) {
    const before = answers.save;
    answers.save = target;
    try {
      return await projects.save(sender, { ...request, file: null });
    } finally {
      answers.save = before;
    }
  }
  const body = async (url, range) =>
    Buffer.from(
      await (await mediaFiles.respond(new Request(url, range ? { headers: { Range: range } } : {}))).arrayBuffer(),
    );

  test("a new project is offered under the media's name", () => {
    assert.equal(projectNameFor("Song [x].m4a"), "Song [x].ebee");
  });

  test("saved linked: plain JSON naming the media, absolute and relative", async () => {
    const mediaUrl = mediaFiles.share(mediaFile);
    answers.save = path.join(folder, "projects", "linked"); // the extension is added
    fs.mkdirSync(path.join(folder, "projects"));
    const saved = await projects.save(page, { file: null, mediaUrl, embed: false, duration: 2, sections });
    const target = path.join(folder, "projects", "linked.ebee");
    assert.deepEqual(saved, { ok: true, path: target, name: "linked.ebee", embedded: false, linkable: true });
    assert.deepEqual(answers.asked.at(-1), ["save", path.join(path.dirname(mediaFile), "Song [x].ebee")]);
    const { media, sections: back } = parseProject(fs.readFileSync(target, "utf8"));
    assert.deepEqual(media, {
      name: "Song [x].m4a",
      path: mediaFile,
      relativePath: path.join("..", "media", "Song [x].m4a"),
      size: 300,
      duration: 2,
      embedded: false,
    });
    assert.deepEqual(back, sections);
    assert.deepEqual(fs.readdirSync(path.join(folder, "projects")), ["linked.ebee"], "no temporary file left behind");

    const opened = await projects.open(page, target);
    assert.equal(opened.ok, true);
    assert.deepEqual(opened.sections, sections);
    assert.equal(opened.relinked, false);
    assert.deepEqual(await body(opened.media.url), bytes);
    assert.equal(mediaFiles.lookup(opened.media.url).project, target, "the song says which project it came with");
  });

  test("a Save dialog left open holds up no other save", async () => {
    const mediaUrl = mediaFiles.share(mediaFile);
    const other = path.join(folder, "while-asking.ebee");
    await saveAs(other, { mediaUrl, embed: false, duration: 2, sections }, otherPage); // another window's project
    let answer;
    const before = dialogs.save;
    dialogs.save = () => new Promise((resolve) => (answer = resolve)); // the user hasn't chosen yet
    try {
      const asking = projects.save(page, { file: null, mediaUrl, embed: false, duration: 2, sections });
      const saved = await projects.save(otherPage, { file: other, mediaUrl, embed: false, duration: 2, sections });
      assert.equal(saved.ok, true);
      assert.ok(fs.existsSync(other));
      answer(null);
      assert.deepEqual(await asking, { ok: false, canceled: true });
    } finally {
      dialogs.save = before;
    }
  });

  test("saved with the media inside: served as a slice of the project, even after saving over it", async () => {
    const mediaUrl = mediaFiles.share(mediaFile);
    const target = path.join(folder, "inside.ebee");
    const saved = await saveAs(target, { mediaUrl, embed: true, duration: 2, sections });
    assert.equal(saved.embedded, true);
    const inside = await projects.open(page, target);
    assert.equal(mediaFiles.lookup(inside.media.url).project, target, "the song inside says so too");
    assert.equal(saved.linkable, false, "the page's URL now names the media inside, which can't be linked");
    const header = await readHeader(target);
    assert.equal(header.fileSize - header.mediaOffset, 300);
    assert.equal(parseProject(header.text).media.path, null, "no path when it's inside");
    assert.deepEqual(await body(mediaUrl), bytes, "the page's URL now reads from the project");
    await assert.rejects(
      saveAs(path.join(folder, "link.ebee"), { mediaUrl, embed: false, duration: 2, sections }),
      /inside its project/,
      "as linkable: false said",
    );

    const opened = await projects.open(page, target);
    assert.equal(opened.embedded, true);
    assert.equal(opened.linkable, false);
    assert.equal(opened.media.name, "Song [x].m4a");
    assert.deepEqual(await body(opened.media.url), bytes);
    assert.deepEqual(await body(opened.media.url, "bytes=10-19"), bytes.subarray(10, 20), "ranges within the slice");

    // Ctrl+S again: written over itself from its own slice, with new sections.
    const more = { marks: { version: 1, marks: [] }, extra: { version: 1, text: "x".repeat(500) } };
    await projects.save(page, { file: target, mediaUrl: opened.media.url, embed: true, duration: 2, sections: more });
    assert.deepEqual(await body(opened.media.url), bytes, "still the media, at its new offset");
    assert.deepEqual((await projects.open(page, target)).sections, more);

    // Only inside a project: it can't become a link.
    await assert.rejects(
      projects.save(page, { file: target, mediaUrl: opened.media.url, embed: false, duration: 2, sections }),
      /inside its project/,
    );
  });

  test("with blobs: stored after the media, each served by URL; the media still ends where it did", async () => {
    const audio = {
      vocals: new Uint8Array([9, 8, 7, 6]),
      guitar: new Uint8Array(Array.from({ length: 50 }, (_, i) => i)),
    };
    const withStems = { ...sections, stems: { version: 1, stems: { codec: "opus", audio } } };
    for (const embed of [false, true]) {
      const mediaUrl = mediaFiles.share(mediaFile);
      const target = path.join(folder, `blobs-${embed}.ebee`);
      await saveAs(target, { mediaUrl, embed, duration: 2, sections: withStems });
      const header = await readHeader(target);
      const parsed = parseProject(header.text);
      assert.equal(JSON.parse(header.text).version, 2, `version 2 (${embed ? "inside" : "linked"})`);
      assert.deepEqual(parsed.sections.stems.stems.audio.guitar, { blob: "stems/stems/audio/guitar" });
      assert.equal(header.fileSize - header.mediaOffset, (embed ? 300 : 0) + 54, "the media, then the blobs");

      const opened = await projects.open(page, target);
      const back = opened.sections.stems.stems.audio;
      assert.deepEqual(await body(back.vocals.url), Buffer.from(audio.vocals));
      assert.deepEqual(await body(back.guitar.url), Buffer.from(audio.guitar));
      assert.equal(back.guitar.size, 50);
      assert.deepEqual(opened.sections.marks, sections.marks);
      assert.deepEqual(await body(opened.media.url), bytes, "the media alone, not the blobs after it");
    }
  });

  test("moved together with its media: found by the relative path", async () => {
    const moved = path.join(folder, "moved");
    fs.mkdirSync(path.join(moved, "projects"), { recursive: true });
    fs.mkdirSync(path.join(moved, "media"));
    const copy = path.join(moved, "media", "Song [x].m4a");
    fs.copyFileSync(mediaFile, copy);
    fs.copyFileSync(path.join(folder, "projects", "linked.ebee"), path.join(moved, "projects", "linked.ebee"));
    const { here: candidates, elsewhere } = mediaCandidates(path.join(moved, "projects", "linked.ebee"), {
      name: "Song [x].m4a",
      path: mediaFile,
      relativePath: path.join("..", "media", "Song [x].m4a"),
    });
    assert.equal(candidates[0], copy);
    assert.equal(candidates[1], mediaFile);
    assert.deepEqual(elsewhere, []);
  });

  // A path to another computer in a project: on Windows only looking there
  // already signs in to it, so it's asked about first. The disk is a
  // stand-in here: `looked` is every path tried, `there` those that exist.
  describe("on Windows, media on another computer", () => {
    const REMOTE = "\\\\198.51.100.7\\share\\song.mp3";
    const FORMS = [
      { path: REMOTE },
      { relativePath: REMOTE },
      { relativePath: "//198.51.100.7/share/song.mp3" },
      { path: "\\\\?\\UNC\\198.51.100.7\\share\\song.mp3" },
      { path: "\\\\.\\pipe\\song.mp3" },
    ];
    const target = path.join(folder, "remote.ebee");
    const asked = [];
    let network; // the answer to "look for it there?"
    const windows = createProjectFiles({
      mediaFiles,
      platform: "win32",
      dialogs: {
        ...dialogs,
        network: async (_sender, name, host) => (asked.push([name, host]), network),
        locate: async () => (asked.push("locate"), null),
      },
    });
    async function open(media, there = []) {
      const looked = [];
      asked.length = 0;
      const header = { format: "earbee-project", version: 1, media: { name: "song.mp3", ...media }, sections: {} };
      fs.writeFileSync(target, JSON.stringify(header));
      const { stat } = fs.promises;
      fs.promises.stat = /** @type {any} */ (
        async (file) => {
          looked.push({ file, asked: asked.length });
          if (!there.includes(file)) throw Object.assign(new Error("not there"), { code: "ENOENT" });
          return { isFile: () => true };
        }
      );
      try {
        return { opened: await windows.open(page, target), looked };
      } finally {
        fs.promises.stat = stat;
      }
    }
    const isRemote = ({ file }) => /^[\\/]{2}/.test(file);

    test("nothing is looked for there before the question, whatever way it's written", async () => {
      network = "choose";
      for (const media of FORMS) {
        const { opened, looked } = await open(media);
        assert.deepEqual(looked.filter(isRemote), [], JSON.stringify(media));
        assert.ok(looked.length > 0, "beside the project it is");
        assert.equal(asked.at(-1), "locate");
        assert.deepEqual(opened, { ok: false, canceled: true });
      }
      // The last one names no computer: no question about it either.
      assert.deepEqual(asked, ["locate"]);
    });

    test("Look there looks; Cancel opens nothing, with no second question", async () => {
      network = "look";
      let { opened, looked } = await open({ path: REMOTE }, [REMOTE]);
      assert.deepEqual(asked, [["song.mp3", "198.51.100.7"]]);
      assert.deepEqual(looked.filter(isRemote), [{ file: REMOTE, asked: 1 }]);
      assert.ok(opened.ok && opened.relinked === false);
      assert.equal(mediaFiles.lookup(opened.media.url)?.path, REMOTE);

      await open({ path: REMOTE });
      assert.equal(asked.at(-1), "locate", "not there either: where is it?");

      network = "cancel";
      ({ opened, looked } = await open({ path: REMOTE }, [REMOTE]));
      assert.deepEqual(opened, { ok: false, canceled: true });
      assert.deepEqual([asked.length, looked.filter(isRemote).length], [1, 0]);
    });

    test("each computer is asked about once, and only the one agreed to is looked at", async () => {
      network = "look";
      const other = "\\\\elsewhere\\share\\song.mp3";
      const { looked } = await open({ path: REMOTE, relativePath: other });
      assert.deepEqual(asked, [["song.mp3", "elsewhere"], ["song.mp3", "198.51.100.7"], "locate"]);
      assert.deepEqual(looked.filter(isRemote), [
        { file: other, asked: 1 },
        { file: REMOTE, asked: 2 },
      ]);
    });

    test("a file beside the project comes first, without a question", async () => {
      const beside = path.win32.join(path.win32.dirname(target), "song.mp3");
      const { opened } = await open({ path: REMOTE }, [REMOTE, beside]);
      assert.deepEqual(asked, []);
      assert.equal(mediaFiles.lookup(opened.media.url)?.path, beside);
    });

    test("a project on that same computer is as before", () => {
      const media = /** @type {any} */ ({ name: "song.mp3", path: REMOTE, relativePath: "..\\music\\song.mp3" });
      assert.deepEqual(mediaCandidates("\\\\198.51.100.7\\projects\\a.ebee", media, "win32"), {
        here: ["\\\\198.51.100.7\\projects\\music\\song.mp3", REMOTE, "\\\\198.51.100.7\\projects\\song.mp3"],
        elsewhere: [],
      });
    });
  });

  test("media gone: the user is asked where it is", async () => {
    const gone = path.join(folder, "gone.m4a");
    fs.writeFileSync(gone, bytes);
    const target = path.join(folder, "gone.ebee");
    await saveAs(target, { mediaUrl: mediaFiles.share(gone), embed: false, duration: 2, sections });
    fs.rmSync(gone);

    answers.locate = null;
    assert.deepEqual(await projects.open(page, target), { ok: false, canceled: true });
    assert.deepEqual(answers.asked.at(-1), ["locate", "gone.m4a"]);

    answers.locate = mediaFile;
    const opened = await projects.open(page, target);
    assert.equal(opened.relinked, true);
    assert.equal(opened.media.name, "Song [x].m4a");
  });

  test("not a project: refused", async () => {
    const fake = path.join(folder, "fake.ebee");
    fs.writeFileSync(fake, "hello");
    await assert.rejects(projects.open(page, fake), ProjectFormatError);
    await assert.rejects(projects.open(page, mediaFile), ProjectFormatError);
    await assert.rejects(
      projects.save(page, { file: null, mediaUrl: "https://example.com/x", embed: false, duration: 1, sections }),
      /can name/,
    );
  });

  test("saved without asking only over a project this window opened or saved", async () => {
    const mediaUrl = mediaFiles.share(mediaFile);
    const request = { mediaUrl, embed: false, duration: 2, sections };
    // Any other file is left as it was, whatever its name.
    for (const name of ["notes.txt", "elsewhere.ebee", ".bashrc"]) {
      const other = path.join(folder, name);
      fs.writeFileSync(other, "keep me");
      await assert.rejects(projects.save(page, { ...request, file: other }), /Use Save as/, name);
      assert.equal(fs.readFileSync(other, "utf8"), "keep me", `${name} untouched`);
    }

    // Saved as: then that window can save over it, and no other can.
    const mine = path.join(folder, "mine.ebee");
    await saveAs(mine, request);
    assert.equal((await projects.save(page, { ...request, file: mine })).ok, true, "saved again");
    await assert.rejects(projects.save(otherPage, { ...request, file: mine }), /Use Save as/, "not another window's");

    // Opened: the same.
    const opener = { id: 3 };
    await projects.open(opener, mine);
    assert.equal((await projects.save(opener, { ...request, file: mine })).ok, true, "saved after opening");

    // Even one it opened, only as a project (a name that isn't .ebee can't have been opened).
    await assert.rejects(projects.save(opener, { ...request, file: mediaFile }), /Use Save as/);
  });
});
