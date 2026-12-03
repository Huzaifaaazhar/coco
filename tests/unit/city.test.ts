import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GameState, emptyState } from "../../src/systems/state";
import { apply, check, type Condition, type Effect } from "../../src/systems/conditions";
import { DialogueRunner } from "../../src/systems/dialogue";
import { RhythmChallenge, chartFromBeats } from "../../src/systems/rhythm";
import { Arrangement, scramble } from "../../src/systems/arrangement";
import { currentQuest } from "../../src/systems/quests";
import { migrate, SAVE_VERSION } from "../../src/systems/save";
import { DIALOGUES } from "../../src/data/dialogues";
import { QUESTS } from "../../src/data/quests";
import { ITEMS, PEOPLE } from "../../src/data/items";
import { MELODIES } from "../../src/data/melodies";
import { ARRANGEMENTS, CHARTS } from "../../src/data/puzzles";
import { LINKS, PLACES, routeVia } from "../../src/data/world";
import { Input, PAD_MAP, DEFAULT_BINDINGS } from "../../src/core/input";

const SCENE_DIR = join(__dirname, "../../src/scenes");
const sceneSrc = readdirSync(SCENE_DIR)
  .filter((f) => f.endsWith(".ts"))
  .map((f) => readFileSync(join(SCENE_DIR, f), "utf8"))
  .join("\n");

/** Every hook key a scene registers ("name:verb": () => …). */
const SCENE_HOOKS = new Set([...sceneSrc.matchAll(/"([a-z_]+:[a-z_]+)": (\(\) =>|[a-zA-Z]+,)/g)].map((m) => m[1]));
const GAME_EVENTS = new Set(["hint:instrument", "hint:play_here", "teo:lesson"]);

function conditionsOf(c: Condition | undefined): Condition[] {
  if (!c) return [];
  return [c, ...(c.any ?? []).flatMap(conditionsOf)];
}
const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

describe("trust", () => {
  it("changes, clamps, logs reasons and gates conditions", () => {
    const s = new GameState();
    const seen: number[] = [];
    s.events.on("trust", (e) => seen.push(e.value));
    apply([{ trust: { who: "chela", delta: 2, why: "believed her" } }], s);
    apply([{ trust: { who: "chela", delta: 5, why: "too much" } }], s);
    expect(s.trust("chela")).toBe(3);
    expect(seen).toEqual([2, 3]);
    expect(s.trustLog.at(-1)).toMatchObject({ who: "chela", why: "too much" });
    expect(check({ trustAtLeast: { chela: 3 } }, s)).toBe(true);
    expect(check({ trustBelow: { chela: 3 } }, s)).toBe(false);
    expect(check({ trustBelow: { severo: 1 } }, s)).toBe(true); // unknown = neutral 0
    apply([{ trust: { who: "severo", delta: -9, why: "blamed" } }], s);
    expect(s.trust("severo")).toBe(-3);
    const round = new GameState(s.toJSON());
    expect(round.trust("chela")).toBe(3);
    expect(round.trustLog.length).toBe(s.trustLog.length);
  });
});

describe("save migration", () => {
  it("upgrades version-1 saves with neutral relationships", () => {
    const v1 = { version: 1, savedAt: "x", state: { ...emptyState(), flags: ["chapter1_complete"] } as Record<string, unknown> };
    delete v1.state.trust;
    delete v1.state.trustLog;
    const file = migrate(v1)!;
    expect(file.version).toBe(SAVE_VERSION);
    expect(file.state.trust).toEqual({});
    expect(file.state.flags).toEqual(["chapter1_complete"]);
  });
  it("sanitises tampered trust values", () => {
    const file = migrate({ version: 2, savedAt: "", state: { ...emptyState(), trust: { lucho: 99, bad: "x" }, trustLog: [{ who: "lucho", delta: 1, why: "ok" }, 7] } })!;
    expect(file.state.trust).toEqual({ lucho: 3 });
    expect(file.state.trustLog).toHaveLength(1);
  });
});

