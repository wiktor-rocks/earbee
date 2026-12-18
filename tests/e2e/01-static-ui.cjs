// Static UI and offline: the dock's knobs, bundled fonts, the shortcuts list.
// Part of the end-to-end run (see run.cjs); `h` is the harness.

module.exports = async function (h) {
  const { js, check } = h;

  // The dock: a knob over every setting's slider (the EQ bands' in a popover),
  // and the speed presets (a few next to the knob, all behind "…").
  check(
    "every slider has a knob",
    await js(
      `["speed", "volume", "balance", "semitoneShift", "centShift", "eqLow", "eqLowMid", "eqMid", "eqHighMid", "eqHigh", "eqFocusLow", "eqFocusHigh"].every((id) => document.getElementById(id).parentElement.matches(".knob"))`,
    ),
  );
  check(
    "the EQ bands are knobs in their popover",
    (await js(`eqPopover.querySelectorAll("#eqKnobs .knob").length`)) === 5,
  );
  check(
    "the Focus: Off and a chip per preset, two knobs, off to start with",
    (await js(
      `[eqFocusChips.children.length, eqFocusKnobs.querySelectorAll(".knob").length, eqFocusSummary.hidden, eqFocusChips.querySelector(".active")?.dataset.focus].join()`,
    )) === "9,2,true,off",
  );

  // A preset keeps its range and turns the EQ on; the side panel names it.
  // One end pushes the other along; Off cuts nothing again.
  const focus = () =>
    js(
      `[eqFocusLowValue.textContent, eqFocusHighValue.textContent, eqToggle.textContent, eqFocusSummary.hidden ? "" : eqFocusSummary.textContent, eqFocusChips.querySelector(".active")?.dataset.focus ?? "custom"].join()`,
    );
  await js(`eqFocusChips.querySelector('[data-focus="bass"]').click()`);
  check(
    "a Focus preset: its notes, the EQ on, its name in the side panel",
    (await focus()) === "B0,C5,On,Bass guitar · B0–C5,bass",
    await focus(),
  );
  await js(
    `(() => { const input = document.getElementById("eqFocusLow"); input.value = "79"; input.dispatchEvent(new Event("input")); })()`,
  );
  check(
    "the lowest note past the highest pushes it along: a custom range",
    (await focus()) === "G5,G5,On,Custom · G5–G5,custom",
    await focus(),
  );
  await js(`eqFocusChips.querySelector('[data-focus="off"]').click(); eqToggle.click()`);
  check("Off: the whole range, nothing named", (await focus()) === "A0,C8,Off,,off", await focus());

  check(
    "speed presets: 3 in the dock, 12 behind …",
    (await js(`[speedChips.children.length, speedChipsAll.children.length].join()`)) === "3,12",
  );
  await js(`document.fonts.ready`);
  check(
    "Nunito loaded offline",
    (await js(`document.fonts.check('16px "Nunito Variable"')`)) &&
      (await js(`[...document.fonts].some(f => f.family.includes("Nunito") && f.status === "loaded")`)),
  );
  check(
    "Righteous loaded offline",
    await js(`[...document.fonts].some(f => f.family.includes("Righteous") && f.status === "loaded")`),
  );
  check(
    "legend has Shift+L",
    (await js(`document.getElementById("shortcutList").textContent`)).includes("Shift+LClear loop"),
  );
  // Tooltips and hints name the keys from the table (ui/key-layout.js),
  // as the keyboard prints them: this one's is a Polish or US layout.
  const labels = await js(`({
    stop: document.getElementById("stop").title,
    help: document.getElementById("helpButton").title,
    point: document.getElementById("addPoint").title,
    loopHint: [...document.querySelectorAll(".loop-hint kbd")].map((k) => k.textContent).join(" "),
    open: document.querySelector("#welcomeOpen kbd").textContent,
    menus: [...document.querySelectorAll("#fileMenu .menu-keys, #beatMenu .menu-keys")].map((k) => k.textContent).join(" "),
    ruler: document.querySelector("#ruler .ruler-start").title,
    startHere: document.getElementById("shortcutList").textContent.includes("SSpace plays from here next time"),
  })`);
  check(
    "tooltips and hints name their keys",
    labels.stop === "Stop (.)" &&
      labels.help === "Keyboard shortcuts (?)" &&
      labels.point === "Mark a point where you are (M)" &&
      labels.loopHint === "[ ]" &&
      labels.open === "Ctrl+O" &&
      labels.menus === "Ctrl+O Ctrl+S Ctrl+Shift+S B Shift+B" &&
      labels.ruler === "Space plays from here (drag to move it)" &&
      labels.startHere,
    JSON.stringify(labels),
  );

  // Another layout: the labels follow when the window gets focus. A
  // Finnish keyboard has Å and ¨ where a US one has [ and ].
  const finnish = await js(`(async () => {
    Object.defineProperty(navigator, "keyboard", {
      configurable: true,
      value: { getLayoutMap: async () => new Map([["BracketLeft", "å"], ["BracketRight", "¨"], ["Period", "."]]) },
    });
    window.dispatchEvent(new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 200));
    const hint = [...document.querySelectorAll(".loop-hint kbd")].map((k) => k.textContent).join(" ");
    const legend = document.getElementById("shortcutList").textContent;
    delete navigator.keyboard; // back to the real one
    window.dispatchEvent(new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { hint, legend, back: [...document.querySelectorAll(".loop-hint kbd")].map((k) => k.textContent).join(" ") };
  })()`);
  check(
    "another layout: hints and the shortcuts list follow it, and come back",
    finnish.hint === "Å ¨" &&
      finnish.legend.includes("ÅLoop start") &&
      finnish.legend.includes("Shift+¨Next phrase") &&
      finnish.back === "[ ]",
    JSON.stringify({ hint: finnish.hint, back: finnish.back }),
  );

  // Dvorak: the US , and . places type W and V, so Pause / resume and Stop
  // go to the keys that type , and . there, and are named so.
  const dvorak = await js(`(async () => {
    Object.defineProperty(navigator, "keyboard", {
      configurable: true,
      value: { getLayoutMap: async () => new Map([["Comma", "w"], ["Period", "v"], ["KeyW", ","], ["KeyE", "."]]) },
    });
    window.dispatchEvent(new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 200));
    const legend = document.getElementById("shortcutList").textContent;
    const stop = document.getElementById("stop").title;
    delete navigator.keyboard;
    window.dispatchEvent(new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { legend, stop };
  })()`);
  check(
    "Dvorak: Pause and Stop named as the keys that type , and .",
    dvorak.legend.includes(",Pause / resume here") &&
      dvorak.legend.includes(".Stop") &&
      !dvorak.legend.includes("WPause") &&
      dvorak.stop === "Stop (.)",
    JSON.stringify({ stop: dvorak.stop }),
  );

  // The shortcuts are listed by group, in a dialog that starts closed
  // (opening it is checked in 14-marks, once the player is on screen).
  check(
    "the shortcuts are grouped",
    (await js(`[...document.querySelectorAll("#shortcutList h3")].map((h) => h.textContent).join("|")`)) ===
      "File|Edit|Playback|Moving around|A–B loop|Marks|Video|Help", // Video window (src/features/video-window/): "Video"
  );
  check("the shortcuts dialog starts closed", !(await js(`shortcutsDialog.open`)));
  // Nothing can be highlighted, except text in fields being edited.
  check(
    "no text selection, except in text fields",
    await js(`(() => {
      const select = (el) => getComputedStyle(el).userSelect;
      return [document.body, document.querySelector(".welcome-title"), document.getElementById("trackTime")].every((el) => select(el) === "none") &&
        select(document.getElementById("downloadUrl")) === "text";
    })()`),
  );
};
