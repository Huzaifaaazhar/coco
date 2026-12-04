import { describe, expect, it } from "vitest";
import { GameState } from "../../src/systems/state";
import { check } from "../../src/systems/conditions";
import { DialogueRunner, validateScript } from "../../src/systems/dialogue";
import { questStatus } from "../../src/systems/quests";
import {
  CHECKPOINT_KEY,
  CORRUPT_KEY,
  SAVE_KEY,
  SETTINGS_KEY,
  SaveSystem,
  migrate,
  validateState,
  type KeyValueStore,
} from "../../src/systems/save";
import { ENDINGS, ENDING_ORDER, PROFILE_KEY, epilogue, loadProfile, memoryTally, recordEnding, resolveEnding } from "../../src/systems/endings";
import { STORIES } from "../../src/data/stories";
import { DIALOGUES } from "../../src/data/dialogues";
import { QUESTS } from "../../src/data/quests";
import { LINKS, PLACES } from "../../src/data/world";
import { QUIET, towerSteps } from "../../src/scenes/quiet";

function memStore(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

/** Read a script through, picking choices whose text contains the given words (else the first choice). */
function run(id: string, s: GameState, picks: string[] = []): string[] {
  const events: string[] = [];
  const r = new DialogueRunner(DIALOGUES[id], s, (e) => events.push(e));
  let v = r.view();
  let guard = 0;
  while (v.kind !== "end" && guard++ < 100) {
    if (v.kind === "choices") {
      const want = picks.shift();
      const i = want ? v.choices.findIndex((c) => c.text.includes(want)) : 0;
      expect(i, `${id}: no choice "${want}" in ${v.choices.map((c) => c.text).join(" | ")}`).toBeGreaterThanOrEqual(0);
      v = r.choose(i);
    } else v = r.advance();
  }
  expect(v.kind, id).toBe("end");
  return events;
}

/** A state at the start of Part Three: everything the Archive requires. */
function partThree(): GameState {
  const s = new GameState();
  for (const f of ["chapter1_complete", "part2_complete", "visited_quiet", "seven_strings"]) s.set(f);
  s.learn("music_box_phrase");
  s.learn("var_garden");
  s.learn("celestina_motif");
  return s;
}

/** Wake the three quiet things, as the scene's music targets would. */
function wakeQuarter(s: GameState): void {
  for (const [flag, script] of [
    ["quiet_window", "mem_window"],
    ["quiet_cradle", "mem_cradle"],
    ["quiet_clock", "mem_clock"],
  ] as const) {
    s.set(flag);
    run(script, s);
  }
}

describe("Part Three dialogue", () => {
  it("every Quiet Quarter and dawn script resolves its nodes", () => {
    for (const id of ["celestina_gate", "final_choice", "amalia", "severo_quiet", "teo_dawn", "abuela_dawn", "quiet_window", "quiet_cradle", "quiet_clock"]) {
      expect(DIALOGUES[id], id).toBeDefined();
      expect(validateScript(DIALOGUES[id]), id).toEqual([]);
    }
  });

  it("the wake flags the scene sets are the ones the dialogue waits for", () => {
    const s = partThree();
    run("celestina_gate", s);
    run("amalia", s);
    wakeQuarter(s);
    expect(s.hasItem("memory_lullaby")).toBe(true);
    expect(s.knows("amalia_nana")).toBe(true);
  });

  it("the main path alone leaves Amalia at home: making peace takes an optional act", () => {
    const s = partThree();
    run("celestina_gate", s);
    run("amalia", s, ["Nobody sent me"]);
    wakeQuarter(s);
    s.set("amalia_woven"); // the sewing-table arrangement
    run("amalia", s, ["You were twenty", "Will you come up"]);
    expect(s.trust("amalia")).toBe(2);
    expect(s.has("amalia_talked")).toBe(true);
    expect(s.has("amalia_walks")).toBe(false);
    // Celestina offers to finish the song without her
    const ev = run("celestina_gate", s, ["Teach me"]);
    expect(ev).toContain("quiet:duet");
  });

  it("playing her lullaby back to her is enough to bring her up the hill", () => {
    const s = partThree();
    run("celestina_gate", s);
    run("amalia", s, ["Nobody sent me"]);
    wakeQuarter(s);
    s.set("amalia_woven");
    run("amalia", s, ["Your lullaby", "Will you come up"]);
    expect(s.has("amalia_walks")).toBe(false);
    // the nana music target
    s.set("nana_played");
    s.changeTrust("amalia", 1, "test");
    const ev = run("amalia", s);
    expect(s.has("amalia_walks")).toBe(true);
    expect(ev).toContain("amalia:walk");
    s.set("amalia_at_gate");
    run("celestina_gate", s, ["Play it"]);
    expect(s.has("reconciled")).toBe(true);
  });

  it("the letter from the Archive roof opens her heart on the first visit", () => {
    const s = partThree();
    s.addItem("memory_skylight_letter");
    run("amalia", s, ["letter"]);
    expect(s.has("amalia_letter")).toBe(true);
    expect(s.trust("amalia")).toBe(2);
  });

  const choiceFor: Record<string, [boolean, string]> = {
    whole: [true, "Take it home"],
    street: [true, "Give it to everyone"],
    keep: [true, "Keep it here"],
    take: [false, "Take the page"],
    leave: [false, "Leave it with her"],
  };

  for (const id of ENDING_ORDER) {
    it(`the final choice can lead to "${ENDINGS[id].title}"`, () => {
      const [together, pick] = choiceFor[id];
      const s = partThree();
      for (const f of ["met_celestina", "met_amalia", "amalia_woven", "amalia_talked", "duet_done"]) s.set(f);
      if (together) s.set("reconciled");
      const ev = run("final_choice", s, [pick]);
      expect(resolveEnding(s)).toBe(id);
      expect(s.has("final_choice_made")).toBe(true);
      expect(ev).toContain("quiet:farewell");
      // the right dawn quest takes over
      const dawn = QUESTS.find((q) => q.id === (id === "street" ? "dawn_street" : "dawn_home"))!;
      expect(check(dawn.start, s), id).toBe(true);
      const other = QUESTS.find((q) => q.id === (id === "street" ? "dawn_home" : "dawn_street"))!;
      expect(check(other.start, s), id).toBe(false);
    });
  }

  it("the separated endings can't be reached while mother and daughter are reconciled, and vice versa", () => {
    const s = partThree();
    for (const f of ["met_celestina", "met_amalia", "amalia_woven", "amalia_talked", "duet_done"]) s.set(f);
    const r = new DialogueRunner(DIALOGUES.final_choice, s, () => {});
    let v = r.view();
    while (v.kind === "line") v = r.advance();
    expect(v.kind).toBe("choices");
    const texts = v.kind === "choices" ? v.choices.map((c) => c.text).join(" ") : "";
    expect(texts).not.toContain("Give it to everyone");
    expect(texts).toContain("Take the page");
  });

  it("the dawn scripts gather the street and wake Abuela", () => {
    const s = partThree();
    s.set("final_choice_made");
    s.set("choice_street");
    expect(run("teo_dawn", s)).toContain("street:gather");
    expect(s.has("teo_gathered")).toBe(true);
    const h = partThree();
    h.set("final_choice_made");
    h.set("choice_home");
    run("abuela_dawn", h);
    expect(h.has("abuela_dawn_talked")).toBe(true);
  });
});

describe("endings", () => {
  it("are five, each with its own words and colour", () => {
    expect(ENDING_ORDER.length).toBe(5);
    expect(new Set(ENDING_ORDER.map((e) => ENDINGS[e].colour)).size).toBe(5);
    for (const id of ENDING_ORDER) {
      const e = ENDINGS[id];
      expect(e.beats.length, id).toBeGreaterThanOrEqual(3);
      expect(e.closing && e.hint && e.tagline, id).toBeTruthy();
    }
    expect(new Set(ENDING_ORDER.map((e) => ENDINGS[e].closing)).size).toBe(5);
  });

  it("resolve from the choice flags, and not before", () => {
    const s = new GameState();
    expect(resolveEnding(s)).toBeNull();
    s.set("choice_leave");
    expect(resolveEnding(s)).toBe("leave");
  });

  it("have an epilogue shaped by what the player did", () => {
    const a = new GameState();
    a.set("reconciled");
    a.set("chela_returned");
    a.set("letters_delivered");
    const b = new GameState();
    b.set("ruperto_secret");
    const ea = Object.fromEntries(epilogue(a));
    const eb = Object.fromEntries(epilogue(b));
    expect(ea["Celestina & Amalia"]).not.toEqual(eb["Celestina & Amalia"]);
    expect(ea["Chela & Ruperto"]).toContain("by Chela");
    expect(eb["Chela & Ruperto"]).toContain("secret");
    expect(ea["Pita"]).toContain("arrived");
    expect(eb["Pita"]).toContain("still waiting");
    expect(memoryTally(a).total).toBeGreaterThan(5);
  });

  it("are remembered across new games in a profile that tolerates bad data", () => {
    const store = memStore();
    expect(recordEnding(store, "keep")).toBe(true);
    expect(recordEnding(store, "keep")).toBe(false);
    expect(recordEnding(store, "whole")).toBe(true);
    expect(loadProfile(store)).toEqual({ endings: ["keep", "whole"], completions: 3, seenOpening: false });
    // a new game clears saves but never the profile
    new SaveSystem(store).clear();
    expect(loadProfile(store).endings.length).toBe(2);
    store.setItem(PROFILE_KEY, '{"endings":["whole","nope",3,"whole"],"completions":-4}');
    expect(loadProfile(store)).toEqual({ endings: ["whole"], completions: 0, seenOpening: false });
    store.setItem(PROFILE_KEY, "{{{");
    expect(loadProfile(store).endings).toEqual([]);
  });
});

describe("save data v3", () => {
  const good = () => {
    const s = new GameState();
    s.set("visited_quiet");
    s.addItem("guitarrita");
    return { ...s.toJSON(), scene: "quiet", spawn: "gate" };
  };

  it("recovers from a corrupt main save via the backup, and keeps the bad copy aside", () => {
    const store = memStore();
    const saves = new SaveSystem(store);
    saves.save(good());
    saves.save({ ...good(), flags: ["visited_quiet", "second"] });
    store.setItem(SAVE_KEY, '{"version":3,"state":{"flags":');
    const f = saves.load();
    expect(saves.lastLoad).toBe("recovered");
    expect(f?.state.flags).toEqual(["visited_quiet"]);
    expect(store.getItem(CORRUPT_KEY)).toContain('"flags":');
  });

  it("discards unreadable data without crashing, and reports it", () => {
    const store = memStore();
    store.setItem(SAVE_KEY, "not json at all");
    const saves = new SaveSystem(store);
    expect(saves.hasSave()).toBe(false);
    expect(saves.load()).toBeNull();
    expect(saves.lastLoad).toBe("discarded");
    expect(new SaveSystem(memStore()).load()).toBeNull();
  });

  it("survives a storage that throws on every call", () => {
    const angry: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    const saves = new SaveSystem(angry);
    expect(() => saves.save(good())).not.toThrow();
    expect(saves.load()).toBeNull();
    expect(saves.loadSettings().masterVolume).toBeGreaterThan(0);
    expect(() => saves.clear()).not.toThrow();
    expect(() => loadProfile(angry)).not.toThrow();
  });

  it("sanitises ids, positions and trust from tampered saves", () => {
    const s = validateState({
      ...good(),
      flags: ["ok_flag", "<script>", "ok_flag", "Bad Flag"],
      position: [1e9, 0, 0],
      spawn: "../../etc",
      trust: { amalia: 99, lucho: "x" },
      trustLog: [{ who: "amalia", delta: 50, why: "x".repeat(500) }, { who: 7 }],
    })!;
    expect(s.flags).toEqual(["ok_flag"]);
    expect(s.position).toBeNull();
    expect(s.spawn).toBe("start");
    expect(s.trust).toEqual({ amalia: 3 });
    expect(s.trustLog.length).toBe(1);
    expect(s.trustLog[0].delta).toBe(3);
    expect(s.trustLog[0].why.length).toBe(200);
    expect(validateState({ ...good(), scene: "../x" })).toBeNull();
  });

  it("upgrades Part One and Part Two saves", () => {
    for (const version of [1, 2]) {
      const f = migrate({ version, savedAt: "x", state: good() });
      expect(f?.version).toBe(3);
    }
    expect(migrate({ version: 99, state: good() })).toBeNull();
  });

  it("keeps a separate checkpoint before the final choice, cleared by a new game", () => {
    const store = memStore();
    const saves = new SaveSystem(store);
    expect(saves.loadCheckpoint()).toBeNull();
    saves.saveCheckpoint(good());
    expect(saves.loadCheckpoint()?.state.scene).toBe("quiet");
    store.setItem(CHECKPOINT_KEY, "garbage");
    expect(saves.loadCheckpoint()).toBeNull();
    saves.saveCheckpoint(good());
    saves.clear();
    expect(saves.loadCheckpoint()).toBeNull();
  });

  it("clamps out-of-range settings and keeps the new reading options", () => {
    const store = memStore();
    store.setItem(SETTINGS_KEY, JSON.stringify({ masterVolume: 7, textScale: 9, uiScale: -1, highContrast: true, readableFont: "yes", captions: true, quality: "ultra" }));
    const st = new SaveSystem(store).loadSettings();
    expect(st.masterVolume).toBe(1);
    expect(st.textScale).toBe(1.6);
    expect(st.uiScale).toBe(0.8);
    expect(st.highContrast).toBe(true);
    expect(st.readableFont).toBe(false);
    expect(st.captions).toBe(true);
    expect(st.quality).toBe("high");
    store.setItem(SETTINGS_KEY, "]]");
    expect(new SaveSystem(store).loadSettings().textScale).toBe(1);
  });
});

describe("Part Three world data", () => {
  it("the clock tower stair can be climbed one step at a time and reaches the roof", () => {
    const steps = towerSteps();
    let h = 0;
    for (const [x0, z0, x1, z1, top] of steps) {
      expect(top - h).toBeLessThanOrEqual(0.42);
      expect(x1 > x0 && z1 > z0).toBe(true);
      h = top;
    }
    expect(Math.abs(h - QUIET.tower.top)).toBeLessThan(0.01);
  });

  it("the Quiet Quarter is on the map and linked to the Archive", () => {
    expect(PLACES.quiet).toBeDefined();
    expect(LINKS.some(([a, b]) => (a === "archive" && b === "quiet") || (a === "quiet" && b === "archive"))).toBe(true);
  });

  it("the Quiet quest walks through its objectives in order", () => {
    const q = QUESTS.find((x) => x.id === "quiet")!;
    const s = partThree();
    expect(check(q.start, s)).toBe(true);
    let status = questStatus(q, s);
    expect(status.current?.id).toBe("celestina");
    s.set("met_celestina");
    status = questStatus(q, s);
    expect(status.current?.id).toBe("amalia");
    for (const f of ["met_amalia", "quiet_window", "quiet_cradle", "quiet_clock", "amalia_woven", "amalia_talked", "duet_done", "final_choice_made"]) s.set(f);
    status = questStatus(q, s);
    expect(status.current ?? null).toBeNull();
  });

  it("every character story has a start and refers to flags that exist in the game", () => {
    const allSrc = JSON.stringify(DIALOGUES) + JSON.stringify(QUESTS);
    for (const st of STORIES) {
      expect(st.beats.length, st.id).toBeGreaterThan(0);
      const flags = JSON.stringify([st.start, st.resolved, st.beats.map((b) => b.cond)]).match(/"(?:flag|notFlag)":"([a-z_0-9]+)"/g) ?? [];
      for (const f of flags) {
        const name = f.split(":")[1].replace(/"/g, "");
        expect(allSrc.includes(`"${name}"`), `${st.id}: ${name}`).toBe(true);
      }
    }
  });
});
