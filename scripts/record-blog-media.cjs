// Records a blog post's pictures (img/blog/ in the website's repository,
// EarBee/earbee.org) from the real app, each in the EarBee theme (-dark)
// and EarBee Light (-light), for the page's dark and light modes, with the
// Peak + loudness waveform. One post so far:
//
//   loop-a-part-of-a-song
//     loop-a-part-of-a-song-bar-loop-<mode>.webp       beats found, one bar looping
//     loop-a-part-of-a-song-move-on-<mode>.mp4 / .webp \ loops a bar, Shift+] moves
//                                                       it on, a Shift+drag of its
//                                                       start takes in both bars
//     loop-a-part-of-a-song-riff-slower-<mode>.webp    a section named "Riff", one
//                                                       bar of it looping, at 0.5×
//
//   npx electron scripts/record-blog-media.cjs --post=loop-a-part-of-a-song --media=<demo file> [--site=<folder>]
//
// --site is the website's folder, by default earbee.org beside this one
// (../earbee.org). The demo file is the one the landing page's demos use
// (scripts/record-site-media.cjs; the website's README.md, "The demos"),
// and the scenes click at fixed times chosen for it (bars every ~1.33 s
// from 3.40 s), so a different file needs new times below. Needs ffmpeg,
// a display (the window is offscreen), and the test media
// (npm run test:fixtures), since it runs on the e2e harness.
//
// How: as record-site-media.cjs, with two differences for a post's narrow
// column (680 px). The page is drawn at 150 % (as on a screen scaled to
// 150 %), so its text stays readable when the picture is shrunk to the
// column; and the waveform's pictures show only the timeline (the ruler,
// the marks, the waveform, the overview and the transport), made taller by
// dragging the handle above it. Mouse events are in the window's pixels,
// so the page's positions are multiplied by ZOOM.
const { app } = require("electron");
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { prepare, createHarness } = require("../tests/e2e/harness.cjs");

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const MEDIA = path.resolve(arg("media") ?? "");
const POST = arg("post") ?? "";
const SITE = path.resolve(arg("site") ?? path.join(__dirname, "..", "..", "earbee.org"));
const BLOG_IMG = path.join(SITE, "img", "blog");
// The window, in pixels: at most 1360 wide, the posts' largest picture
// (docs/blog.md in the website). The page inside is SIZE / ZOOM.
const SIZE = { width: 1360, height: 850 };
const ZOOM = 1.5;
const FPS = 30;
// Each page mode, and the app's theme recorded for it.
const MODES = [
  ["dark", "earbee"],
  ["light", "earbee-light"],
];

// Records the window from now until the returned function is called.
function record(wc, file, { width, height }) {
  const ff = spawn("ffmpeg", [
    ...["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", `${width}x${height}`, "-r", String(FPS)],
    ...["-i", "-", "-c:v", "libx264", "-crf", "10", "-preset", "veryfast", "-pix_fmt", "yuv444p", file],
  ]);
  ff.stderr.on("data", (data) => process.stderr.write(data));
  let last = null;
  const onPaint = (_event, _dirty, image) => {
    const size = image.getSize();
    if (size.width === width && size.height === height) last = image.toBitmap();
  };
  wc.on("paint", onPaint);
  wc.invalidate();
  // A late tick writes the frames it missed, so the clip lasts as long as
  // the recording did (the timer slips when the app is busy).
  const start = Date.now();
  let written = 0;
  const timer = setInterval(() => {
    if (!last) return;
    const due = Math.floor(((Date.now() - start) * FPS) / 1000);
    for (; written < due; written++) ff.stdin.write(last);
  }, 1000 / FPS);
  return () =>
    new Promise((resolve) => {
      clearInterval(timer);
      wc.off("paint", onPaint);
      ff.on("close", resolve);
      ff.stdin.end();
    });
}

function ffmpeg(...args) {
  const run = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
  if (run.status !== 0) throw new Error(`ffmpeg failed: ${args.join(" ")}`);
}

// ffmpeg's filter for a part of the window ({ x, y, width, height } in
// pixels), or none for the whole window.
const cropFilter = (crop) => (crop ? ["-vf", `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`] : []);

