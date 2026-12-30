// src/features/stems/index.js and project.js, the page's side of the
// stems: what a project save gets of them, whatever they're doing when it
// comes (loading, cancelled, failed, separating). The real modules, with
// stand-ins for the page's elements, the player's engine, the workers
// (`behave` answers what they're sent) and the main process.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

const SRC = new URL("../../src/", import.meta.url).href;
const page = (globalThis.__stemsTest = { errors: [], made: [], byId: {}, make });

// The page's elements, as much of them as the section uses.
function make(tag, props = {}, ...children) {
  const node = {
    tag,
    hidden: false,
    textContent: "",
    title: "",
    children,
    append: (...more) => children.push(...more),
  };
  page.made.push(Object.assign(node, props));
  return node;
}
const STAND_INS = {
  [`${SRC}ui/dom.js`]: `
    const page = globalThis.__stemsTest;
    export const $ = (id) => (page.byId[id] ??= page.make("div", { id }));
    export const element = page.make;
    export const onClick = (node, press) => (node.press = press);
    export const reportError = (error) => page.errors.push(String(error?.message ?? error));`,
  [`${SRC}ui/toast.js`]: `export const notify = () => {};`,
  [`${SRC}features/stems/dock.js`]: `export const buildMixer = () => ({ render() {} });`,
};
registerHooks({
  resolve(specifier, context, next) {
    const found = next(specifier, context);
    return found.url in STAND_INS ? { ...found, url: `stand-in:${found.url}`, shortCircuit: true } : found;
  },
  load(url, context, next) {
    if (!url.startsWith("stand-in:")) return next(url, context);
    return { format: "module", source: STAND_INS[url.slice("stand-in:".length)], shortCircuit: true };
  },
});

// The main process: a model that's there, and a process that starts.
const stopped = new Set(); // the page's listeners for the process stopping early
const window = (globalThis.window = /** @type {any} */ (new EventTarget()));
window.earbee = {
  availableMemory: async () => memory,
  totalMemory: async () => 64e9,
  stems: {
    model: async () => ({ ready: true, bytes: 1e8, supported: true }),
    download: async () => ({ ok: true }),
    async start() {
      if (startError) return { ok: false, error: startError };
      const event = Object.assign(new Event("message"), {});
      const port = { close() {} };
      for (const [key, value] of Object.entries({ source: window, data: "earbee:stems-port", ports: [port] }))
        Object.defineProperty(event, key, { value });
      setTimeout(() => window.dispatchEvent(event));
      return { ok: true };
    },
    cancel: async () => {},
    onProgress: () => () => {},
    onStopped(listener) {
      stopped.add(listener);
      return () => stopped.delete(listener);
    },
  },
};
let memory = 64e9;
let startError = ""; // why the stem process can't be started
const processStops = (error) => [...stopped].forEach((listener) => listener({ error }));

// The workers: what each is sent goes to behave(worker, message).
/** @type {(worker: any, message: any) => void} */
let behave = () => {};
globalThis.Worker = /** @type {any} */ (
  class {
    listeners = { message: [], error: [] };
    ended = false;
    addEventListener(type, listener) {
      this.listeners[type].push(listener);
    }
    postMessage(message) {
      queueMicrotask(() => !this.ended && behave(this, message));
    }
    say(data) {
      if (!this.ended) this.listeners.message.forEach((listener) => listener({ data }));
    }
    crash() {
      if (!this.ended)
        this.listeners.error.forEach((listener) => listener({ preventDefault() {}, message: "crashed" }));
    }
    terminate() {
      this.ended = true;
    }
  }
);