describe("rhythm challenge", () => {
  const chart = chartFromBeats(
    [
      [0, 1],
      [1, 3],
      [2, 5],
      [3, 3],
    ],
    120,
    2,
  );
  it("builds cue times from beats with a count-in", () => {
    expect(chart.map((c) => c.t)).toEqual([1, 1.5, 2, 2.5]);
  });
  it("judges perfect, good, wrong and missed notes", () => {
    const ch = new RhythmChallenge(chart);
    ch.update(1.0);
    expect(ch.input(1)?.judgement).toBe("perfect");
    ch.update(0.7); // 1.7: 0.2 past the second cue
    expect(ch.input(3)?.judgement).toBe("good");
    ch.update(0.3); // 2.0
    expect(ch.input(4)?.judgement).toBe("wrong");
    expect(ch.input(5)).toBeNull(); // nothing left in the window: noodling is free
    const missed = ch.update(1.0);
    expect(missed).toEqual([3]);
    ch.update(5);
    expect(ch.finished).toBe(true);
    const r = ch.result();
    expect(r).toMatchObject({ perfect: 1, hits: 2, misses: 2, total: 4, passed: false });
    expect(r.score).toBeCloseTo((1 + 0.85) / 4);
  });
  it("a slower tempo stretches the chart and a full run passes", () => {
    const ch = new RhythmChallenge(chart, 0.75);
    expect(ch.cues[0].t).toBeCloseTo(1 / 0.75);
    for (const c of ch.cues) {
      ch.update(c.t - ch.time);
      ch.input(c.note);
    }
    ch.update(10);
    expect(ch.result()).toMatchObject({ perfect: 4, passed: true });
  });
  it("the band's chart is playable with five strings", () => {
    for (const c of CHARTS.band.cues) expect(c.note).toBeLessThanOrEqual(5);
    expect(CHARTS.band.cues.length).toBeGreaterThan(15);
  });
});

