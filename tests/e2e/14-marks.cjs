// Marks: points and regions made with the keys, drawn in the marks lane
// above the waveform (with guide lines over it) and on the minimap, listed
// under the controls, dragged, renamed, recoloured, jumped between and
// deleted; a new file starts without them. The waveform itself stays clean.
// Part of the end-to-end run (see run.cjs); `h` is the harness.
const path = require("path");

module.exports = async function (h) {
  const {
    wc,
    js,
    openFile,
    key,
    xAt,
    rect,
    click,
    shot,
    pos,
    ensurePaused,
    playing,
    check,
    sleep,
    near,
    loopRange,
    toasts,
    clearToasts,
    projectDialogs,
    FIXTURES,
    OUTPUT,
  } = h;
  const shadow = `document.querySelector("#waveform > div").shadowRoot`;

  // The list, as shown: [{ id, name, start, end, selected }].
  const listed = () =>
    js(`[...document.querySelectorAll("#marksList .mark-row")].map((row) => {
      const [start, end] = row.querySelector(".mark-time").textContent.split(" – ").map(__parseTime);
      return { id: row.dataset.id, name: row.querySelector(".mark-name").value, start, end: end ?? null,
        selected: row.classList.contains("selected") };
    })`);
  const byName = async (name) => (await listed()).find((mark) => mark.name === name);
  // Marks drawn in the lane (`selector` within #marksLane).
  const drawn = (selector) => js(`document.querySelectorAll('#marksLane ${selector}').length`);
  const item = (id) => `document.querySelector('#marksLane [data-mark-id="${id}"]')`;
  // A point on its flag, a region on its bar: where to press to move it.
  const flagBox = (id) =>
    js(
      `(() => { const r = ${item(id)}.querySelector(".lane-label").getBoundingClientRect(); return { x: Math.round(r.left + 6), y: Math.round(r.top + r.height / 2) }; })()`,
    );
  const laneY = () =>
    js(`(() => { const r = marksLane.getBoundingClientRect(); return Math.round(r.top + r.height / 2); })()`);
  // A press (and optional drag) at a given point, e.g. on a flag.
  async function pressAt(x1, y, x2 = x1, clickCount = 1) {
    wc.sendInputEvent({ type: "mouseDown", x: x1, y, button: "left", clickCount });
    for (let i = 1; i <= 6 && x2 !== x1; i++) {
      wc.sendInputEvent({ type: "mouseMove", x: Math.round(x1 + ((x2 - x1) * i) / 6), y, button: "left" });
      await sleep(20);
    }
    wc.sendInputEvent({ type: "mouseUp", x: x2, y, button: "left", clickCount });
    await sleep(150);
  }

  await openFile(path.join(FIXTURES, "tone.wav"));
  await ensurePaused();
  check(
    "no marks at first: the list shows how to make one",
    (await listed()).length === 0 && (await js(`!document.getElementById("marksEmpty").hidden`)),
  );
  check(
    "the legend lists the mark keys",
    (await js(`document.getElementById("shortcutList").textContent`)).includes("Shift+→Next mark"),
  );
  // The shortcuts dialog: the ? button and the ? key open it, Esc closes it.
  await js(`helpButton.click()`);
  await sleep(100);
  const helpShown = await js(`shortcutsDialog.open && document.querySelector("#shortcutList li").checkVisibility()`);
  key("Escape");
  await sleep(100);
  const helpClosed = !(await js(`shortcutsDialog.open`));
  key("/", ["shift"]);
  await sleep(100);
  check(
    "? (button or key) shows the shortcuts; Esc closes them",
    helpShown && helpClosed && (await js(`shortcutsDialog.open`)),
  );
  await js(`shortcutsDialog.close()`);

  // M: a point at the cursor, drawn, listed, selected.
  await click(3);
  key("M");
  await sleep(150);
  let marks = await listed();
  check(
    "M marks a point at the cursor, listed and selected",
    marks.length === 1 && marks[0].name === "Mark 1" && near(marks[0].start, 3) && marks[0].selected,
    JSON.stringify(marks),
  );
  check(
    "…drawn in the lane with its flag and on the minimap, with no line over the waveform",
    (await drawn(".lane-point")) === 1 &&
      (await js(`document.querySelector("#marksLane .lane-label").textContent`)) === "Mark 1" &&
      (await js(`document.querySelectorAll("#timelineGuides .guide-mark").length`)) === 0 &&
      (await js(`document.querySelectorAll("#waveform-minimap .minimap-mark").length`)) === 1,
  );
  check("the empty hint is gone", await js(`document.getElementById("marksEmpty").hidden`));

  // M while playing: where it was heard. `before` and `after` are the
  // position as last drawn, which may be a frame behind the key's own
  // time (both read the same frame now and then): so up to two frames
  // (40 ms) past `after`. One frame (20 ms) failed about one run in three.
  await click(1);
  key("Space");
  await sleep(700);
  const before = await pos();
  key("M");
  const after = await pos();
  await ensurePaused();
  const tapped = await byName("Mark 2");
  check(
    "M while playing marks where it was heard",
    tapped && tapped.start >= before - 0.1 && tapped.start <= after + 0.04,
    `${before}…${after}: ${tapped?.start}`,
  );

  // R … R: a region, drawn dashed while it's being marked.
  await click(6);
  key("R");
  await sleep(100);
  check("R starts a region, drawn while it's marked", (await drawn(".pending")) === 1);
  await click(9);
  key("R");
  await sleep(150);
  let region = await byName("Region 1");
  check(
    "R again ends it there",
    region && near(region.start, 6) && near(region.end, 9) && region.selected,
    JSON.stringify(region),
  );
  check(
    "…a region in the lane and on the minimap, nothing pending",
    (await drawn(".lane-region")) === 1 &&
      (await drawn(".pending")) === 0 &&
      (await js(`document.querySelectorAll("#waveform-minimap .minimap-region").length`)) === 1,
  );

  await click(11);
  key("R");
  await sleep(100);
  key("Escape");
  await sleep(100);
  check("Esc stops marking a region", (await drawn(".pending")) === 0 && (await listed()).length === 3);
  key("Escape");
  await sleep(100);
  check(
    "Esc again deselects",
    (await listed()).every((mark) => !mark.selected),
  );
  key("R");
  key("R");
  await sleep(150);
  check("R twice at one spot makes no region", (await listed()).length === 3);

  // Dragging: a point's flag moves it; a region's edge moves that edge.
  const mark1 = await byName("Mark 1");
  let flag = await flagBox(mark1.id);
  await pressAt(flag.x, flag.y, flag.x + ((await xAt(4)) - (await xAt(3))));
  check("dragging a flag moves the mark", near((await byName("Mark 1")).start, 4), (await byName("Mark 1")).start);
  await pressAt(await xAt(9), await laneY(), await xAt(10));
  region = await byName("Region 1");
  check(
    "dragging a region's edge moves that edge",
    near(region.start, 6) && near(region.end, 10),
    JSON.stringify(region),
  );
  flag = await flagBox(region.id);
  await pressAt(flag.x, flag.y, flag.x + ((await xAt(7)) - (await xAt(6))));
  region = await byName("Region 1");
  check(
    "dragging a region's flag moves all of it",
    near(region.start, 7) && near(region.end, 11),
    JSON.stringify(region),
  );

  // Clicks: inside a region still seeks; a flag seeks to its mark.
  await click(9);
  check("a click inside a region still seeks", near(await pos(), 9, 0.05), await pos());
  flag = await flagBox(region.id);
  await pressAt(flag.x, flag.y);
  check(
    "clicking a flag selects its mark and goes there",
    near(await pos(), region.start, 0.002) && (await byName("Region 1")).selected,
    await pos(),
  );

  // Shift+← / Shift+→ go from mark to mark.
  await click(0);
  marks = await listed();
  key("Right", ["shift"]);
  await sleep(150);
  const first = await pos();
  key("Right", ["shift"]);
  await sleep(150);
  const second = await pos();
  key("Left", ["shift"]);
  await sleep(150);
  check(
    "Shift+→ / Shift+← go to the next and previous mark",
    near(first, marks[0].start, 0.002) && near(second, marks[1].start, 0.002) && near(await pos(), first, 0.002),
    `${first} ${second} ${await pos()} ${JSON.stringify(marks.map((mark) => mark.start))}`,
  );
  check("…selecting it", (await listed())[0].selected);

  // The list: rename, colour, go there.
  const name = `document.querySelector('#marksList [data-id="${region.id}"] .mark-name')`;
  await js(`${name}.focus(); ${name}.select()`);
  wc.insertText("Chorus");
  key("M"); // typed, not a shortcut
  await sleep(100);
  check("keys typed in a name aren't shortcuts", (await listed()).length === 3);
  key("Return");
  await sleep(150);
  check(
    "renaming in the list renames the flag",
    (await js(`${item(region.id)}.textContent`)) === "Chorus",
    await js(`${item(region.id)}.textContent`),
  );
  const colorOf = () => js(`${item(region.id)}.style.getPropertyValue("--mark-color")`);
  const colorBefore = await colorOf();
  await js(`document.querySelector('#marksList [data-id="${region.id}"] .mark-color').click()`);
  await sleep(100);
  check(
    "the colour button gives the next colour",
    (await colorOf()) !== colorBefore,
    `${colorBefore} → ${await colorOf()}`,
  );
  await js(`document.querySelector('#marksList [data-id="${region.id}"] .mark-time').click()`);
  await sleep(150);
  check("the time in the list goes there", near(await pos(), region.start, 0.002), await pos());

  // A double-click on a flag: the name, ready to type.
  flag = await flagBox(mark1.id);
  await pressAt(flag.x, flag.y);
  await pressAt(flag.x, flag.y, flag.x, 2);
  check(
    "double-clicking a flag edits its name",
    await js(`document.activeElement === document.querySelector('#marksList [data-id="${mark1.id}"] .mark-name')`),
  );
  key("Escape");
  await sleep(100);
  await shot("marks.png");
  check(
    "the waveform itself holds no markers (only the loop and the hover line)",
    (await js(`${shadow}.querySelectorAll('[part~="mark"], [part~="mark-flag"], [part~="start-point"]').length`)) === 0,
  );

  // Delete / Backspace: the selected mark.
  flag = await flagBox(mark1.id);
  await pressAt(flag.x, flag.y);
  key("Delete");
  await sleep(150);
  check(
    "Delete deletes the selected mark",
    !(await byName("Mark 1")) && (await listed()).length === 2 && (await drawn(".lane-point")) === 1,
  );
  await js(`document.querySelector('#marksList .mark-remove').click()`);
  await sleep(150);
  check("× in the list deletes that mark", (await listed()).length === 1);

  // Zoomed in, a mark stays at its time.
  const zoomed = (await rect()).width;
  wc.sendInputEvent({ type: "mouseWheel", x: await xAt(7), y: Math.round((await rect()).y), deltaX: 0, deltaY: 600 });
  await sleep(300);
  const remaining = (await listed())[0];
  const flagX = await js(`${item(remaining.id)}.getBoundingClientRect().left`);
  check(
    "marks follow the zoom",
    (await rect()).width > zoomed && Math.abs(flagX - (await xAt(remaining.start))) <= 2,
    `${flagX} vs ${await xAt(remaining.start)}`,
  );

  // Many marks: the list scrolls inside its section; the page never grows;
  // the newest mark (selected) is scrolled into view.
  wc.sendInputEvent({ type: "mouseWheel", x: await xAt(7), y: Math.round((await rect()).y), deltaX: 0, deltaY: -6000 });
  await sleep(300); // back to the whole track (zoomed in above)
  for (let i = 0; i < 24; i++) {
    await click(0.4 + i * 0.75);
    key("M");
  }
  await sleep(200);
  const many = await js(`(() => {
    const p = panel.getBoundingClientRect(), row = marksList.querySelector(".selected")?.getBoundingClientRect();
    return { listScrolls: marksList.scrollHeight > marksList.clientHeight + 1,
      noGrow: document.scrollingElement.scrollHeight <= innerHeight, selectedShown: !!row && row.top >= p.top - 1 && row.bottom <= p.bottom + 1 };
  })()`);
  check(
    "many marks scroll inside their section, the page doesn't grow, the selected mark is in view",
    (await listed()).length >= 24 && many.listScrolls && many.noGrow && many.selectedShown,
    JSON.stringify(many),
  );
  await shot("panel-one-scroll.png");
  const countBefore = (await listed()).length;
  await js(`addPoint.click()`);
  await sleep(100);
  check("the sidebar's Point button marks a point", (await listed()).length === countBefore + 1);

  // The transport: Play shows only its icon (its label is for screen
  // readers); the step size sits on the right, after the step arrows.
  check(
    "Play is just an icon; the step size is after its arrows",
    await js(`(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      return play.offsetWidth <= 44 && playLabel.getBoundingClientRect().width <= 1 &&
        box("stepBack").right <= box("stepForward").left && box("stepForward").right <= box("stepSize").left;
    })()`),
    await js(
      `[play.offsetWidth, playLabel.getBoundingClientRect().width, ...["stepBack", "stepSize", "stepForward"].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left, r.right]; })]`,
    ),
  );

  // Keys never light up buttons: one clicked with the mouse gives its focus
  // back, so Space plays rather than ringing it; nor does closing a
  // dialog with Esc leave a ring on its button.
  const ringed = () => js(`document.activeElement !== document.body || !!document.querySelector(":focus-visible")`);
  const playBox = await js(
    `(() => { const r = play.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`,
  );
  wc.sendInputEvent({ type: "mouseDown", x: playBox.x, y: playBox.y, button: "left", clickCount: 1 });
  wc.sendInputEvent({ type: "mouseUp", x: playBox.x, y: playBox.y, button: "left", clickCount: 1 });
  await sleep(150);
  key("Space");
  await sleep(150);
  const afterPlay = !(await ringed());
  await ensurePaused();
  const helpBox = await js(
    `(() => { const r = helpButton.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`,
  );
  wc.sendInputEvent({ type: "mouseDown", x: helpBox.x, y: helpBox.y, button: "left", clickCount: 1 });
  wc.sendInputEvent({ type: "mouseUp", x: helpBox.x, y: helpBox.y, button: "left", clickCount: 1 });
  await sleep(150);
  key("Escape");
  await sleep(150);
  check(
    "keys don't focus or ring buttons (after clicking Play, after Esc on a dialog)",
    afterPlay && !(await js(`shortcutsDialog.open`)) && !(await ringed()),
    await js(`document.activeElement.id || document.activeElement.tagName`),
  );

  // Half a screen (960 px wide): the sidebar stays in view beside the
  // timeline, and nothing spills sideways.
  const [width, height] = h.win.getSize();
  h.win.setSize(960, height);
  await sleep(400);
  const half = await js(`(() => {
    const side = sidebar.getBoundingClientRect(), wave = document.getElementById("waveform").getBoundingClientRect();
    return { visible: sidebar.checkVisibility(), beside: side.left >= wave.right, inside: side.right <= innerWidth,
      noSpill: document.scrollingElement.scrollWidth <= innerWidth, width: Math.round(side.width) };
  })()`);
  check(
    "half a screen: the sidebar stays in view beside the timeline",
    half.visible && half.beside && half.inside && half.noSpill,
    JSON.stringify(half),
  );

  // A short window too: the whole panel scrolls, the sound with the
  // marks right under it, their list still scrolling inside their section,
  // which keeps its height; the page never grows.
  h.win.setSize(960, 560);
  await sleep(400);
  const short = await js(`(() => {
    const dock = document.querySelector(".dock"), d = dock.getBoundingClientRect(), side = sidebar.getBoundingClientRect();
    const before = { panelScrolls: panel.scrollHeight > panel.clientHeight, dockOwnScroll: dock.scrollHeight > dock.clientHeight + 1,
      below: Math.abs(side.top - d.bottom) <= 1, marksHeight: Math.round(side.height),
      listScrolls: marksList.scrollHeight > marksList.clientHeight + 1, noGrow: document.scrollingElement.scrollHeight <= innerHeight };
    panel.scrollTop = panel.scrollHeight;
    const p = panel.getBoundingClientRect(), s = sidebar.getBoundingClientRect();
    return { ...before, marksShown: s.top >= p.top - 1 && s.bottom <= p.bottom + 1 };
  })()`);
  check(
    "a short window: the panel scrolls as one, down to the marks, which keep their height and their own scroll",
    short.panelScrolls &&
      !short.dockOwnScroll &&
      short.below &&
      short.marksHeight >= 180 &&
      short.listScrolls &&
      short.noGrow &&
      short.marksShown,
    JSON.stringify(short),
  );
  await js(`panel.scrollTop = 0`);
  h.win.setSize(width, height);
  await sleep(400);

  // The side panel's sections in another order (src/features/panel-order.js):
  // dragged by their grips, or moved with ↑ ↓ on a focused grip; remembered.
  const panelOrder = () =>
    js(`[...document.querySelectorAll("#panel > .dock > .dock-group, #sidebar")].map((part) =>
      part.id === "sidebar" ? "marks" : [...part.classList].find((name) => name !== "dock-group" && name.endsWith("-group")).slice(0, -6))`);
  const middle = (selector, part = "middle") =>
    js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(${part === "top" ? "r.top + 6" : "r.top + r.height / 2"}) }; })()`);
  // `during` runs before the release (a screenshot of the drop line).
  async function dragGrip(grip, to, during = async () => {}) {
    const from = await middle(grip);
    wc.sendInputEvent({ type: "mouseDown", x: from.x, y: from.y, button: "left", clickCount: 1 });
    for (let i = 1; i <= 8; i++) {
      wc.sendInputEvent({
        type: "mouseMove",
        x: from.x,
        y: Math.round(from.y + ((to.y - from.y) * i) / 8),
        button: "left",
      });
      await sleep(30);
    }
    await during();
    wc.sendInputEvent({ type: "mouseUp", x: from.x, y: to.y, button: "left", clickCount: 1 });
    await sleep(150);
  }
  const defaultOrder = await panelOrder();
  await dragGrip(".mixer-group > .panel-grip", await middle(".speed-group", "top"));
  const mixerFirst = await panelOrder();
  check(
    "panel order: the Mixer dragged above Speed",
    mixerFirst.join() === ["mixer", "speed", ...defaultOrder.filter((k) => !["mixer", "speed"].includes(k))].join(),
    JSON.stringify(mixerFirst),
  );
  // Loop in view, away from the panel's edges (a drag near one scrolls
  // it), the marks' header (its grip) right under it.
  await js(`document.querySelector(".loop-group").scrollIntoView({ block: "center" })`);
  await dragGrip(".sidebar-head > .panel-grip", await middle(".loop-group", "top"), () => shot("panel-order.png"));
  const marksUp = await js(`(() => {
    const below = document.querySelector(".dock-below");
    return { loopBelow: below.contains(document.querySelector(".loop-group")), belowShown: below.checkVisibility(),
      between: sidebar.previousElementSibling === document.querySelector(".dock") && sidebar.nextElementSibling === below,
      marksHeight: Math.round(sidebar.getBoundingClientRect().height) };
  })()`);
  check(
    "panel order: Marks dragged above Loop, which goes into the dock below",
    marksUp.loopBelow && marksUp.belowShown && marksUp.between && marksUp.marksHeight >= 180,
    JSON.stringify(marksUp),
  );
  const stepBefore = await js(`stepSize.textContent.trim()`);
  await js(`document.querySelector(".mixer-group > .panel-grip").focus()`);
  key("Down");
  await sleep(100);
  const keyed = await panelOrder();
  const stored = await js(`localStorage.getItem("earbee.panelOrder")`);
  check(
    "panel order: ↓ on a focused grip moves its section, not the step size; the order is remembered",
    keyed[0] === "speed" &&
      keyed[1] === "mixer" &&
      keyed.at(-2) === "marks" &&
      keyed.at(-1) === "loop" &&
      (await js(`stepSize.textContent.trim()`)) === stepBefore &&
      (await js(`document.activeElement?.closest(".mixer-group") !== null`)) &&
      stored === JSON.stringify(keyed),
    JSON.stringify({ keyed, stored }),
  );
  await js(`import("./src/features/panel-order.js").then(({ resetPanelOrder }) => resetPanelOrder())`);
  check(
    "panel order: back to the default, with no dock below",
    (await panelOrder()).join() === defaultOrder.join() &&
      !(await js(`document.querySelector(".dock-below").checkVisibility()`)),
  );
  // A section hidden in Settings › Layout (features/panel-sections.js)
  // keeps its place; ↓ on the grip above it skips it.
  await js(`earbee.prefs.set("layout", "hiddenSections", ["pitch"])`);
  await sleep(300);
  await js(`document.querySelector(".speed-group > .panel-grip").focus()`);
  key("Down");
  await sleep(100);
  const skipped = await panelOrder();
  check(
    "panel order: ↓ moves past a hidden section to the next one shown",
    (await js(`document.querySelector(".pitch-group").hidden`)) && skipped.slice(0, 3).join() === "pitch,mixer,speed",
    JSON.stringify(skipped),
  );
  await js(`earbee.prefs.set("layout", "hiddenSections", [])`);
  await js(`import("./src/features/panel-order.js").then(({ resetPanelOrder }) => resetPanelOrder())`);
  await sleep(300);

  // The panel as a bar (Settings › Layout › The panel, at the bottom;
  // style.css "The panel as a bar"): the marks a lane of chips in one row
  // that scrolls sideways, the selected one brought into view, no grip on
  // the lane; the sections one row, moved along it with ← and → on a
  // focused grip or dragged sideways.
  {
    await js(`earbee.prefs.set("layout", "panelSide", "bottom")`);
    await sleep(400);
    const marksStore = `import("./src/context.js").then(({ marks }) => marks)`;
    const added = await js(`${marksStore}.then((marks) => [
      marks.addPoint(0.5, { label: "Intro" }).id,
      marks.addRegion(1, 2.5, { label: "Verse riff" }).id,
      ...Array.from({ length: 16 }, (_, i) => marks.addPoint(3 + i * 0.15, { label: "Bar " + (i + 1) }).id),
    ])`);
    await sleep(300);
    const lane = await js(`(() => {
      const chips = [...document.querySelectorAll("#marksList .mark-row")];
      const tops = new Set(chips.map((chip) => Math.round(chip.getBoundingClientRect().top)));
      const list = document.getElementById("marksList");
      const grip = document.querySelector(".sidebar-head > .panel-grip");
      return { chips: chips.length, tops: tops.size, height: Math.round(chips[0].getBoundingClientRect().height),
        scrolls: list.scrollWidth > list.clientWidth, gripShown: grip ? grip.checkVisibility() : false };
    })()`);
    check(
      "the panel as a bar: the marks are chips in one row that scrolls sideways; the lane has no grip",
      lane.chips >= added.length && lane.tops === 1 && lane.height <= 30 && lane.scrolls && !lane.gripShown,
      JSON.stringify(lane),
    );
    await js(`import("./src/features/marks.js").then(({ selectMark }) => selectMark(${JSON.stringify(added.at(-1))}))`);
    await sleep(300);
    const inView = await js(`(() => {
      const list = document.getElementById("marksList").getBoundingClientRect();
      const chip = document.querySelector("#marksList .mark-row.selected").getBoundingClientRect();
      return { list: [Math.round(list.left), Math.round(list.right)], chip: [Math.round(chip.left), Math.round(chip.right)] };
    })()`);
    check(
      "…the selected mark's chip is brought into view",
      inView.chip[0] >= inView.list[0] - 1 && inView.chip[1] <= inView.list[1] + 1,
      JSON.stringify(inView),
    );
    // A long name is cut with "…" and whole in its tooltip; a click just
    // beside the colour dot still changes the colour.
    const longName = "Second verse, the riff an octave up with the extra bar";
    const chip = await js(`${marksStore}.then(async (marks) => {
      marks.update(${JSON.stringify(added.at(-1))}, { label: ${JSON.stringify(longName)} });
      await new Promise((done) => setTimeout(done, 100));
      const row = document.querySelector('#marksList [data-id="${added.at(-1)}"]');
      row.scrollIntoView({ inline: "nearest" });
      const name = row.querySelector(".mark-name");
      const color = row.querySelector(".mark-color");
      const dot = color.getBoundingClientRect();
      const remove = row.querySelector(".mark-remove").getBoundingClientRect();
      const at = (x) => document.elementFromPoint(x, dot.top + dot.height / 2);
      return {
        cut: name.scrollWidth > name.clientWidth, overflow: getComputedStyle(name).textOverflow, title: name.title,
        height: Math.round(row.getBoundingClientRect().height), remove: [remove.width, remove.height].map(Math.round),
        beside: at(dot.left - 5) === color && at(dot.right + 5) === color,
        x: Math.round(dot.right + 5), y: Math.round(dot.top + dot.height / 2), before: marks.get(row.dataset.id).color,
      };
    })`);
    check(
      "…a long name ends in an ellipsis, whole in its tooltip; the chip keeps its height, its × fills it",
      chip.cut && chip.overflow === "ellipsis" && chip.title === longName && chip.height <= 30 && chip.remove[0] >= 26,
      JSON.stringify(chip),
    );
    for (const type of ["mouseDown", "mouseUp"])
      h.wc.sendInputEvent({ type, x: chip.x, y: chip.y, button: "left", clickCount: 1 });
    await sleep(200);
    const recoloured = await js(`${marksStore}.then((marks) => marks.get(${JSON.stringify(added.at(-1))}).color)`);
    check("…a click 5 px beside the dot changes the colour", chip.beside && recoloured !== chip.before, recoloured);
    await shot("panel-bar-marks.png");

    const rowOrder = () =>
      js(`[...document.querySelectorAll("#panel > .dock > .dock-group")].map((part) =>
        [...part.classList].find((name) => name !== "dock-group" && name.endsWith("-group")).slice(0, -6))`);
    const rowBefore = await rowOrder();
    await js(`document.querySelector(".speed-group > .panel-grip").focus()`);
    key("Right");
    await sleep(100);
    const moved = await rowOrder();
    check(
      "…→ on a focused grip moves its section one place along the row",
      moved[0] === rowBefore[1] &&
        moved[1] === "speed" &&
        (await js(`document.querySelector(".dock-below").children.length`)) === 0,
      JSON.stringify({ rowBefore, moved }),
    );
    key("Left");
    await sleep(100);
    check("…and ← moves it back", (await rowOrder()).join() === rowBefore.join(), JSON.stringify(await rowOrder()));

    // A drag sideways: Pitch's grip dropped on Speed's left half.
    const from = await middle(".pitch-group > .panel-grip");
    const speed = await js(`(() => { const r = document.querySelector(".speed-group").getBoundingClientRect();
      return { x: Math.round(r.left + 12), y: Math.round(r.top + r.height / 2) }; })()`);
    wc.sendInputEvent({ type: "mouseDown", x: from.x, y: from.y, button: "left", clickCount: 1 });
    for (let i = 1; i <= 8; i++) {
      wc.sendInputEvent({
        type: "mouseMove",
        x: Math.round(from.x + ((speed.x - from.x) * i) / 8),
        y: from.y,
        button: "left",
      });
      await sleep(30);
    }
    const line = await js(`(() => { const r = document.querySelector(".panel-drop-line").getBoundingClientRect();
      return { width: Math.round(r.width), height: Math.round(r.height) }; })()`);
    await shot("panel-bar-drag.png");
    wc.sendInputEvent({ type: "mouseUp", x: speed.x, y: from.y, button: "left", clickCount: 1 });
    await sleep(150);
    const dragged = await rowOrder();
    check(
      "…a sideways drag puts Pitch before Speed, with an upright drop line while dragging",
      dragged[0] === "pitch" && dragged[1] === "speed" && line.height > line.width,
      JSON.stringify({ dragged, line }),
    );

    // The marks keep their place in the side panel's order: put second
    // there, they stay second whatever is moved along the bar.
    const storedOrder = () => js(`JSON.parse(localStorage.getItem("earbee.panelOrder"))`);
    await js(`import("./src/features/panel-order.js").then(({ resetPanelOrder }) => resetPanelOrder())`);
    await js(`earbee.prefs.set("layout", "panelSide", "right")`);
    await sleep(400);
    await js(`document.querySelector(".sidebar-head > .panel-grip").focus()`);
    for (let i = 0; i < 10 && (await storedOrder()).indexOf("marks") > 1; i++) {
      key("Up");
      await sleep(60);
    }
    const sideOrder = await storedOrder();
    await js(`earbee.prefs.set("layout", "panelSide", "bottom")`);
    await sleep(400);
    // Speed dropped before Pitch, where it already is.
    const grip = await middle(".speed-group > .panel-grip");
    const beforePitch = await js(
      `(() => { const r = document.querySelector(".pitch-group").getBoundingClientRect(); return Math.round(r.left + 12); })()`,
    );
    wc.sendInputEvent({ type: "mouseDown", x: grip.x, y: grip.y, button: "left", clickCount: 1 });
    for (let i = 1; i <= 6; i++) {
      const x = Math.round(grip.x + ((beforePitch - grip.x) * i) / 6);
      wc.sendInputEvent({ type: "mouseMove", x, y: grip.y, button: "left" });
      await sleep(30);
    }
    wc.sendInputEvent({ type: "mouseUp", x: beforePitch, y: grip.y, button: "left", clickCount: 1 });
    await sleep(150);
    const inPlace = await storedOrder();
    await js(`document.querySelector(".speed-group > .panel-grip").focus()`);
    key("Right");
    await sleep(100);
    const stepped = await storedOrder();
    check(
      "…the marks keep their place in the side panel's order: a drop in place changes nothing, → only the two sections",
      sideOrder.slice(0, 3).join() === "speed,marks,pitch" &&
        inPlace.join() === sideOrder.join() &&
        stepped.slice(0, 3).join() === "pitch,marks,speed" &&
        stepped.slice(3).join() === sideOrder.slice(3).join(),
      JSON.stringify({ sideOrder, inPlace, stepped }),
    );

    await js(`${marksStore}.then((marks) => ${JSON.stringify(added)}.forEach((id) => marks.remove(id)))`);
    await js(`import("./src/features/panel-order.js").then(({ resetPanelOrder }) => resetPanelOrder())`);
    await js(`earbee.prefs.set("layout", "panelSide", "right")`);
    await sleep(400);
    check(
      "…back on the right: the sections in the default order, the marks between the docks",
      (await panelOrder()).join() === defaultOrder.join(),
      JSON.stringify(await panelOrder()),
    );
  }

  /* ---------- The right-click menu: a region and the loop ---------- */

  await ensurePaused();
  const store = `import("./src/context.js").then(({ marks }) => marks)`;
  const setLoop = (loop) =>
    js(`import("./src/features/playback.js").then(({ setLoopRegion }) => setLoopRegion(${JSON.stringify(loop)}))`);
  const regionId = await js(`${store}.then((marks) => marks.addRegion(2, 5, { label: "Riff" }).id)`);
  const pointId = await js(`${store}.then((marks) => marks.addPoint(7).id)`);
  await setLoop(null);
  await sleep(200);
  // A right-click, as real input: the button pressed, then let go. (The
  // menu opens once it's let go: ui/context-menu.js.)
  const rightClickAt = async ({ x, y }) => {
    wc.sendInputEvent({ type: "mouseDown", x, y, button: "right", clickCount: 1 });
    await sleep(50);
    wc.sendInputEvent({ type: "mouseUp", x, y, button: "right", clickCount: 1 });
    await sleep(200);
  };
  // The menu's items, as shown; null while it's closed.
  const menuItems = () =>
    js(
      `contextMenu.matches(":popover-open") ? [...contextMenu.querySelectorAll(".menu-item .menu-label")].map((l) => l.textContent) : null`,
    );
  const centreOf = (selector) =>
    js(
      `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`,
    );
  const choose = async (label) => {
    const at = await js(`(() => {
      const item = [...contextMenu.querySelectorAll(".menu-item")].find((i) => i.textContent.includes(${JSON.stringify(label)}));
      const r = item.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    await pressAt(at.x, at.y);
  };
  const closeMenu = async () => {
    key("Escape");
    await sleep(150);
  };

  // On a region's bar in the lane.
  await rightClickAt(await centreOf(`#marksLane [data-mark-id="${regionId}"]`));
  const onRegion = await menuItems();
  await shot("context-menu.png");
  await choose("Loop this region");
  const looped = await loopRange();
  check(
    "right-click on a region in the lane: Loop this region loops it, on, from its start",
    JSON.stringify(onRegion) === JSON.stringify(["Loop this region"]) &&
      looped &&
      near(looped.start, 2, 0.01) &&
      near(looped.end, 5, 0.01) &&
      looped.enabled &&
      near(await pos(), 2, 0.01) &&
      (await menuItems()) === null &&
      (await byName("Riff"))?.selected,
    JSON.stringify({ onRegion, looped, pos: await pos() }),
  );

  // On its row in the list, after the loop has moved elsewhere.
  await setLoop({ start: 10, end: 12, enabled: false });
  await rightClickAt(await centreOf(`#marksList .mark-row[data-id="${regionId}"] .mark-time`));
  const onRow = await menuItems();
  await choose("Loop this region");
  const fromRow = await loopRange();
  check(
    "…and on its row in the marks list",
    JSON.stringify(onRow) === JSON.stringify(["Loop this region"]) &&
      fromRow &&
      near(fromRow.start, 2, 0.01) &&
      near(fromRow.end, 5, 0.01) &&
      fromRow.enabled,
    JSON.stringify({ onRow, fromRow }),
  );

  // A point offers nothing (yet).
  await rightClickAt(await flagBox(pointId));
  const onPoint = await menuItems();
  check("right-click on a point: no menu", onPoint === null, JSON.stringify(onPoint));

  // Inside the loop on the waveform: save it as a region; again: that one.
  await setLoop({ start: 8, end: 11, enabled: true });
  await sleep(150);
  const waveY = (await rect()).y;
  const regionsBefore = (await listed()).length;
  await rightClickAt({ x: await xAt(9.5), y: waveY });
  const onLoop = await menuItems();
  await choose("Save the loop as a region");
  const saved = (await listed()).find((mark) => near(mark.start, 8, 0.01) && near(mark.end ?? 0, 11, 0.01));
  await rightClickAt(await centreOf("#loopInfo"));
  const onChip = await menuItems();
  await choose("Save the loop as a region");
  const regionsAfter = await listed();
  check(
    "right-click inside the loop: Save the loop as a region adds it, selected; from the loop chip again: that one, not another",
    JSON.stringify(onLoop) === JSON.stringify(["Save the loop as a region"]) &&
      JSON.stringify(onChip) === JSON.stringify(["Save the loop as a region"]) &&
      Boolean(saved) &&
      regionsAfter.length === regionsBefore + 1 &&
      regionsAfter.find((mark) => mark.id === saved?.id)?.selected,
    JSON.stringify({ onLoop, onChip, saved, regionsBefore, after: regionsAfter.length }),
  );

  // Outside the loop on the waveform: nothing.
  await rightClickAt({ x: await xAt(1), y: waveY });
  const outside = await menuItems();
  check("right-click on the waveform outside the loop: no menu", outside === null, JSON.stringify(outside));

  // While it's open the app's keys wait (M adds no point); Esc closes it.
  await rightClickAt(await centreOf(`#marksLane [data-mark-id="${regionId}"]`));
  const marksBefore = (await listed()).length;
  key("M");
  await sleep(150);
  const keyWaited = (await listed()).length === marksBefore && (await menuItems()) !== null;
  await closeMenu();
  check("…while it's open, M adds no point; Esc closes it", keyWaited && (await menuItems()) === null);

  // From the keyboard: Shift+F10 in a region's row opens it there.
  await js(`document.querySelector('#marksList .mark-row[data-id="${regionId}"] .mark-name').focus()`);
  key("F10", ["shift"]);
  await sleep(200);
  const fromKeys = await menuItems();
  const placed = await js(`(() => {
    const m = contextMenu.getBoundingClientRect();
    const row = document.querySelector('#marksList .mark-row[data-id="${regionId}"]').getBoundingClientRect();
    return { near: Math.abs(m.top - row.bottom) < 40 || Math.abs(m.bottom - row.top) < 40, focused: contextMenu.contains(document.activeElement) };
  })()`);
  await closeMenu();
  check(
    "Shift+F10 in a region's row opens the menu by the row, its item focused",
    JSON.stringify(fromKeys) === JSON.stringify(["Loop this region"]) && placed.near && placed.focused,
    JSON.stringify({ fromKeys, placed }),
  );

  // In a light theme, for the screenshot.
  const themeBefore = await js(`import("./src/ui/prefs.js").then(({ getPrefs }) => getPrefs("theme").choice)`);
  await js(`earbee.prefs.set("theme", "choice", "earbee-light")`);
  await sleep(300);
  await rightClickAt(await centreOf(`#marksLane [data-mark-id="${regionId}"]`));
  await shot("context-menu-light.png");
  await closeMenu();
  await js(`earbee.prefs.set("theme", "choice", ${JSON.stringify(themeBefore)})`);
  await setLoop(null);

  /* ---------- Undo and redo ---------- */

  // Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y (features/undo.js): the marks, each
  // step said in a notification.
  const marksNow = () => js(`import("./src/context.js").then(({ marks }) => JSON.stringify(marks.toJSON()))`);
  const said = async () => (await toasts()).at(-1)?.text ?? "";
  const press = async (code, modifiers = ["control"]) => {
    key(code, modifiers);
    await sleep(200);
  };
  const row = (id) => `document.querySelector('#marksList .mark-row[data-id="${id}"]')`;
  await ensurePaused();
  // Z is Undo with Ctrl, and "Play while held" without: letting go of it
  // still stops playback (core/shortcut-match.js: a release goes to the
  // shortcut with something to do on release, not to Undo above it).
  for (const code of ["Z", ";"]) {
    wc.sendInputEvent({ type: "keyDown", keyCode: code });
    await sleep(300);
    const held = await playing();
    wc.sendInputEvent({ type: "keyUp", keyCode: code });
    await sleep(300);
    const released = await playing();
    check(`${code} held plays, and letting go of it stops`, held && !released, JSON.stringify({ held, released }));
  }
  await click(2);
  await ensurePaused();
  const start = await marksNow();
  await clearToasts();
  key("M");
  await sleep(200);
  const added = (await listed()).find((mark) => !JSON.parse(start).marks.some((old) => old.id === mark.id));
  const withAdded = await marksNow();
  await press("Z");
  const undoneAdd = { same: (await marksNow()) === start, said: await said() };
  check(
    "Ctrl+Z takes back a mark just added, and says so",
    undoneAdd.same && undoneAdd.said === `Undone: added “${added?.name}”`,
    JSON.stringify(undoneAdd),
  );
  await press("Z", ["control", "shift"]);
  const redone = { same: (await marksNow()) === withAdded, said: await said() };
  check(
    "Ctrl+Shift+Z puts it back",
    redone.same && redone.said === `Redone: added “${added?.name}”`,
    JSON.stringify(redone),
  );
  await press("Z");
  await press("Y");
  check("…Ctrl+Y too", (await marksNow()) === withAdded);

  await js(`${row(added.id)}.querySelector(".mark-remove").click()`);
  await sleep(150);
  await press("Z");
  check(
    "a deleted mark comes back with its name and colour",
    (await marksNow()) === withAdded && (await said()) === `Undone: deleted “${added.name}”`,
    await said(),
  );

  const addedFlag = await flagBox(added.id);
  await pressAt(addedFlag.x, addedFlag.y, addedFlag.x + ((await xAt(3)) - (await xAt(2))));
  const dragged = (await marksNow()) !== withAdded;
  await press("Z");
  check(
    "a dragged mark goes back where it was",
    dragged && (await marksNow()) === withAdded && (await said()) === `Undone: moved “${added.name}”`,
    await said(),
  );

  await js(`(() => { const name = ${row(added.id)}.querySelector(".mark-name");
    name.value = "Undo me"; name.dispatchEvent(new Event("change")); name.blur(); })()`);
  await sleep(150);
  await press("Z");
  check(
    "a renamed mark gets its old name back",
    (await marksNow()) === withAdded && (await said()) === `Undone: renamed “${added.name}” to “Undo me”`,
    await said(),
  );

  // In a name field, Ctrl+Z is the text's own undo; the marks stay.
  await js(`${row(added.id)}.querySelector(".mark-name").focus()`);
  await sleep(50);
  wc.insertText("xyz");
  await sleep(100);
  const typed = await js(`document.activeElement.value`);
  await clearToasts();
  await press("Z");
  const field = await js(`document.activeElement.value`);
  check(
    "in a name field, Ctrl+Z undoes the typing, not the marks",
    typed.endsWith("xyz") &&
      !field.endsWith("xyz") &&
      (await marksNow()) === withAdded &&
      (await toasts()).length === 0,
    JSON.stringify({ typed, field, toasts: await toasts() }),
  );
  key("Escape");
  await sleep(100);

  // Undone back to the project as saved: no unsaved • any more.
  projectDialogs.save = path.join(OUTPUT, "undo.ebee");
  await js(`saveAsButton.click()`);
  await sleep(150);
  await js(`saveModeLink.click(); saveForm.requestSubmit()`);
  await sleep(500);
  const savedTitle = await js(`document.title`);
  key("M");
  await sleep(300);
  const dirtyTitle = await js(`document.title`);
  await press("Z");
  await sleep(300);
  check(
    "undone back to the project as saved, the unsaved • goes",
    !savedTitle.endsWith("•") && dirtyTitle.endsWith(" •") && (await js(`document.title`)) === savedTitle,
    JSON.stringify({ savedTitle, dirtyTitle, now: await js(`document.title`) }),
  );
  projectDialogs.save = null;
  await js(`${row(added.id)}.querySelector(".mark-remove").click()`);
  await sleep(150);

  // Another file: no marks.
  await openFile(path.join(FIXTURES, "long-chirp.m4a"));
  check(
    "a new file starts without marks",
    (await listed()).length === 0 &&
      (await drawn(".lane-mark")) === 0 &&
      (await js(`document.querySelectorAll("#timelineGuides .guide-mark").length`)) === 0 &&
      (await js(`document.querySelectorAll("#waveform-minimap .minimap-mark").length`)) === 0,
  );
  await clearToasts();
  await press("Z");
  check("…and with nothing to undo: Ctrl+Z says so", (await said()) === "Nothing to undo", await said());
};
