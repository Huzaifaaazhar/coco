/**
 * Automated playthrough of Part Three — the Quiet Quarter, the dawn return and
 * all five endings — in a real (headless) browser, plus the polish features:
 * the opening, journal and objectives, pause/resume, settings and
 * accessibility, save recovery from damaged data, and restarting.
 *
 *   npm run test:e2e:finale
 *
 * Starts from a Part Two save (flags set through the debug API). The first
 * ending is played the long way, walking every step; later endings use the
 * checkpoint before the final choice, as a player would.
 */
import { setup } from "./harness.mjs";

const h = await setup();
const { page, api, S, P, mode, wait, shot, waitFor, walkTo, converse, interact, playNotes, raiseGuitar, teleport, pass, fail, expect } = h;

const scene = () => api(() => window.__SBMB.scene());
const has = async (flag) => (await S()).flags.includes(flag);
const trust = (who) => page.evaluate((w) => window.__SBMB.trust(w), who);
const lowerGuitar = async () => {
  if ((await P()).mode === "music") await page.keyboard.press("KeyF");
  await wait(200);
};
const playing = (timeout = 40000) => waitFor(() => window.__SBMB.mode() === "playing", "back to playing", timeout);
const inScene = (id, timeout = 40000) => page.waitForFunction((t) => window.__SBMB.scene() === t && window.__SBMB.mode() === "playing", id, { timeout }).then(() => true).catch(() => false);

const NOTES = {
  music_box_phrase: [3, 2, 1, 2, 3],
  var_garden: [3, 4, 5, 4, 3, 1],
  celestina_motif: [3, 2, 1, 2, 3, 6, 7, 6],
  amalia_nana: [5, 6, 5, 3, 2, 1],
  whole_song: [3, 2, 1, 2, 3, 6, 7, 6, 5, 3, 2, 1],
};

const PART_TWO = {
  flags: [
    "talked_abuela", "left_home", "met_teo", "paloma_serenaded", "arch_dressed", "arch_awake", "arrived_afterlife", "met_ofelio", "met_marisol", "marisol_restored", "gate_open", "chapter1_complete",
    "met_pita", "seven_strings", "met_lucho", "lucho_pegs_given", "lucho_restored", "met_quica", "quica_forgiven", "met_ruperto", "ruperto_confronted", "chela_returned", "met_rosalba", "rosalba_restored",
    "letters_delivered", "met_severo", "severo_drawer", "celestina_restored", "part2_complete", "severo_joins", "shrine_awake",
  ],
  items: ["guitarrita", "memory_portrait", "marigold_garland", "song_lost_verse", "memory_ribbon", "memory_last_page"],
  melodies: ["music_box_phrase", "calling_tune", "welcome_chime", "var_luthier", "var_trumpet", "var_garden", "celestina_motif"],
};

async function loadPartTwo(extraFlags = [], extraMelodies = []) {
  await page.evaluate(
    ([p, f, m]) => {
      const g = window.__SBMB;
      for (const x of [...p.flags, ...f]) g.setFlag(x);
      for (const x of p.items) g.give(x);
      for (const x of [...p.melodies, ...m]) g.learn(x);
    },
    [PART_TWO, extraFlags, extraMelodies],
  );
}

/** Wait for a teacher's lesson, then play it back. */
async function lesson(notes) {
  await waitFor(() => window.__SBMB.lesson()?.phase === "listen", "lesson: your turn", 90000);
  await playNotes(notes, 260);
}

/** Put a memory arrangement back in order by hand: pick up and swap with the keyboard. */
async function solveByHand() {
  for (let guard = 0; guard < 12; guard++) {
    const a = await api(() => window.__SBMB.arrangement());
    if (!a) return;
    const slot = a.order.findIndex((f, s) => f !== s);
    if (slot < 0) break;
    const from = a.order.indexOf(slot);
    const go = async (target) => {
      for (let g = 0; g < 10; g++) {
        const c = (await api(() => window.__SBMB.arrangement())).cursor;
        if (c === target) return;
        await page.keyboard.press(c < target ? "KeyD" : "KeyA");
        await wait(80);
      }
    };
    await go(from);
    await page.keyboard.press("KeyE");
    await wait(80);
    await go(slot);
    await page.keyboard.press("KeyE");
    await wait(120);
  }
  await page.keyboard.press("KeyF"); // check
  await wait(300);
}