describe("memory arrangement", () => {
  it("scramble never leaves a card in its own slot", () => {
    for (let n = 2; n <= 8; n++) {
      const s = scramble(n);
      expect([...s].sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
      s.forEach((v, i) => expect(v).not.toBe(i));
    }
  });
  const frags = ["a", "b", "c", "d"].map((id) => ({ id, title: id, text: id, clue: id, glyph: id }));
  it("check locks correct cards; locked cards never move", () => {
    const a = new Arrangement(frags, [0, 2, 1, 3]);
    expect(a.check()).toBe(2);
    expect(a.locked).toEqual([true, false, false, true]);
    expect(a.swap(0, 1)).toBe(false);
    expect(a.swap(1, 2)).toBe(true);
    expect(a.solved).toBe(true);
  });
  it("hints place one card at a time and always reach a solution", () => {
    const a = new Arrangement(frags);
    let guard = 0;
    while (!a.solved && guard++ < 10) a.hint();
    expect(a.solved).toBe(true);
    expect(a.hintsUsed).toBeLessThanOrEqual(frags.length);
  });
  it("loom data: bonus fragments splice in, clues are present", () => {
    for (const def of Object.values(ARRANGEMENTS)) {
      for (const f of def.fragments) expect(f.clue.length).toBeGreaterThan(5);
      if (def.bonus) expect(ITEMS[def.bonus.item]).toBeDefined();
      expect(SCENE_HOOKS.has(def.solvedEvent), def.solvedEvent).toBe(true);
    }
  });
});

describe("city map", () => {
  it("every link joins two known places, and every place is reachable", () => {
    for (const [a, b] of LINKS) expect(PLACES[a] && PLACES[b]).toBeTruthy();
    for (const id of Object.keys(PLACES)) if (id !== "home") expect(routeVia("home", id), id).not.toBeNull();
  });
  it("routes name the first exit to take", () => {
    expect(routeVia("market", "archive")).toBe("the stairway east-north (Puentes)");
    expect(routeVia("archive", "garden")).toBe("the great door (Puentes)");
    expect(routeVia("plaza", "plaza")).toBeNull();
  });
});

describe("quests: Part Two", () => {
  it("prefers the quest that belongs to the district you're in", () => {
    const s = new GameState();
    for (const f of ["chapter1_complete", "visited_market", "met_pita"]) s.set(f);
    expect(currentQuest(QUESTS, s, "market")?.quest.id).toBe("luthier");
    expect(currentQuest(QUESTS, s, "plaza")?.quest.id).toBe("band");
    expect(currentQuest(QUESTS, s, "garden")?.quest.id).toBe("garden");
  });
  it("the archive quest only finishes after the last door", () => {
    const s = new GameState();
    for (const f of ["chapter1_complete", "visited_market", "met_pita"]) s.set(f);
    const arc = QUESTS.find((q) => q.id === "archive")!;
    const step = () => arc.objectives.filter((o) => !o.optional).find((o) => !check(o.done, s))?.id;
    expect(step()).toBe("seals");
    for (const i of ["seal_market", "seal_plaza", "seal_garden"]) s.addItem(i);
    expect(step()).toBe("severo");
    s.set("archive_open");
    expect(step()).toBe("drawer");
    for (const f of ["severo_drawer", "lectern_1", "lectern_2", "lectern_3", "celestina_restored"]) s.set(f);
    expect(step()).toBe("door");
    s.set("part2_complete");
    expect(step()).toBeUndefined();
  });
  it("objective waypoints point at real places", () => {
    for (const q of QUESTS)
      for (const o of q.objectives) {
        if (o.where) expect(PLACES[o.where.scene], `${q.id}.${o.id}`).toBeDefined();
        for (const c of conditionsOf(o.done)) {
          for (const i of [...list(c.item), ...list(c.notItem)]) expect(ITEMS[i], i).toBeDefined();
          if (c.melody) expect(MELODIES[c.melody]).toBeDefined();
        }
      }
  });
});

describe("data integrity", () => {
  it("every effect, condition and event in dialogue refers to something real", () => {
    const errors: string[] = [];
    for (const script of Object.values(DIALOGUES)) {
      const conds: Condition[] = [];
      const effects: Effect[] = [];
      for (const e of script.entries) conds.push(...conditionsOf(e.cond));
      for (const n of Object.values(script.nodes)) {
        effects.push(...(n.effects ?? []));
        for (const c of n.choices ?? []) {
          conds.push(...conditionsOf(c.cond));
          effects.push(...(c.effects ?? []));
        }
      }
      for (const c of conds) {
        for (const i of [...list(c.item), ...list(c.notItem)]) if (!ITEMS[i]) errors.push(`${script.id}: item ${i}`);
        for (const m of [c.melody, c.notMelody]) if (m && !MELODIES[m]) errors.push(`${script.id}: melody ${m}`);
        for (const who of Object.keys({ ...c.trustAtLeast, ...c.trustBelow })) if (!PEOPLE[who]) errors.push(`${script.id}: trust ${who}`);
      }
      for (const e of effects) {
        for (const i of [e.give, e.take]) if (i && !ITEMS[i]) errors.push(`${script.id}: item ${i}`);
        if (e.teach && !MELODIES[e.teach]) errors.push(`${script.id}: teach ${e.teach}`);
        if (e.trust) {
          if (!PEOPLE[e.trust.who]) errors.push(`${script.id}: trust ${e.trust.who}`);
          if (!e.trust.why) errors.push(`${script.id}: trust change without a reason`);
        }
        if (e.event) {
          const [kind, ...rest] = e.event.split(":");
          if (kind === "lesson") {
            const [melody, , after] = rest;
            if (!MELODIES[melody]) errors.push(`${script.id}: lesson melody ${melody}`);
            if (!DIALOGUES[after]) errors.push(`${script.id}: lesson after ${after}`);
          } else if (kind === "rhythm") {
            if (!CHARTS[rest[0]]) errors.push(`${script.id}: chart ${rest[0]}`);
          } else if (kind === "arrange") {
            if (!ARRANGEMENTS[rest[0]]) errors.push(`${script.id}: arrangement ${rest[0]}`);
          } else if (kind !== "say" && !GAME_EVENTS.has(e.event) && !SCENE_HOOKS.has(e.event)) errors.push(`${script.id}: event ${e.event}`);
        }
      }
    }
    expect(errors).toEqual([]);
  });

  it("every script a scene asks for exists", () => {
    const ids = new Set([
      ...[...sceneSrc.matchAll(/talk\("([a-z_0-9]+)"/g)].map((m) => m[1]),
      ...[...sceneSrc.matchAll(/talkTo\(ctx, [^,]+, "([a-z_0-9]+)"/g)].map((m) => m[1]),
      ...["sun", "rosette", "moon", "star"].map((s) => `crate_${s}`),
      ...["lectern_1", "lectern_2", "lectern_3"],
    ]);
    const missing = [...ids].filter((id) => !DIALOGUES[id]);
    expect(missing).toEqual([]);
    for (const c of Object.values(CHARTS)) expect(DIALOGUES[c.after]).toBeDefined();
  });

  it("melodies use only the seven strings and never collide", () => {
    const seen = new Map<string, string>();
    for (const [id, m] of Object.entries(MELODIES)) {
      for (const n of m.notes) expect(n >= 1 && n <= 7, id).toBe(true);
      const key = m.notes.join("");
      expect(seen.get(key), `${id} duplicates ${seen.get(key)}`).toBeUndefined();
      seen.set(key, id);
    }
  });

  it("every Part Two script can be read through on its first choices without errors", () => {
    const s = new GameState();
    for (const f of ["chapter1_complete", "met_pita", "seven_strings"]) s.set(f);
    for (const id of ["pita", "lucho", "quica", "ruperto", "chela", "rosalba", "anselmo", "severo_door", "severo", "celestina_memory", "last_door_open"]) {
      const events: string[] = [];
      const r = new DialogueRunner(DIALOGUES[id], s, (e) => events.push(e));
      let v = r.view();
      let guard = 0;
      while (v.kind !== "end" && guard++ < 60) v = v.kind === "choices" ? r.choose(0) : r.advance();
      expect(v.kind, id).toBe("end");
    }
  });
});

describe("story consequences", () => {
  const run = (id: string, s: GameState, picks: number[] = []) => {
    const events: string[] = [];
    const r = new DialogueRunner(DIALOGUES[id], s, (e) => events.push(e));
    let v = r.view();
    let guard = 0;
    while (v.kind !== "end" && guard++ < 80) v = v.kind === "choices" ? r.choose(picks.shift() ?? 0) : r.advance();
    return events;
  };

  it("taking Quica's peg costs trust, and Lucho notices — but you can make it right", () => {
    const s = new GameState();
    s.set("met_lucho");
    run("quica", s, [1]); // sneak
    expect(s.hasItem("tuning_peg_quica")).toBe(true);
    expect(s.trust("quica")).toBe(-2);
    s.addItem("tuning_peg_crates");
    s.addItem("tuning_peg_roof");
    run("lucho", s, [1]); // lie about it
    expect(s.trust("lucho")).toBe(-1);
    expect(s.has("seven_strings")).toBe(true); // he keeps his word anyway
    run("quica", s, [0]); // apologise
    expect(s.has("quica_forgiven") && s.has("quica_told_skylight")).toBe(true);
    expect(s.trust("quica")).toBe(-1);
  });

  it("keeping Ruperto's secret hurts Chela; changing your mind later recovers it", () => {
    const s = new GameState();
    for (const f of ["met_ruperto", "band_played", "ruperto_lied", "seven_strings"]) s.set(f);
    run("chela", s, [0]);
    expect(s.trust("chela")).toBe(1);
    const ev = run("ruperto", s, [1]); // keep the secret
    expect(s.has("ruperto_secret")).toBe(true);
    expect(s.trust("chela")).toBe(0);
    expect(ev).toEqual(["lesson:var_trumpet:ruperto:ruperto:brass"]); // he teaches it himself
    const ev2 = run("ruperto", s, [1]); // "she deserves the credit"
    expect(s.has("chela_returned")).toBe(true);
    expect(s.has("ruperto_secret")).toBe(false);
    expect(s.trust("chela")).toBe(2);
    expect(ev2).toContain("chela:return");
  });

  it("the Archivist's farewell depends on how you treated him", () => {
    const warm = new GameState();
    warm.changeTrust("severo", 1, "test");
    run("last_door_open", warm);
    expect(warm.has("severo_joins")).toBe(true);
    const cool = new GameState();
    run("last_door_open", cool);
    expect(cool.has("severo_joins")).toBe(false);
  });

  it("weaving Rosalba's day restores her, and the veil adds trust", () => {
    const s = new GameState();
    s.set("met_rosalba");
    s.set("rosalba_woven");
    for (const i of ["offering_comb", "offering_ring", "offering_candle", "offering_shoes", "offering_veil"]) s.addItem(i);
    const ev = run("rosalba", s, [0]);
    expect(s.has("rosalba_restored")).toBe(true);
    expect(s.hasItem("offering_comb")).toBe(false);
    expect(s.hasItem("echo_rosalba") && s.hasItem("memory_wedding_song")).toBe(true);
    expect(s.trust("rosalba")).toBe(3);
    expect(ev).toContain("lesson:var_garden:rosalba:rosalba:musicbox");
  });
});

describe("gamepad", () => {
  it("maps buttons and sticks to actions, and edge-detects presses", () => {
    const g = globalThis as Record<string, unknown>;
    const noop = () => undefined;
    g.window ??= { addEventListener: noop };
    g.document ??= { addEventListener: noop, pointerLockElement: null };
    const input = new Input(DEFAULT_BINDINGS, { addEventListener: noop } as unknown as HTMLElement);
    let buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    let axes = [0, 0, 0, 0];
    input.getPads = () => [{ connected: true, buttons, axes } as unknown as Gamepad];
    input.pollGamepad();
    expect(input.padActive).toBe(false);
    buttons = buttons.map((b, i) => (i === 0 ? { pressed: true, value: 1 } : b));
    axes = [0, -1, 0.5, 0];
    input.pollGamepad();
    expect(input.pressed("jump")).toBe(true);
    expect(input.held("forward")).toBe(true);
    expect(input.held("run")).toBe(true); // full tilt
    expect(input.padLook.x).toBeCloseTo(0.5);
    expect(input.padActive).toBe(true);
    input.endFrame();
    input.pollGamepad();
    expect(input.pressed("jump")).toBe(false); // still held, not newly pressed
    expect(input.held("jump")).toBe(true);
    expect(PAD_MAP.note6).toBeDefined();
    expect(PAD_MAP.hint).toBeDefined();
  });
});