// A still (a PNG of the window) as the post's WebP, cropped.
function encodeStill(png, name, crop) {
  ffmpeg("-i", png, ...cropFilter(crop), "-c:v", "libwebp", "-quality", "86", path.join(BLOG_IMG, `${name}.webp`));
}

// The recording as a small silent MP4, cropped, and its poster: a frame
// from its end, so it shows the result.
function encodeClip(raw, name, crop) {
  ffmpeg(
    ...["-i", raw, ...cropFilter(crop), "-an", "-c:v", "libx264", "-crf", "27", "-preset", "slow"],
    ...["-tune", "animation", "-pix_fmt", "yuv420p", "-r", String(FPS), "-movflags", "+faststart"],
    path.join(BLOG_IMG, `${name}.mp4`),
  );
  ffmpeg(
    ...["-sseof", "-1.3", "-i", raw, ...cropFilter(crop), "-frames:v", "1"],
    ...["-c:v", "libwebp", "-quality", "82", path.join(BLOG_IMG, `${name}.webp`)],
  );
}

// The app's helpers for a post's scenes, on the harness `h`.
function helpers(h) {
  const { js, sleep, key, wc } = h;
  const px = (cssPixels) => Math.round(cssPixels * ZOOM); // the page's position → the window's

  const beatsDone = () => js(`(() => { const t = beatInfo.textContent; return /BPM/.test(t) && !/%/.test(t); })()`);
  const waitBeats = async () => {
    for (let i = 0; i < 300 && !(await beatsDone()); i++) await sleep(50);
  };
  const view = () =>
    js(
      `(() => { const host = document.querySelector("#waveform > div").shadowRoot; const w = host.querySelector(".wrapper").getBoundingClientRect(); const c = document.getElementById("waveform").getBoundingClientRect(); return { wl: w.left, ww: w.width, cl: c.left, cw: c.width, y: c.top + c.height / 2 }; })()`,
    );
  // Zooms in with the wheel at `center` (which keeps its place) until
  // about `span` seconds are in view.
  const zoomTo = async (span, center) => {
    const duration = await h.duration();
    let sign = 1;
    for (let i = 0; i < 60; i++) {
      const v = await view();
      if ((v.cw / v.ww) * duration <= span) break;
      const x = Math.min(v.cl + v.cw - 2, Math.max(v.cl + 2, v.wl + (center / duration) * v.ww));
      wc.sendInputEvent({ type: "mouseWheel", x: px(x), y: px(v.y), deltaX: 0, deltaY: sign * 120 });
      await sleep(80);
      if ((await view()).ww <= v.ww + 0.5) sign = -sign; // that way zoomed out
    }
  };
  // A click on the waveform at `time`, then the mouse out of the window, so
  // no hover line, time label or hover buttons are left behind.
  const seek = async (time) => {
    const v = await view();
    const x = px(v.wl + (time / (await h.duration())) * v.ww);
    const y = px(v.y);
    wc.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1 });
    wc.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1 });
    await sleep(120);
    wc.sendInputEvent({ type: "mouseLeave", x: -1, y: -1 });
    await sleep(250);
    // A click near the view's edge can scroll it first, and land elsewhere.
    const at = await h.pos();
    if (Math.abs(at - time) > 0.05) console.warn(`Clicked for ${time} s, landed on ${at} s: move the view`);
  };
  // Shift+drags on the waveform from `from` to `to` (seconds), in `steps`
  // moves over about `ms`, slow enough to be seen: pressed on one of the
  // loop's edges, that edge follows (snapped to the beats).
  const shiftDrag = async (from, to, steps = 16, ms = 640) => {
    const v = await view();
    const duration = await h.duration();
    const xAt = (time) => v.wl + (time / duration) * v.ww;
    const y = px(v.y);
    const modifiers = ["shift"];
    wc.sendInputEvent({ type: "mouseDown", x: px(xAt(from)), y, button: "left", clickCount: 1, modifiers });
    for (let i = 1; i <= steps; i++) {
      const x = px(xAt(from + ((to - from) * i) / steps));
      wc.sendInputEvent({ type: "mouseMove", x, y, button: "left", modifiers });
      await sleep(ms / steps);
    }
    wc.sendInputEvent({ type: "mouseUp", x: px(xAt(to)), y, button: "left", clickCount: 1, modifiers });
    await sleep(120);
    wc.sendInputEvent({ type: "mouseLeave", x: -1, y: -1 });
  };
  // Drags the handle between the picture and the timeline, so the
  // timeline takes about `share` of the stage's height.
  const splitStage = async (share) => {
    const { x, from, to } = await js(
      `(() => { const s = document.getElementById("stage").getBoundingClientRect(); const handle = document.querySelector(".stage-split").getBoundingClientRect(); return { x: handle.left + handle.width / 3, from: handle.top + handle.height / 2, to: s.top + s.height * ${1 - share} }; })()`,
    );
    wc.sendInputEvent({ type: "mouseDown", x: px(x), y: px(from), button: "left", clickCount: 1 });
    for (let i = 1; i <= 8; i++) {
      wc.sendInputEvent({ type: "mouseMove", x: px(x), y: px(from + ((to - from) * i) / 8), button: "left" });
      await sleep(30);
    }
    wc.sendInputEvent({ type: "mouseUp", x: px(x), y: px(to), button: "left", clickCount: 1 });
    await sleep(150);
    wc.sendInputEvent({ type: "mouseLeave", x: -1, y: -1 });
    await sleep(400); // the waveform redrawn at its new size
  };
  // The timeline's part of the window, in pixels (even, for the clips'
  // encoder): from the ruler down to the transport, left of the side panel,
  // without the handle's lower half on the ruler's top edge.
  const timelineCrop = async () => {
    const r = await js(
      `(() => { const top = document.querySelector(".timeline").getBoundingClientRect(); const bottom = document.querySelector(".transport").getBoundingClientRect(); const right = document.getElementById("stage").getBoundingClientRect(); return { left: right.left, top: top.top, right: right.right, bottom: bottom.bottom }; })()`,
    );
    const even = (n) => 2 * Math.floor(n / 2);
    const x = even(px(r.left));
    const y = even(px(r.top + 4));
    return { x, y, width: even(px(r.right) - x), height: even(Math.min(SIZE.height, px(r.bottom)) - y) };
  };
  // The file opened fresh (the harness shows the whole track), the side
  // panel shown, the timeline `share` of the stage, and zoomed in: the view
  // becomes about center × (1 − span / duration) … + span. Every click is
  // inside it.
  const scene = async ({ share, span, center, beats }) => {
    h.win.setContentSize(SIZE.width, SIZE.height);
    await h.openFile(MEDIA);
    if (await js(`sidebar.hidden`)) await js(`sidebarToggle.click()`);
    await js(`document.activeElement.blur()`);
    await sleep(1000);
    // The video's low-res preview built first: while it's being built its
    // label shows on the picture, and finding the beats waits behind it.
    const previewDone = () =>
      js(`(() => { const l = document.querySelector(".video-loading"); return !!l && l.hidden; })()`);
    for (let i = 0; i < 600 && !(await previewDone()); i++) await sleep(100);
    await splitStage(share);
    await zoomTo(span, center);
    if (beats) {
      key("B");
      await waitBeats();
      await sleep(300);
    }
    await h.clearToasts(); // "Opened …" and the like
  };
  // The window as a PNG in `file`, once it has drawn what's on it, with no
  // notification left on it.
  const still = async (file) => {
    await h.clearToasts();
    wc.invalidate();
    await sleep(300);
    fs.writeFileSync(file, (await h.win.capturePage()).toPNG());
  };
  return { seek, shiftDrag, scene, still, timelineCrop };
}