/** Play a song at a music target and wait for whatever follows. */
async function playHere(notes) {
  await raiseGuitar();
  await playNotes(notes);
  await wait(400);
}

/** Read the ending storybook through, check it, and pick a button at the end. */
async function readEnding(expected, pick) {
  const ok = await waitFor(() => window.__SBMB.story().active && window.__SBMB.mode() === "story", `ending storybook (${expected})`, 30000);
  if (!ok) return false;
  expect((await api(() => window.__SBMB.ending())) === expected, `the ending reached is "${expected}"`);
  const title = await page.locator("#storybook .story-card h2").first().innerText();
  await wait(400);
  await shot(`f_ending_${expected}`);
  let pages = 0;
  const texts = [];
  while (!(await api(() => window.__SBMB.story().choosing)) && pages < 14) {
    texts.push(await page.locator("#storybook .story-card").innerText());
    if (pages === 6) await shot(`f_ending_${expected}_epilogue`);
    await page.click('[data-test="story-next"]');
    pages++;
    await wait(200);
  }
  expect(pages === 8, `"${title}" plays its storybook: title, four beats, closing line, epilogue, credits`, `${pages} pages`);
  const epi = texts.find((t) => t.startsWith("AFTERWARDS") || t.includes("Afterwards")) ?? "";
  await shot(`f_ending_${expected}_end`);
  if (pick) await page.click(`[data-test="story-${pick}"]`);
  await wait(600);
  return { title, texts, epi };
}

/** After the farewell: cross back to the living world (the bridge is walked once; later endings go straight home). */
async function homeward({ walk = false, to = "home" } = {}) {
  await waitFor(() => window.__SBMB.scene() === "afterlife" && window.__SBMB.mode() === "playing", "back on the Petal Landing", 60000);
  await wait(1200);
  if (walk) {
    const p = await P();
    await walkTo(0, p.z + 21.5, 0.5, { run: true, label: "across the plaza to the bridge home", until: () => window.__SBMB.mode() === "transition", timeout: 40000 });
    expect(await inScene("street", 40000), "crossing the bridge at dawn returns Nico to the Calle de las Velas");
    expect(await has("crossed_home"), "the bridge objective completes");
  } else {
    await page.evaluate(() => window.__SBMB.setFlag("crossed_home"));
    await page.evaluate((s) => window.__SBMB.goTo(s, s === "home" ? "from_street" : "dawn_arch"), to);
    await inScene(to);
  }
  await wait(1000);
}

/** Abuela and the ofrenda at dawn. */
async function homeEnding(expected, pick, { picks = [] } = {}) {
  if ((await scene()) !== "home") {
    await page.evaluate(() => window.__SBMB.goTo("home", "from_street"));
    await inScene("home");
    await wait(800);
  }
  await interact("abuela", picks, 1.3);
  expect(await has("abuela_dawn_talked"), `Abuela is waiting up at dawn (${expected})`);
  await playing();
  await walkTo(0, -2.0, 0.5, { label: "to the ofrenda" });
  await playHere(NOTES.whole_song);
  return readEnding(expected, pick);
}

async function quitToTitle() {
  await page.keyboard.press("Escape");
  await wait(300);
  await page.click("#menu button:has-text('Quit to Title')");
  await wait(200);
  await page.click('[data-test="confirm-yes"]');
  await waitFor(() => window.__SBMB.mode() === "title", "quit to title");
}