const { player } = await import(`${SRC}context.js`);
const { CONFIG } = await import(`${SRC}config.js`);
const nothing = async () => {};
let playerLoads = 0; // how often the player's stems were replaced
/** @type {any[] | null} */
let gains = null; // the player's stems' gains; new stems start with none set, as the stretcher does
player.engine = {
  async loadStems() {
    await sleep(1);
    playerLoads++;
    gains = null;
  },
  writeStems: nothing,
  setStemGains: (each) => (gains = each),
  dropStems() {},
};
player.transport = { loop: null, position: 0, on() {} };
player.waveform = { setStemsCovered() {} };
const stems = await import(`${SRC}features/stems/index.js`);
const { stemsSection } = await import(`${SRC}features/stems/project.js`);
stems.bindStems();

const RATE = 100;
const LENGTH = 1000; // 10 s
const SONG = { duration: LENGTH / RATE, sampleRate: RATE };
const IDS = CONFIG.stems.list.map(({ id }) => id);
const samples = () => Object.fromEntries(IDS.map((id) => [id, [new Int16Array(LENGTH), new Int16Array(LENGTH)]]));
const timer = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Without a time, long enough for whatever is under way here to be done: in
// rounds, each after the timers set before it, so not by the clock (one wait
// of 5 ms could end before a 1 ms one set later, on a busy computer).
async function sleep(ms = 0) {
  if (ms) return timer(ms);
  for (let round = 0; round < 10; round++) await timer(1);
}
const part = (name) => page.made.find((node) => node.className?.split(" ").includes(name));
const press = (name) => part(name).press();

// What a save writes of the stems: it waits for them first, as
// features/project/index.js does.
async function save() {
  await stemsSection.prepare();
  return stemsSection.capture().stems;
}
const state = () => JSON.stringify(stemsSection.dirtyKey());
const bytesOf = (saved) => saved && IDS.map((id) => saved.audio[id]?.[0]);

/* A project's stems: each one's bytes are its number, 1 to 6. */

const MEDIA = "earbee-media://"; // as the main process serves them
const fetched = []; // every address read
let project; // their reading: `ready` lets it go on, `fails` makes it fail
globalThis.fetch = /** @type {any} */ (
  async (url) => {
    const { ready, fails } = project;
    await ready;
    if (fails) return new Response(null, { status: 404 });
    fetched.push(url);
    return new Response(new Uint8Array([IDS.indexOf(url.replace(MEDIA, "")) + 1]));
  }
);
const PROJECT_BYTES = [1, 2, 3, 4, 5, 6];
function openProject(options = {}) {
  project = { ready: null, fails: false, ...options };
  stems.resetStems({ name: "song", url: "song" }, project.track ?? SONG);
  const audio = Object.fromEntries(IDS.map((id) => [id, { url: (project.from ?? MEDIA) + id, size: 1 }]));
  stemsSection.restore({
    version: 1,
    stems: { sampleRate: RATE, length: LENGTH, codec: "opus", audio, mix: { guitar: { mute: true } } },
  });
}
test("stems whose address isn't the main process's own aren't read", () => {
  for (const from of ["file:///home/me/", "https://example.com/", "EARBEE-MEDIA.example/", "blob:"]) {
    fetched.length = 0;
    assert.throws(() => openProject({ from }), /stem is missing/, from);
    assert.deepEqual(fetched, [], from);
  }
});

// A worker that brings a project's stems back, for `behave`.
const loads = (worker, { type, audio }) => {
  if (type !== "load") return;
  const share = Object.fromEntries(Object.keys(audio).map((id) => [id, samples()[id]]));
  const toPlay = Object.fromEntries(Object.keys(audio).map((id) => [id, { scale: 1, channels: share[id], level: 1 }]));
  worker.say({ type: "stems", stems: toPlay });
  worker.say({ type: "done", audio, stems: share });
};
// …and one that encodes them, each stem's bytes a 9.
const encodes = (worker, message) => {
  if (message.type !== "encode") return;
  const audio = Object.fromEntries(Object.keys(message.stems).map((id) => [id, new Uint8Array([9])]));
  worker.say({ type: "done", audio, stems: message.stems });
};
const ENCODED = IDS.map(() => 9);

beforeEach(() => {
  stems.resetStems(null);
  page.errors.length = 0;
  memory = 64e9;
  startError = "";
  behave = () => {};
});

