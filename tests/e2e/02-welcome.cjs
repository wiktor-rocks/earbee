// The welcome screen, the loading screen and the first load.
// Part of the end-to-end run (see run.cjs); `h` is the harness.
const fs = require("fs");
const path = require("path");

module.exports = async function (h) {
  const { js, wc, dbg, key, setFiles, shot, check, sleep, FIXTURES } = h;

  const screens = () =>
    js(
      `({ welcome: !document.getElementById("welcome").hidden && getComputedStyle(document.getElementById("welcome")).display !== "none", app: getComputedStyle(document.getElementById("app")).display !== "none" })`,
    );
  let sc = await screens();
  check("startup shows welcome, hides player", sc.welcome && !sc.app, JSON.stringify(sc));
  check(
    "welcome logo loaded",
    await js(
      `document.querySelector(".welcome-logo").complete && document.querySelector(".welcome-logo").naturalWidth > 0`,
    ),
  );
  check("Open button has focus", await js(`document.activeElement.id === "welcomeOpen"`));
  check(
    "From YouTube buttons shown (download bridge present)",
    await js(`!document.getElementById("welcomeDownload").hidden && typeof window.earbee?.download === "function"`),
  );
  // The two buttons side by side, From YouTube… on the right.
  const buttons = await js(
    `(() => { const a = document.getElementById("welcomeOpen").getBoundingClientRect(); const b = document.getElementById("welcomeDownload").getBoundingClientRect(); return { sameRow: Math.abs(a.top - b.top) < 2, rightOf: b.left > a.right }; })()`,
  );
  check("From YouTube… sits to the right of Open", buttons.sameRow && buttons.rightOf, JSON.stringify(buttons));

  // The welcome screen's gentle motion: the animations run, and move.
  const running = () =>
    js(`document.getAnimations().filter((a) => a.playState === "running").map((a) => a.animationName)`);
  // How far the two animations are, by their own clocks. (Not their
  // computed transform: on a virtual display without a compositor, such as
  // CI's, that stays at the first keyframe while the animations run.)
  const welcomeMotion = () =>
    js(
      `document.getAnimations().filter((a) => ["bee-float", "aura-breathe"].includes(a.animationName)).map((a) => Math.round(a.currentTime)).join(" | ")`,
    );
  const names = await running();
  check(
    "the bee floats and its aura breathes",
    names.includes("bee-float") && names.includes("aura-breathe"),
    JSON.stringify(names),
  );
  // They advance within a few seconds (a slow machine, like CI's, can take
  // a while to draw its first frames, and the clocks wait for those). The
  // window is offscreen, and draws only when asked: twice on CI the clocks
  // stayed at 0 for the whole wait, so each look also asks for a frame, as
  // shot() does.
  const motionBefore = await welcomeMotion();
  let motionAfter = motionBefore;
  for (let waited = 0; waited < 15000 && motionAfter === motionBefore; waited += 250) {
    wc.invalidate();
    await sleep(250);
    motionAfter = await welcomeMotion();
  }
  check("…and they move", motionBefore !== motionAfter, `${motionBefore} → ${motionAfter}`);
  // The entrance ends on its own (within a few seconds, on a slow machine).
  const settled = async () =>
    (await js(`document.getElementById("welcome").classList.contains("settled")`)) &&
    !(await running()).includes("rise-in");
  let done = await settled();
  for (let waited = 0; waited < 5000 && !done; waited += 250) {
    await sleep(250);
    done = await settled();
  }
  check("the entrance played once, and is done", done);
  await dbg.sendCommand("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await sleep(100);
  const reduced = await running();
  check(
    "with reduced motion, the bee and aura stay still",
    !reduced.includes("bee-float") && !reduced.includes("aura-breathe"),
    JSON.stringify(reduced),
  );
  await dbg.sendCommand("Emulation.setEmulatedMedia", { features: [] });
  await sleep(100);
  await shot("welcome.png");

  // Report a bug (src/features/report-bug.js): in the corner, left of the
  // gear. A click puts the log on the clipboard, then the dialog offers the
  // email or the GitHub issue, which the main process opens (the harness
  // records the links instead: h.report).
  {
    const corner = await js(
      `(() => { const b = document.getElementById("welcomeReportBug"); const g = document.getElementById("welcomeSettingsButton").getBoundingClientRect(); const r = b.getBoundingClientRect(); return { shown: !b.hidden && r.width > 0, text: b.textContent.trim(), leftOfGear: r.right <= g.left, sameRow: Math.abs(r.top - g.top) < 2 }; })()`,
    );
    check(
      "Report a bug… is on the welcome screen, left of the gear",
      corner.shown && corner.text === "Report a bug…" && corner.leftOfGear && corner.sameRow,
      JSON.stringify(corner),
    );
    const reportState = () =>
      js(
        `({ open: reportDialog.open, copied: reportCopied.textContent, message: reportMessage.textContent, focused: document.activeElement?.id })`,
      );
    await js(`import("./src/ui/toast.js").then((m) => m.logProblem("A test for the bug report", "its detail"))`);
    await js(`welcomeReportBug.click()`);
    await sleep(300);
    const shown = await reportState();
    // The dialog first: reading the clipboard back can take a few seconds (X11).
    const copied = String(await h.clipboardText());
    check(
      "a click copies the log and opens the dialog, which says so",
      shown.open && shown.copied === "EarBee's log is on your clipboard." && shown.message === "",
      JSON.stringify(shown),
    );
    check(
      "…the whole log: the version and system first, from Report a bug",
      copied.startsWith(`EarBee ${require("../../package.json").version} · `) &&
        copied.split("\n")[1].includes("from Report a bug") &&
        copied.includes("A test for the bug report\n    its detail\n"),
      copied.slice(0, 400),
    );
    await shot("report-bug.png");
    await js(`reportEmail.click()`);
    await sleep(200);
    check(
      "Email us asks the main process for the email to contact@earbee.org, and closes",
      /^mailto:contact@earbee\.org\?subject=EarBee%20bug%20report&body=What%20I%20did/.test(h.report.opened.at(-1)) &&
        !(await reportState()).open,
      JSON.stringify({ opened: h.report.opened, state: await reportState() }),
    );
    await js(`welcomeReportBug.click()`);
    await sleep(300);
    await js(`reportGithub.click()`);
    await sleep(200);
    check(
      "Open an issue on GitHub asks for the bug report form, and closes",
      h.report.opened.at(-1) === "https://github.com/wiktor-rocks/earbee/issues/new?template=bug_report.yml" &&
        !(await reportState()).open,
      JSON.stringify({ opened: h.report.opened, state: await reportState() }),
    );
    await js(`welcomeReportBug.click()`);
    await sleep(300);
    key("Escape");
    await sleep(200);
    const escaped = await reportState();
    check("Esc closes it, asking for nothing", !escaped.open && h.report.opened.length === 2, JSON.stringify(escaped));
    h.report.fails = true;
    await js(`welcomeReportBug.click()`);
    await sleep(300);
    await js(`reportEmail.click()`);
    await sleep(200);
    const failed = await reportState();
    await js(`reportGithub.click()`);
    await sleep(200);
    const failedGithub = await reportState();
    h.report.fails = false;
    await js(`reportClose.click()`);
    await sleep(100);
    check(
      "if the mail app or browser can't open, it stays open and gives the address",
      failed.open &&
        failed.message.includes("contact@earbee.org") &&
        failedGithub.open &&
        failedGithub.message.includes("github.com/wiktor-rocks/earbee/issues"),
      JSON.stringify({ failed, failedGithub }),
    );
    check("✕ closes it", !(await reportState()).open);
    await js(`import("./src/ui/toast.js").then((m) => m.clearNotificationLog())`);
  }

  // What's new (src/features/whats-new.js): a card under the drop area, from
  // src/core/whats-new.js, until its ✕ puts it away; "What's new" in the
  // corner brings it back. Its foot: Report a bug's dialog, and this
  // version's release notes (which the main process opens: h.report).
  {
    const news = () =>
      js(`(() => {
        const card = document.getElementById("welcomeNews");
        const drop = document.querySelector(".welcome-drop").getBoundingClientRect();
        const box = card.getBoundingClientRect();
        return {
          shown: card.checkVisibility(),
          title: document.getElementById("welcomeNewsTitle").textContent,
          items: [...document.querySelectorAll("#welcomeNewsList li")].map((li) => li.textContent),
          note: document.getElementById("welcomeNewsNote").checkVisibility(),
          below: box.top >= drop.bottom && Math.abs(box.width - drop.width) < 1,
          button: document.getElementById("welcomeNewsButton").checkVisibility(),
          stored: localStorage.getItem("whatsNewClosed"),
          focused: document.activeElement?.id,
        };
      })()`);
    const expected = await js(`import("./src/core/whats-new.js").then((m) => m.WHATS_NEW)`);
    const first = await news();
    check(
      "What's new shows under the drop area: its version, every line, no note while there's none",
      first.shown &&
        first.title === `What's new in ${expected.version}` &&
        JSON.stringify(first.items) === JSON.stringify(expected.items) &&
        first.note === Boolean(expected.note) &&
        first.below &&
        !first.button,
      JSON.stringify(first),
    );
    await shot("welcome-news.png");
    await js(`earbee.prefs.set("theme", "choice", "earbee-light")`);
    await sleep(300);
    await shot("welcome-news-light.png");
    await js(`earbee.prefs.reset("theme")`);
    await sleep(300);
    await js(`welcomeNewsAll.click()`);
    await sleep(200);
    check(
      "All changes… asks the main process for the release notes of the version the card names",
      h.report.opened.at(-1) === `https://github.com/wiktor-rocks/earbee/releases/tag/v${expected.version}`,
      JSON.stringify(h.report.opened),
    );
    h.report.fails = true;
    await js(`welcomeNewsAll.click()`);
    await sleep(300);
    h.report.fails = false;
    const failed = await js(`__message().text`);
    check(
      "…and says so, with the address, when the browser doesn't open",
      failed.startsWith("Couldn't open your browser. Go to https://github.com/wiktor-rocks/earbee/releases/tag/v"),
      failed,
    );
    await js(`document.querySelectorAll("#notices .toast").forEach((t) => t.click())`);
    await js(`welcomeNewsReport.click()`);
    await sleep(300);
    const told = await js(`reportDialog.open`);
    await js(`reportClose.click()`);
    await sleep(100);
    check("Tell me… opens Report a bug (an email or a GitHub issue)", told);
    await js(`import("./src/ui/toast.js").then((m) => m.clearNotificationLog())`);
    await js(`welcomeNewsClose.click()`);
    await sleep(100);
    const closed = await news();
    await js(`welcomeNewsButton.click()`);
    await sleep(100);
    const back = await news();
    check(
      "✕ puts it away until the next version, 'What's new' in the corner brings it back",
      !closed.shown &&
        closed.button &&
        closed.stored === expected.version &&
        closed.focused === "welcomeNewsButton" &&
        back.shown &&
        !back.button &&
        back.stored !== expected.version &&
        back.focused === "welcomeNewsClose",
      JSON.stringify({ closed, back }),
    );
    await js(`welcomeOpen.focus()`);
  }

  const opened = await js(
    `(() => { const input = document.getElementById("file"); let n = 0; const orig = input.click; input.click = () => n++; document.getElementById("welcomeOpen").click(); input.click = orig; return n; })()`,
  );
  check("Open button opens the file chooser", opened === 1, opened);
  fs.writeFileSync(path.join(FIXTURES, "bad.mp3"), "not audio");
  const loadState = () =>
    js(
      `({ screen: !document.getElementById("loadingScreen").hidden, overlay: !document.getElementById("loadingOverlay").hidden, welcome: !document.getElementById("welcome").hidden, name: document.getElementById("loadingFileName").textContent, pulse: getComputedStyle(document.querySelector("#loadingScreen .logo-aura"), "::before").animationName })`,
    );
  await js(`window.__slowDecode = 800`);
  await setFiles(path.join(FIXTURES, "bad.mp3"));
  await sleep(300);
  let ls = await loadState();
  check("first load: loading screen replaces welcome", ls.screen && !ls.welcome && !ls.overlay, JSON.stringify(ls));
  check("loading screen shows file name", ls.name === "bad.mp3", ls.name);
  check("aura pulses", ls.pulse === "aura-pulse", ls.pulse);
  await shot("loading-screen.png");
  for (let i = 0; i < 60; i++) {
    await sleep(50);
    if ((await loadState()).welcome) break;
  }
  ls = await loadState();
  check(
    "failed first load: back to welcome, loading screen gone",
    ls.welcome && !ls.screen && !ls.overlay,
    JSON.stringify(ls),
  );
  check("failed first load: Open button focused", await js(`document.activeElement.id === "welcomeOpen"`));
  await js(`window.__slowDecode = 0`);
  sc = await screens();
  const wm = await js(`__message()`);
  check("bad first file: stays on welcome", sc.welcome && !sc.app, JSON.stringify(sc));
  check(
    "bad first file: an error on welcome",
    wm.text.includes("Couldn't open") && wm.kind === "error" && wm.color === "rgb(255, 107, 107)",
    JSON.stringify(wm),
  );
  {
    const place = await js(`__stackPlace()`);
    check(
      "…in the window's bottom-right corner (no transport)",
      !place.onTransport && place.fits,
      JSON.stringify(place),
    );
  }
  await shot("welcome-error.png");
  // Recent files (src/features/recent.js): none yet, and a failed file isn't one.
  check("no recent files on a first run", await js(`!welcomeRecent.checkVisibility()`));
  check(
    "…so no panel on the left: the card is in the middle of the window",
    await js(`(() => {
      const drop = document.querySelector(".welcome-drop");
      const card = drop.getBoundingClientRect();
      // Less the scrollbar, there when What's new makes the page taller than the window.
      let scroller = drop.parentElement;
      while (scroller.parentElement && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      return !document.querySelector(".welcome-side").checkVisibility() && Math.abs(card.left + card.width / 2 - scroller.clientWidth / 2) <= 1;
    })()`),
  );
  check(
    "a file that failed to open isn't a recent file",
    h.recentFiles.list().files.length === 0,
    JSON.stringify(h.recentFiles.list()),
  );
  await js(
    `(() => { const dt = new DataTransfer(); dt.items.add(new File([""], "song.wav", { type: "audio/wav" })); window.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, cancelable: true })); })()`,
  );
  const dragPrompt = await js(
    `document.body.classList.contains("dragging") && getComputedStyle(document.querySelector(".welcome-drop-prompt")).display !== "none" && document.getElementById("welcomeDropText").textContent`,
  );
  check("dragging a song over the window says what a drop opens", dragPrompt === "Drop to open this song", dragPrompt);
  await sleep(300);
  const dragLook = await js(
    `(() => { const card = getComputedStyle(document.querySelector(".welcome-drop")); const ring = document.querySelector(".welcome-drop .drop-ring"); const rect = ring.querySelector("rect"); const offset = () => parseFloat(getComputedStyle(rect).strokeDashoffset); return { still: card.transform === "none", ring: getComputedStyle(ring).opacity, marching: document.getAnimations().some((a) => a.animationName === "drop-march" && a.playState === "running"), offset: offset() }; })()`,
  );
  await sleep(200);
  const offsetLater = await js(
    `parseFloat(getComputedStyle(document.querySelector(".welcome-drop .drop-ring rect")).strokeDashoffset)`,
  );
  check(
    "…the card stays put and its border marches",
    dragLook.still && dragLook.ring === "1" && dragLook.marching && offsetLater !== dragLook.offset,
    JSON.stringify({ ...dragLook, offsetLater }),
  );
  await shot("welcome-drag.png");
  await js(`window.dispatchEvent(new DragEvent("dragleave", { relatedTarget: null }))`);
  check("drag leave clears highlight", !(await js(`document.body.classList.contains("dragging")`)));
  // Drop a file to open it
  await js(
    `(() => { const bytes = Uint8Array.from(atob(${JSON.stringify(fs.readFileSync(path.join(FIXTURES, "tone.wav")).toString("base64"))}), (c) => c.charCodeAt(0)); const dt = new DataTransfer(); dt.items.add(new File([bytes], "tone.wav", { type: "audio/wav" })); window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, cancelable: true })); })()`,
  );
  for (let i = 0; i < 100; i++) {
    await sleep(50);
    if (await js(`!document.getElementById("app").hidden && document.getElementById("loadingOverlay").hidden`)) break;
  }
  await sleep(300);
  sc = await screens();
  check("dropped file opens the player", !sc.welcome && sc.app, JSON.stringify(sc));
  check(
    "window title names the file",
    (await js(`document.title`)) === "EarBee — tone.wav",
    await js(`document.title`),
  );
  const widths = await js(
    `(() => { const w = document.querySelector("#waveform > div").shadowRoot.querySelector(".wrapper").getBoundingClientRect().width; return { wrapper: w, container: document.getElementById("waveform").clientWidth }; })()`,
  );
  // tone.wav is 20 s; a file opens zoomed in to 15 s.
  check(
    "waveform drawn zoomed in (15 of 20 s in view)",
    Math.abs(widths.wrapper - (widths.container * 20) / 15) < 4,
    JSON.stringify(widths),
  );
  check("welcome error cleared from player", (await js(`__message().text`)) === "");
  check(
    "a dropped file with no place on this computer isn't a recent file",
    h.recentFiles.list().files.length === 0,
    JSON.stringify(h.recentFiles.list()),
  );

  await js(`window.__slowDecode = 800`);
  await setFiles(path.join(FIXTURES, "tone.wav"));
  await sleep(300);
  ls = await loadState();
  check(
    "later load: overlay over player, no loading screen",
    ls.overlay && !ls.screen && !ls.welcome,
    JSON.stringify(ls),
  );
  await js(`window.__slowDecode = 0`);
  for (let i = 0; i < 60; i++) {
    await sleep(50);
    if (!(await loadState()).overlay) break;
  }
};
