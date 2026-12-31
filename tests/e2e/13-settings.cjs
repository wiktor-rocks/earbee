// Settings: the dialog (generated from src/prefs), the General, Theme,
// Layout, Downloads and Advanced sections, Reset, a change made elsewhere showing in the dialog,
// the notifications (their place, kinds and clicks) and their log in Settings › Notifications,
// the top bar hiding itself, what the main process refuses, and keeping the values over a reload.
// Part of the end-to-end run (see run.cjs); `h` is the harness.
const fs = require("fs");
const path = require("path");

module.exports = async function (h) {
  const { js, key, shot, playing, ensurePaused, check, sleep, prefsFile, prefsStore, folderChoice, OUTPUT } = h;
  const isOpen = () => js(`document.getElementById("settingsDialog").open`);
  const saved = () => JSON.parse(fs.readFileSync(prefsFile, "utf8"));
  // The field row for `key` in section `section`.
  const row = (section, key) => `document.querySelector('#settings-${section} [data-key="${key}"]')`;
  const radio = (section, key, value) => `${row(section, key)}.querySelector('input[value="${value}"]')`;
  const choose = async (section, key, value) => {
    await js(`${radio(section, key, value)}.click()`);
    await sleep(200);
  };
  const resetShown = (section, key) => js(`!${row(section, key)}.querySelector(".pref-reset").hidden`);
  const tab = (id) => js(`document.getElementById("settings-tab-${id}").click()`);

  // Opening: the gear, one tab per section, shortcuts held off.
  await ensurePaused();
  await js(`document.getElementById("settingsButton").click()`);
  await sleep(200);
  check(
    "the gear opens Settings, focus on the first tab",
    (await isOpen()) && (await js(`document.activeElement.id`)) === "settings-tab-general",
  );
  check(
    "one tab per settings section",
    JSON.stringify(await js(`[...document.querySelectorAll(".settings-tab")].map((tab) => tab.textContent)`)) ===
      JSON.stringify([
        "General",
        "Playback",
        "Theme",
        "Waveform",
        "Layout",
        "Downloads",
        "Shortcuts",
        "Advanced",
        "Notifications",
        "About",
      ]),
  );
  // Settings › About (features/about.js): EarBee, its version and system
  // (Copy), its links, what it's built with and its licence. Links go
  // through the main process by name (the harness records them: h.report).
  {
    await tab("about");
    await sleep(300);
    const version = require("../../package.json").version;
    const { CREDITS } = await import("../../src/core/about.js");
    const about = await js(`(() => {
      const panel = document.getElementById("settings-about");
      return {
        shown: panel.checkVisibility(),
        name: panel.querySelector(".about-name").textContent,
        tagline: panel.querySelector(".about-tagline").textContent,
        version: panel.querySelector(".about-version").textContent,
        system: [...panel.querySelectorAll(".about-system dt")].map((dt) => dt.textContent + "=" + dt.nextElementSibling.textContent),
        credits: [...panel.querySelectorAll(".about-credits li")].length,
        licence: panel.textContent.includes("under the MIT licence. © 2026 Wiktor Wieczorkiewicz."),
        report: !!panel.querySelector(".about-links .report-bug"),
      };
    })()`);
    check(
      "About: the name, what it is, the version and system, every credit, the licence",
      about.shown &&
        about.name === "EarBee" &&
        about.tagline === "A free, open-source player for transcribing music." &&
        about.version === `Version ${version}` &&
        about.system[0] === `EarBee=${version}` &&
        about.system.some((line) => line.startsWith("Electron=")) &&
        about.credits === CREDITS.length &&
        about.licence &&
        about.report,
      JSON.stringify(about),
    );
    await shot("settings-about.png");
    const before = h.report.opened.length;
    for (const name of ["website", "source", "credit:wavesurfer", "licence"])
      await js(`document.querySelector('#settings-about [data-link="${name}"]').click()`);
    await sleep(300);
    check(
      "About's links ask the main process for their pages",
      JSON.stringify(h.report.opened.slice(before)) ===
        JSON.stringify([
          "https://earbee.org/",
          "https://github.com/wiktor-rocks/earbee",
          "https://wavesurfer.xyz",
          "https://github.com/wiktor-rocks/earbee/blob/main/LICENSE",
        ]),
      JSON.stringify(h.report.opened.slice(before)),
    );
    // One that can't be opened says so under it, in the dialog (a message
    // in the window's corner would be behind it); the next click clears it.
    const failed = () =>
      js(
        `[...document.querySelectorAll("#settings-about .about-link-failed")].map((p) => ({ text: p.textContent, seen: p.checkVisibility(), after: p.previousElementSibling?.dataset.link ?? p.parentElement.querySelector("[data-link]")?.dataset.link }))`,
      );
    h.report.fails = true;
    await js(`document.querySelector('#settings-about [data-link="email"]').click()`);
    await sleep(300);
    const noMail = await failed();
    await js(`document.querySelector("#settings-about .about-link-failed")?.scrollIntoView({ block: "center" })`);
    await shot("settings-about-failed.png");
    await js(`document.querySelector('#settings-about [data-link="credit:wavesurfer"]').click()`);
    await sleep(300);
    const noBrowser = await failed();
    h.report.fails = false;
    await js(`document.querySelector('#settings-about [data-link="website"]').click()`);
    await sleep(300);
    const cleared = await failed();
    check(
      "About's links say so when they can't be opened, with the address",
      noMail.length === 1 &&
        noMail[0].text === "Couldn't open your mail app. Write to contact@earbee.org." &&
        noMail[0].seen &&
        noBrowser.length === 1 &&
        noBrowser[0].text === "Couldn't open your browser. Go to https://wavesurfer.xyz." &&
        noBrowser[0].after === "credit:wavesurfer" &&
        cleared.length === 0,
      JSON.stringify({ noMail, noBrowser, cleared }),
    );
    await js(`document.querySelector("#settings-about .about-copy").click()`);
    await sleep(300);
    const copied = String(await h.clipboardText());
    check(
      "About's Copy puts the version and system on the clipboard",
      copied.startsWith(`EarBee ${version} · `) && copied.includes(" · Electron "),
      copied,
    );
    await tab("general");
  }

  // The dialog has one size: switching tabs, or fields showing and hiding,
  // never moves it or its tabs.
  {
    const layout = () =>
      js(
        `(() => { const d = document.getElementById("settingsDialog").getBoundingClientRect(); const t = document.querySelector(".settings-tab").getBoundingClientRect(); const p = document.getElementById("settingsPanels"); return { dialog: [d.left, d.top, d.width, d.height].map(Math.round).join(), tab: [t.left, t.top].map(Math.round).join(), content: p.scrollHeight, shown: p.clientHeight }; })()`,
      );
    const seen = [];
    for (const id of ["general", "theme", "waveform", "layout", "downloads", "advanced", "about", "theme"]) {
      await js(`document.getElementById("settings-tab-${id}").click()`);
      await sleep(100);
      seen.push({ id, ...(await layout()) });
    }
    await js(`document.querySelector('#settings-theme [data-key="choice"] input[value="auto"]').click()`);
    await sleep(200);
    seen.push({ id: "theme, Automatic", ...(await layout()) });
    await js(`document.querySelector('#settings-theme [data-key="choice"] .pref-reset').click()`);
    await sleep(200);
    const still = seen.every((s) => s.dialog === seen[0].dialog && s.tab === seen[0].tab);
    check("the dialog and its tabs stay put across tabs and changes", still, JSON.stringify(seen));
  }
  // Settings › Waveform › Keep the play head in the middle: off at first, saved.
  {
    const centred = `${row("waveform", "centerPlayhead")}.querySelector("input")`;
    await tab("waveform");
    const before = await js(`${centred}.checked`);
    await js(`${centred}.click()`);
    await sleep(200);
    const on = saved().waveform?.centerPlayhead;
    await js(`${centred}.click()`);
    await sleep(200);
    check(
      "Keep the play head in the middle: off at first, turned on and off, saved",
      before === false && on === true && saved().waveform?.centerPlayhead === false,
      JSON.stringify({ before, on }),
    );
    await tab("theme");
  }
  key("Space");
  await sleep(300);
  check("shortcuts don't fire while Settings is open", !(await playing()));

  // Theme: applies at once, saved, Reset, the Automatic pairings.
  check("Reset hidden while a setting is at its default", !(await resetShown("theme", "choice")));
  await choose("theme", "choice", "dracula");
  check(
    "choosing a theme in Settings applies and saves it",
    (await js(`document.documentElement.dataset.theme`)) === "dracula" && saved().theme.choice === "dracula",
  );
  check("Reset shows once it isn't the default", await resetShown("theme", "choice"));
  const pairingsShown = () => js(`!${row("theme", "dark")}.hidden && !${row("theme", "light")}.hidden`);
  check("the dark / light pickers are hidden unless Automatic", !(await pairingsShown()));
  await choose("theme", "choice", "auto");
  check(
    "…and shown for Automatic, with the last dark theme chosen",
    (await pairingsShown()) && (await js(`${radio("theme", "dark", "dracula")}.checked`)),
  );
  await shot("settings-theme.png");
  await js(`${row("theme", "choice")}.querySelector(".pref-reset").click()`);
  await sleep(200);
  check(
    "Reset puts the default back",
    (await js(`document.documentElement.dataset.theme`)) === "earbee" &&
      (await js(`${radio("theme", "choice", "earbee")}.checked`)) &&
      !(await resetShown("theme", "choice")),
  );

  // General: notifications are on by default; the switch turns them off.
  await tab("general");
  await sleep(100);
  const notifySwitch = `${row("general", "notifications")}.querySelector("input")`;
  check(
    "notifications are on by default",
    (await js(`${notifySwitch}.checked`)) && saved().general?.notifications !== false,
  );
  await js(`${notifySwitch}.click()`);
  await sleep(200);
  check("the switch turns notifications off, and it's saved", saved().general.notifications === false);
  await js(`${notifySwitch}.click()`);
  await sleep(200);
  check("…and on again", saved().general.notifications === true);
  check(
    "the beat click isn't here: it's in the beats menu",
    (await js(`${row("general", "beatClick")} === null`)) === true,
  );
  await tab("theme");
  await sleep(100);

  // A change made elsewhere (here the main process, as another window
  // would) shows in the open dialog.
  prefsStore.set("theme", "choice", "nord");
  await sleep(300);
  check(
    "a change made elsewhere shows in the dialog",
    (await js(`${radio("theme", "choice", "nord")}.checked`)) &&
      (await js(`document.documentElement.dataset.theme`)) === "nord",
  );

  // Escape closes it (opened with a click, so no focus is left on the
  // gear). The theme is chosen in its tab: the page follows at once.
  key("Escape");
  await sleep(200);
  check(
    "Escape closes Settings, no focus left on the gear",
    !(await isOpen()) && (await js(`document.activeElement === document.body`)),
  );
  await js(`document.getElementById("settingsButton").click()`);
  await sleep(200);
  await tab("theme");
  await choose("theme", "choice", "one-dark");
  check(
    "choosing a theme in Settings shows it at once",
    (await js(`${radio("theme", "choice", "one-dark")}.checked`)) &&
      (await js(`document.documentElement.dataset.theme`)) === "one-dark",
  );

  // Downloads: the folder, the kind, the quality.
  await tab("downloads");
  await sleep(100);
  check(
    "the Downloads tab shows its section",
    await js(
      `!document.getElementById("settings-downloads").hidden && document.getElementById("settings-theme").hidden`,
    ),
  );
  const folderText = () => js(`${row("downloads", "folder")}.querySelector(".pref-path").textContent`);
  check("the folder shows the default", (await folderText()) === h.DOWNLOADS, await folderText());
  folderChoice.path = null; // canceled
  await js(`${row("downloads", "folder")}.querySelector("button:not(.pref-reset)").click()`);
  await sleep(200);
  check("canceling the folder picker changes nothing", folderChoice.asked === 1 && saved().downloads.folder === null);
  const elsewhere = path.join(OUTPUT, "downloads-elsewhere");
  fs.rmSync(elsewhere, { recursive: true, force: true });
  folderChoice.path = elsewhere;
  await js(`${row("downloads", "folder")}.querySelector("button:not(.pref-reset)").click()`);
  await sleep(200);
  check(
    "Choose… sets the folder the picker returned",
    (await folderText()) === elsewhere && saved().downloads.folder === elsewhere,
    await folderText(),
  );
  await choose("downloads", "kind", "video");
  await choose("downloads", "maxHeight", "720");
  await shot("settings-downloads.png");
  check("the kind and quality are saved", saved().downloads.kind === "video" && saved().downloads.maxHeight === 720);
  key("Escape");
  await sleep(200);

  await js(`document.getElementById("downloadButton").click()`);
  await sleep(150);
  check(
    "the From YouTube dialog starts on the kind, quality and folder from Settings",
    (await js(`document.querySelector('input[name="downloadKind"][value="video"]').checked`)) &&
      (await js(`document.getElementById("downloadVideoLabel").textContent`)) === "up to 720p" &&
      (await js(`document.getElementById("downloadFolder").textContent`)) === elsewhere &&
      (await js(`downloadQuality.value`)) === "720" &&
      !(await js(`downloadQuality.disabled`)),
  );
  // The quality can be changed there, for this download only; it's off for audio.
  const pickKind = (kind) => js(`document.querySelector('input[name="downloadKind"][value="${kind}"]').click()`);
  await pickKind("audio");
  const offForAudio = await js(`downloadQuality.disabled`);
  await pickKind("video");
  await js(`downloadQuality.value = "1440"; downloadQuality.dispatchEvent(new Event("change", { bubbles: true }))`);
  check(
    "the dialog's quality: off for audio, and the Video tile follows it",
    offForAudio &&
      !(await js(`downloadQuality.disabled`)) &&
      (await js(`downloadVideoLabel.textContent`)) === "up to 1440p",
  );
  await shot("download-quality.png");
  await js(
    `document.getElementById("downloadUrl").value = "https://fake.test/song"; document.querySelector("#downloadForm button[type=submit]").click()`,
  );
  for (let i = 0; i < 300; i++) {
    await sleep(50);
    if (await js(`document.getElementById("loadingOverlay").hidden && !document.getElementById("play").disabled`))
      break;
  }
  await sleep(300);
  const format = (() => {
    const args = JSON.parse(fs.readFileSync(path.join(OUTPUT, "fake-yt-dlp-args.json"), "utf8"));
    return args[args.indexOf("-f") + 1];
  })();
  check(
    "yt-dlp is asked for the dialog's quality, 1440p; the setting stays 720p",
    format.includes("height<=1440") && !format.includes("720") && saved().downloads.maxHeight === 720,
    format,
  );
  await js(`document.getElementById("downloadButton").click()`);
  await sleep(150);
  check("…and the dialog starts on the setting again", (await js(`downloadQuality.value`)) === "720");
  key("Escape");
  await sleep(200);
  // The main process takes only the qualities Settings offers; anything
  // else from the page is the setting's.
  {
    const odd = await js(`earbee.download("https://fake.test/song", "video", 123)`);
    const args = JSON.parse(fs.readFileSync(path.join(OUTPUT, "fake-yt-dlp-args.json"), "utf8"));
    const asked = args[args.indexOf("-f") + 1];
    check(
      "a quality Settings doesn't offer is ignored: the setting's is used",
      odd.ok && asked.includes("height<=720") && !asked.includes("123"),
      asked,
    );
  }
  const files = fs.existsSync(elsewhere) ? fs.readdirSync(elsewhere) : [];
  check(
    "the download is saved in the chosen folder",
    files.some((name) => name.endsWith(".mp4")),
    JSON.stringify(files),
  );

  // The main process checks everything the page sends.
  const before = fs.readFileSync(prefsFile, "utf8");
  const answers = await js(`Promise.all([
    earbee.prefs.set("downloads", "folder", "/etc"),
    earbee.prefs.set("downloads", "kind", "podcast"),
    earbee.prefs.set("downloads", "nope", 1),
    earbee.prefs.set("nope", "kind", "audio"),
    earbee.prefs.chooseFolder("downloads", "kind"),
  ])`);
  check(
    "the page can't set a folder, an invalid value or an unknown setting",
    answers.every((answer) => answer.ok === false) && fs.readFileSync(prefsFile, "utf8") === before,
    JSON.stringify(answers.map((answer) => answer.error)),
  );
  check("…and the folder picker only opens for folder settings", folderChoice.asked === 2);

  // Settings › Layout › Hide the top bar (features/topbar-autohide.js): the
  // stage takes the bar's room once; the bar slides back over it at the top
  // edge (not during a drag), stays while its menu is open, goes once the
  // pointer leaves.
  const bars = () =>
    js(`(() => {
      const bar = document.querySelector(".topbar").getBoundingClientRect();
      const stage = document.getElementById("stage").getBoundingClientRect();
      return { bottom: Math.round(bar.bottom), stageTop: Math.round(stage.top), autohide: document.getElementById("app").classList.contains("topbar-autohide") };
    })()`);
  const pointerTo = async (y, modifiers = []) => {
    h.wc.sendInputEvent({ type: "mouseMove", x: 300, y, modifiers });
    await sleep(400); // the slide (150 ms) is over
  };
  const goneAfterLeaving = 1000; // CONFIG.layout.topbarHideMs (600) and the slide
  const inLayout = await bars();
  await js(`document.getElementById("settingsDialog").close()`);
  await sleep(200);
  await js(`document.getElementById("settingsButton").click()`);
  await sleep(200);
  await tab("layout");
  await js(`${row("layout", "autohideTopBar")}.querySelector("input").click()`);
  await sleep(300);
  await js(`document.getElementById("settingsDialog").close()`);
  await pointerTo(400);
  const hidden = await bars();
  check(
    "Hide the top bar: saved; the bar out of sight, its room the stage's",
    saved().layout?.autohideTopBar === true &&
      hidden.autohide &&
      hidden.bottom <= 0 &&
      hidden.stageTop < inLayout.stageTop,
    JSON.stringify({ inLayout, hidden }),
  );
  await pointerTo(1, ["leftButtonDown"]);
  check("…a drag up to the top edge doesn't bring it", (await bars()).bottom <= 0);
  await pointerTo(400);
  await pointerTo(1);
  const revealed = await bars();
  check(
    "…the pointer at the top edge brings it over the stage, which stays put",
    revealed.bottom >= 40 && revealed.stageTop === hidden.stageTop,
    JSON.stringify(revealed),
  );
  await shot("topbar-autohide.png");
  await sleep(goneAfterLeaving);
  check("…it stays while the pointer is on it, even at the very top", (await bars()).bottom >= 40);
  await pointerTo(25);
  await sleep(goneAfterLeaving);
  check("…or lower down on it", (await bars()).bottom >= 40);
  await pointerTo(400);
  await sleep(goneAfterLeaving);
  check("…and it goes a moment after the pointer leaves", (await bars()).bottom <= 0);
  await pointerTo(1);
  await js(`document.getElementById("fileMenuButton").click()`);
  await pointerTo(400);
  await sleep(goneAfterLeaving);
  check("…it stays while its File menu is open", (await bars()).bottom >= 40);
  await js(`document.getElementById("fileMenu").hidePopover()`);
  await sleep(400);
  check("…and goes once the menu closes", (await bars()).bottom <= 0);
  await js(`earbee.prefs.set("layout", "autohideTopBar", false)`);
  await sleep(300);
  check("turned off, the bar is back in the layout", JSON.stringify(await bars()) === JSON.stringify(inLayout));

  // Show in the panel (features/panel-sections.js): all ticked at
  // first; an unticked section is put away, and comes back when ticked.
  // Kept as the hidden ones (layout.hiddenSections).
  {
    const box = (value) => `${row("layout", "hiddenSections")}.querySelector('input[value="${value}"]')`;
    const tick = async (value) => {
      await js(`${box(value)}.click()`);
      await sleep(300);
    };
    const shown = () =>
      js(
        `({ loop: !document.querySelector(".loop-group").hidden, marks: !document.getElementById("sidebar").hidden })`,
      );
    await js(`document.getElementById("settingsButton").click()`);
    await sleep(200);
    await tab("layout");
    check(
      "Show in the panel: every section ticked at first",
      await js(`[...${row("layout", "hiddenSections")}.querySelectorAll("input")].every((input) => input.checked)`),
    );
    await tick("loop");
    check(
      "…Loop unticked puts its section away; saved, Reset shown",
      JSON.stringify(await shown()) === JSON.stringify({ loop: false, marks: true }) &&
        JSON.stringify(saved().layout?.hiddenSections) === '["loop"]' &&
        (await resetShown("layout", "hiddenSections")) &&
        !(await js(`${box("loop")}.checked`)),
      JSON.stringify({ shown: await shown(), saved: saved().layout }),
    );
    await tick("marks");
    check(
      "…Marks too: the marks are put away",
      JSON.stringify(await shown()) === JSON.stringify({ loop: false, marks: false }) &&
        JSON.stringify(saved().layout?.hiddenSections) === '["loop","marks"]',
      JSON.stringify(saved().layout),
    );
    await shot("panel-sections-hidden.png");
    await tick("loop");
    await tick("marks");
    check(
      "…ticked again, both come back, and Reset goes",
      JSON.stringify(await shown()) === JSON.stringify({ loop: true, marks: true }) &&
        JSON.stringify(saved().layout?.hiddenSections) === "[]" &&
        !(await resetShown("layout", "hiddenSections")),
      JSON.stringify(saved().layout),
    );
    await js(`document.getElementById("settingsDialog").close()`);
    await sleep(200);
  }

  // The side panel on the left (features/panel-side.js): the stage and
  // the transport keep their width; put away, the stage takes it all.
  {
    const boxes = () =>
      js(`(() => { const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { left: Math.round(r.left), width: Math.round(r.width) }; };
        return { panel: box("panel"), stage: box("stage"), workspace: box("workspace") }; })()`);
    const before = await boxes();
    await js(`document.getElementById("settingsButton").click()`);
    await sleep(200);
    await tab("layout");
    await choose("layout", "panelSide", "left");
    await js(`document.getElementById("settingsDialog").close()`);
    await sleep(200);
    const left = await boxes();
    check(
      "The side panel on the left: saved; the panel left of the stage, the stage as wide as before",
      saved().layout?.panelSide === "left" &&
        left.panel.left === left.workspace.left &&
        left.stage.left >= left.panel.left + left.panel.width &&
        left.stage.width === before.stage.width,
      JSON.stringify({ before, left }),
    );
    await shot("panel-left.png");
    await js(`document.getElementById("sidebarToggle").click()`);
    await sleep(200);
    const away = await boxes();
    check(
      "…put away, the stage takes the whole width",
      away.stage.left === away.workspace.left && away.stage.width === away.workspace.width,
      JSON.stringify(away),
    );
    await js(`document.getElementById("sidebarToggle").click()`);
    await js(`earbee.prefs.set("layout", "panelSide", "right")`);
    await sleep(300);
    check("…back on the right, as it was", JSON.stringify(await boxes()) === JSON.stringify(before));
  }

  // The panel as a bar (features/panel-side.js, style.css "The panel as a
  // bar"): at the bottom between the stage and the transport, at the top
  // between the top bar and the stage; the stage takes the whole width, the
  // sections are one row, the marks a lane on the stage's side.
  {
    const rects = () =>
      js(`(() => { const box = (el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) }; };
        const $ = (s) => document.querySelector(s);
        const groups = [...document.querySelectorAll("#panel .dock-group")].filter((g) => g.getClientRects().length);
        return { panel: box($("#panel")), stage: box($("#stage")), transport: box($(".transport")), workspace: box($("#workspace")),
          dock: box($("#panel .dock")), lane: box($("#sidebar")), axis: document.documentElement.dataset.panelAxis,
          tops: [...new Set(groups.map((g) => Math.round(g.getBoundingClientRect().top)))], shown: groups.length,
          below: document.querySelector(".dock-below").children.length,
          scrolls: $("#panel .dock").scrollWidth > $("#panel .dock").clientWidth,
          clear: groups.every((g) => g.getBoundingClientRect().bottom <= $("#panel .dock").getBoundingClientRect().top + $("#panel .dock").clientHeight + 0.5) }; })()`);
    const before = await rects();
    await js(`document.getElementById("settingsButton").click()`);
    await sleep(200);
    await tab("layout");
    await choose("layout", "panelSide", "bottom");
    await js(`document.getElementById("settingsDialog").close()`);
    await sleep(300);
    const bottom = await rects();
    check(
      "The panel at the bottom: saved; a bar between the stage and the transport, the stage the whole width",
      saved().layout?.panelSide === "bottom" &&
        bottom.axis === "row" &&
        bottom.panel.top >= bottom.stage.bottom &&
        bottom.transport.top >= bottom.panel.bottom &&
        bottom.stage.width === bottom.workspace.width &&
        bottom.panel.width === bottom.workspace.width,
      JSON.stringify(bottom),
    );
    check(
      "…its sections in one row, all in the first dock, the marks' lane above them",
      bottom.tops.length === 1 && bottom.shown === 7 && bottom.below === 0 && bottom.lane.bottom <= bottom.dock.top,
      JSON.stringify(bottom),
    );
    check("…and the bar no taller than 170 px", bottom.panel.height <= 170, JSON.stringify(bottom.panel));
    await shot("panel-bottom.png");

    // Wider than the window, the row scrolls sideways, as the side panel
    // scrolls down (features/panel-side.js): its scrollbar under the
    // modules, not over them; the wheel over it turns it sideways, over a
    // knob turns the knob; the last section can be scrolled into view.
    check(
      "…wider than the window, the row scrolls sideways, its scrollbar under the modules",
      bottom.scrolls && bottom.clear,
      JSON.stringify({ scrolls: bottom.scrolls, clear: bottom.clear }),
    );
    const scrollLeft = () => js(`document.querySelector("#panel .dock").scrollLeft`);
    const at = (selector) =>
      js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
    const title = await at(".pitch-group h2");
    h.wc.sendInputEvent({ type: "mouseWheel", x: title.x, y: title.y, deltaX: 0, deltaY: -120 });
    await sleep(200);
    const wheeled = await scrollLeft();
    await js(`document.querySelector("#panel .dock").scrollLeft = 0`);
    const knob = await at(".mixer-group .knob");
    const volumeBefore = await js(`volume.value`);
    h.wc.sendInputEvent({ type: "mouseWheel", x: knob.x, y: knob.y, deltaX: 0, deltaY: -120 });
    await sleep(200);
    const knobTurned = (await js(`volume.value`)) !== volumeBefore && (await scrollLeft()) === 0;
    await js(`(() => { volume.value = "100"; volume.dispatchEvent(new Event("input")); })()`);
    check(
      "…the wheel over the row turns it sideways; over a knob, it turns the knob",
      wheeled > 0 && knobTurned,
      JSON.stringify({ wheeled, knobTurned }),
    );
    // Scrolled back with the pointer still, Volume comes under it: the wheel
    // goes on scrolling, and turns the knob only once the pointer moves.
    await js(`(() => { const dock = document.querySelector("#panel .dock"); dock.scrollLeft = dock.scrollWidth; })()`);
    await sleep(100);
    const wheelAt = async (x) => {
      h.wc.sendInputEvent({ type: "mouseWheel", x, y: knob.y, deltaX: 0, deltaY: 120 });
      await sleep(60);
    };
    for (let i = 0; i < 8; i++) await wheelAt(knob.x);
    const still = { volume: await js(`volume.value`), scrolled: await scrollLeft() };
    await wheelAt(knob.x + 2);
    const movedTo = await js(`volume.value`);
    await js(`(() => { volume.value = "100"; volume.dispatchEvent(new Event("input")); })()`);
    check(
      "…a knob scrolled under a still pointer isn't turned, until the pointer moves",
      still.volume === "100" && still.scrolled === 0 && Number(movedTo) > 100,
      JSON.stringify({ still, movedTo }),
    );

    // The titles in line, and Tab onto a control half out of the row ("…").
    const titles = await js(`[...document.querySelectorAll("#panel .dock-group h2, .stems-head h3")]
      .filter((t) => t.checkVisibility() && !t.closest("[popover]"))
      .map((t) => { const r = t.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2); })`);
    check("…the sections' titles are in line", Math.max(...titles) - Math.min(...titles) <= 1, JSON.stringify(titles));
    const halfOut =
      await js(`(() => { const dock = document.querySelector("#panel .dock"), box = dock.getBoundingClientRect();
      const after = document.querySelector(".pitch-group > .panel-grip"), control = document.getElementById("speedMore");
      dock.scrollLeft = 0;
      dock.scrollLeft = control.getBoundingClientRect().left + control.offsetWidth / 2 - box.left;
      after.focus({ preventScroll: true });
      return control.getBoundingClientRect().left < box.left; })()`);
    h.key("Tab", ["shift"]);
    await sleep(100);
    const tabbed =
      await js(`(() => { const dock = document.querySelector("#panel .dock").getBoundingClientRect(), r = document.activeElement.getBoundingClientRect();
      return { id: document.activeElement.id, in: r.left >= dock.left && r.right <= dock.right }; })()`);
    check(
      "…Tab onto a control half out of the row brings all of it in",
      halfOut && tabbed.id === "speedMore" && tabbed.in,
      JSON.stringify({ halfOut, tabbed }),
    );
    await js(`document.activeElement.blur()`);

    await js(`(() => { const dock = document.querySelector("#panel .dock"); dock.scrollLeft = dock.scrollWidth; })()`);
    await sleep(100);
    const end =
      await js(`(() => { const dock = document.querySelector("#panel .dock").getBoundingClientRect(), loop = document.querySelector(".loop-group").getBoundingClientRect();
      return { loop: [Math.round(loop.left), Math.round(loop.right)], dock: [Math.round(dock.left), Math.round(dock.right)] }; })()`);
    check(
      "…scrolled to its end, the last section is all in view",
      end.loop[0] >= end.dock[0] && end.loop[1] <= end.dock[1] + 1,
      JSON.stringify(end),
    );
    await shot("panel-bottom-scrolled.png");
    await js(`document.querySelector("#panel .dock").scrollLeft = 0`);
    const [width, height] = h.win.getSize();
    h.win.setSize(800, height);
    await sleep(400);
    const narrow = await rects();
    await shot("panel-bottom-narrow.png");
    check(
      "…a narrow window: still one row, every section in it, scrolling",
      narrow.tops.length === 1 && narrow.shown === 7 && narrow.scrolls && narrow.clear,
      JSON.stringify({ tops: narrow.tops, shown: narrow.shown, scrolls: narrow.scrolls, clear: narrow.clear }),
    );
    h.win.setSize(width, height);
    await sleep(400);

    // Popovers open away from the window's edge: up from a bar at the
    // bottom, down from one at the top.
    const eqOpens = () =>
      js(`(() => { eqPopover.showPopover(); const pop = eqPopover.getBoundingClientRect(), from = eqOpen.getBoundingClientRect();
        eqPopover.hidePopover(); return { above: pop.bottom <= from.top, below: pop.top >= from.bottom, inWindow: pop.top >= 0 && pop.bottom <= innerHeight }; })()`);
    const upward = await eqOpens();
    check("…the EQ's popover opens above the bar", upward.above && upward.inWindow, JSON.stringify(upward));
    const theme = saved().theme?.choice ?? "auto";
    await js(`earbee.prefs.set("theme", "choice", "earbee-light")`);
    await sleep(300);
    await shot("panel-bottom-light.png");
    await js(`earbee.prefs.set("theme", "choice", ${JSON.stringify(theme)})`);

    await js(`earbee.prefs.set("layout", "panelSide", "top")`);
    await sleep(300);
    const top = await rects();
    check(
      "The panel at the top: a bar between the top bar and the stage, the marks' lane under the sections",
      top.axis === "row" &&
        top.panel.top === top.workspace.top &&
        top.stage.top >= top.panel.bottom &&
        top.transport.top >= top.stage.bottom &&
        top.lane.top >= top.dock.bottom,
      JSON.stringify(top),
    );
    await shot("panel-top.png");
    const downward = await eqOpens();
    check("…the EQ's popover opens below it", downward.below && downward.inWindow, JSON.stringify(downward));

    await js(`document.getElementById("sidebarToggle").click()`);
    await sleep(200);
    const away = await rects();
    check(
      "…put away, the stage takes the whole height",
      away.stage.top === away.workspace.top && away.transport.bottom === away.workspace.bottom,
      JSON.stringify(away),
    );
    await js(`document.getElementById("sidebarToggle").click()`);
    await js(`earbee.prefs.set("layout", "panelSide", "right")`);
    await sleep(300);
    const back = await rects();
    check(
      "…back on the right, as it was",
      back.axis === "column" &&
        JSON.stringify(back.panel) === JSON.stringify(before.panel) &&
        back.below === before.below,
      JSON.stringify({ before, back }),
    );
  }

  // The notifications (ui/toast.js): one stack on the transport's top right
  // corner, wherever the side panel is; a notice or an error stays (one at a
  // time, at the bottom), a confirmation fades; a click removes any of them
  // at once. Then their log, Settings › Notifications.
  {
    const toast = (call) => js(`import("./src/ui/toast.js").then((m) => { ${call}; })`);
    const cards = () =>
      js(
        `[...document.querySelectorAll("#notices .toast:not(.leaving)")].map((t) => t.dataset.kind + ":" + t.querySelector(".toast-text").textContent)`,
      );
    const logShown = () =>
      js(
        `[...document.querySelectorAll("#settings-notifications .notification-log-entry")].map((e) => e.querySelector(".notification-log-body span").textContent)`,
      );
    await js(`document.querySelectorAll("#notices .toast").forEach((t) => t.click())`);
    await toast(`m.clearNotificationLog()`);

    await toast(`m.notify("A test confirmation", "/some/path.ebee")`);
    const right = await js(`__stackPlace()`);
    check(
      "notifications: above the transport's right end (the panel on the right)",
      right.onTransport && right.fits,
      JSON.stringify(right),
    );
    await js(`earbee.prefs.set("layout", "panelSide", "left")`);
    await sleep(300);
    const left = await js(`__stackPlace()`);
    check("…and with the panel on the left", left.onTransport && left.fits, JSON.stringify(left));
    // With the panel a bar at the bottom: 12 px above the bar (over the
    // waveform, not over the marks' lane), at the transport's right end.
    await js(`earbee.prefs.set("layout", "panelSide", "bottom")`);
    await sleep(300);
    const overBar =
      await js(`(() => { const place = __stackPlace(); const bar = document.getElementById("panel").getBoundingClientRect();
      return { ...place, barTop: Math.round(bar.top), above: Math.abs(place.bottom - (bar.top - 12)) <= 1 && Math.abs(place.right - place.want.right) <= 1 }; })()`);
    check("…and 12 px above the panel as a bar at the bottom", overBar.above, JSON.stringify(overBar));
    await js(`earbee.prefs.set("layout", "panelSide", "right")`);
    await sleep(200);

    await toast(`m.showMessage("A test error", "error")`);
    await toast(`m.notify("Another confirmation")`);
    check(
      "a notice or an error stays at the bottom, confirmations above it",
      JSON.stringify(await cards()) ===
        JSON.stringify(["done:A test confirmation", "done:Another confirmation", "error:A test error"]) &&
        (await js(`document.querySelector("#notices .toast-error").getAttribute("role")`)) === "alert",
      JSON.stringify(await cards()),
    );
    await shot("notifications.png");
    await toast(`m.showMessage("A test notice", "notice")`);
    check(
      "…and the next one takes its place",
      (await js(`__message().text`)) === "A test notice" &&
        (await js(`document.querySelectorAll("#notices .toast:not(.toast-done)").length`)) === 1,
    );
    check(
      "a click removes a confirmation at once",
      await js(
        `(() => { const t = document.querySelector("#notices .toast-done"); t.click(); return !t.isConnected; })()`,
      ),
    );
    check(
      "…and a notice",
      await js(
        `(() => { const t = document.querySelector("#notices .toast-notice"); t.click(); return !t.isConnected; })()`,
      ),
    );
    await sleep(4600);
    check("a confirmation fades by itself", (await cards()).length === 0, JSON.stringify(await cards()));

    await js(`document.getElementById("settingsButton").click()`);
    await sleep(200);
    await tab("notifications");
    await sleep(100); // drawn once it shows (features/notification-log.js)
    check(
      "Settings › Notifications lists them, newest first",
      JSON.stringify(await logShown()) ===
        JSON.stringify(["A test notice", "Another confirmation", "A test error", "A test confirmation"]),
      JSON.stringify(await logShown()),
    );
    await shot("notification-log.png");
    await toast(`m.notify("While it's open")`);
    await sleep(100);
    check("…as they come", (await logShown())[0] === "While it's open", JSON.stringify(await logShown()));
    await toast(`for (let i = 0; i < 505; i++) m.notify("Many " + i)`);
    await sleep(1300); // stored a moment later (CONFIG.notifications.saveAfterMs)
    check(
      "…keeping the newest 500",
      (await logShown()).length === 500 &&
        (await logShown())[0] === "Many 504" &&
        JSON.parse(await js(`localStorage.getItem("earbee.notificationLog")`)).length === 500,
    );
    await js(`document.querySelector("#settings-notifications .notification-log-clear").click()`);
    await sleep(100);
    check(
      "Clear empties it",
      (await logShown()).length === 0 &&
        (await js(`document.querySelector(".notification-log-empty").checkVisibility()`)),
    );

    // The master log (ui/problems.js, electron/main-log.js): problems
    // behind the scenes are logged, with no card; Copy takes it all.
    const logged = () => js(`import("./src/ui/toast.js").then((m) => m.notificationLog().map((e) => ({ ...e })))`);
    await js(`document.querySelectorAll("#notices .toast").forEach((t) => t.click())`);
    await js(`console.warn("A test warning:", "its detail")`);
    await js(`setTimeout(() => { throw new Error("A test throw") }, 0)`);
    await js(`setTimeout(() => Promise.reject(new Error("A test rejection")), 0)`);
    h.mainLog.add("Main: a test warning", "from the main process");
    await js(
      `import("./src/ui/dom.js").then((m) => m.reportError(new Error("A test report", { cause: new Error("its cause") })))`,
    );
    await sleep(300);
    // Made on purpose: not the problems topic 12 counts.
    await js(`__problems = __problems.filter((problem) => !/A test (throw|rejection)/.test(problem))`);
    let entries = await logged();
    const find = (text) => entries.filter((e) => e.text.includes(text));
    check(
      "a console warning is logged as a warning, with its detail",
      find("A test warning:").length === 1 &&
        find("A test warning:")[0].kind === "warning" &&
        find("A test warning:")[0].detail === "its detail",
      JSON.stringify(entries),
    );
    check(
      "an uncaught error and an unhandled rejection are logged as errors, with their stacks",
      find("A test throw")[0]?.kind === "error" &&
        /Error: A test throw\n\s+at /.test(find("A test throw")[0]?.detail ?? "") &&
        find("A test rejection")[0]?.kind === "error",
      JSON.stringify(entries),
    );
    check(
      "the main process's warnings reach it",
      find("Main: a test warning")[0]?.detail === "from the main process",
      JSON.stringify(entries),
    );
    check(
      "reportError logs once, as an error with its stack and cause",
      find("A test report").length === 1 &&
        find("A test report")[0].kind === "error" &&
        /Caused by:\nError: its cause/.test(find("A test report")[0].detail ?? ""),
      JSON.stringify(entries),
    );
    check(
      "…and only reportError's card shows: nothing behind the scenes gets one",
      JSON.stringify(await cards()) === JSON.stringify(["error:Something went wrong: A test report"]),
      JSON.stringify(await cards()),
    );
    await js(`console.warn("Again")`);
    await js(`console.warn("Again")`);
    entries = await logged();
    check(
      "the same problem twice in a row is one entry, ×2",
      find("Again").length === 1 && find("Again")[0].repeat === 2,
    );
    check(
      "the list shows the warnings, ⚠, with a long detail folded",
      (await js(`document.querySelector("#settings-notifications .toast-warning .toast-mark")?.textContent`)) === "⚠" &&
        (await js(`!!document.querySelector("#settings-notifications .notification-log-detail:not([open])")`)),
    );
    await shot("notification-log-master.png");
    await js(`document.querySelector("#settings-notifications .notification-log-copy").click()`);
    await sleep(300);
    // The label first: reading the clipboard back can take a few seconds (X11).
    const label = await js(`document.querySelector("#settings-notifications .notification-log-copy").textContent`);
    const copied = String(await h.clipboardText());
    check(
      "Copy puts the log on the clipboard: the version and system first, oldest first, details indented",
      label === "Copied" &&
        copied.startsWith(`EarBee ${require("../../package.json").version} · `) &&
        /Electron \d+/.test(copied.split("\n")[0]) &&
        copied.indexOf("A test warning:") < copied.indexOf("Again (×2)") &&
        copied.includes("\n    its detail\n"),
      `${label}\n${copied.slice(0, 600)}`,
    );

    // Report a bug… beside Copy and Clear (features/report-bug.js): the
    // same copy, then its dialog over Settings (topic 02 checks the rest).
    {
      const report = () =>
        js(`({ open: reportDialog.open, settings: settingsDialog.open, copied: reportCopied.textContent })`);
      const buttons = await js(
        `[...document.querySelectorAll("#settings-notifications .notification-log-buttons button")].map((b) => b.textContent)`,
      );
      check(
        "Settings › Notifications: Report a bug… beside Copy and Clear",
        /^Cop(y|ied)$/.test(buttons[0]) && buttons[1] === "Clear" && buttons[2] === "Report a bug…",
        JSON.stringify(buttons),
      );
      require("electron").clipboard.writeText(""); // so what's read back is the new copy
      await js(`document.querySelector("#settings-notifications .report-bug").click()`);
      await sleep(300);
      const opened = await report();
      const reported = String(await h.clipboardText());
      check(
        "…a click copies the log and opens its dialog over Settings",
        opened.open &&
          opened.settings &&
          opened.copied === "EarBee's log is on your clipboard." &&
          reported.split("\n")[1].includes("from Report a bug") &&
          reported.includes("Again (×2)"),
        `${JSON.stringify(opened)}\n${reported.slice(0, 300)}`,
      );
      const asked = h.report.opened.length;
      await js(`reportGithub.click()`);
      await sleep(200);
      check(
        "…Open an issue on GitHub asks the main process for the issue form; Settings stays open",
        h.report.opened.length === asked + 1 &&
          h.report.opened.at(-1).startsWith("https://github.com/wiktor-rocks/earbee/issues/new") &&
          !(await report()).open &&
          (await report()).settings,
        JSON.stringify(h.report.opened),
      );
      // A real click this time: a dialog opened without the user's
      // activation (a script's click()) would close with Settings on Esc.
      const at = await js(
        `(() => { const r = document.querySelector("#settings-notifications .report-bug").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`,
      );
      h.wc.sendInputEvent({ type: "mouseDown", ...at, button: "left", clickCount: 1 });
      h.wc.sendInputEvent({ type: "mouseUp", ...at, button: "left", clickCount: 1 });
      await sleep(300);
      check("…a real click opens it too", (await report()).open);
      h.key("Escape");
      await sleep(200);
      const escaped = await report();
      check("…Esc closes only the report dialog", !escaped.open && escaped.settings, JSON.stringify(escaped));
    }
    await js(`document.querySelector("#settings-notifications .notification-log-clear").click()`);
    await js(`document.querySelectorAll("#notices .toast").forEach((t) => t.click())`);
    await js(`document.getElementById("settingsDialog").close()`);
    await js(`document.querySelectorAll("#notices .toast").forEach((t) => t.click())`);
    await toast(`m.showMessage("Kept over a reload", "error")`);
    await js(`document.querySelectorAll("#notices .toast").forEach((t) => t.click())`);
  }

  // Updates (src/features/updates.js): the switch in General; the pill from
  // the main process's state (the harness stands in for electron/updates.js).
  {
    const { updates } = h;
    const pill = () =>
      js(`({ shown: !updatePill.hidden, text: updatePill.textContent, welcome: welcomeUpdatePill.textContent,
        menu: updateMenu.matches(":popover-open"), note: updateMenuNote.textContent })`);
    check(
      "Check for updates: in General, on; no pill without an update",
      (await js(`${row("general", "checkUpdates")}.querySelector("input").checked`)) && !(await pill()).shown,
    );
    updates.set({ kind: "ready", version: "9.9.9" });
    await sleep(200);
    const ready = await pill();
    await js(`updatePill.click()`);
    await sleep(150);
    const opened = await pill();
    await js(`updateRestart.click()`);
    await sleep(150);
    check(
      "an update ready: the pill says so (top bar and welcome corner); its menu restarts to update",
      ready.shown &&
        ready.text === "Update ready" &&
        ready.welcome === "Update ready" &&
        opened.menu &&
        opened.note.includes("9.9.9") &&
        updates.restarts === 1 &&
        !(await pill()).menu,
      JSON.stringify({ ready, opened, restarts: updates.restarts }),
    );
    updates.gone = "The downloaded EarBee 9.9.9 isn't there any more";
    await js(`updatePill.click()`);
    await sleep(150);
    await js(`updateRestart.click()`);
    await sleep(300);
    const said = await js(`document.getElementById("notices").textContent`);
    check("…the downloaded update has gone: the page says so", said.includes(updates.gone), said);
    updates.gone = "";
    await js(`document.querySelectorAll("#notices .toast").forEach((t) => t.click())`);
    updates.set({
      kind: "available",
      version: "9.9.9",
      url: "https://github.com/wiktor-rocks/earbee/releases/tag/v9.9.9",
    });
    await sleep(200);
    const out = await pill();
    await js(`updatePill.click()`);
    await sleep(150);
    check(
      "a newer version out (a Mac): the pill names it, a click opens its page, no menu",
      out.text === "EarBee 9.9.9 is out" && updates.opens === 1 && !(await pill()).menu,
      JSON.stringify({ out, opens: updates.opens }),
    );
    await shot("update-pill.png");
    updates.set(null);
    await sleep(150);
    check("no update: no pill", !(await pill()).shown);
  }

  // Kept over a reload (the preload reads them before the page starts).
  await h.wc.reload();
  await sleep(1500);
  check(
    "settings are kept over a reload",
    (await js(`document.documentElement.dataset.theme`)) === "one-dark" &&
      (await js(`document.querySelector('#settings-downloads [data-key="kind"] input[value="video"]').checked`)),
  );

  check(
    "the notification log is kept over a reload",
    (await js(`import("./src/ui/toast.js").then((m) => m.notificationLog().map((e) => e.text))`)).includes(
      "Kept over a reload",
    ),
  );

  // Back to the defaults for anything after this.
  prefsStore.reset("layout");
  prefsStore.reset("theme");
  prefsStore.reset("downloads");
  await sleep(300);
  check("back to the default theme", (await js(`document.documentElement.dataset.theme`)) === "earbee");
};