/* ---------- A project's stems, not loaded (yet) ---------- */

test("a save while a project's stems load keeps them, and nothing is unsaved after", async () => {
  const late = [];
  behave = (each, message) => late.push([each, message]); // they take their time
  openProject();
  await sleep();
  assert.equal(stems.stemsStage(), "load");
  const saved = await save();
  assert.deepEqual(bytesOf(saved), PROJECT_BYTES);
  assert.equal(saved.mix.guitar.mute, true);
  assert.equal(saved.length, LENGTH);
  const before = state();
  late.forEach(([each, message]) => loads(each, message));
  await sleep();
  assert.equal(stems.stemsStage(), "ready");
  assert.equal(state(), before);
  assert.deepEqual(bytesOf(await save()), PROJECT_BYTES);
});

test("a save waits until they're all read: it replaces the file they're read from", async () => {
  let go;
  openProject({ ready: new Promise((resolve) => (go = resolve)) });
  await sleep();
  let saved = null;
  const saving = save().then((stems) => (saved = stems));
  await sleep(20);
  assert.equal(saved, null, "it didn't wait");
  go();
  await saving;
  assert.deepEqual(bytesOf(saved), PROJECT_BYTES);
});

for (const read of [true, false]) {
  test(`Cancel while they load${read ? "" : ", still being read,"} keeps them for saving, and they can be loaded again`, async () => {
    let go = () => {};
    openProject({ ready: read ? null : new Promise((resolve) => (go = resolve)) });
    await sleep();
    const before = state();
    press("small"); // Cancel
    assert.equal(stems.stemsStage(), "idle");
    assert.equal(state(), before, "Cancel isn't an unsaved change");
    go();
    assert.deepEqual(bytesOf(await save()), PROJECT_BYTES);
    assert.match(part("stems-held").textContent, /weren't loaded\. Saving keeps them/);
    assert.equal(part("stems-held").hidden, false);
    assert.equal(part("stems-whole").hidden, true);
    assert.equal(part("stems-load").hidden, false);
    behave = loads;
    press("stems-load");
    await sleep();
    assert.equal(stems.stemsStage(), "ready");
    assert.equal(part("stems-held").hidden, true);
    assert.equal(part("stems-load").hidden, true);
    assert.equal(state(), before);
    assert.deepEqual(bytesOf(await save()), PROJECT_BYTES);
  });
}

test("a load that fails keeps them for saving", async () => {
  behave = (worker, message) => message.type === "load" && worker.say({ type: "error", message: "no memory" });
  openProject();
  const before = state();
  await sleep();
  assert.equal(stems.stemsStage(), "idle");
  assert.match(page.errors.join(), /couldn't be brought back/);
  assert.equal(state(), before);
  assert.deepEqual(bytesOf(await save()), PROJECT_BYTES);
  assert.equal(part("stems-load").hidden, false);
});

test("without memory enough they're kept, and can be loaded once there is", async () => {
  memory = 1;
  openProject();
  await sleep();
  assert.match(part("stems-held").textContent, /not enough memory\. Saving keeps them/);
  assert.deepEqual(bytesOf(await save()), PROJECT_BYTES);
  memory = 64e9;
  behave = loads;
  press("stems-load");
  await sleep();
  assert.equal(stems.stemsStage(), "ready");
});

test("stems that can't be read stop a save, until they can be, or are left out", async () => {
  openProject({ fails: true });
  await sleep();
  assert.equal(stems.stemsStage(), "idle");
  assert.equal(stems.stemsUnread(), true, "for the last session, which then keeps them as they were");
  await assert.rejects(save(), /wasn't saved/);
  assert.equal(part("stems-load").textContent, "Try again");
  assert.equal(part("stems-leave").hidden, false);
  project.fails = false;
  assert.deepEqual(bytesOf(await save()), PROJECT_BYTES, "a save tries again by itself");
  openProject({ fails: true });
  await sleep();
  const before = state();
  press("stems-leave");
  assert.notEqual(state(), before, "leaving them out is a change");
  assert.equal(await save(), null);
  assert.equal(part("stems-whole").hidden, false);
});

const kept = {
  cancelled: async () => {
    openProject();
    await sleep();
    press("small"); // Cancel
  },
  "that can't be decoded": async () => {
    behave = (worker, message) => message.type === "load" && worker.say({ type: "error", message: "damaged" });
    openProject();
    await sleep();
  },
  "too big for the memory": async () => {
    memory = 1;
    openProject();
    await sleep();
    memory = 64e9;
  },
  "of another file": async () => {
    openProject({ track: { duration: 3, sampleRate: RATE } });
    await sleep();
  },
};
for (const [which, open] of Object.entries(kept)) {
  test(`stems ${which} can be left out, and the song separated again`, async () => {
    await open();
    assert.deepEqual(bytesOf(await save()), PROJECT_BYTES);
    assert.equal(part("stems-leave").hidden, false);
    const before = state();
    press("stems-leave");
    assert.notEqual(state(), before, "leaving them out is a change");
    assert.equal(await save(), null);
    assert.equal(part("stems-held").hidden, true);
    assert.equal(part("stems-whole").hidden, false);
    behave = (worker, message) => {
      if (message.type !== "separate") return encodes(worker, message);
      begins(worker);
      piece(worker, COVERED);
      finishes(worker);
    };
    press("stems-whole");
    await sleep(20);
    assert.deepEqual(bytesOf(await save()), ENCODED);
  });
}

test("another file opened while they're read: they're not its stems", async () => {
  let go;
  openProject({ ready: new Promise((resolve) => (go = resolve)) });
  await sleep();
  stems.resetStems({ name: "another", url: "another" }, SONG);
  go();
  await sleep();
  assert.equal(await save(), null);
  assert.equal(part("stems-held").hidden, true);
  assert.deepEqual(page.errors, []);
});

/* ---------- Separating ---------- */

const COVERED = [[0, LENGTH]];
const begins = (worker) => worker.say({ type: "begin", sampleRate: RATE, length: LENGTH, start: 0, span: LENGTH });
const piece = (worker, covered) => {
  worker.say({ type: "piece", from: covered[0][0], stems: samples(), covered });
  worker.say({ type: "progress", stage: "separate", fraction: 0.1, part: 1, wanted: true });
};
const finishes = (worker, covered = COVERED, error = null) =>
  worker.say({ type: "done", stems: samples(), start: 0, covered, levels: {}, error });
function openSong() {
  stems.resetStems({ name: "song", url: "song" }, SONG);
}

for (const [how, fails] of /** @type {const} */ ([
  ["an error", (worker) => finishes(worker, [], "bad_alloc")],
  ["the process's end", () => processStops("Separating the stems stopped (9).")],
])) {
  test(`a separation that fails before anything is done (${how}) leaves no stems, and saves go on`, async () => {
    behave = (worker, { type }) => {
      if (type === "separate") {
        begins(worker);
        fails(worker);
      } else if (type === "stop") finishes(worker, []);
    };
    openSong();
    const before = state();
    press("stems-whole");
    await sleep(20);
    assert.match(page.errors.join(), /bad_alloc|stopped \(9\)/);
    assert.equal(stems.stemsStage(), "idle");
    assert.equal(stems.stemsFound(), null);
    assert.equal(state(), before);
    assert.equal(await save(), null);
  });
}

test("the stem process ending badly while the copies for saving are made doesn't lose them", async () => {
  const encoding = [];
  behave = (worker, message) => {
    if (message.type === "separate") {
      begins(worker);
      piece(worker, COVERED);
      finishes(worker);
    } else if (message.type === "encode") encoding.push([worker, message]);
  };
  openSong();
  press("stems-whole");
  await sleep(20);
  assert.ok(encoding.length > 0);
  assert.equal(part("stems-held").hidden, true, "being encoded, the copies aren't lost");
  assert.equal(part("stems-whole").hidden, true);
  processStops("Separating the stems stopped (134).");
  await sleep();
  encoding.forEach(([worker, message]) => encodes(worker, message));
  assert.deepEqual(bytesOf(await save()), ENCODED);
});

test("one save while separating makes one round of copies, not one after another", async () => {
  let separating;
  let workers = 0;
  let covered = [[0, 1]];
  behave = async (worker, message) => {
    if (message.type === "separate") {
      separating = worker;
      begins(worker);
      piece(worker, covered);
    } else if (message.type === "snapshot") worker.say({ type: "snapshot", stems: samples(), covered });
    else if (message.type === "encode") {
      workers++;
      await sleep(10);
      encodes(worker, message);
    }
  };
  openSong();
  press("stems-whole");
  await sleep(20);
  assert.equal(stems.stemsStage(), "rest");
  let saved = null;
  const saving = save().then((stems) => (saved = stems));
  for (let i = 2; i < 30; i++) {
    await sleep(5);
    covered = [[0, i]];
    piece(separating, covered);
  }
  await saving;
  assert.deepEqual(bytesOf(saved), ENCODED);
  assert.ok(workers <= 2 * CONFIG.stems.workers, `${workers} encode workers for one save`);
  // At its end the last ones are made by themselves.
  covered = COVERED;
  finishes(separating);
  await sleep(50);
  assert.equal(stems.stemsFound()?.covered, COVERED);
  assert.equal(part("stems-preparing").hidden, true);
  assert.equal((await save()).covered, undefined, "all of it is saved");
});

// Separated up to `covered`, and saved so; the workers then do as `behave` says.
async function partlySeparated(covered) {
  behave = (worker, message) => {
    if (message.type === "separate") {
      begins(worker);
      piece(worker, covered);
      finishes(worker, covered);
    } else encodes(worker, message);
  };
  openSong();
  press("stems-whole");
  await sleep(20);
  assert.equal(stems.stemsStage(), "ready");
}

test("“Separate the rest” that can't read the song keeps the stems so far, to save and to add to", async () => {
  const covered = [[0, 500]];
  await partlySeparated(covered);
  behave = (worker, message) => {
    if (message.type === "separate") worker.say({ type: "error", message: "gone", stems: message.stems });
    else encodes(worker, message);
  };
  press("stems-whole");
  await sleep(20);
  assert.match(page.errors.join(), /gone/);
  assert.deepEqual((await save()).covered, covered);
  let carriedOn;
  behave = (worker, message) => {
    if (message.type !== "separate") return encodes(worker, message);
    carriedOn = Boolean(message.stems);
    finishes(worker);
  };
  press("stems-whole");
  await sleep(20);
  assert.equal(carriedOn, true);
});

test("a crash that takes the copies: the stems play on, what was saved before still is, and they can be separated again", async () => {
  const covered = [[0, 500]];
  await partlySeparated(covered);
  behave = (worker, message) => {
    if (message.type !== "separate") return;
    begins(worker);
    piece(worker, [[0, 700]]);
    worker.crash();
  };
  press("stems-whole");
  await sleep(20);
  assert.equal(stems.stemsStage(), "ready");
  assert.deepEqual((await save()).covered, covered, "as they were last prepared");
  assert.match(part("stems-held").textContent, /can't be saved.*again/);
  assert.equal(part("stems-held").hidden, false);
  let message;
  behave = (worker, each) => {
    if (each.type !== "separate") return encodes(worker, each);
    message = each;
    begins(worker);
    piece(worker, COVERED);
    finishes(worker);
  };
  press("stems-whole");
  await sleep(20);
  assert.ok(!message.stems);
  assert.deepEqual(message.covered, []);
  assert.deepEqual(bytesOf(await save()), ENCODED);
  assert.equal(part("stems-held").hidden, true);
});

// Stems up to 5 s saved, then the page's copy lost as more is separated.
async function copyLost() {
  await partlySeparated([[0, 500]]);
  behave = (worker, message) => {
    if (message.type !== "separate") return;
    begins(worker);
    piece(worker, [[0, 700]]);
    worker.crash();
  };
  press("stems-whole");
  await sleep(20);
  assert.match(part("stems-held").textContent, /can't be saved/);
}

const endings = {
  "Cancel while the song is read": async () => {
    behave = (worker, { type }) =>
      type === "separate" && worker.say({ type: "progress", stage: "decode", fraction: 0.5 });
    press("stems-whole");
    await sleep(20);
    assert.equal(part("small").textContent, "Cancel");
    press("small");
  },
  "Cancel before its first part is done": async () => {
    behave = (worker, { type }) => {
      if (type !== "separate") return;
      begins(worker);
      worker.say({ type: "piece", from: 0, stems: samples(), covered: [[0, 100]] });
      worker.say({ type: "progress", stage: "separate", fraction: 0.1, part: 0.5, wanted: false });
    };
    press("stems-whole");
    await sleep(20);
    assert.equal(stems.stemsStage(), "separate");
    assert.equal(part("small").textContent, "Cancel");
    assert.deepEqual((await save()).covered, [[0, 500]], "a save meanwhile");
    press("small");
  },
  "a start that fails": async () => {
    startError = "no process";
    press("stems-whole");
    await sleep(20);
  },
  "an error before its first part is done": async () => {
    behave = (worker, { type }) => {
      if (type !== "separate") return;
      begins(worker);
      worker.say({ type: "piece", from: 0, stems: samples(), covered: [[0, 100]] });
      finishes(worker, [[0, 100]], "bad_alloc");
    };
    press("stems-whole");
    await sleep(20);
    assert.match(page.errors.join(), /bad_alloc/);
  },
};
for (const [how, ends] of Object.entries(endings)) {
  test(`stems whose copy was lost, separated again: ${how} leaves them playing, and saved as they were`, async () => {
    await copyLost();
    const before = { found: stems.stemsFound(), state: state(), playerLoads };
    await ends();
    await sleep();
    assert.equal(stems.stemsStage(), "ready");
    assert.ok(stems.stemsFound() === before.found);
    assert.equal(playerLoads, before.playerLoads, "the player still has them");
    assert.equal(state(), before.state);
    const saved = await save();
    assert.deepEqual(saved.covered, [[0, 500]]);
    assert.deepEqual(bytesOf(saved), ENCODED);
    assert.match(part("stems-held").textContent, /can't be saved/);
    assert.equal(part("stems-whole").hidden, false);
  });
}

test("stems whose copy was lost, separated again in one go: the mix still counts", async () => {
  await copyLost();
  behave = (worker, message) => {
    if (message.type !== "separate") return encodes(worker, message);
    begins(worker);
    piece(worker, COVERED);
    finishes(worker);
  };
  press("stems-whole");
  await sleep(30);
  assert.equal(stems.stemsStage(), "ready");
  assert.equal(stems.stemsFound().covered, COVERED);
  assert.equal(gains?.length, IDS.length);
});

test("stems whose copy was lost: the loop alone isn't offered in place of more of the song", async () => {
  await copyLost();
  assert.equal(part("stems-whole").hidden, false);
  assert.equal(part("stems-loop").hidden, true);
});

test("copies that couldn't be made, but came back, stop a save: it can be tried again", async () => {
  behave = (worker, message) => {
    if (message.type === "encode") worker.say({ type: "error", message: "no", stems: message.stems });
    else if (message.type === "separate") {
      begins(worker);
      piece(worker, COVERED);
      finishes(worker);
    }
  };
  openSong();
  press("stems-whole");
  await sleep(20);
  await assert.rejects(save(), /wasn't saved\. Try again/);
  behave = encodes;
  assert.deepEqual(bytesOf(await save()), ENCODED);
});
