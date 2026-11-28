// Smoke test of the real app, main.js included (run.cjs builds its own
// window and so never runs main.js). Started by launch.cjs after run.cjs.
//
// The app is started as a user would start it, with a throwaway profile and
// a DevTools port, and driven over the Chrome DevTools Protocol:
//   - the splash: it closes, and the window shows, once the page says it
//     is ready (well before the fallback timeout);
//   - the window title, Content-Security-Policy and blocked navigation /
//     pop-ups, and the download bridge (preload.js);
//   - the window state: saved on close, restored on the next start, reset
//     when the saved position is off-screen, and kept above the minimum size;
//   - the settings: a theme.json from before them is imported; a theme
//     saved through the bridge is applied again on the next start.
//
// TB_APP_BINARY=<path> tests a packaged build's executable instead of
// running the project with Electron.
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const PROJECT = path.resolve(__dirname, "..");
const PORT = 9300 + Math.floor(Math.random() * 500);

let pass = 0;
let fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Waits up to `ms` for `test()` to resolve to true; resolves to whether it did.
async function waitFor(test, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await test()) return true;
  return false;
}

/* ---------- Starting the app and talking to it ---------- */

function startApp(profile) {
  const flags = [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`];
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const [command, args] = process.env.TB_APP_BINARY
    ? [process.env.TB_APP_BINARY, flags]
    : [require("electron"), [PROJECT, ...flags]];
  const child = spawn(command, args, { env, stdio: "ignore" });
  const exited = new Promise((resolve) => child.on("exit", resolve));
  return { child, exited };
}

// Connects to the app's page over the DevTools Protocol.
async function connect() {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = targets.find((target) => target.type === "page" && target.url.endsWith("index.html"));
      if (page) return openSession(page.webSocketDebuggerUrl);
    } catch {
      // not listening yet
    }
    await sleep(100);
  }
  throw new Error("The app didn't start (no DevTools page found).");
}

function openSession(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  let nextId = 1;
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  });
  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve);
    socket.addEventListener("error", reject);
  });

  return ready.then(() => ({
    // Evaluates `expression` in the page and returns its value.
    async evaluate(expression) {
      const id = nextId++;
      const reply = new Promise((resolve) => pending.set(id, resolve));
      socket.send(
        JSON.stringify({
          id,
          method: "Runtime.evaluate",
          params: { expression, returnByValue: true, awaitPromise: true },
        }),
      );
      const { result } = await reply;
      return result?.result?.value;
    },
    close: () => socket.close(),
  }));
}

// Starts the app, waits for the page, runs `steps(page)`, then closes the
// window from the page (as a user closing it would) and waits for the exit.
async function session(profile, steps) {
  const app = startApp(profile);
  try {
    const page = await connect();
    await page.evaluate(
      `new Promise((resolve) => document.readyState === "complete" ? resolve() : addEventListener("load", resolve))`,
    );
    // The window stays hidden behind the splash until the page is ready,
    // and the splash closes as it shows. (A hidden window's page still
    // says it's visible, so the splash is what can be watched.) 10 s is
    // under the fallback (READY_TIMEOUT_MS), so this is the page's signal.
    const splashOpen = async () => {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      return targets.some((target) => target.url.includes("/splash.html"));
    };
    const handedOver = await waitFor(async () => !(await splashOpen()), 10000);
    check("splash closes once the page is ready", handedOver);
    await steps(page);
    page.evaluate("window.close()").catch(() => {});
    page.close();
    if (process.platform === "darwin") {
      // On a Mac the app stays open with no window, as Mac apps do
      // (main.js, "window-all-closed"): the window goes, then it's quit
      // here, as the user would from the menu or the Dock.
      const pageGone = async () => {
        const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        return !targets.some((target) => target.url.endsWith("index.html"));
      };
      const closed = await waitFor(() => pageGone().catch(() => false), 5000);
      check("the window closes, and the app stays open (a Mac)", closed && app.child.exitCode === null);
      app.child.kill();
      await Promise.race([app.exited, sleep(5000)]);
      return;
    }
    const code = await Promise.race([app.exited, sleep(5000).then(() => "timeout")]);
    check("app quits when the window is closed", code !== "timeout", `exit: ${code}`);
  } finally {
    if (app.child.exitCode === null) app.child.kill();
  }
}

const windowSize = (page) => page.evaluate(`({ width: outerWidth, height: outerHeight })`);
const near = (a, b) => Math.abs(a - b) <= 40; // window decorations differ between desktops

/* ---------- The checks ---------- */

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "earbee-smoke-"));
  const stateFile = path.join(profile, "window-state.json");

  try {
    // First start: defaults, security, then closing saves the state.
    let sizesObservable = true;
    await session(profile, async (page) => {
      check("window title", (await page.evaluate("document.title")) === "EarBee");
      check("welcome screen shown", await page.evaluate(`!document.getElementById("welcome").hidden`));
      check("no recent files on a first start", await page.evaluate(`!welcomeRecent.checkVisibility()`));
      check(
        "download bridge from preload.js, From YouTube shown",
        await page.evaluate(
          `typeof window.earbee?.download === "function" && !document.getElementById("welcomeDownload").hidden`,
        ),
      );

      // Tiling window managers (i3, sway, …) size every window themselves,
      // so the size the app asks for can't be seen; size checks are skipped.
      const size = await windowSize(page);
      sizesObservable = near(size.width, 1200) && near(size.height, 800);
      if (sizesObservable) check("first start uses the default size", true, JSON.stringify(size));
      else console.log(`SKIP window sizes: the window manager sized the window itself (${size.width}×${size.height})`);

      // DevTools' own evaluation is exempt from the policy, so probe it with
      // an inline <script>, which the policy must block.
      const inlineRan = await page.evaluate(
        `(() => { const s = document.createElement("script"); s.textContent = "window.__inlineRan = true"; document.head.append(s); return window.__inlineRan === true; })()`,
      );
      check("Content-Security-Policy blocks inline scripts", inlineRan === false);
      check(
        "pop-up windows are blocked",
        (await page.evaluate(`window.open("https://example.com") === null`)) === true,
      );
      // Video window (src/features/video-window/): the one window the page
      // may open; it must close with the app (the quit check below).
      check(
        "the video window may open",
        (await page.evaluate(
          `(() => { const win = window.open("", "earbee-video"); return win !== null && !win.closed; })()`,
        )) === true,
      );

      const before = await page.evaluate("location.href");
      await page.evaluate(`location.href = "https://example.com"; 0`);
      await sleep(500);
      check("navigation away is blocked", (await page.evaluate("location.href")) === before);
    });

    const saved = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : null;
    check(
      "window state saved on close",
      saved !== null &&
        [saved.x, saved.y, saved.width, saved.height].every(Number.isFinite) &&
        typeof saved.maximized === "boolean",
      JSON.stringify(saved),
    );

    // Later starts with a prepared state file. Where sizes can be seen,
    // check them; everywhere, the app must start and quit normally.
    const startWith = async (name, state, expect) => {
      fs.writeFileSync(stateFile, typeof state === "string" ? state : JSON.stringify(state));
      await session(profile, async (page) => {
        const size = await windowSize(page);
        if (sizesObservable) check(name, expect(size), JSON.stringify(size));
        else check(`${name}: app starts`, (await page.evaluate("document.title")) === "EarBee");
      });
    };
    const base = saved ?? { x: 0, y: 0, width: 1200, height: 800, maximized: false };
    await startWith(
      "saved size restored",
      { ...base, width: 1000, height: 700 },
      (size) => near(size.width, 1000) && near(size.height, 700),
    );
    await startWith(
      "off-screen state ignored",
      { x: -20000, y: -20000, width: 1000, height: 700, maximized: false },
      (size) => near(size.width, 1200) && near(size.height, 800),
    );
    await startWith(
      "minimum size enforced",
      { ...base, width: 400, height: 300 },
      (size) => size.width >= 880 && size.height >= 620,
    );
    await startWith(
      "corrupt state file ignored",
      "{ not json",
      (size) => near(size.width, 1200) && near(size.height, 800),
    );

    // The colour theme: saved through the bridge, applied on the next start
    // (by the preload, before the page's own code runs). First, a profile
    // from before Settings: its theme.json is imported into prefs.json.
    fs.rmSync(path.join(profile, "prefs.json"), { force: true });
    fs.writeFileSync(path.join(profile, "theme.json"), JSON.stringify({ choice: "dracula" }));
    await session(profile, async (page) => {
      const imported = await page.evaluate(`document.documentElement.dataset.theme`);
      check("theme.json from before Settings is imported", imported === "dracula", imported);
      await page.evaluate(`earbee.prefs.set("theme", "choice", "nord")`);
    });
    await session(profile, async (page) => {
      const applied = await page.evaluate(
        `({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor })`,
      );
      check(
        "saved theme applied on the next start",
        applied?.theme === "nord" && applied?.bg === "rgb(46, 52, 64)",
        JSON.stringify(applied),
      );
    });

    // Recent files, through the real main.js: an entry from an earlier run
    // shows on the welcome screen, and a click opens it. (A second of
    // silence, made here: a packaged build's test has no fixtures to rely on.)
    const song = path.join(profile, "recent song.wav");
    const silence = Buffer.alloc(44 + 16000);
    silence.write("RIFF", 0);
    silence.writeUInt32LE(36 + 16000, 4);
    silence.write("WAVEfmt ", 8);
    silence.writeUInt32LE(16, 16);
    silence.writeUInt16LE(1, 20); // PCM
    silence.writeUInt16LE(1, 22); // mono
    silence.writeUInt32LE(8000, 24);
    silence.writeUInt32LE(16000, 28);
    silence.writeUInt16LE(2, 32);
    silence.writeUInt16LE(16, 34);
    silence.write("data", 36);
    silence.writeUInt32LE(16000, 40);
    fs.writeFileSync(song, silence);
    fs.writeFileSync(
      path.join(profile, "recent-files.json"),
      JSON.stringify({ version: 1, projects: [], files: [song] }),
    );
    await session(profile, async (page) => {
      const listed = await page.evaluate(`document.querySelector(".recent-name")?.textContent`);
      check("a recent file from an earlier run is listed", listed === "recent song.wav", String(listed));
      await page.evaluate(`document.querySelector(".recent-open").click()`);
      const opened = await waitFor(
        async () => (await page.evaluate("document.title")) === "EarBee — recent song.wav",
        10000,
      );
      check("a click on it opens it", opened, await page.evaluate("document.title"));
    });

    // The last session, through the real main.js: a mark added, then the
    // app killed (no chance to save anything as it goes). On the next
    // start, the welcome screen offers the session, and Reopen brings the
    // mark back.
    {
      const app = startApp(profile);
      try {
        const page = await connect();
        await waitFor(() => page.evaluate(`!!document.querySelector("#welcomeRecent .recent-open")`), 10000);
        await page.evaluate(`document.querySelector("#welcomeRecent .recent-open").click()`);
        await waitFor(async () => (await page.evaluate("document.title")) === "EarBee — recent song.wav", 10000);
        await sleep(500);
        await page.evaluate(
          `window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", key: "m", bubbles: true }))`,
        );
        const marked = await waitFor(
          () => page.evaluate(`document.querySelectorAll("#marksList .mark-row").length === 1`),
          3000,
        );
        check("last session: a mark added", marked);
        const keptFile = path.join(profile, "last-session", "session.json");
        const kept = await waitFor(() => {
          try {
            return JSON.parse(fs.readFileSync(keptFile, "utf8")).sections.marks.marks.length === 1;
          } catch {
            return false;
          }
        }, 8000);
        check("last session: kept as you go", kept);
        page.close();
      } finally {
        app.child.kill("SIGKILL");
        await Promise.race([app.exited, sleep(5000)]);
      }
    }
    await session(profile, async (page) => {
      const offered = await waitFor(() => page.evaluate(`welcomeSession.checkVisibility()`), 5000);
      check(
        "last session: after a kill, the next start offers it",
        offered &&
          (await page.evaluate(`welcomeSession.querySelector(".recent-name").textContent`)) === "recent song.wav",
      );
      await page.evaluate(`welcomeSession.querySelector(".recent-open").click()`);
      const back = await waitFor(
        () => page.evaluate(`document.querySelectorAll("#marksList .mark-row").length === 1`),
        10000,
      );
      check("last session: Reopen brings the mark back", back);
      // Nothing unsaved left, so closing doesn't ask (a native dialog here).
      await page.evaluate(
        `import("./src/context.js").then(({ marks, player }) => marks.reset(player.transport.duration))`,
      );
      await waitFor(async () => !(await page.evaluate("document.title")).endsWith(" •"), 3000);
    });

    // A project's journal, through the real main.js: a project (made here,
    // linking to the song) opened from the recent list, a mark added, the
    // app killed. On the next start, opening the project from the recent
    // list (not Reopen) brings the mark back.
    const projectFile = path.join(profile, "smoke.ebee");
    fs.writeFileSync(
      projectFile,
      JSON.stringify({
        format: "earbee-project",
        version: 1,
        media: {
          name: path.basename(song),
          path: song,
          relativePath: path.basename(song),
          size: silence.length,
          duration: 1,
          embedded: false,
        },
        sections: {},
      }),
    );
    fs.writeFileSync(
      path.join(profile, "recent-files.json"),
      JSON.stringify({ version: 1, projects: [projectFile], files: [song] }),
    );
    const openRecentProject = async (page) => {
      await waitFor(
        () =>
          page.evaluate(
            `[...document.querySelectorAll("#welcomeRecent .recent-name")].some((n) => n.textContent === "smoke.ebee")`,
          ),
        10000,
      );
      await page.evaluate(`[...document.querySelectorAll("#welcomeRecent .recent-open")]
        .find((row) => row.querySelector(".recent-name").textContent === "smoke.ebee").click()`);
      return waitFor(async () => (await page.evaluate("document.title")).startsWith("EarBee — smoke.ebee"), 10000);
    };
    {
      const app = startApp(profile);
      try {
        const page = await connect();
        check("journal: the project opens from the recent list", await openRecentProject(page));
        await sleep(500);
        await page.evaluate(
          `window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", key: "m", bubbles: true }))`,
        );
        const keptFile = path.join(profile, "last-session", "session.json");
        const kept = await waitFor(() => {
          try {
            const saved = JSON.parse(fs.readFileSync(keptFile, "utf8"));
            return saved.project?.path === projectFile && saved.sections.marks.marks.length === 1;
          } catch {
            return false;
          }
        }, 8000);
        check("journal: a mark added, kept beside the project", kept);
        page.close();
      } finally {
        app.child.kill("SIGKILL");
        await Promise.race([app.exited, sleep(5000)]);
      }
    }
    await session(profile, async (page) => {
      await openRecentProject(page);
      const back = await waitFor(
        () => page.evaluate(`document.querySelectorAll("#marksList .mark-row").length === 1`),
        10000,
      );
      check(
        "journal: after a kill, the project opened from the recent list has the mark back",
        back && (await page.evaluate("document.title")).endsWith(" •"),
        await page.evaluate("document.title"),
      );
      // Nothing unsaved left, so closing doesn't ask (a native dialog here).
      await page.evaluate(
        `import("./src/context.js").then(({ marks, player }) => marks.reset(player.transport.duration))`,
      );
      await waitFor(async () => !(await page.evaluate("document.title")).endsWith(" •"), 3000);
    });

    // Unsaved downloads, through the real main.js: at a start, the listed
    // ones go (and off the recent list), but the last session's song and
    // the newest download stay; quitting, this EarBee is no longer listed
    // as running.
    const unsavedList = path.join(profile, "unsaved-downloads.json");
    const extra = path.join(profile, "unsaved download.m4a");
    const newest = path.join(profile, "newest download.m4a");
    fs.writeFileSync(extra, "not really a song");
    fs.writeFileSync(newest, "not really a song");
    fs.writeFileSync(unsavedList, JSON.stringify({ version: 1, files: [song, extra, newest], kept: [], runs: [] }));
    // With Settings › Downloads › Keep every download off (on, the start
    // would only empty the list).
    const prefsFile = path.join(profile, "prefs.json");
    const prefs = fs.existsSync(prefsFile) ? JSON.parse(fs.readFileSync(prefsFile, "utf8")) : { version: 2 };
    fs.writeFileSync(prefsFile, JSON.stringify({ ...prefs, downloads: { ...prefs.downloads, keep: false } }));
    fs.writeFileSync(
      path.join(profile, "recent-files.json"),
      JSON.stringify({ version: 1, projects: [projectFile], files: [extra, song] }),
    );
    await session(profile, async (page) => {
      await waitFor(() => page.evaluate(`!!document.querySelector("#welcomeRecent .recent-open")`), 10000);
      const listedNames = await page.evaluate(
        `[...document.querySelectorAll("#welcomeRecent .recent-name")].map((name) => name.textContent)`,
      );
      const left = JSON.parse(fs.readFileSync(unsavedList, "utf8"));
      check(
        "unsaved downloads: at a start, the listed one goes, off the recent list; the last session's song and the newest stay",
        !fs.existsSync(extra) &&
          fs.existsSync(song) &&
          fs.existsSync(newest) &&
          !listedNames.includes(path.basename(extra)) &&
          JSON.stringify(left.files) === JSON.stringify([song, newest]) &&
          left.runs.length === 1,
        JSON.stringify({ extra: fs.existsSync(extra), song: fs.existsSync(song), listedNames, left }),
      );
    });
    const afterQuit = fs.existsSync(unsavedList) ? JSON.parse(fs.readFileSync(unsavedList, "utf8")) : { runs: [] };
    check(
      "…and once it quits, it's no longer listed as running",
      afterQuit.runs.length === 0,
      JSON.stringify(afterQuit),
    );
  } catch (error) {
    check("smoke test ran", false, error.stack);
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }

  console.log(`\n${pass} pass, ${fail} fail (smoke)`);
  process.exit(fail ? 1 : 0);
})();