try {
  // ------------------------------------------------------------------ boot, title, opening
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("booted")) {
      localStorage.setItem("sbmb.settings", JSON.stringify({ textSpeed: 0 }));
      sessionStorage.setItem("booted", "1");
    }
  });
  await page.goto(`${h.base}/?quality=${process.env.QUALITY ?? "low"}&e2e=1`);
  await waitFor(() => window.__SBMB && window.__SBMB.mode() === "title", "title screen", 120000);
  expect((await page.locator('[data-test="endings"]').innerText()).includes("0/5") || (await page.locator('[data-test="endings"]').innerText()).includes("0 / 5"), "title shows the endings gallery (none found yet)", await page.locator('[data-test="endings"]').innerText());
  expect(await page.locator('[data-test="final-choice"]').isHidden(), "no 'Return to the Final Choice' before there is a checkpoint");
  await page.click('[data-test="new-game"]');
  await waitFor(() => window.__SBMB.story().active, "opening storybook");
  await page.keyboard.press("KeyE");
  await wait(200);
  expect((await api(() => window.__SBMB.story().page)) === 1, "the opening advances with the interact key");
  await page.keyboard.press("Escape");
  await waitFor(() => window.__SBMB.mode() === "playing" && window.__SBMB.scene() === "home", "home after skipping the opening");
  pass("opening", "Esc skips the opening straight into the game");
  expect((await api(() => window.__SBMB.profile())).seenOpening === true, "the opening is remembered as seen");

  // ------------------------------------------------------------------ the last door → the Quiet Quarter
  await loadPartTwo();
  await page.evaluate(() => window.__SBMB.goTo("archive", "from_quiet"));
  await inScene("archive");
  await wait(1000);
  const ids = (await api(() => window.__SBMB.interactables())).map((i) => i.id);
  expect(ids.includes("last_door_open") && !ids.includes("last_door"), "after Part Two the last door stands open");
  await interact("last_door_open", [0], 1.4);
  expect(await inScene("quiet", 40000), "stepping through the last door enters the Quiet Quarter");
  await wait(2500);
  await shot("f01_quiet_arrival");
  expect(await has("visited_quiet"), "the Quarter is marked visited");
  const obj0 = await api(() => window.__SBMB.objective());
  expect(/Celestina|gate/i.test(obj0), "objective points at the gate", obj0.split("\n")[0]);

  await interact("celestina", [1], 1.4);
  expect((await has("met_celestina")) && (await trust("celestina")) === 1, "Celestina at the gate; Nico's promise is remembered");
  await shot("f02_celestina");

  // pause / resume
  await playing();
  await page.keyboard.press("Escape");
  await wait(300);
  const pauseInfo = await page.locator('[data-test="pause-info"]').innerText();
  expect(/Last Page|Silencioso/i.test(pauseInfo) && /Time played/i.test(pauseInfo), "the pause menu shows chapter, objective and time", pauseInfo.replace(/\n/g, " | "));
  await shot("f03_pause");
  await page.click('[data-test="resume"]');
  await wait(300);
  expect((await mode()) === "playing", "Resume returns to the game");

  // down the hill to Amalia
  await walkTo(0.6, 4.5, 0.5, { label: "through the gate" });
  await walkTo(0, -31.5, 0.6, { run: true, label: "down the pale street" });
  await interact("amalia", [0], 1.4);
  expect((await has("met_amalia")) && (await trust("amalia")) === 1, "Amalia answers a gentle approach");
  await shot("f04_amalia");
  await playing();

  // the window seat
  await walkTo(3.0, -12, 0.6, { run: true, label: "back up the street" });
  await walkTo(3.4, -4.2, 0.4, { label: "to the window seat" });
  await playHere(NOTES.music_box_phrase);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "the window seat remembers", 20000);
  await converse();
  expect(await has("quiet_window"), "the window seat wakes to the music-box phrase");
  await playing();
  await lowerGuitar();
  await shot("f05_window");

  // the laundry-yard maze and the cradle
  await walkTo(-3.5, -9, 0.5, { label: "across to the yard gate" });
  await walkTo(-14.8, -9, 0.5, { label: "along the first washing line" });
  await walkTo(-14.8, -13, 0.5, { label: "round the end of the line" });
  await walkTo(-7.4, -13, 0.5, { label: "back between the lines" });
  await walkTo(-7.4, -17.4, 0.5, { label: "past the second line" });
  await walkTo(-11.6, -18.4, 0.5, { label: "to the cradle" });
  await shot("f06_yard");
  await playHere(NOTES.var_garden);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "the cradle remembers", 20000);
  await converse();
  expect((await has("quiet_cradle")) && (await S()).melodies.includes("amalia_nana"), "the cradle rocks; Amalia's lullaby is learned");
  await playing();
  await lowerGuitar();

  // the clock tower stair
  await walkTo(-7.4, -17.4, 0.5, { label: "back out through the lines" });
  await walkTo(-7.4, -13, 0.5, { label: "between the lines" });
  await walkTo(-14.8, -13, 0.5, { label: "back round the end of the first line" });
  await walkTo(-14.8, -9, 0.5, { label: "to the yard gate side" });
  await walkTo(-4, -9, 0.5, { label: "out of the yard" });
  await walkTo(3, -18.4, 0.5, { label: "into the tower square" });
  await walkTo(9.4, -18.6, 0.35, { label: "to the foot of the stair" });
  await walkTo(9.4, -24.6, 0.35, { label: "up the west flight" });
  await walkTo(14.6, -24.6, 0.35, { label: "along the north flight" });
  await walkTo(14.6, -19.4, 0.35, { label: "down the east side" });
  await walkTo(10.55, -19.4, 0.3, { label: "along the south flight" });
  await walkTo(10.7, -21.2, 0.35, { label: "onto the tower roof" });
  const roof = await P();
  expect(Math.abs(roof.y - 7.2) < 0.2, "the spiral stair climbs all the way to the roof", `y=${roof.y.toFixed(2)}`);
  await shot("f07_tower_roof");
  await playHere(NOTES.celestina_motif);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "the clock remembers", 20000);
  await converse();
  expect(await has("quiet_clock"), "the clock starts again");
  await playing();
  await lowerGuitar();
  // and down again (falling off is fine; it must not get stuck)
  await walkTo(10.55, -19.4, 0.35, { label: "back to the top step" });
  await walkTo(14.6, -19.4, 0.35, { label: "back along the south flight" });
  await walkTo(14.6, -24.6, 0.35, { label: "back along the east side" });
  await walkTo(9.4, -24.6, 0.35, { label: "back along the north flight" });
  await walkTo(9.4, -18.4, 0.35, { label: "down the west flight" });
  expect((await P()).y < 0.2, "and back down to the square");

  // the sewing table
  await walkTo(3.5, -22, 0.6, { label: "out of the square" });
  await walkTo(2.4, -32.6, 0.5, { label: "to the porch" });
  await interact("amalia_table", [], 1.3);
  expect((await mode()) === "arrange", "the sewing table opens as an arrangement puzzle");
  await shot("f08_table");
  await solveByHand();
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Amalia talks about the rain", 30000);
  await converse([0, 0]);
  expect((await has("amalia_woven")) && (await has("amalia_talked")), "the memories laid out in order; Amalia tells her side");
  expect(!(await has("amalia_walks")) && (await trust("amalia")) === 2, "the main path alone leaves her at home (trust 2)", `trust=${await trust("amalia")}`);
  await playing();

  // optional: her own lullaby, played back to her
  await walkTo(0, -31.8, 0.5, { label: "in front of Amalia" });
  await playHere(NOTES.amalia_nana);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Amalia hears her lullaby", 20000);
  await converse([0]);
  expect((await has("nana_played")) && (await has("amalia_walks")), "the lullaby earns her trust, and she sets off up the hill", `trust=${await trust("amalia")}`);
  await playing();
  await lowerGuitar();
  await waitFor(() => window.__SBMB.state().flags.includes("amalia_at_gate"), "Amalia reaches the gate", 45000);
  const am = await api(() => window.__SBMB.npc("amalia"));
  expect(am && am.z > 3 && am.z < 6, "Amalia walks all the way up to the gate", JSON.stringify(am));

  // Severo has something to say first (he came along in Part Two)
  if ((await api(() => window.__SBMB.interactables())).some((i) => i.id === "severo")) {
    await walkTo(0.4, 2, 0.6, { run: true, label: "up to the gate" });
    await interact("severo", [], 1.4);
    pass("severo", `Severo speaks in the Quiet Quarter (vouched: ${await has("severo_vouched")})`);
    await playing();
  }
  await walkTo(-0.4, 5.2, 0.6, { run: true, label: "back to the gate" });
  await interact("celestina", [0], 1.4);
  expect(await has("reconciled"), "mother and daughter make peace at the gate");
  await lesson(NOTES.whole_song);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "the final choice", 40000);
  expect(await has("duet_done"), "Celestina teaches the whole twelve-note song");
  await shot("f09_final_choice");
  await converse([0]); // take it home
  expect((await has("final_choice_made")) && (await has("choice_home")), "the final choice is made: take the words home");

  // ------------------------------------------------------------------ dawn: the bridge, the street, home
  await homeward({ walk: true });
  await shot("f10_dawn_street");
  const teo = await api(() => window.__SBMB.npc("teo"));
  expect(teo?.visible, "the street at dawn: Don Teo is up");
  await walkTo(1.5, -50, 0.8, { run: true, label: "down the steps from the arch" });
  await walkTo(-3.5, -36, 0.8, { run: true, label: "round the fountain" });
  await walkTo(-3.5, -20, 0.8, { run: true, label: "past the fountain" });
  await walkTo(3.2, -6, 0.8, { run: true, label: "along the street" });
  await interact("home_door", [], 1.4, { run: true });
  expect(await inScene("home", 30000), "home through the front door");
  await wait(800);
  await shot("f11_home_dawn");
  const whole = await homeEnding("whole", "again");
  expect(whole && whole.epi.includes("arguing about tempo"), "the epilogue remembers the reconciliation");
  expect((await api(() => window.__SBMB.profile())).endings.includes("whole"), "the ending is recorded in the profile");

  // ------------------------------------------------------------------ back to the final choice → the street ending
  await waitFor(() => window.__SBMB.mode() === "dialogue" && window.__SBMB.scene() === "quiet", "the final choice again", 40000);
  expect(!(await has("game_complete")) && (await has("reconciled")), "the checkpoint restores the moment before the choice");
  await converse([1]); // give it to everyone
  expect(await has("choice_street"), "this time, the page is for the whole street");
  await homeward({ to: "street" });
  expect((await api(() => window.__SBMB.objective())).includes("Teo"), "objective: wake the street with Don Teo");
  await walkTo(1.5, -50, 0.8, { run: true, label: "down from the arch" });
  await walkTo(-3.5, -36, 0.8, { run: true, label: "round the fountain" });
  await walkTo(-3.2, -24.5, 0.8, { run: true, label: "past the fountain" });
  await walkTo(2.6, -24.2, 0.6, { label: "to Don Teo at the fountain" });
  await interact("teo", [], 1.6);
  expect(await has("teo_gathered"), "Don Teo wakes the street");
  await playing();
  await wait(1200);
  const ab = await api(() => window.__SBMB.npc("abuela"));
  expect(ab?.visible, "Abuela comes out to the fountain in her shawl");
  await shot("f12_street_gathered");
  await walkTo(1.2, -25, 0.6, { label: "to the fountain" });
  await playHere(NOTES.whole_song);
  await readEnding("street", "again");

  // ------------------------------------------------------------------ and once more: keep the page with them
  await waitFor(() => window.__SBMB.mode() === "dialogue" && window.__SBMB.scene() === "quiet", "the final choice, third time", 40000);
  await converse([2]);
  expect(await has("choice_keep"), "leave the page with Celestina and Amalia");
  await homeward();
  const keep = await homeEnding("keep", "title");
  expect(keep && keep.texts.some((t) => t.includes("New Words")), "New Words ending reads through");
  await waitFor(() => window.__SBMB.mode() === "title", "title after the ending", 30000);
  expect(!(await page.locator('[data-test="final-choice"]').isHidden()), "the title offers 'Return to the Final Choice'");
  const saveLine = await page.locator('[data-test="save-line"]').innerText();
  expect(saveLine.length > 5, "the title shows where the save is", saveLine);

  // ------------------------------------------------------------------ a second playthrough without reconciliation
  await page.click('[data-test="new-game"]');
  await wait(300);
  expect(await page.locator('[data-test="confirm-yes"]').isVisible(), "New Game asks before replacing a save");
  await page.click('[data-test="confirm-yes"]');
  await waitFor(() => window.__SBMB.story().active, "opening again");
  await page.click('[data-test="story-skip"]');
  await waitFor(() => window.__SBMB.mode() === "playing" && window.__SBMB.scene() === "home", "a fresh start at home");
  const fresh = await S();
  expect(fresh.flags.every((f) => f === "intro_card") && fresh.inventory.length === 0 && fresh.melodies.length === 0, "New Game starts clean", fresh.flags.join());
  expect((await api(() => window.__SBMB.profile())).endings.length === 3, "…but the endings found are kept");
  await loadPartTwo(["visited_quiet", "met_celestina", "met_amalia", "quiet_window", "quiet_cradle", "quiet_clock", "amalia_woven", "amalia_talked", "duet_done"], ["amalia_nana", "whole_song"]);
  await page.evaluate(() => window.__SBMB.goTo("quiet", "gate"));
  await inScene("quiet");
  await wait(1500);
  await shot("f13_quiet_alone");
  await interact("celestina", [0, 0], 1.4); // "Yes" → the final choice, alone → take the page
  expect((await has("choice_take")) && !(await has("reconciled")), "without Amalia: take the page anyway");
  await homeward();
  const take = await homeEnding("take", "again");
  expect(take && take.epi.includes("front door open"), "the epilogue remembers Amalia stayed away");

  await waitFor(() => window.__SBMB.mode() === "dialogue" && window.__SBMB.scene() === "quiet", "the final choice (alone) again", 40000);
  await converse([1]);
  expect(await has("choice_leave"), "leave the page with her");
  await homeward();
  await homeEnding("leave", "explore");
  await playing();
  expect((await api(() => window.__SBMB.profile())).endings.length === 5, "all five endings found");
  const objDone = await api(() => window.__SBMB.objective());
  expect(!/ofrenda|final choice|Barrio Silencioso|Dawn/i.test(objDone) && (await P()).mode !== "locked", "after an ending the game can be explored freely (no finished objective lingers)", objDone.split("\n").slice(0, 2).join(" / "));

  // journal: stories, memories, objectives
  await page.keyboard.press("Tab");
  await wait(300);
  await page.click('#journal button:has-text("Stories")');
  await wait(200);
  const stories = await page.locator("#journal").innerText();
  expect(stories.includes("Amalia") && stories.includes("Celestina"), "the journal tells each character's story");
  await shot("f14_journal_stories");
  await page.click('#journal button:has-text("Memories")');
  await wait(200);
  expect(/Memories recovered: \d+ of \d+/.test(await page.locator("#journal").innerText()), "the journal counts recovered memories");
  await page.click('#journal button:has-text("Objectives")');
  await wait(200);
  await shot("f15_journal_objectives");
  await page.keyboard.press("Tab");
  await wait(300);

  // ------------------------------------------------------------------ settings and accessibility
  await page.keyboard.press("Escape");
  await wait(300);
  await page.click("#menu button:has-text('Settings')");
  await wait(300);
  await shot("f16_settings");
  const setRange = (id, v) => page.evaluate(([id, v]) => {
    const el = document.getElementById(id);
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, [id, v]);
  await setRange("set-masterVolume", 0.3);
  await setRange("set-musicVolume", 0);
  await setRange("set-textScale", 1.4);
  for (const c of ["set-highContrast", "set-readableFont", "set-captions", "set-reduceMotion"]) await page.click(`#${c}`);
  await wait(200);
  const lv = await api(() => window.__SBMB.audioLevels());
  expect(Math.abs(lv.master - 0.3) < 0.01 && lv.music === 0, "volume sliders change the mix immediately", JSON.stringify(lv));
  const a11y = await page.evaluate(() => ({
    hc: document.body.classList.contains("high-contrast"),
    rf: document.body.classList.contains("readable-font"),
    rm: document.body.classList.contains("reduce-motion"),
    ts: getComputedStyle(document.documentElement).getPropertyValue("--text-scale").trim(),
  }));
  expect(a11y.hc && a11y.rf && a11y.rm && a11y.ts === "1.4", "high contrast, readable font, reduced motion and text size apply", JSON.stringify(a11y));
  await shot("f17_settings_a11y");
  await page.click("#menu button:has-text('Back')");
  await wait(200);
  await page.click('[data-test="resume"]');
  await wait(300);
  // captions appear for sounds (a door, and the music changing)
  await page.evaluate(() => window.__SBMB.goTo("home", "from_street"));
  await wait(700);
  const caps = await api(() => window.__SBMB.captions());
  expect(caps.some((c) => c.includes("door")), "captions describe sounds", caps.join(" / "));
  await inScene("home");
  await wait(600);
  await interact("abuela", [], 1.3);
  await wait(200);
  await shot("f18_dialogue_large_text");
  await playing();

  // ------------------------------------------------------------------ save, reload, damaged data
  await page.keyboard.press("Escape");
  await wait(300);
  await page.click("#menu button:has-text('Save Game')");
  await wait(300);
  const before = await S();
  await page.reload();
  await waitFor(() => window.__SBMB && window.__SBMB.mode() === "title", "title after reload", 120000);
  const set2 = await page.evaluate(() => JSON.parse(localStorage.getItem("sbmb.settings")));
  expect(set2.textScale === 1.4 && set2.highContrast && set2.captions && set2.masterVolume === 0.3, "settings survive a reload");
  expect((await page.locator('[data-test="endings"]').innerText()).includes("5"), "the endings gallery survives a reload", await page.locator('[data-test="endings"]').innerText());
  await page.click('[data-test="endings"]');
  await wait(300);
  expect((await page.locator(".ending-card:not(.locked)").count()) === 5, "all five endings are unlocked in the gallery");
  await shot("f19_gallery");
  await page.keyboard.press("Escape");
  await wait(300);
  await page.click('[data-test="continue"]');
  await waitFor(() => window.__SBMB.mode() === "playing", "continued game", 30000);
  const after = await S();
  expect(after.scene === "home" && after.flags.length === before.flags.length && after.flags.includes("game_complete"), "Continue restores the finished game exactly");

  // damage the main save: the backup is used, and the player is told.
  // (Quit to the title first: in game, closing the page saves, which would repair the damage.)
  await quitToTitle();
  await page.evaluate(() => localStorage.setItem("sbmb.save", '{"version":3,"state":{"flags":[1,2'));
  await page.reload();
  await waitFor(() => window.__SBMB && window.__SBMB.mode() === "title", "title with a damaged save", 120000);
  await page.click('[data-test="continue"]');
  await waitFor(() => window.__SBMB.mode() === "playing", "continued from the backup", 30000);
  expect((await api(() => window.__SBMB.saveStatus())) === "recovered", "a damaged save falls back to the backup");
  expect((await page.locator("#hint").innerText()).includes("damaged"), "the player is told the save was damaged");
  expect((await page.evaluate(() => localStorage.getItem("sbmb.save.corrupt")))?.includes("flags"), "the damaged data is set aside, not deleted");

  // every slot garbage: no crash, a new game instead
  await quitToTitle();
  await page.evaluate(() => {
    for (const k of ["sbmb.save", "sbmb.save.bak", "sbmb.save.tmp"]) localStorage.setItem(k, "\u0000garbage");
    localStorage.setItem("sbmb.profile", "not json");
    localStorage.setItem("sbmb.settings", '{"masterVolume":"loud","textScale":99}');
  });
  await page.reload();
  await waitFor(() => window.__SBMB && window.__SBMB.mode() === "title", "title with garbage saves", 120000);
  expect((await page.locator('[data-test="continue"]').isDisabled()), "Continue is disabled when nothing can be read");
  const st3 = await page.evaluate(() => window.__SBMB.audioLevels());
  expect(st3.master === 0.8, "unreadable settings fall back to defaults", JSON.stringify(st3));
  await page.click('[data-test="new-game"]');
  await waitFor(() => window.__SBMB.story().active, "opening after garbage");
  await page.click('[data-test="story-skip"]');
  await waitFor(() => window.__SBMB.mode() === "playing" && window.__SBMB.scene() === "home", "a clean new game");
  pass("restart", "a clean new game starts after unreadable data");
  // performance summary of a heavy scene
  await page.evaluate(() => window.__SBMB.goTo("quiet", "gate"));
  await inScene("quiet");
  await wait(1500);
  const info = await api(() => window.__SBMB.renderInfo());
  expect(info.calls < 400, "Quiet Quarter draw calls stay modest", JSON.stringify(info));
} catch (e) {
  fail("exception", e.stack || String(e));
  await shot("zz_finale_exception").catch(() => undefined);
}

await h.finish();
