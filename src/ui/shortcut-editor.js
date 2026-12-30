/* =====================================================================
 * SETTINGS › SHORTCUTS
 * The control for the user's own keys (a "keys" field, src/prefs): every
 * shortcut, grouped as in the shortcuts dialog, with its keys.
 *
 *   - A key's button, clicked, waits for a key: the next press becomes
 *     that key (Esc stops, Tab moves on). A shortcut has up to two keys
 *     (MAX_KEYS); "+" adds the second, ✕ takes one away.
 *   - A letter is kept as the letter, so it follows it on any layout; a
 *     symbol typed at a letter's place (the French `,`) by its character,
 *     as is one a shortcut goes by (?);
 *     other keys by their place, with Ctrl (Cmd on a Mac) and Shift as
 *     held (core/key-bindings.js's bindingFromPress). Alt is the system's,
 *     as everywhere. A key that only adds an accent, at a letter's place,
 *     can't be one. A key held down counts once: its repeats are neither
 *     the key waited for nor the answer to a question it brings up.
 *   - A usual key this layout doesn't have (core/key-bindings.js's
 *     placesFor) reads "Not here"; a click chooses another.
 *   - The standard shortcuts (`fixed`: Open, Save, Undo, Esc…) are listed
 *     but can't be changed, nor can their keys be taken; nor can a key the
 *     system keeps (CONFIG.shortcuts.reserved: Tab, copy, paste…).
 *   - A key another shortcut has: the row asks whether to take it. Yes
 *     leaves the other shortcut without it.
 *   - ↺ puts one shortcut back; if another has a usual key of its now, the
 *     row asks first, so a key is never on two. The bar on top (it stays
 *     while the list scrolls) has a search, by a shortcut's name or its
 *     keys, and "Reset to default", which asks first and then puts every
 *     shortcut back; the field's usual Reset (ui/pref-fields.js) is left
 *     out for it.
 *   - A changed shortcut's keys are in the accent colour, and its group's
 *     heading counts them. A key's ✕ and the empty "+" show only on the
 *     row under the pointer or with the focus.
 *
 * Only the shortcuts that differ from their usual keys are stored. The
 * table (with the keys in use) comes from ui/key-layout.js, which
 * features/custom-shortcuts.js keeps current.
 * ===================================================================== */

import { CONFIG } from "../config.js";
import {
  bindingFromPress,
  bindingsOf,
  findConflict,
  isReserved,
  MAX_KEYS,
  onKey,
  placesFor,
  sameKey,
  sameKeyHere,
  sameModifiers,
} from "../core/key-bindings.js";
import { matchShortcut } from "../core/shortcut-match.js";
import { element, guarded } from "./dom.js";
import {
  bindingText,
  currentLayout,
  currentPlaces,
  fillKeys,
  keysOf,
  missingHere,
  onKeysChange,
  readPress,
  shortcutTable,
} from "./key-layout.js";

/**
 * @typedef {import("../core/key-bindings.js").Binding} Binding
 * @typedef {import("./key-layout.js").KeyedShortcut} KeyedShortcut
 * @typedef {import("./pref-fields.js").FieldActions} FieldActions
 * @typedef {{ yes: string, no: string, changes: () => [KeyedShortcut, Binding[]][] }} Question Its answers, and what yes saves.
 */

// Keys that are only modifiers: a press waits for the key that goes with them.
const MODIFIERS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "OS", "CapsLock", "Fn", "NumLock"]);

/**
 * @param {import("../prefs/fields.js").Field} field
 * @param {FieldActions} actions
 */
