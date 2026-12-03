import { describe, expect, it } from "vitest";
import { GameState, emptyState } from "../../src/systems/state";
import { apply, check } from "../../src/systems/conditions";
import { DialogueRunner, validateScript } from "../../src/systems/dialogue";
import { MelodyLesson, NoteBuffer, type Note } from "../../src/systems/melody";
import { currentQuest, questStatus } from "../../src/systems/quests";
import { SaveSystem, SAVE_KEY, defaultSettings, type KeyValueStore } from "../../src/systems/save";
import { DEFAULT_BINDINGS, rebind } from "../../src/core/input";
import { DIALOGUES } from "../../src/data/dialogues";
import { QUESTS } from "../../src/data/quests";
import { ITEMS } from "../../src/data/items";
import { MELODIES } from "../../src/data/melodies";

function memStore(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

describe("GameState", () => {
  it("tracks flags, items and melodies and emits events", () => {
    const s = new GameState();
    const seen: string[] = [];
    s.events.on("itemAdded", (e) => seen.push("item:" + e.id));
    s.events.on("flag", (e) => seen.push("flag:" + e.flag));
    s.set("a");
    s.set("a"); // no duplicate event
    expect(s.addItem("x")).toBe(true);
    expect(s.addItem("x")).toBe(false);
    s.learn("m");
    expect(seen).toEqual(["flag:a", "item:x"]);
    expect(s.has("a") && s.hasItem("x") && s.knows("m")).toBe(true);
    const round = new GameState(s.toJSON());
    expect(round.toJSON()).toEqual(s.toJSON());
  });
});

describe("conditions & effects", () => {
  it("evaluates compound conditions", () => {
    const s = new GameState();
    s.set("f");
    s.addItem("i");
    expect(check({ flag: "f", item: "i" }, s)).toBe(true);
    expect(check({ flag: ["f", "g"] }, s)).toBe(false);
    expect(check({ notFlag: "f" }, s)).toBe(false);
    expect(check({ any: [{ flag: "nope" }, { item: "i" }] }, s)).toBe(true);
    expect(check({ melody: "m" }, s)).toBe(false);
  });
  it("applies effects and calls hooks", () => {
    const s = new GameState();
    const events: string[] = [];
    apply([{ give: "a" }, { setFlag: "b" }, { teach: "c" }, { event: "boom" }, { take: "a" }], s, (e) => events.push(e));
    expect(s.hasItem("a")).toBe(false);
    expect(s.has("b") && s.knows("c")).toBe(true);
    expect(events).toEqual(["boom"]);
  });
});

describe("dialogue", () => {
  it("all scripts reference existing nodes, items and melodies", () => {
    for (const script of Object.values(DIALOGUES)) {
      expect(validateScript(script), script.id).toEqual([]);
      for (const node of Object.values(script.nodes)) {
        for (const e of [...(node.effects ?? []), ...(node.choices ?? []).flatMap((c) => c.effects ?? [])]) {
          if (e.give) expect(ITEMS[e.give], e.give).toBeDefined();
          if (e.teach) expect(MELODIES[e.teach], e.teach).toBeDefined();
        }
      }
    }
  });

  it("runs Abuela's intro, applies effects, and changes entry afterwards", () => {
    const s = new GameState();
    let r = new DialogueRunner(DIALOGUES.abuela, s);
    let v = r.view();
    let guard = 0;
    while (v.kind === "line" && guard++ < 50) v = r.advance();
    expect(v.kind).toBe("choices");
    expect(s.has("talked_abuela")).toBe(true);
    v = r.choose(1);
    while (v.kind === "line") v = r.advance();
    expect(r.done).toBe(true);
    r = new DialogueRunner(DIALOGUES.abuela, s);
    const first = r.view();
    expect(first.kind === "line" && first.line.text).toContain("guitarrita");
  });

  it("a zero-line node fires its hook immediately", () => {
    const s = new GameState();
    s.set("talked_abuela");
    s.addItem("guitarrita");
    s.addItem("memory_portrait");
    s.learn("music_box_phrase");
    const hooks: string[] = [];
    const r = new DialogueRunner(DIALOGUES.home_door, s, (e) => hooks.push(e));
    expect(hooks).toEqual(["door:street"]);
    expect(r.done).toBe(true);
  });
});

describe("melody", () => {
  it("recognises a melody at the end of the buffer", () => {
    const b = new NoteBuffer();
    const notes: Note[] = [2, 1, 3, 4, 5, 4];
    notes.forEach((n, i) => b.push(n, i * 0.5));
    expect(b.endsWith(MELODIES.calling_tune.notes)).toBe(true);
    expect(b.endsWith(MELODIES.welcome_chime.notes)).toBe(false);
  });
  it("forgets a phrase after a long pause", () => {
    const b = new NoteBuffer(16, 3);
    b.push(1, 0);
    b.push(3, 0.5);
    b.push(4, 10);
    expect(b.recent).toEqual([4]);
    expect(b.progress([4, 5, 4])).toBe(1);
  });
  it("lesson: demo, mistake + retry, then success", () => {
    const demo: number[] = [];
    const phases: string[] = [];
    const l = new MelodyLesson(MELODIES.calling_tune, { onDemoNote: (n) => demo.push(n), onPhase: (p) => phases.push(p) }, 0.5, 0.5);
    for (let i = 0; i < 100 && l.phase === "demo"; i++) l.update(0.1);
    expect(demo).toEqual([1, 3, 4, 5, 4]);
    expect(l.phase).toBe("listen");
    expect(l.input(1)).toBe(true);
    expect(l.input(5)).toBe(false);
    expect(l.phase).toBe("retry");
    for (let i = 0; i < 200 && l.phase !== "listen"; i++) l.update(0.1);
    for (const n of MELODIES.calling_tune.notes) l.input(n);
    expect(l.phase).toBe("success");
    expect(phases).toContain("retry");
  });
});

describe("quests", () => {
  it("advance through the whole chapter in order", () => {
    const s = new GameState();
    expect(currentQuest(QUESTS, s)?.current?.id).toBe("talk_abuela");
    s.set("talked_abuela");
    s.addItem("guitarrita");
    s.addItem("memory_portrait");
    s.learn("music_box_phrase");
    expect(currentQuest(QUESTS, s)?.current?.id).toBe("street");
    s.set("left_home");
    expect(currentQuest(QUESTS, s)?.quest.id).toBe("calling_tune");
    for (const f of ["met_teo", "paloma_serenaded", "arch_dressed", "arch_awake", "arrived_afterlife"]) s.set(f);
    s.learn("calling_tune");
    expect(currentQuest(QUESTS, s)?.quest.id).toBe("petal_landing");
    for (const f of ["met_ofelio", "met_marisol", "marisol_restored", "gate_open", "chapter1_complete"]) s.set(f);
    s.addItem("song_lost_verse");
    expect(questStatus(QUESTS[2], s).complete).toBe(true);
    // Part Two picks up straight away: the gondola into the City
    expect(currentQuest(QUESTS, s)?.quest.id).toBe("city_arrival");
  });
});

describe("save system", () => {
  it("round-trips state and keeps a backup", () => {
    const store = memStore();
    const saves = new SaveSystem(store);
    const s = new GameState();
    s.addItem("guitarrita");
    saves.save(s.toJSON());
    s.set("left_home");
    saves.save(s.toJSON());
    expect(saves.load()?.state.flags).toEqual(["left_home"]);
    expect(store.map.has(SAVE_KEY + ".bak")).toBe(true);
  });
  it("falls back to the backup when the main save is corrupt", () => {
    const store = memStore();
    const saves = new SaveSystem(store);
    saves.save({ ...emptyState(), flags: ["one"] });
    saves.save({ ...emptyState(), flags: ["two"] });
    store.setItem(SAVE_KEY, "{not json");
    expect(saves.load()?.state.flags).toEqual(["one"]);
  });
  it("rejects malformed data and migrates version-0 saves", () => {
    const store = memStore();
    const saves = new SaveSystem(store);
    store.setItem(SAVE_KEY, JSON.stringify({ version: 1, state: { flags: "nope" } }));
    expect(saves.load()).toBeNull();
    store.setItem(SAVE_KEY, JSON.stringify({ ...emptyState(), flags: ["old"] }));
    expect(saves.load()?.state.flags).toEqual(["old"]);
  });
  it("settings: defaults, persistence and sanitising", () => {
    const store = memStore();
    const saves = new SaveSystem(store);
    expect(saves.loadSettings()).toEqual(defaultSettings());
    const s = defaultSettings();
    s.musicVolume = 0.2;
    s.bindings = rebind(s.bindings, "jump", 0, "KeyX");
    saves.saveSettings(s);
    const loaded = saves.loadSettings();
    expect(loaded.musicVolume).toBe(0.2);
    expect(loaded.bindings.jump[0]).toBe("KeyX");
    store.setItem("sbmb.settings", JSON.stringify({ quality: "ultra", sfxVolume: "loud" }));
    expect(saves.loadSettings().quality).toBe("high");
  });
});

describe("input rebinding", () => {
  it("moves a key away from its old action", () => {
    const b = rebind(DEFAULT_BINDINGS, "jump", 0, "KeyE");
    expect(b.jump[0]).toBe("KeyE");
    expect(b.interact).not.toContain("KeyE");
    expect(DEFAULT_BINDINGS.interact).toContain("KeyE"); // original untouched
  });
});
