// Security (last: its eval probe itself counts as a CSP violation).
// Part of the end-to-end run (see run.cjs); `h` is the harness.
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

module.exports = async function (h) {
  const { securityWarnings, js, check, recentFiles, share, FIXTURES, OUTPUT } = h;
  const { filesRead, setFiles, openFile, key, sleep } = h;
  const message = () => js(`__message()?.text ?? ""`);
  const clearMessage = () => js(`document.querySelectorAll("#notices .toast").forEach((t) => t.click())`);

  {
    const evalBlocked = await js(`(() => { try { eval("1"); return false; } catch { return true; } })()`);
    check("Content-Security-Policy is in force (eval blocked)", evalBlocked);
    check("no Electron security warnings", securityWarnings.length === 0, securityWarnings.join(" | "));
  }

  {
    // Downloads are served by a private URL (electron/media-files.js); a
    // URL the app didn't hand out serves nothing.
    const statuses = await js(
      `Promise.all(["earbee-media://00000000-0000-0000-0000-000000000000/x.mp3", "earbee-media://etc/passwd", "earbee-media://localhost/etc/passwd"].map((url) => fetch(url).then((r) => r.status, () => "refused")))`,
    );
    check(
      "only downloads are served by the media URL (404 otherwise)",
      statuses.every((s) => s === 404),
      JSON.stringify(statuses),
    );
  }

  {
    // Recent files (electron/recent-files.js): the page names an entry by
    // its id, never by a path, and can't put a path of its own on the list.
    const functions = await js(`Object.keys(earbee.recent).sort()`);
    check(
      "the recent files' bridge has only its six functions",
      functions.join() === "clear,list,note,onChanged,open,remove",
      functions.join(),
    );
    const before = JSON.stringify(recentFiles.list());
    const opened = await js(`earbee.recent.open("/etc/passwd")`);
    check("a path doesn't open as a recent file", opened.ok === false && !opened.media, JSON.stringify(opened));
    await js(
      `Promise.all(["/etc/passwd", "file:///etc/passwd", "earbee-media://etc/passwd"].map((url) => earbee.recent.note(url)))`,
    );
    check(
      "a path doesn't go on the recent list",
      JSON.stringify(recentFiles.list()) === before,
      JSON.stringify(recentFiles.list()),
    );
  }

  {
    // Saving a project (electron/project-files.js): without the Save
    // dialog, only over a project this window opened or saved. Any other
    // path the page names is refused and left as it was, even with real
    // media to save.
    const mediaUrl = share(path.join(FIXTURES, "tone.wav"));
    const results = [];
    for (const name of ["not-a-project.txt", "not-opened.ebee"]) {
      const file = path.join(OUTPUT, name);
      fs.writeFileSync(file, "keep me");
      const saved = await js(
        `earbee.project.save({ file: ${JSON.stringify(file)}, mediaUrl: ${JSON.stringify(mediaUrl)}, embed: false, duration: 1, sections: {} })`,
      );
      results.push({ name, saved, kept: fs.readFileSync(file, "utf8") === "keep me" });
      fs.rmSync(file, { force: true });
    }
    check(
      "a project is saved only over one the window opened or saved",
      results.every(({ saved, kept }) => saved.ok === false && /Save as/.test(saved.error) && kept),
      JSON.stringify(results),
    );
  }

  {
    // Projects made to read files outside them (src/project/format.js
    // attachBlobs, src/core/media.js singleFileFormats).
    const outside = path.join(OUTPUT, "outside");
    fs.rmSync(outside, { recursive: true, force: true });
    fs.mkdirSync(outside);
    const secret = "NOBODY ELSE MAY HAVE THIS";
    const letter = path.join(outside, "letter.txt");
    const recording = path.join(outside, "recording.wav");
    fs.writeFileSync(letter, secret);
    fs.copyFileSync(path.join(FIXTURES, "tone.wav"), recording);
    const readOutside = () => filesRead.filter((url) => url.includes("/outside/"));
    const make = (name, { media, sections = {}, inside }) => {
      const header = { format: "earbee-project", version: 1, media, sections };
      const file = path.join(outside, name);
      fs.writeFileSync(
        file,
        Buffer.concat([
          Buffer.from(JSON.stringify(header)),
          ...(inside ? [Buffer.from([0]), Buffer.from(inside)] : []),
        ]),
      );
      return file;
    };
    await openFile(path.join(FIXTURES, "tone.wav"));

    // Its "stems" are a letter of yours; kept, it would go into the next save.
    const ids = ["vocals", "drums", "bass", "guitar", "piano", "other"];
    const url = pathToFileURL(letter).href;
    const stems = {
      sampleRate: 12345,
      length: 1000,
      codec: "opus",
      audio: Object.fromEntries(ids.map((id) => [id, { url, size: secret.length }])),
      mix: {},
    };
    const withStems = make("stems.ebee", {
      media: { name: "clicks.wav", path: path.join(FIXTURES, "clicks.wav"), embedded: false },
      sections: { stems: { version: 1, stems } },
    });
    await clearMessage();
    await setFiles(withStems);
    for (let i = 0; i < 100 && (await js(`fileName.textContent`)) !== "clicks.wav"; i++) await sleep(100);
    await sleep(1000);
    const before = fs.statSync(withStems).mtimeMs;
    key("S", ["control"]);
    for (let i = 0; i < 50 && fs.statSync(withStems).mtimeMs === before; i++) await sleep(100);
    await sleep(300);
    check(
      "a project's stems are only what's inside it: a file it names isn't read, or saved in it",
      (await js(`fileName.textContent`)) === "clicks.wav" &&
        fs.statSync(withStems).mtimeMs !== before &&
        readOutside().length === 0 &&
        !fs.readFileSync(withStems).includes(secret),
      JSON.stringify({
        read: readOutside(),
        saved: fs.readFileSync(withStems).includes(secret),
        said: await message(),
      }),
    );

    // Its song is a playlist naming a recording of yours.
    filesRead.length = 0;
    const playlist = `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:10\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:6.0,\n${pathToFileURL(recording).href}\n#EXT-X-ENDLIST\n`;
    for (const name of ["song.mp3", "song.mp4"]) {
      const file = make(`${name}.ebee`, { media: { name, size: playlist.length, embedded: true }, inside: playlist });
      await clearMessage();
      await setFiles(file);
      let said = "";
      for (let i = 0; i < 50 && !said; i++) {
        await sleep(100);
        said = await message();
      }
      await sleep(500);
      check(
        `a song that's a playlist doesn't open, nor what it names (${name})`,
        said !== "" && readOutside().length === 0,
        JSON.stringify({ read: readOutside(), said }),
      );
    }
    await openFile(path.join(FIXTURES, "tone.wav"));
    fs.rmSync(outside, { recursive: true, force: true });
  }
};