export function renderShortcutEditor(field, actions) {
  const root = element("div", { className: "shortcut-editor" });
  // The groups of rows: what draw() rebuilds. The bar above it is built once.
  const list = element("div", { className: "shortcut-edit-lists" });
  /** @type {Record<string, Binding[]>} */
  let custom = {};
  /** @type {{ id: string, slot: number } | null} */
  let recording = null;
  /** @type {{ id: string, text: string, ask?: Question } | null} A row's message, or its question. */
  let note = null;
  let justAsked = false; // the question is new: its yes button gets the focus, once
  let swallowUp = ""; // the code whose release still belongs to a recorded press
  let drawing = false;
  // The search: the ids of the shortcuts it found, or null without one.
  // Found when its text changes, and kept as keys are changed: a row found
  // by its old key stays while it gets a new one (and so does the one that
  // gave its key away), rather than vanishing with the focus.
  /** @type {Set<string> | null} */
  let shown = null;
  let confirming = false; // "Reset to default" is asking

  const table = () => /** @type {KeyedShortcut[]} */ (shortcutTable()).filter((shortcut) => shortcut.id);
  /** @param {string} id */
  const byId = (id) => table().find((shortcut) => shortcut.id === id);
  /** The shortcut's usual keys. @param {KeyedShortcut} shortcut */
  const usual = (shortcut) => bindingsOf(shortcut);
  /** The shortcut's keys now. @param {KeyedShortcut} shortcut */
  const current = (shortcut) => keysOf(shortcut);
  /** @param {KeyedShortcut} shortcut */
  const changed = (shortcut) => JSON.stringify(current(shortcut)) !== JSON.stringify(usual(shortcut));
  /** @param {KeyedShortcut} shortcut */
  const nameOf = (shortcut) => fillKeys(shortcut.description ?? shortcut.id ?? "");

  // Stores new keys for some shortcuts; one that's back to its usual keys
  // isn't stored.
  /** @param {[KeyedShortcut, Binding[]][]} changes */
  function save(changes) {
    const next = { ...custom };
    for (const [shortcut, keys] of changes) {
      if (JSON.stringify(keys) === JSON.stringify(usual(shortcut))) delete next[shortcut.id];
      else next[shortcut.id] = keys;
    }
    return actions.set(next);
  }

  /** @param {KeyedShortcut} shortcut @param {number} slot @param {Binding} binding */
  const withKey = (shortcut, slot, binding) => {
    const keys = [...current(shortcut)];
    keys.splice(slot, 1, binding);
    return keys;
  };

  /** @param {string} id @param {string} text */
  const say = (id, text) => {
    note = { id, text };
    draw();
  };

  /** @param {string} id @param {string} text @param {Question} question */
  const ask = (id, text, question) => {
    note = { id, text, ask: question };
    justAsked = true;
    draw();
  };

  // A recorded press: kept, refused, or asked about.
  /** @param {KeyedShortcut} shortcut @param {number} slot @param {KeyboardEvent} event */
  function choose(shortcut, slot, event) {
    const press = readPress(event);
    const binding = bindingFromPress(
      press,
      table().flatMap(({ char }) => char ?? []),
    );
    if (!binding)
      return say(
        shortcut.id,
        "That key only adds an accent to the next letter, so it can't be a shortcut. Try another key.",
      );
    const text = bindingText(binding);
    if (isReserved(binding, CONFIG.shortcuts.reserved))
      return say(
        shortcut.id,
        `${text} is kept for the system (moving between controls, copy, paste, the window). Try another key.`,
      );
    // The key that's there already: nothing to save, so nothing would redraw.
    const now = current(shortcut)[slot];
    if (now && sameKey(now, binding)) {
      note = null;
      return draw();
    }
    if (current(shortcut).some((key, i) => i !== slot && sameKey(key, binding)))
      return say(shortcut.id, `${text} is already one of its keys.`);
    // The shortcut that has it: the same key, or the one the press would run (? on any key).
    const ran = matchShortcut(table(), press, { places: currentPlaces() });
    const other = findConflict(table(), binding, shortcut.id) ?? (ran && ran.id !== shortcut.id ? ran : undefined);
    if (other?.fixed) return say(shortcut.id, `${text} is “${nameOf(other)}”, which can't be changed.`);
    if (other) {
      return ask(shortcut.id, `${text} is “${nameOf(other)}”. Use it here instead?`, {
        yes: "Use it here",
        no: "Keep it there",
        changes: () => {
          // What it loses: the same key, and whatever key the press ran there.
          const held = { ctrl: press.ctrlKey || press.metaKey, shift: press.shiftKey };
          const theirs = current(other).filter(
            (key) => !sameKey(key, binding) && !(onKey(key, press, currentPlaces()) && sameModifiers(key, held)),
          );
          return [
            [other, theirs],
            [shortcut, withKey(shortcut, slot, binding)],
          ];
        },
      });
    }
    note = null;
    return save([[shortcut, withKey(shortcut, slot, binding)]]);
  }

  // ↺: a shortcut's usual keys back, taken back (once asked) from the
  // shortcuts that have them now.
  /** @param {KeyedShortcut} shortcut */
  function putBack(shortcut) {
    const keys = usual(shortcut);
    // The layout's places as they'll be with those keys back.
    const after = table().map((each) => (each.id === shortcut.id ? { ...each, bindings: keys } : each));
    const places = placesFor(after, currentLayout());
    const isUsual = (key) => keys.some((each) => sameKeyHere(each, key, currentLayout(), places));
    const others = table().filter((other) => other.id !== shortcut.id && current(other).some(isUsual));
    if (!others.length) {
      note = null;
      return save([[shortcut, keys]]);
    }
    const whose = others.map((other) => {
      const theirs = current(other).filter(isUsual).map(bindingText).join(" and ");
      return `${theirs} is “${nameOf(other)}” now.`;
    });
    return ask(shortcut.id, `${whose.join(" ")} Take it back?`, {
      yes: "Take it back",
      no: "Leave it there",
      changes: () => [
        ...others.map(
          (other) => /** @type {[KeyedShortcut, Binding[]]} */ ([other, current(other).filter((key) => !isUsual(key))]),
        ),
        [shortcut, keys],
      ],
    });
  }

  // While a key button waits, the next press is for it, not for the
  // dialog (Esc would close it) or the button (Space would click it).
  root.addEventListener(
    "keydown",
    (event) => {
      // Still held: from the press that started the waiting (Enter on the
      // button), or the one just recorded (it would click what has the
      // focus now, such as "Use it here").
      if (event.repeat && (recording ? event.key !== "Tab" : event.code === swallowUp)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      // Pressed anew: its release never came here, so it isn't waited for.
      if (event.code === swallowUp) swallowUp = "";
      if (!recording || MODIFIERS.has(event.key)) return;
      const { id, slot } = recording;
      if (event.key === "Tab") return stopRecording(); // and Tab moves on
      event.preventDefault();
      event.stopPropagation();
      swallowUp = event.code;
      const shortcut = byId(id);
      if (!shortcut || (event.key === "Escape" && !event.ctrlKey && !event.metaKey && !event.shiftKey))
        return stopRecording();
      if (event.altKey || event.getModifierState("AltGraph"))
        return say(id, "Alt is the system's: try the key without it, or with Ctrl or Shift.");
      recording = null;
      guarded(() => choose(shortcut, slot, event))();
    },
    { capture: true },
  );
  root.addEventListener(
    "keyup",
    (event) => {
      if (event.code !== swallowUp) return;
      swallowUp = "";
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true },
  );

  function stopRecording() {
    if (!recording) return;
    recording = null;
    draw();
  }

  /** @param {KeyedShortcut} shortcut @param {number} slot */
  function startRecording(shortcut, slot) {
    recording = { id: shortcut.id, slot };
    note = null;
    draw();
  }

  /** One key's place: its button, and ✕ to take it away. @param {KeyedShortcut} shortcut @param {number} slot */
  function keySlot(shortcut, slot) {
    const keys = current(shortcut);
    const binding = keys[slot];
    const waiting = recording?.id === shortcut.id && recording.slot === slot;
    const missing = Boolean(binding) && missingHere(binding); // a usual key this layout doesn't have
    const label = waiting
      ? "Press a key…"
      : missing
        ? "Not here"
        : binding
          ? bindingText(binding)
          : slot === 0
            ? "No key"
            : "+";
    const button = element("button", { type: "button", className: "shortcut-key" }, label);
    const place = element("span", { className: "shortcut-slot" }, button);
    button.dataset.id = shortcut.id;
    button.dataset.slot = String(slot);
    if (missing) button.title = "Not on this keyboard: click to choose a key";
    button.classList.toggle("waiting", waiting);
    button.classList.toggle("empty", !binding || missing);
    button.classList.toggle("missing", missing); // shown even where an empty "+" is quiet
    button.setAttribute("aria-pressed", String(waiting));
    button.ariaLabel = waiting
      ? `${nameOf(shortcut)}: press the new key`
      : binding
        ? `${nameOf(shortcut)}: ${label}, click to change`
        : `${nameOf(shortcut)}: add a key`;
    button.addEventListener("click", () => (waiting ? stopRecording() : startRecording(shortcut, slot)));
    // Clicking elsewhere stops waiting. Only this button is redrawn: a
    // whole redraw would swallow the click on another one.
    button.addEventListener("blur", () => {
      if (drawing || recording?.id !== shortcut.id || recording.slot !== slot) return;
      recording = null;
      place.replaceWith(keySlot(shortcut, slot));
    });
    if (!binding || waiting) return place;
    const remove = element(
      "button",
      { type: "button", className: "shortcut-key-remove", ariaLabel: `Remove ${label}` },
      "✕",
    );
    remove.title = `Remove ${label}`;
    remove.addEventListener(
      "click",
      guarded(() => {
        note = null;
        const rest = keys.filter((_, i) => i !== slot);
        return save([[shortcut, rest]]);
      }),
    );
    place.append(remove);
    return place;
  }

  /** @param {KeyedShortcut} shortcut */
  function row(shortcut) {
    const keys = current(shortcut);
    const isChanged = !shortcut.fixed && changed(shortcut);
    const cells = element("span", { className: "shortcut-keys" });
    if (shortcut.fixed) {
      const fixed = element("span", { className: "shortcut-fixed" });
      fixed.append(...keys.map((binding) => element("kbd", {}, bindingText(binding))));
      fixed.append(element("span", { className: "shortcut-standard", title: "The same in every app" }, "standard"));
      cells.append(fixed);
    } else {
      const slots = Math.min(MAX_KEYS, keys.length + 1);
      for (let slot = 0; slot < Math.max(1, slots); slot++) cells.append(keySlot(shortcut, slot));
    }
    const reset = element(
      "button",
      { type: "button", className: "small shortcut-reset", title: "Back to its usual keys" },
      "↺",
    );
    reset.ariaLabel = `${nameOf(shortcut)}: back to its usual keys`;
    reset.hidden = !isChanged;
    reset.addEventListener(
      "click",
      guarded(() => putBack(shortcut)),
    );
    const item = element(
      "li",
      { className: "shortcut-edit-row" },
      element("span", { className: "shortcut-name" }, nameOf(shortcut)),
      cells,
      reset,
    );
    item.dataset.id = shortcut.id;
    item.classList.toggle("changed", isChanged);
    if (note?.id === shortcut.id) item.append(noteOf(shortcut));
    return item;
  }

  // A row's message, or its question (ask).
  /** @param {KeyedShortcut} shortcut */
  function noteOf(shortcut) {
    const text = element("p", { className: "shortcut-note", role: "status" }, note.text);
    const question = note.ask;
    if (!question) return text;
    const yes = element("button", { type: "button", className: "small primary" }, question.yes);
    const no = element("button", { type: "button", className: "small" }, question.no);
    // Named like the key buttons, so draw() gives them their focus back.
    [yes, no].forEach((button, i) => {
      button.dataset.id = shortcut.id;
      button.dataset.slot = i ? "no" : "yes";
    });
    yes.addEventListener(
      "click",
      guarded(() => {
        note = null;
        return save(question.changes());
      }),
    );
    no.addEventListener("click", () => {
      note = null;
      draw();
    });
    text.append(" ", yes, " ", no);
    // Once: a later redraw (typing in the search) leaves the focus where it is.
    if (justAsked) queueMicrotask(() => yes.focus());
    justAsked = false;
    return text;
  }

  /** @param {KeyedShortcut} shortcut */
  /** @param {KeyedShortcut} shortcut @param {string} query Lower case. */
  const matches = (shortcut, query) =>
    nameOf(shortcut).toLowerCase().includes(query) ||
    current(shortcut).some((binding) => bindingText(binding).toLowerCase().includes(query));
  /** @param {string} text */
  function find(text) {
    const query = text.trim().toLowerCase();
    shown = query
      ? new Set(
          table()
            .filter((shortcut) => matches(shortcut, query))
            .map((shortcut) => shortcut.id),
        )
      : null;
    draw();
  }

  /* ---------- The bar: search, and Reset to default ---------- */

  const search = element("input", {
    type: "search",
    className: "shortcut-search-input",
    placeholder: "Find a shortcut or key",
    ariaLabel: "Find a shortcut or key",
    spellcheck: false,
  });
  const searchBox = element("label", { className: "shortcut-search" }, search);
  searchBox.insertAdjacentHTML("afterbegin", `<svg class="icon" aria-hidden="true"><use href="#i-search" /></svg>`);
  search.addEventListener("input", () => {
    find(search.value);
  });
  // Esc empties a search first; an empty one lets Esc close the dialog.
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !search.value) return;
    event.preventDefault();
    event.stopPropagation();
    search.value = "";
    find("");
  });

  const count = element("span", { className: "shortcut-count" });
  const resetAll = element("button", { type: "button", className: "small shortcut-reset-all" }, "Reset to default");
  resetAll.title = "Put every shortcut back to its usual keys (asks first)";
  resetAll.addEventListener("click", () => {
    confirming = true;
    draw();
    cancel.focus();
  });
  const question = element("span", { className: "shortcut-confirm-text" });
  const confirm = element("button", { type: "button", className: "small primary" }, "Reset all");
  const cancel = element("button", { type: "button", className: "small" }, "Cancel");
  const asking = element("span", { className: "shortcut-confirm", role: "alertdialog" }, question, confirm, cancel);
  asking.ariaLabel = "Reset every shortcut";
  const stopAsking = () => {
    confirming = false;
    draw();
    resetAll.focus();
  };
  confirm.addEventListener(
    "click",
    guarded(async () => {
      confirming = false;
      note = null;
      await actions.reset();
      draw();
      search.focus();
    }),
  );
  cancel.addEventListener("click", stopAsking);
  // Esc answers no, without closing the dialog.
  asking.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    stopAsking();
  });
  const bar = element(
    "div",
    { className: "shortcut-bar" },
    searchBox,
    element("span", { className: "shortcut-bar-end" }, count, resetAll, asking),
  );
  root.append(bar, list);

  // The bar as things are: how many are changed, and whether it's asking.
  /** @param {number} changedCount */
  function drawBar(changedCount) {
    if (!changedCount) confirming = false; // nothing left to reset (another window did it)
    count.textContent = changedCount ? `${changedCount} changed` : "";
    resetAll.disabled = !changedCount;
    resetAll.hidden = confirming;
    count.hidden = confirming;
    searchBox.hidden = confirming; // the question has the whole bar
    asking.hidden = !confirming;
    question.textContent = `Put ${changedCount === 1 ? "the changed shortcut" : `the ${changedCount} changed shortcuts`} back to ${changedCount === 1 ? "its" : "their"} usual keys?`;
  }

  function draw() {
    // Where the focus was, to give it back to the same button once redrawn.
    const focused = /** @type {HTMLElement | null} */ (
      list.contains(document.activeElement) ? document.activeElement : null
    );
    const again = focused?.dataset.id ? `[data-id="${focused.dataset.id}"][data-slot="${focused.dataset.slot}"]` : "";
    drawing = true;
    const shortcuts = table();
    drawBar(shortcuts.filter((shortcut) => !shortcut.fixed && changed(shortcut)).length);
    /** @type {Map<string, { list: HTMLElement, heading: HTMLElement, changed: number }>} */
    const groups = new Map();
    list.replaceChildren();
    for (const shortcut of shortcuts) {
      if (shown && !shown.has(shortcut.id)) continue;
      if (!groups.has(shortcut.group)) {
        const rows = element("ul", { className: "shortcut-edit-list" });
        const heading = element("h3", {}, shortcut.group);
        groups.set(shortcut.group, { list: rows, changed: 0, heading });
        list.append(element("section", { className: "shortcut-edit-group" }, heading, rows));
      }
      const group = groups.get(shortcut.group);
      group.list.append(row(shortcut));
      if (!shortcut.fixed && changed(shortcut)) group.changed++;
    }
    for (const group of groups.values())
      if (group.changed)
        group.heading.append(element("span", { className: "shortcut-group-changed" }, ` · ${group.changed} changed`));
    if (!groups.size)
      list.append(element("p", { className: "shortcut-none" }, `No shortcut matches “${search.value.trim()}”.`));
    const target = recording
      ? list.querySelector(`[data-id="${recording.id}"][data-slot="${recording.slot}"]`)
      : again
        ? list.querySelector(again)
        : null;
    /** @type {HTMLElement | null} */ (target)?.focus();
    drawing = false;
  }

  onKeysChange(draw);
  return {
    element: root,
    ownsReset: true, // "Reset to default" in the bar, which asks first
    /** @param {Record<string, any>} values */
    update(values) {
      custom = values[field.key] ?? {};
      draw();
    },
  };
}
