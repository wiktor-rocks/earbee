// Custom shortcuts (src/features/custom-shortcuts.js, ui/shortcut-editor.js):
// Settings › Shortcuts lists every shortcut; a key's button takes the next
// press; the new key works and the old one doesn't, everywhere its label is
// shown too; a key another shortcut has is asked about, then taken; the
// standard keys and the system's are refused; Esc stops waiting without
// closing the dialog; ↺ and Reset to default (which asks first) put the keys
// back; the bar on top (search, the count, Reset), changed shortcuts marked,
// the quiet ✕ and "+". Then what a code review
// found: a symbol at a letter's place (AZERTY ,) is kept as that symbol; a
// held key is let go when ⌘ goes up or the window loses focus; a menu command
// waits while the page's own file picker is up; a key that moves in a text
// (Ctrl+←) stays the text field's. Opens its own file, so it also runs alone.
// Part of the end-to-end run (see run.cjs); `h` is the harness.
const fs = require("fs");
const path = require("path");

module.exports = async function (h) {
  const { wc, js, key, check, sleep, openFile, ensurePaused, playing, pos, shot, prefsFile, FIXTURES } = h;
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
  // Settings › Shortcuts' bar.
  const bar = `document.querySelector("#settings-shortcuts .shortcut-bar")`;
  const barShown = () =>
    js(`(() => {
      const bar = ${bar};
      const button = bar.querySelector(".shortcut-reset-all");
      return {
        disabled: button.disabled,
        button: !button.hidden,
        count: bar.querySelector(".shortcut-count").textContent,
        asking: !bar.querySelector(".shortcut-confirm").hidden,
        question: bar.querySelector(".shortcut-confirm-text").textContent,
      };
    })()`);
  const resetAll = async () => {
    await js(`${bar}.querySelector(".shortcut-reset-all").click()`);
    await sleep(100);
    await js(`${bar}.querySelector(".shortcut-confirm .primary").click()`);
    await sleep(300);
  };
  const find = async (text) => {
    await js(
      `(() => { const input = ${bar}.querySelector("input"); input.value = ${JSON.stringify(text)}; input.dispatchEvent(new Event("input")); input.focus(); })()`,
    );
    await sleep(100);
  };
  const rowsShown = () =>
    js(`[...document.querySelectorAll("#settings-shortcuts .shortcut-edit-row")].map((row) => row.dataset.id)`);
  const close = async () => {
    await js(`document.getElementById("settingsDialog").close()`);
    await sleep(200);
  };

  await openFile(path.join(FIXTURES, "tone.wav"));
  await ensurePaused();

  // The tab: every shortcut, the standard ones without buttons.
  await openTab();
  const untouched = await barShown();
  check(
    "Reset to default is there, greyed out with nothing changed; no Reset beside the title",
    untouched.disabled &&
      untouched.button &&
      untouched.count === "" &&
      !untouched.asking &&
      !(await js(`!!document.querySelector('#settings-shortcuts [data-key="keys"] .pref-reset')`)),
    JSON.stringify(untouched),
  );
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
  const marked = await js(`({
    changed: ${row("marks.point")}.classList.contains("changed"),
    others: document.querySelectorAll("#settings-shortcuts .shortcut-edit-row.changed").length,
    heading: ${row("marks.point")}.closest(".shortcut-edit-group").querySelector("h3").textContent,
    colour:
      getComputedStyle(${row("marks.point")}.querySelector(".shortcut-key")).color !==
      getComputedStyle(${row("marks.region")}.querySelector(".shortcut-key")).color,
  })`);
  const changedBar = await barShown();
  check(
    "a changed shortcut stands out: its row, its group's heading, the bar's count",
    marked.changed &&
      marked.others === 1 &&
      marked.heading === "Marks · 1 changed" &&
      marked.colour &&
      changedBar.count === "1 changed" &&
      !changedBar.disabled,
    JSON.stringify({ marked, changedBar }),
  );

  // Quiet rows: a key's ✕ shows on the row with the focus, not on others.
  await js(`${row("marks.point")}.querySelector(".shortcut-key").focus()`);
  await sleep(250);
  const opacity = (id) => js(`getComputedStyle(${row(id)}.querySelector(".shortcut-key-remove")).opacity`);
  const quiet = { focused: await opacity("marks.point"), other: await opacity("loop.end") };
  check(
    "a key's ✕ shows only on the row with the focus",
    quiet.focused === "1" && quiet.other === "0",
    JSON.stringify(quiet),
  );

  // The search: by name, by key, nothing found; Esc empties it, the dialog stays.
  await find("loop");
  const byName = await rowsShown();
  await find("keypad");
  const byKey = await rowsShown();
  await find("zzz");
  const none = await js(`document.querySelector("#settings-shortcuts .shortcut-none")?.textContent ?? ""`);
  key("Escape");
  await sleep(200);
  const cleared = {
    open: await isOpen(),
    value: await js(`${bar}.querySelector("input").value`),
    rows: (await rowsShown()).length,
  };
  check(
    "the search finds by name and by key; nothing found says so; Esc empties it, Settings stays open",
    byName.length > 5 &&
      byName.includes("loop.toggle") &&
      !byName.includes("marks.point") &&
      byKey.includes("loop.double") &&
      byKey.includes("loop.halve") &&
      none === "No shortcut matches “zzz”." &&
      cleared.open &&
      cleared.value === "" &&
      cleared.rows > 30,
    JSON.stringify({ byName, byKey, none, cleared }),
  );

  // The bar stays on top while the list scrolls.
  const stuck = await js(`(() => {
    const panels = document.getElementById("settingsPanels");
    panels.scrollTop = panels.scrollHeight;
    return { bar: ${bar}.getBoundingClientRect().top, panels: panels.getBoundingClientRect().top, scrolled: panels.scrollTop };
  })()`);
  check(
    "the bar stays at the top of the panel when the list scrolls",
    stuck.scrolled > 500 && Math.abs(stuck.bar - stuck.panels) < 2,
    JSON.stringify(stuck),
  );
  await shot("26-custom-shortcuts.png");

  // Reset to default asks first: Cancel (and Esc) keep the keys.
  await js(`${bar}.querySelector(".shortcut-reset-all").click()`);
  await sleep(100);
  const asking = await barShown();
  const cancelFocused = await js(`document.activeElement.textContent === "Cancel"`);
  await shot("26-custom-shortcuts-reset.png");
  await js(`earbee.prefs.set("theme", "choice", "earbee-light")`);
  await sleep(300);
  await shot("26-custom-shortcuts-light.png");
  await js(`earbee.prefs.reset("theme")`);
  await sleep(300);
  key("Escape");
  await sleep(200);
  const afterEsc = { bar: await barShown(), open: await isOpen(), keys: (await shown("marks.point")).keys };
  await js(`${bar}.querySelector(".shortcut-reset-all").click()`);
  await sleep(100);
  await js(`[...${bar}.querySelectorAll(".shortcut-confirm button")].find((b) => b.textContent === "Cancel").click()`);
  await sleep(200);
  check(
    "Reset to default asks first, Cancel focused; Esc and Cancel keep the keys",
    asking.asking &&
      !asking.button &&
      asking.question === "Put the changed shortcut back to its usual keys?" &&
      cancelFocused &&
      !afterEsc.bar.asking &&
      afterEsc.open &&
      afterEsc.keys[0] === "K" &&
      (await shown("marks.point")).keys[0] === "K" &&
      JSON.stringify(saved()["marks.point"]) ===
        JSON.stringify([{ code: "KeyK", letter: "k", ctrl: false, shift: false }]),
    JSON.stringify({ asking, cancelFocused, afterEsc }),
  );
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
  await resetAll();
  check(
    "a second key; ↺ puts one shortcut back, Reset all of them",
    two.join() === "L,N" &&
      back.keys[0] === "M" &&
      !back.reset &&
      (await shown("loop.toggle")).keys[0] === "L" &&
      JSON.stringify(saved()) === "{}",
    JSON.stringify({ two, back, saved: saved() }),
  );
  // A search keeps what it found while a key is changed: Play / pause, found
  // by its Space, stays listed, with the focus, once it has F8 instead. (It
  // used to vanish with its focused button.)
  await find("space");
  await press("play.replay", 0);
  key("F8");
  await sleep(300);
  const kept = await js(`({
    listed: !!${row("play.replay")},
    keys: [...(${row("play.replay")}?.querySelectorAll(".shortcut-key") ?? [])].map((k) => k.textContent),
    focused: document.activeElement?.closest?.(".shortcut-edit-row")?.dataset.id ?? document.activeElement?.tagName,
  })`);
  check(
    "a shortcut found by a search stays listed, with the focus, once its key is changed",
    kept.listed && kept.keys[0] === "F8" && kept.focused === "play.replay",
    JSON.stringify(kept),
  );
  await find("");
  await resetAll();

  {
    // The key it already has, pressed again: nothing changes, and the button
    // stops waiting.
    await press("marks.point", 0);
    key("M");
    await sleep(300);
    const same = await shown("marks.point");
    check(
      "pressing the key it already has stops waiting, nothing saved",
      same.keys[0] === "M" && !same.reset && JSON.stringify(saved()) === "{}",
      JSON.stringify(same),
    );

    // ↺ when another shortcut has the usual key now: asked first, so the two
    // never share it.
    const answer = async (id, label) => {
      await js(
        `[...(${row(id)}.querySelectorAll(".shortcut-note button"))].find((b) => b.textContent === ${JSON.stringify(label)})?.click()`,
      );
      await sleep(300);
    };
    const putBack = async () => {
      await js(`${row("marks.point")}.querySelector(".shortcut-reset").click()`);
      await sleep(300);
      return (await shown("marks.point")).note;
    };
    const keysNow = async () => [(await shown("marks.point")).keys[0], (await shown("loop.toggle")).keys[0]].join();
    await press("loop.toggle", 0);
    key("M");
    await sleep(300);
    await answer("loop.toggle", "Use it here");
    const taken = await keysNow();
    const question = await putBack();
    await answer("marks.point", "Leave it there");
    const left = await keysNow();
    await putBack();
    await answer("marks.point", "Take it back");
    const returned = await keysNow();
    check(
      "↺ asks when another shortcut has the key now; it's left there, or taken back, never on both",
      taken === "No key,M" &&
        question.startsWith("M is “Loop on / off” now. Take it back?") &&
        left === taken &&
        returned === "M,No key",
      JSON.stringify({ taken, question, left, returned }),
    );
    await resetAll();

    // A question open in a row: its button gets the focus once; typing in
    // the search then keeps it there, letter after letter.
    await press("marks.point", 0);
    key("L");
    await sleep(300);
    const asksFirst = await js(`document.activeElement.textContent`);
    const typedInto = [];
    for (const text of ["m", "ma", "mark"]) {
      await find(text);
      typedInto.push(await js(`document.activeElement === ${bar}.querySelector("input")`));
    }
    check(
      "a question takes the focus once; typing in the search keeps it",
      asksFirst === "Use it here" && typedInto.every(Boolean) && (await rowsShown()).includes("marks.point"),
      JSON.stringify({ asksFirst, typedInto }),
    );
    await find("");
    await answer("marks.point", "Keep it there");

    // "Play while held" on Ctrl+K, held in a mark's name: Ctrl let go first,
    // then K, still ends it. So does letting go with a dialog open.
    await press("play.hold", 0);
    key("K", ["control"]);
    await sleep(300);
    const holdKey = (await shown("play.hold")).keys[0];
    await close();
    await ensurePaused();
    const holdAndLetGo = async (meanwhile) => {
      wc.sendInputEvent({ type: "keyDown", keyCode: "K", modifiers: ["control"] });
      await sleep(300);
      const plays = await playing();
      await js(meanwhile);
      wc.sendInputEvent({ type: "keyUp", keyCode: "K" });
      await sleep(300);
      const still = await playing();
      await ensurePaused();
      return { plays, still };
    };
    await js(`document.querySelector("#marksList .mark-name").focus()`);
    const inField = await holdAndLetGo(`0`);
    await js(`document.activeElement.blur()`);
    const underDialog = await holdAndLetGo(`document.getElementById("settingsButton").click()`);
    check(
      "a held Ctrl key ends when it's let go, in a text field after Ctrl, or with a dialog open",
      holdKey === "Ctrl+K" && inField.plays && !inField.still && underDialog.plays && !underDialog.still,
      JSON.stringify({ holdKey, inField, underDialog }),
    );
    await js(`window.dispatchEvent(new Event("blur"))`); // whatever happened, nothing stays held
    await openTab();
    await resetAll();
  }

  // "Not here" (a usual key this keyboard doesn't have) always shows, even
  // in a second key's place, where an empty "+" is quiet. Here \ is typed
  // by its own key, and the key beside Shift types a letter: Loop the bar's
  // second key isn't on this keyboard.
  const notHere = await js(`(async () => {
    Object.defineProperty(navigator, "keyboard", {
      configurable: true,
      value: { getLayoutMap: async () => new Map([["Backslash", "\\\\"], ["IntlBackslash", "q"]]) },
    });
    window.dispatchEvent(new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 300));
    document.activeElement?.blur();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const keys = [...document.querySelectorAll('#settings-shortcuts .shortcut-edit-row[data-id="loop.bar"] .shortcut-key')];
    const seen = keys.map((k) => ({ text: k.textContent, slot: k.dataset.slot, opacity: getComputedStyle(k).opacity }));
    delete navigator.keyboard; // back to the real one
    window.dispatchEvent(new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 300));
    return seen;
  })()`);
  check(
    "Not here shows in a second key's place too, without pointing at the row",
    notHere.some((k) => k.text === "Not here" && k.slot === "1" && k.opacity === "1"),
    JSON.stringify(notHere),
  );

  await close();
  key("M");
  await sleep(200);
  check("M marks again", (await marks()) === withK + 1);

  // AZERTY's , is at a US M's place: recorded as ",", not as M.
  await openTab();
  await press("loop.toggle", 0);
  await js(
    `${row("loop.toggle")}.querySelector('.shortcut-key[data-slot="0"]').dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", key: ",", bubbles: true }))`,
  );
  await sleep(300);
  const azerty = await shown("loop.toggle");
  check(
    "a symbol at a letter's place (AZERTY ,) is kept as that symbol",
    azerty.keys[0] === "," &&
      JSON.stringify(saved()["loop.toggle"]) ===
        JSON.stringify([{ code: "KeyM", char: ",", ctrl: false, shift: false }]),
    JSON.stringify({ azerty, saved: saved() }),
  );
  await resetAll();
  await close();

  // Enter held: as the button is opened with it, and as it's recorded. Its
  // repeats are neither the new key nor the answer to the question.
  await openTab();
  const enter = async (repeats) => {
    for (let i = 0; i <= repeats; i++) {
      const modifiers = i ? ["isAutoRepeat"] : [];
      wc.sendInputEvent({ type: "keyDown", keyCode: "Enter", modifiers });
      wc.sendInputEvent({ type: "char", keyCode: "Enter", modifiers });
      await sleep(40);
    }
    wc.sendInputEvent({ type: "keyUp", keyCode: "Enter" });
    await sleep(200);
  };
  await js(`${row("loop.toggle")}.querySelector('.shortcut-key[data-slot="0"]').focus()`);
  await enter(5);
  const opened = await shown("loop.toggle");
  await enter(5);
  const heldOnQuestion = await shown("loop.toggle");
  const unsaved = JSON.stringify(saved()) === "{}";
  await enter(0); // a press of its own: yes
  const answered = await shown("loop.toggle");
  check(
    "Enter held opens a key's button, or is recorded, once; the question waits for a new press",
    opened.keys[0] === "Press a key…" &&
      opened.note === "" &&
      heldOnQuestion.note.startsWith("Enter is “Play / pause") &&
      unsaved &&
      answered.keys[0] === "Enter" &&
      answered.note === "",
    JSON.stringify({ opened, heldOnQuestion, unsaved, answered }),
  );
  await resetAll();

  // "?" goes by its character: given to another shortcut, ↺ asks for it back.
  const send = (target, code, typed, shift) =>
    js(
      `${target}.dispatchEvent(new KeyboardEvent("keydown", { code: ${JSON.stringify(code)}, key: ${JSON.stringify(typed)}, shiftKey: ${shift}, bubbles: true, cancelable: true }))`,
    );
  const keyButton = (id) => `${row(id)}.querySelector('.shortcut-key[data-slot="0"]')`;
  const reply = async (id, label) => {
    await js(
      `[...${row(id)}.querySelectorAll(".shortcut-note button")].find((b) => b.textContent === ${JSON.stringify(label)})?.click()`,
    );
    await sleep(300);
  };
  await press("loop.toggle", 0);
  await send(keyButton("loop.toggle"), "Slash", "?", true);
  await sleep(300);
  await reply("loop.toggle", "Use it here");
  const given = [(await shown("loop.toggle")).keys[0], (await shown("help")).keys[0]].join();
  await js(`${row("help")}.querySelector(".shortcut-reset").click()`);
  await sleep(300);
  const wanted = (await shown("help")).note;
  await reply("help", "Take it back");
  const returned = [(await shown("loop.toggle")).keys[0], (await shown("help")).keys[0]].join();
  check(
    "? given to another shortcut: ↺ asks before taking it back, so it's never on both",
    given === "?,No key" && wanted.startsWith("? is “Loop on / off” now. Take it back?") && returned === "No key,?",
    JSON.stringify({ given, wanted, returned }),
  );
  await resetAll();

  // A dead key at a letter's place can't be one.
  await press("loop.toggle", 0);
  await send(keyButton("loop.toggle"), "KeyY", "Dead", false);
  await sleep(300);
  const dead = await shown("loop.toggle");
  check(
    "a key that only adds an accent is refused, nothing saved",
    dead.keys[0] === "L" && /only adds an accent/.test(dead.note) && JSON.stringify(saved()) === "{}",
    JSON.stringify(dead),
  );
  await close();

  // An Arabic keyboard, known by the letter typed before: Shift+L types /
  // there, and clears the loop. On a Latin one the same press doesn't.
  const loopAfter = async (before) => {
    await js(`import("./src/features/playback.js").then((m) => m.setLoopRegion({ start: 1, end: 2, enabled: true }))`);
    await send("document.body", ...before, false);
    await send("document.body", "KeyL", "/", true);
    await sleep(100);
    const left = await js(`import("./src/features/playback.js").then((m) => m.getLoopRegion() !== null)`);
    await js(`import("./src/features/playback.js").then((m) => m.setLoopRegion(null))`);
    return left;
  };
  const arabic = await loopAfter(["KeyG", "ل"]);
  const latin = await loopAfter(["KeyG", "g"]);
  check(
    "Arabic: Shift+L clears the loop, though it types /; not on a Latin keyboard",
    !arabic && latin,
    JSON.stringify({ arabic, latin }),
  );

  // Z held plays; a release that never comes is made up when the window
  // loses focus, or when ⌘ goes up (a Mac drops releases while it's down).
  await ensurePaused();
  wc.sendInputEvent({ type: "keyDown", keyCode: "Z" });
  await sleep(300);
  const heldPlays = await playing();
  await js(`window.dispatchEvent(new Event("blur"))`);
  await sleep(300);
  const afterBlur = await playing();
  wc.sendInputEvent({ type: "keyDown", keyCode: "Z" });
  await sleep(300);
  const heldAgain = await playing();
  await js(`window.dispatchEvent(new KeyboardEvent("keyup", { key: "Meta", code: "MetaLeft" }))`);
  await sleep(300);
  const afterMeta = await playing();
  wc.sendInputEvent({ type: "keyUp", keyCode: "Z" }); // the real release, late: nothing more
  await sleep(100);
  check(
    "Z held plays; it's let go when the window loses focus, and when ⌘ goes up",
    heldPlays && !afterBlur && heldAgain && !afterMeta && !(await playing()),
    JSON.stringify({ heldPlays, afterBlur, heldAgain, afterMeta }),
  );

  // While the page's own file picker is up (Ctrl+O; the picker is stubbed
  // out here), a command from the menu bar waits: on a Mac, File › Open
  // would go over it. Once the picker is closed, it runs.
  await js(`void (document.getElementById("file").click = () => {})`);
  key("O", ["control"]);
  await sleep(100);
  wc.send("menu:command", { command: "settings" });
  await sleep(300);
  const whilePicking = await isOpen();
  await js(`document.getElementById("file").dispatchEvent(new Event("cancel"))`);
  wc.send("menu:command", { command: "settings" });
  await sleep(300);
  const afterCancel = await isOpen();
  await js(`delete document.getElementById("file").click`);
  check(
    "a menu command waits while the file picker is up, and runs once it's closed",
    !whilePicking && afterCancel,
    JSON.stringify({ whilePicking, afterCancel }),
  );
  await close();

  // Ctrl+← as Step back: it steps back, but in a text field it's still
  // the field's (a word back), as are the other keys that move or delete
  // in a text.
  await openTab();
  await press("step.back", 0);
  key("Left", ["control"]);
  await sleep(300);
  const ctrlLeft = (await shown("step.back")).keys[0];
  await close();
  await js(`import("./src/context.js").then(({ player }) => player.transport.seek(2))`);
  await sleep(200);
  await js(`(() => {
    const field = Object.assign(document.createElement("input"), { id: "textKeysField", value: "one two three" });
    document.body.append(field);
    field.focus();
    field.setSelectionRange(13, 13);
  })()`);
  key("Left", ["control"]);
  await sleep(200);
  const inField = { caret: await js(`textKeysField.selectionStart`), at: await pos() };
  await js(`textKeysField.remove()`);
  key("Left", ["control"]);
  await sleep(200);
  const outside = await pos();
  await openTab();
  await resetAll();
  await close();
  check(
    "Ctrl+← set as Step back steps back, but in a text field it moves a word back",
    ctrlLeft === "Ctrl+←" && inField.caret === 8 && inField.at === 2 && outside < 2 && JSON.stringify(saved()) === "{}",
    JSON.stringify({ ctrlLeft, inField, outside }),
  );
};