// Each post's pictures: `record(h, mode, work)` records them in the theme
// already set, for the page's `mode`.
const POSTS = {
  "loop-a-part-of-a-song": async (h, mode, work) => {
    const { js, sleep, key, wc } = h;
    const { seek, shiftDrag, scene, still, timelineCrop } = helpers(h);
    const name = (what) => `loop-a-part-of-a-song-${what}-${mode}`;
    // The timeline's pictures share a view, about 3.0–9.5 s: bars start at
    // 3.40, 4.72, 6.06, 7.38 and 8.72.
    const timeline = { share: 0.45, span: 6.5, center: 4.55, beats: true };

    // ---- One bar looping, its edges on the bar lines (4.72–6.06) ----
    await scene(timeline);
    await seek(5.0);
    key("\\");
    await sleep(200);
    key("Space");
    await sleep(900);
    key("Space");
    await sleep(600);
    const barLoop = path.join(work, `bar-loop-${mode}.png`);
    await still(barLoop);
    encodeStill(barLoop, name("bar-loop"), await timelineCrop());

    // ---- A bar looping, moved on to the next, then made longer ----
    // 4.72–6.06, then 6.06–7.38, then its start dragged back: 4.72–7.38,
    // both bars, as the post's step 6 says.
    await scene(timeline);
    await seek(4.9);
    const crop = await timelineCrop();
    const stop = record(wc, path.join(work, `move-on-${mode}.mkv`), SIZE);
    await sleep(700);
    key("Space");
    await sleep(500);
    key("\\");
    await sleep(2900);
    key("]", ["shift"]);
    await sleep(2900);
    await shiftDrag(6.06, 4.72);
    await sleep(4000);
    key("Space");
    await sleep(500);
    await stop();
    encodeClip(path.join(work, `move-on-${mode}.mkv`), name("move-on"), crop);

    // ---- A section named "Riff" (4.72–8.72), one bar of it looping, 0.5× ----
    // The whole window, so the speed shows in the side panel. A wider
    // view, about 3.0–11.0 s, so the riff's end isn't near its edge.
    await scene({ share: 0.4, span: 8, center: 5.17, beats: true });
    await js(`document.querySelector('#speedChips [data-speed="0.5"]').click(); document.activeElement.blur()`);
    await seek(4.72);
    key("R");
    await sleep(150);
    await seek(8.72);
    key("R");
    await sleep(300);
    const markName = `document.querySelector('#marksList .mark-name')`;
    await js(`${markName}.focus(); ${markName}.select()`);
    wc.insertText("Riff");
    key("Return");
    await sleep(200);
    // A new mark's colour is picked at random; Violet in both themes, so the
    // two pictures match, with its colour button (each click: the next one).
    const color = `document.querySelector('#marksList .mark-color')`;
    for (let i = 0; i < 10 && !(await js(`${color}.title.includes("Violet")`)); i++) await js(`${color}.click()`);
    await js(`document.activeElement.blur()`);
    // Naming the mark scrolled the side panel down to it; back to its top,
    // so Speed shows whole.
    await js(
      `(() => { let e = sidebar.parentElement; while (e && e.scrollHeight <= e.clientHeight) e = e.parentElement; if (e) e.scrollTop = 0; })()`,
    );
    await seek(6.4);
    key("\\");
    await sleep(200);
    key("Space");
    await sleep(1200);
    key("Space");
    await sleep(600);
    const riff = path.join(work, `riff-slower-${mode}.png`);
    await still(riff);
    encodeStill(riff, name("riff-slower"));
  },
};

if (!fs.existsSync(MEDIA) || !POSTS[POST]) {
  console.error(
    `Usage: npx electron scripts/record-blog-media.cjs --post=<${Object.keys(POSTS).join(" | ")}> --media=<demo file>`,
  );
  process.exit(1);
}
prepare();
app
  .whenReady()
  .then(async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-blog-media-"));
    fs.mkdirSync(BLOG_IMG, { recursive: true });
    const h = await createHarness();
    h.wc.setZoomFactor(ZOOM);
    h.prefsStore.set("waveform", "style", "twoTone"); // Peak + loudness
    for (const [mode, theme] of MODES) {
      h.prefsStore.set("theme", "choice", theme);
      await h.sleep(500);
      await POSTS[POST](h, mode, work);
    }
    fs.rmSync(work, { recursive: true, force: true });
    console.log(`Done: ${BLOG_IMG}/${POST}-* (dark and light)`);
    app.exit(0);
  })
  .catch((error) => {
    console.error(error);
    app.exit(2);
  });
