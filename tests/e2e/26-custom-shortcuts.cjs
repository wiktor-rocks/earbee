// Custom shortcuts (src/features/custom-shortcuts.js, ui/shortcut-editor.js):
// Settings › Shortcuts lists every shortcut; a key's button takes the next
// press; the new key works and the old one doesn't, everywhere its label is
// shown too; a key another shortcut has is asked about, then taken; the
// standard keys and the system's are refused; Esc stops waiting without
// closing the dialog; ↺ and Reset put the keys back. Opens its own file, so
// it also runs alone.
// Part of the end-to-end run (see run.cjs); `h` is the harness.
const fs = require("fs");
const path = require("path");

module.exports = async function (h) {
  const { js, key, check, sleep, openFile, ensurePaused, shot, prefsFile, FIXTURES } = h;
  const saved = () => JSON.parse(fs.readFileSync(prefsFile, "utf8")).shortcuts?.keys ?? {};
  const isOpen = () => js(`document.getElementById("settingsDialog").open`);
  const marks = () => js(`document.querySelectorAll("#marksList .mark-row").length`);
  const row = (id) => `document.querySelector('#settings-shortcuts .shortcut-edit-row[data-id="${id}"]')`;
  // A row as shown: its keys' labels, its note, whether ↺ shows.
  const shown = (id) =>
    js(`(() => {
      const row = ${row(id)};
      return {
        keys: [...row.querySelectorAll(".shortcut-key, kbd")].map((k) => k.textContent),
        note: row.querySelector(".shortcut-note")?.textContent ?? "",
        reset: !row.querySelector(".shortcut-reset").hidden,
      };
    })()`);
  const press = async (id, slot) => {
    await js(`${row(id)}.querySelector('.shortcut-key[data-slot="${slot}"]').click()`);
    await sleep(100);
  };
  const openTab = async () => {
    if (!(await isOpen())) await js(`document.getElementById("settingsButton").click()`);
    await sleep(200);
    await js(`document.getElementById("settings-tab-shortcuts").click()`);
    await sleep(100);
  };
  const close = async () => {
    await js(`document.getElementById("settingsDialog").close()`);
    await sleep(200);
  };

  await openFile(path.join(FIXTURES, "tone.wav"));
  await ensurePaused();

  // The tab: every shortcut, the standard ones without buttons.
  await openTab();
  const save = await shown("file.save");
  check(
    "Settings › Shortcuts lists them; Save is standard, without a button",
    (await js(`document.querySelectorAll("#settings-shortcuts .shortcut-edit-row").length`)) > 30 &&
      save.keys.join() === "Ctrl+S" &&
      !(await js(`!!${row("file.save")}.querySelector(".shortcut-key")`)),
    JSON.stringify(save),
  );

  // M → K for "Mark a point".
  await press("marks.point", 0);
  const waiting = await shown("marks.point");
  key("K");
  await sleep(300);
  const after = await shown("marks.point");
  check(
    "a key's button waits for a press, which becomes the key; saved, ↺ shows",
    waiting.keys[0] === "Press a key…" &&
      after.keys[0] === "K" &&
      after.reset &&
      JSON.stringify(saved()["marks.point"]) ===
        JSON.stringify([{ code: "KeyK", letter: "k", ctrl: false, shift: false }]),
    JSON.stringify({ waiting, after, saved: saved() }),
  );
  await shot("26-custom-shortcuts.png");
  await close();
  const before = await marks();
  key("M");
  await sleep(200);
  const withM = await marks();
  key("K");
  await sleep(200);
  const withK = await marks();
  const labels = await js(`({
    title: document.getElementById("addPoint").title,
    legend: document.getElementById("shortcutList").textContent.includes("KMark a point"),
  })`);
  check(
    "K marks a point now, M doesn't; the tooltip and the shortcuts list say K",
    withM === before && withK === before + 1 && labels.title === "Mark a point where you are (K)" && labels.legend,
    JSON.stringify({ before, withM, withK, labels }),
  );

  // A key another shortcut has: asked, then taken.
  await openTab();
  await press("marks.point", 0);
  key("L");
  await sleep(300);
  const asked = await shown("marks.point");
  await js(`[...${row("marks.point")}.querySelectorAll(".shortcut-note button")][0].click()`);
  await sleep(300);
  const loop = await shown("loop.toggle");
  check(
    "a key Loop on / off has: asked about, then taken; Loop is left without a key",
    asked.note.startsWith("L is “Loop on / off”. Use it here instead?") &&
      (await shown("marks.point")).keys[0] === "L" &&
      loop.keys[0] === "No key" &&
      JSON.stringify(saved()["loop.toggle"]) === "[]",
    JSON.stringify({ asked, loop, saved: saved() }),
  );

  // Refused: a standard key, a key the system keeps, Alt.
  await press("marks.point", 1);
  key("S", ["control"]);
  await sleep(200);
  const standard = (await shown("marks.point")).note;
  await press("marks.point", 1);
  key("C", ["control"]);
  await sleep(200);
  const system = (await shown("marks.point")).note;
  check(
    "a standard key and the system's are refused, nothing saved",
    standard === "Ctrl+S is “Save the project”, which can't be changed." &&
      system.startsWith("Ctrl+C is kept for the system") &&
      saved()["marks.point"].length === 1,
    JSON.stringify({ standard, system }),
  );

  // Esc stops waiting, and the dialog stays open.
  await press("marks.point", 1);
  key("Escape");
  await sleep(200);
  check(
    "Esc stops waiting without closing Settings",
    (await isOpen()) && (await shown("marks.point")).keys.includes("+"),
    JSON.stringify(await shown("marks.point")),
  );

  // A second key, then ↺ and Reset.
  await press("marks.point", 1);
  key("N");
  await sleep(300);
  const two = (await shown("marks.point")).keys;
  await js(`${row("marks.point")}.querySelector(".shortcut-reset").click()`);
  await sleep(300);
  const back = await shown("marks.point");
  await js(`document.querySelector('#settings-shortcuts [data-key="keys"] .pref-reset').click()`);
  await sleep(300);
  check(
    "a second key; ↺ puts one shortcut back, Reset all of them",
    two.join() === "L,N" &&
      back.keys[0] === "M" &&
      !back.reset &&
      (await shown("loop.toggle")).keys[0] === "L" &&
      JSON.stringify(saved()) === "{}",
    JSON.stringify({ two, back, saved: saved() }),
  );
  await close();
  key("M");
  await sleep(200);
  check("M marks again", (await marks()) === withK + 1);
};
