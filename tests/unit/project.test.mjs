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
const {
  answer,
  createProjectFiles,
  mediaCandidates,
  projectNameFor,
  readHeader,
} = require("../../electron/project-files.js");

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
  const answers = { save: null, locate: null, changed: null, replace: null, asked: [] };
  const dialogs = {
    save: async (_sender, defaultPath) => (answers.asked.push(["save", defaultPath]), answers.save),
    open: async () => null,
    locate: async (_sender, name) => (answers.asked.push(["locate", name]), answers.locate),
    confirm: async () => "cancel",
    changed: async (_sender, name) => (answers.asked.push(["changed", name]), answers.changed),
    replace: async (_sender, name) => (answers.asked.push(["replace", name]), answers.replace),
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

  /* ---------- The project's file changed since it was opened ---------- */

  describe("one project in two windows, or changed by another program", () => {
    const stems = (first) => ({
      version: 1,
      stems: {
        codec: "opus",
        audio: { bass: new Uint8Array(200_000).fill(first), drums: Uint8Array.from({ length: 70 }, (_, i) => i) },
      },
    });
    const withMarks = (label, count = 3) => ({
      marks: {
        version: 1,
        marks: Array.from({ length: count }, (_, i) => ({ id: `m${i}`, start: i, end: null, label, color: "amber" })),
      },
      stems: stems(7),
    });
    const labels = async (file) => parseProject((await readHeader(file)).text).sections.marks.marks.map((m) => m.label);
    let count = 0;
    // A project with its song (its only copy) and stems inside, opened in two windows.
    async function twoWindows() {
      const song = path.join(folder, `only-${++count}.m4a`);
      const content = Buffer.from(Array.from({ length: 200_000 }, (_, i) => (i * i + count) % 251));
      fs.writeFileSync(song, content);
      const target = path.join(folder, `shared-${count}.ebee`);
      const request = { mediaUrl: mediaFiles.share(song), embed: true, duration: 2 };
      await saveAs(target, { ...request, sections: { ...withMarks("first", 1) } }, { id: 10 });
      fs.rmSync(song);
      const [a, b] = [{ id: 11 }, { id: 12 }];
      const [inA, inB] = [await projects.open(a, target), await projects.open(b, target)];
      const save = (sender, opened, sections, more = {}) =>
        projects.save(sender, {
          file: target,
          mediaUrl: opened.media.url,
          embed: true,
          duration: 2,
          sections,
          ...more,
        });
      answers.asked.length = 0;
      return { target, content, a, b, inA, inB, save };
    }
    const intact = async (target, content) => {
      const again = await projects.open({ id: 13 }, target);
      assert.ok((await body(again.media.url)).equals(content), "the song is the same");
      const audio = again.sections.stems.stems.audio;
      assert.ok((await body(audio.bass.url)).equals(Buffer.alloc(200_000, 7)), "the stems are the same");
      assert.equal((await body(audio.drums.url)).length, 70);
    };

    test("both save: asked first; the song and stems stay byte for byte, and both windows go on reading them", async () => {
      const { target, content, a, b, inA, inB, save } = await twoWindows();
      assert.equal((await save(b, inB, withMarks("B", 40))).ok, true);
      assert.deepEqual(answers.asked, [], "B's file was as it knew it");
      assert.ok((await body(inA.media.url)).equals(content), "A goes on reading the song");
      assert.ok((await body(inA.media.url, "bytes=1000-1999")).equals(content.subarray(1000, 2000)));
      const bass = inA.sections.stems.stems.audio.bass.url;
      assert.ok((await body(bass)).equals(Buffer.alloc(200_000, 7)), "…and the stems");

      answers.changed = "replace";
      assert.equal((await save(a, inA, withMarks("A"))).ok, true);
      assert.deepEqual(answers.asked, [["changed", path.basename(target)]]);
      assert.deepEqual(await labels(target), ["A", "A", "A"]);
      await intact(target, content);
      assert.ok((await body(inB.media.url)).equals(content), "B goes on reading the song");

      // Each knows its own save: again without a question.
      answers.asked.length = 0;
      assert.equal((await save(a, inA, withMarks("A2"))).ok, true);
      assert.deepEqual(answers.asked, []);
    });

    test("Cancel leaves the other's version; Save as puts this one somewhere else", async () => {
      const { target, content, a, b, inA, inB, save } = await twoWindows();
      await save(b, inB, withMarks("B"));
      answers.changed = "cancel";
      assert.deepEqual(await save(a, inA, withMarks("A")), { ok: false, canceled: true });
      assert.deepEqual(await labels(target), ["B", "B", "B"]);

      answers.changed = "saveAs";
      answers.save = path.join(folder, `elsewhere-${count}.ebee`);
      const saved = await save(a, inA, withMarks("A"));
      assert.equal(saved.path, answers.save);
      assert.deepEqual(await labels(target), ["B", "B", "B"]);
      assert.deepEqual(await labels(answers.save), ["A", "A", "A"]);
      await intact(answers.save, content);
    });

    test("a save by itself never asks and never replaces it", async () => {
      const { target, a, b, inA, inB, save } = await twoWindows();
      await save(b, inB, withMarks("B"));
      answers.changed = "replace";
      const saved = await save(a, inA, withMarks("A"), { quiet: true });
      assert.equal(saved.ok, false);
      assert.ok(!saved.canceled);
      assert.match(saved.error, /was changed/);
      assert.deepEqual(answers.asked, []);
      assert.deepEqual(await labels(target), ["B", "B", "B"]);
    });

    test("replaced by a version with another song: nothing is read from it, and the save is refused", async () => {
      const { target, content, a, inA, save } = await twoWindows();
      const other = path.join(folder, `other-${count}.m4a`);
      fs.writeFileSync(other, Buffer.from(content).reverse()); // as long, but not it
      const theirs = path.join(folder, `theirs-${count}.ebee`);
      await saveAs(
        theirs,
        { mediaUrl: mediaFiles.share(other), embed: true, duration: 2, sections: withMarks("theirs") },
        { id: 14 },
      );
      fs.renameSync(theirs, target);
      const before = fs.readFileSync(target);
      assert.equal((await mediaFiles.respond(new Request(inA.media.url))).status, 404);
      answers.changed = "replace";
      await assert.rejects(save(a, inA, withMarks("A")), /song or video/);
      assert.ok(fs.readFileSync(target).equals(before), "left as it was");
      assert.deepEqual(
        fs.readdirSync(folder).filter((name) => name.endsWith(".tmp")),
        [],
      );
    });

    test("only its time changed (copied back by a sync program): no question", async () => {
      const { target, content, a, inA, save } = await twoWindows();
      const later = new Date(Date.now() + 60_000);
      fs.utimesSync(target, later, later);
      assert.equal((await save(a, inA, withMarks("A"))).ok, true);
      assert.deepEqual(answers.asked, []);
      await intact(target, content);
    });

    test("changed while the save was being written: asked then, not replaced", async () => {
      const { target, a, b, inA, inB, save } = await twoWindows();
      await save(b, inB, withMarks("B"));
      const theirs = fs.readFileSync(target);
      answers.changed = "replace";
      await save(a, inA, withMarks("A")); // A knows the file now
      answers.asked.length = 0;
      answers.changed = "cancel";
      const { appendFile } = fs.promises;
      fs.promises.appendFile = async (...args) => {
        fs.promises.appendFile = appendFile;
        fs.writeFileSync(target, theirs); // meanwhile
        return appendFile(...args);
      };
      try {
        assert.deepEqual(await save(a, inA, withMarks("A3", 5)), { ok: false, canceled: true });
      } finally {
        fs.promises.appendFile = appendFile;
      }
      assert.deepEqual(answers.asked, [["changed", path.basename(target)]]);
      assert.ok(fs.readFileSync(target).equals(theirs));
      assert.deepEqual(
        fs.readdirSync(folder).filter((name) => name.endsWith(".tmp")),
        [],
      );
    });

    test("a linked project too; one that was deleted is simply written again", async () => {
      const target = path.join(folder, "linked-twice.ebee");
      const request = { mediaUrl: mediaFiles.share(mediaFile), embed: false, duration: 2, sections };
      const [a, b] = [{ id: 21 }, { id: 22 }];
      await saveAs(target, request, a);
      await projects.open(b, target);
      await projects.save(b, { ...request, file: target, sections: { marks: { version: 1, marks: [] } } });
      const theirs = fs.readFileSync(target, "utf8");
      answers.changed = "cancel";
      assert.equal((await projects.save(a, { ...request, file: target })).canceled, true);
      assert.equal(fs.readFileSync(target, "utf8"), theirs);
      fs.rmSync(target);
      answers.asked.length = 0;
      assert.equal((await projects.save(a, { ...request, file: target })).ok, true);
      assert.deepEqual(answers.asked, []);
    });
  });

  test("Save as, the name typed without .ebee: asked before replacing the project it turns out to be", async () => {
    const target = path.join(folder, "Take five.ebee");
    fs.writeFileSync(target, "someone's work");
    const bare = path.join(folder, "Take five");
    const other = path.join(folder, "Take six");
    const request = { file: null, mediaUrl: mediaFiles.share(mediaFile), embed: false, duration: 2, sections };
    const typed = [bare, other];
    const before = dialogs.save;
    dialogs.save = async (_sender, offered) => (answers.asked.push(["save", offered]), typed.shift() ?? null);
    answers.asked.length = 0;
    try {
      answers.replace = false; // No: the Save dialog again, at that name
      const saved = await projects.save(page, request);
      assert.equal(saved.path, `${other}.ebee`);
      assert.deepEqual(answers.asked.slice(1), [
        ["replace", "Take five.ebee"],
        ["save", target],
      ]);
      assert.equal(fs.readFileSync(target, "utf8"), "someone's work");

      typed.push(bare);
      answers.replace = true;
      assert.equal((await projects.save(page, request)).path, target);
      assert.equal(parseProject(fs.readFileSync(target, "utf8")).media.path, mediaFile);

      // Typed in full: the system's dialog has asked already.
      answers.asked.length = 0;
      typed.push(target);
      await projects.save(page, request);
      assert.deepEqual(
        answers.asked.map(([what]) => what),
        ["save"],
      );
    } finally {
      dialogs.save = before;
    }
  });

  /* ---------- The song's file has gone ---------- */

  test("the song renamed or unplugged: a project linking to it is saved all the same", async () => {
    const song = path.join(folder, "renamed.m4a");
    fs.writeFileSync(song, bytes);
    const mediaUrl = mediaFiles.share(song);
    const target = path.join(folder, "renamed.ebee");
    const request = { mediaUrl, embed: false, duration: 2, sections };
    fs.rmSync(song);
    await saveAs(target, request); // never saved before
    assert.equal((await projects.save(page, { ...request, file: target })).ok, true, "and again");
    const { media } = parseProject(fs.readFileSync(target, "utf8"));
    assert.deepEqual([media.path, media.size], [song, 300]);

    // It can't go inside, and the message says which file, and where it was.
    await assert.rejects(
      saveAs(path.join(folder, "inside-gone.ebee"), { ...request, embed: true }),
      (error) =>
        error instanceof ProjectFormatError && error.message.includes("renamed.m4a") && error.message.includes(folder),
    );
    assert.ok(!fs.existsSync(path.join(folder, "inside-gone.ebee")));
  });

  test("the project's folder has gone, or the disk is full: said plainly", async () => {
    const stick = path.join(folder, "stick");
    fs.mkdirSync(stick);
    const target = path.join(stick, "on-stick.ebee");
    const request = { mediaUrl: mediaFiles.share(mediaFile), embed: false, duration: 2, sections };
    await saveAs(target, request);
    fs.rmSync(stick, { recursive: true });
    await assert.rejects(
      projects.save(page, { ...request, file: target }),
      (error) => error instanceof ProjectFormatError && error.message.includes(stick) && /Save as/.test(error.message),
    );

    const { error } = console;
    console.error = () => {};
    try {
      const full = await answer(async () => {
        throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC", syscall: "write" });
      });
      assert.match(full.error, /^There's no space left on the disk/);
    } finally {
      console.error = error;
    }
  });
});
