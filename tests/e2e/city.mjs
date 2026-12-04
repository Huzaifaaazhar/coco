/**
 * Automated playthrough of Part Two — the City of the Remembered — in a real
 * (headless) browser. Starts from a Part One save, rides the gondola up, and
 * plays every district: lessons, the rhythm challenge (fail, slow down, pass),
 * lifts and the turntable bridge, rooftop and lily-pad jumps, both memory
 * looms (by hand and with hints), trust choices, collectibles, a gamepad,
 * collision boundaries and save/continue.
 *
 *   npm run test:e2e:city
 *
 * Long walks between districts use the debug teleport to keep the run short;
 * every jump and every transition the test attempts must succeed.
 */
import { setup } from "./harness.mjs";

const h = await setup();
const { page, api, S, P, mode, wait, shot, waitFor, walkTo, converse, interact, playNotes, raiseGuitar, teleport, pass, fail, expect } = h;

const scene = () => api(() => window.__SBMB.scene());
const trust = (who) => page.evaluate((w) => window.__SBMB.trust(w), who);
const has = async (flag) => (await S()).flags.includes(flag);
const holds = async (item) => (await S()).inventory.includes(item);
const knows = async (m) => (await S()).melodies.includes(m);
const lowerGuitar = async () => {
  if ((await P()).mode === "music") await page.keyboard.press("KeyF");
  await wait(200);
};
const playing = (timeout = 40000) => waitFor(() => window.__SBMB.mode() === "playing", "back to playing", timeout);

/** Jump from where Nico stands to the platform at (x, z) whose top is `top`. */
async function hop(x, z, top, { run = false, label, runup = 0.2, quiet = false } = {}) {
  const p = await P();
  const steer = (q) => page.evaluate((yaw) => window.__SBMB.setCameraYaw(yaw), Math.atan2(-(x - q.x), -(z - q.z)));
  await steer(p);
  await page.keyboard.down("KeyW");
  if (run) await page.keyboard.down("ShiftLeft");
  if (top - p.y > 0.2 || Math.hypot(x - p.x, z - p.z) > 1.3) {
    // build up speed over a short run-up (measured in the game's own movement), then jump
    const t0 = Date.now();
    while (Date.now() - t0 < 2000) {
      const q = await P();
      if (Math.hypot(q.x - p.x, q.z - p.z) >= runup) break;
      await steer(q);
      await wait(20);
    }
    await page.keyboard.press("Space");
  }
  const t0 = Date.now();
  let minD = Infinity;
  while (Date.now() - t0 < 3500) {
    const q = await P();
    const dq = Math.hypot(x - q.x, z - q.z);
    // stop on arrival, or as soon as we start moving away again (overshoot at run speed)
    if (dq < 0.35 || (minD < 0.8 && dq > minD + 0.03 && q.grounded)) break;
    minD = Math.min(minD, dq);
    await page.evaluate((yaw) => window.__SBMB.setCameraYaw(yaw), Math.atan2(-(x - q.x), -(z - q.z)));
    await wait(40);
  }
  await page.keyboard.up("KeyW");
  if (run) await page.keyboard.up("ShiftLeft");
  await wait(500);
  const q = await P();
  const ok = Math.abs(q.y - top) < 0.2 && q.grounded && Math.hypot(x - q.x, z - q.z) < 1.3;
  if (!ok && !quiet) fail(`jump ${label ?? `to (${x},${z})`}`, `player at (${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)}), wanted top ${top}`);
  return ok;
}

async function lesson(notes, { mistake = false } = {}) {
  await waitFor(() => window.__SBMB.lesson()?.phase === "listen", "lesson: your turn", 90000);
  if (mistake) {
    await page.keyboard.press(`Digit${notes[0] === 1 ? 2 : 1}`);
    await waitFor(() => window.__SBMB.lesson()?.phase !== "listen", "lesson reacts to the wrong note", 10000);
    await waitFor(() => window.__SBMB.lesson()?.phase === "listen", "lesson: your turn again", 90000);
  }
  await playNotes(notes, 260);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "teacher's follow-up", 30000);
  await converse();
}

/** Walk into an exit arch until the scene changes. */
async function exitTo(x, z, target, label) {
  await walkTo(x, z, 0.3, { label, until: () => window.__SBMB.mode() === "transition" });
  await page.waitForFunction((t) => window.__SBMB.scene() === t && window.__SBMB.mode() === "playing", target, { timeout: 30000 }).catch(() => undefined);
  const ok = (await scene()) === target;
  expect(ok, `transition: ${label}`, `now in ${await scene()}`);
  await wait(1200);
  return ok;
}

/** Push against a wall for a while and report how far Nico got. */
async function pushInto(yaw, ms = 2500) {
  await page.evaluate((y) => window.__SBMB.setCameraYaw(y), yaw);
  await page.keyboard.down("KeyW");
  await page.keyboard.down("ShiftLeft");
  await wait(ms);
  await page.keyboard.up("KeyW");
  await page.keyboard.up("ShiftLeft");
  await wait(300);
  return P();
}

/** Put a memory loom back in order by hand: pick up and swap with the keyboard. */
async function solveLoomByHand() {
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

try {
  // ------------------------------------------------------------------ boot from the end of Part One
  await page.addInitScript(() => localStorage.setItem("sbmb.settings", JSON.stringify({ textSpeed: 0 })));
  await page.goto(`${h.base}/?quality=${process.env.QUALITY ?? "low"}&e2e=1`);
  await waitFor(() => window.__SBMB && window.__SBMB.mode() === "title", "title screen", 120000);
  await page.click('[data-test="new-game"]');
  await waitFor(() => window.__SBMB.story().active, "opening storybook");
  await page.click('[data-test="story-skip"]');
  await waitFor(() => window.__SBMB.mode() === "playing", "new game");
  await page.evaluate(() => {
    const g = window.__SBMB;
    for (const f of ["talked_abuela", "left_home", "met_teo", "paloma_serenaded", "arch_dressed", "arch_awake", "arrived_afterlife", "met_ofelio", "met_marisol", "marisol_restored", "gate_open", "chapter1_complete"]) g.setFlag(f);
    for (const i of ["guitarrita", "memory_portrait", "marigold_garland", "song_lost_verse", "memory_ribbon"]) g.give(i);
    for (const m of ["music_box_phrase", "calling_tune", "welcome_chime"]) g.learn(m);
  });
  await page.evaluate(() => window.__SBMB.goTo("afterlife", "summit"));
  await waitFor(() => window.__SBMB.scene() === "afterlife" && window.__SBMB.mode() === "playing", "summit");
  await wait(1500);
  await shot("c01_summit_gondola");
  const gondolaHere = (await api(() => window.__SBMB.interactables())).some((i) => i.id === "gondola");
  expect(gondolaHere, "petal gondola waits at the summit after Part One");

  // ------------------------------------------------------------------ Chapter IV: Mercado de los Ecos
  await interact("gondola");
  await waitFor(() => window.__SBMB.scene() === "market" && window.__SBMB.mode() === "playing", "market", 30000);
  expect((await scene()) === "market" && (await has("visited_market")), "ride the gondola into the Mercado de los Ecos");
  await wait(2500);
  await shot("c02_market");
  expect((await api(() => window.__SBMB.waypoint())) !== null, "objective compass points at the courier", await api(() => window.__SBMB.waypoint()));

  await interact("pita", [0]);
  expect(await has("met_pita"), "meet Pita: the Archive's summons and three seals");

  // escalating hints
  await page.keyboard.press("KeyH");
  await wait(250);
  const hint1 = await page.locator("#hint").innerText();
  await page.keyboard.press("KeyH");
  await wait(250);
  const hint2 = await page.locator("#hint").innerText();
  expect(/Hint 1\//.test(hint1) && hint2 !== hint1, "hint key gives an escalating ladder of hints", hint1.slice(0, 60));

  // ------------------------------------------------------------------ gamepad
  await page.evaluate(() => {
    window.__pad = { connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
    window.__SBMB.setPads(() => [window.__pad]);
  });
  const padPress = async (i, ms = 160) => {
    await page.evaluate((i) => (window.__pad.buttons[i] = { pressed: true, value: 1 }), i);
    await wait(ms);
    await page.evaluate((i) => (window.__pad.buttons[i] = { pressed: false, value: 0 }), i);
    await wait(160);
  };
  const y0 = (await P()).y;
  await page.evaluate(() => (window.__pad.buttons[0] = { pressed: true, value: 1 }));
  let apex = y0;
  for (let i = 0; i < 10; i++) {
    apex = Math.max(apex, (await P()).y);
    await wait(50);
  }
  await page.evaluate(() => (window.__pad.buttons[0] = { pressed: false, value: 0 }));
  await wait(600);
  expect(apex - y0 > 0.4, "gamepad A jumps", `apex +${(apex - y0).toFixed(2)} m`);
  const cy0 = await api(() => window.__SBMB.cameraYaw());
  await page.evaluate(() => (window.__pad.axes = [0, 0, 0.9, 0]));
  await wait(500);
  await page.evaluate(() => (window.__pad.axes = [0, 0, 0, 0]));
  expect(Math.abs((await api(() => window.__SBMB.cameraYaw())) - cy0) > 0.2, "right stick orbits the camera");
  const pm0 = await P();
  await page.evaluate(() => (window.__pad.axes = [0, -1, 0, 0]));
  await wait(700);
  await page.evaluate(() => (window.__pad.axes = [0, 0, 0, 0]));
  await wait(300);
  const pm1 = await P();
  expect(Math.hypot(pm1.x - pm0.x, pm1.z - pm0.z) > 0.8, "left stick moves (full tilt runs)");
  expect((await page.locator("#hud-keys").innerText()).includes("L-stick"), "HUD shows gamepad controls once a pad is used");
  await padPress(8);
  expect((await mode()) === "journal", "View button opens the journal");
  const tab0 = await page.locator("#journal [role=tab][aria-selected=true]").innerText();
  await padPress(15);
  const tab1 = await page.locator("#journal [role=tab][aria-selected=true]").innerText();
  expect(tab0 !== tab1, "D-pad switches journal tabs", `${tab0} → ${tab1}`);
  await shot("c03_journal_pad");
  await padPress(1);
  expect((await mode()) === "playing", "B closes the journal");
  await page.evaluate(() => window.__SBMB.setPads(() => []));
  await page.keyboard.press("KeyH"); // any key hands control back to the keyboard
  await wait(200);

  // ------------------------------------------------------------------ Lucho and the three pegs
  await interact("lucho", [0], 1.5); // his workbench is in the way of a closer approach
  expect((await has("met_lucho")) && (await trust("lucho")) === 1, "meet Lucho; promising to help raises his trust");
  expect((await page.locator(".toast.trust-up").count()) > 0, "trust change is shown with its reason");
  await walkTo(4, -7.6, 0.8, { label: "round the teal stall" });
  await walkTo(-6, -8.4, 0.8, { label: "west past the Instrument Tree" });
  await interact("crate_sun", [], 0.9);
  expect(!(await holds("tuning_peg_crates")), "wrong crate: clue feedback, no peg");
  await interact("crate_rosette", [], 0.9);
  expect(await holds("tuning_peg_crates"), "environmental clue puzzle: the rosette crate holds the rosewood peg");

  // the arcade rooftop: crate → stacked crates → awning → roof → gap → gutter
  await teleport(-10.0, 0, 10.4, Math.PI * 0.75);
  const climb = [
    [-10.6, 8.8, 0.9],
    [-11.4, 7.6, 1.8],
    [-11.75, 6.2, 2.72],
    [-13.4, 5.6, 3.6],
  ];
  let climbed = 0;
  for (const [x, z, top] of climb) if (await hop(x, z, top, { label: `arcade climb (${x},${z})` })) climbed++;
  expect(climbed === climb.length, "climb crates → awning → arcade roof", `${climbed}/${climb.length}`);
  if (climbed === climb.length) {
    await walkTo(-14, 1.0, 0.3, { label: "along the roof to the gap" });
    expect(await hop(-14, -2.0, 3.6, { run: true, label: "running jump over the roof gap" }), "running jump across the gap in the arcade roof");
  } else await teleport(-14, 3.6, -2, Math.PI);
  await interact("pegs_roof", [], 0.6);
  expect(await holds("tuning_peg_roof"), "rooftop exploration: the bone peg");
  await shot("c04_arcade_roof");
  await teleport(-9, 0, -4, 0);

  // Doña Quica: ask honestly, pay with a song
  await interact("quica", [0, 0]);
  expect(await has("quica_asked_song"), "Quica asks to be paid in a family song");
  await raiseGuitar();
  await playNotes([1, 3, 4, 5, 4]);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Quica hears the song", 20000);
  await converse();
  expect((await holds("tuning_peg_quica")) && (await has("quica_told_skylight")) && (await trust("quica")) === 2, "music for a favour: peg, trust, and a secret route");

  // Lucho restrings the guitarrita and teaches the tuning
  await interact("lucho");
  expect(await has("seven_strings"), "Lucho adds two strings");
  expect((await mode()) === "lesson", "Lucho starts the Luthier's Tuning lesson");
  const strings = await page.locator("#notebar .note-btn:not([hidden])").count();
  expect(strings === 7, "HUD shows seven strings", `${strings}`);
  await lesson([5, 4, 3, 4, 5, 6], { mistake: true });
  expect(await knows("var_luthier"), "learn a musical variation (with one mistake and a retry)");
  await shot("c05_lucho_lesson_done");
  await teleport(14.6, 0, -10.6, Math.PI);
  await raiseGuitar();
  await playNotes([5, 4, 3]);
  const dots = await page.locator("#notebar .progress .pdot.done").count();
  expect(dots === 3, "melody progress dots fill as you play", `${dots}/6`);
  await playNotes([1]);
  await wait(200);
  expect((await page.locator("#notebar .progress .pdot.done").count()) === 0, "an off-key note resets the dots (shake + sound)");
  await playNotes([5, 4, 3, 4, 5, 6]);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Amparo's memory", 30000);
  await wait(300);
  expect(await page.evaluate(() => document.body.classList.contains("memory-vision")), "memory vision is shown in sepia");
  await shot("c06_memory_vision");
  await converse();
  const sm = await S();
  expect(sm.flags.includes("lucho_restored") && sm.inventory.includes("seal_market") && sm.inventory.includes("echo_lucho") && sm.inventory.includes("memory_order_slip"), "Lucho's memory restored → Market seal, echo and Celestina's order slip");

  // ------------------------------------------------------------------ Chapter V: Plaza del Compás
  await teleport(14.0, 0, 6, -Math.PI / 2);
  await exitTo(18.5, 6, "plaza", "market → plaza through the east arch");
  await shot("c07_plaza");
  await teleport(9, 0, 3, 0);
  const pe = await pushInto(-Math.PI / 2 - 0.3, 4000); // run east-north-east into the plaza's edge
  expect(Math.hypot(pe.x, pe.z) < 15.2 && Math.hypot(pe.x, pe.z) > 12, "plaza boundary holds", `r=${Math.hypot(pe.x, pe.z).toFixed(2)}`);
  await walkTo(0, -2.2, 0.5, { label: "foot of the bandstand stairs" });
  await interact("ruperto", [0], 1.4);
  expect((await mode()) === "rhythm", "Ruperto starts the rhythm challenge");
  await page.keyboard.press("KeyE");
  await wait(500);
  await shot("c08_rhythm");
  await waitFor(() => window.__SBMB.rhythm()?.phase === "result", "rhythm run finishes", 180000);
  const r1 = await api(() => window.__SBMB.rhythm());
  expect(r1 && !r1.result.passed, "rhythm: playing nothing fails with a score", `${Math.round((r1?.result.score ?? 0) * 100)}%`);
  await page.keyboard.press("KeyH");
  await wait(300);
  expect((await api(() => window.__SBMB.rhythm()))?.tempo === 0.75, "rhythm recovery: ask the band to play slower");
  await page.evaluate(() => window.__SBMB.rhythmAutoplay(true));
  await page.keyboard.press("KeyE");
  await waitFor(() => window.__SBMB.rhythm()?.phase === "result", "second rhythm run", 180000);
  await page.evaluate(() => window.__SBMB.rhythmAutoplay(false));
  expect((await api(() => window.__SBMB.rhythm()))?.result.passed, "rhythm: hitting the cues passes");
  await page.keyboard.press("KeyE");
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Ruperto after the song", 20000);
  await converse([0]);
  expect((await has("band_played")) && (await has("ruperto_lied")), "band played; Ruperto lies about who wrote the answer");

  // ------------------------------------------------------------------ Barrio de los Puentes
  await page.evaluate(() => window.__SBMB.goTo("market", "from_plaza"));
  await playing();
  await teleport(7, 0, -13.0, Math.PI);
  await exitTo(7, -16.4, "bridges", "market → Barrio de los Puentes");
  await shot("c09_bridges");
  // canal: wade in for the letter, climb out by the steps
  await teleport(13.2, 0, 3.2, Math.PI);
  await walkTo(13.2, 0.9, 0.3, { label: "into the canal" });
  expect(Math.abs((await P()).y + 0.6) < 0.15, "step down into the shallow canal", `y=${(await P()).y.toFixed(2)}`);
  await interact("letter_1", [], 0.6);
  expect(await holds("letter_1"), "optional collectible: Pita's letter in the canal");
  await walkTo(14, -1.7, 0.3, { label: "canal steps" });
  await walkTo(14, -3.2, 0.4, { label: "out of the canal" });
  expect(Math.abs((await P()).y) < 0.1, "climb out of the canal by the steps", `y=${(await P()).y.toFixed(2)}`);

  await teleport(-4.0, 0, -6.4, Math.PI);
  await interact("anselmo");
  expect((await mode()) === "lesson", "Don Anselmo teaches the Lift Call");
  await lesson([1, 3, 5]);
  expect((await knows("lift_call")) && (await knows("lift_down")), "learn the Lift Call (and its reverse)");

  // lift 1 → tier A
  await walkTo(-6.8, -10, 0.3, { label: "onto lift 1" });
  await raiseGuitar();
  await playNotes([1, 3, 5]);
  await waitFor(() => window.__SBMB.player().y > 3.9, "ride lift 1 up", 30000);
  await wait(800);
  await lowerGuitar();
  expect(Math.abs((await P()).y - 4) < 0.15, "music-powered lift carries Nico up a level");
  await shot("c10_lift");
  // letter 2: crate → cable housing
  await walkTo(-9.2, -12.6, 0.3, { label: "beside the cable housing" });
  expect((await api(() => window.__SBMB.focused())) !== "letter_2", "the cable letter is out of reach from the terrace floor");
  await walkTo(-9.6, -10.4, 0.3, { label: "onto the west terrace" });
  const l2a = await hop(-10.6, -11.6, 4.9, { label: "crate on the terrace" });
  const l2b = l2a && (await hop(-9.2, -13.5, 5.8, { run: true, label: "cable housing" }));
  if (!l2b) await teleport(-9.2, 5.8, -13.5, 0);
  await interact("letter_2", [], 1.0);
  expect(await holds("letter_2"), "optional collectible: the letter on the lift cable (two jumps)");
  await teleport(-9.4, 4, -15.2, -Math.PI / 2);
  await walkTo(-6.8, -14, 0.3, { label: "onto lift 2" });
  await raiseGuitar();
  await playNotes([1, 3, 5]);
  await waitFor(() => window.__SBMB.player().y > 7.9, "ride lift 2 up", 30000);
  await wait(800);
  await lowerGuitar();
  // railings: try to walk off the side of the high bridge
  await walkTo(-3, -14, 0.4, { label: "onto the high bridge" });
  const side = await pushInto(Math.PI, 1500); // push +z into the railing
  expect(side.y > 7.9 && side.z < -12.85, "railings keep Nico on the high bridge", `y=${side.y.toFixed(2)} z=${side.z.toFixed(2)}`);
  await walkTo(1.6, -14, 0.4, { label: "onto the hub tower" });
  await interact("crank", [], 0.6);
  await waitFor(() => window.__SBMB.state().flags.includes("arm_north"), "bridge swings north", 5000);
  await interact("crank", [], 0.6);
  await waitFor(() => window.__SBMB.state().flags.includes("arm_east"), "bridge swings east", 5000);
  await wait(7000); // the arm turns before it can be walked on
  await shot("c11_turntable");
  await walkTo(11.8, -14, 0.4, { label: "across the turntable bridge", timeout: 30000 });
  expect((await P()).y > 7.9 && (await P()).x > 11, "turntable bridge leads to Chela's tower");
  await walkTo(14.6, -12.0, 0.4, { label: "foot of the roof stair" });
  await walkTo(14.6, -17.6, 0.4, { label: "up the roof stair" });
  expect(Math.abs((await P()).y - 10.4) < 0.15, "stair up to the highest roof");
  await interact("chela", [0]);
  expect((await holds("trumpet_mute")) && (await trust("chela")) === 1, "believe Chela → trust + her trumpet mute");
  await shot("c12_chela");
  await interact("letter_3", [], 0.5);
  expect(await holds("letter_3"), "optional collectible: the letter on the highest roof");
  // the hidden chimney route over the Archive
  await walkTo(12.4, -20.5, 0.3, { label: "edge of Chela's roof" });
  const chim = [
    [12.4, -21.8, 11.0],
    [11.4, -24.0, 11.4],
    [10.4, -26.2, 11.8],
    [9.4, -28.4, 12.4],
  ];
  let hopped = 0;
  for (const [x, z, top] of chim) {
    if (await hop(x, z, top, { label: `chimney (${x},${z})`, runup: 0.5 })) hopped++;
    else break;
  }
  expect(hopped === chim.length, "hidden route: jump the chimneys onto the Archive roof", `${hopped}/${chim.length}`);
  if (hopped < chim.length) await teleport(3, 12.4, -30.6, 0);
  else await walkTo(8.4, -30.2, 0.4, { label: "onto the Archive roof" });
  await interact("skylight", [], 0.8);
  expect(await holds("memory_skylight_letter"), "secret found: Celestina's letter under the skylight tile");
  await shot("c13_archive_roof");

  // ------------------------------------------------------------------ back to the plaza: the truth
  await page.evaluate(() => window.__SBMB.goTo("plaza", "from_market"));
  await playing();
  await walkTo(0, -2.2, 0.5, { label: "foot of the bandstand stairs" });
  await interact("ruperto", [0], 1.4);
  await playing(30000);
  await waitFor(() => window.__SBMB.mode() === "playing", "Chela returns", 20000);
  expect((await has("chela_returned")) && (await trust("chela")) === 3 && (await holds("echo_ruperto")), "tell the truth: Chela returns (trust +2), Ruperto's memory reconstructed");
  await interact("chela");
  expect((await mode()) === "lesson", "Chela teaches her answer");
  await lesson([6, 5, 4, 5, 6, 7]);
  if ((await mode()) === "dialogue") await converse();
  expect((await knows("var_trumpet")) && (await holds("seal_plaza")), "the Trumpet's Answer (notes 6–7) → the Plaza's seal");
  await shot("c14_chela_returns");

  // ------------------------------------------------------------------ Chapter VI: Jardín de las Ofrendas
  await page.evaluate(() => window.__SBMB.goTo("market", "from_garden"));
  await playing();
  await teleport(-8, 0, -13.0, Math.PI);
  await exitTo(-8, -16.4, "garden", "market → garden through the north gate");
  await shot("c15_garden");
  await interact("rosalba", [0]);
  expect(await has("met_rosalba"), "meet Rosalba");
  await interact("loom");
  expect((await mode()) !== "arrange", "the loom explains what it needs before the offerings are found");
  await interact("comb", [], 0.6);
  expect(await holds("offering_comb"), "offering: the comb under the willow");
  await interact("candle");
  await raiseGuitar();
  await playNotes([3, 2, 1, 2, 3]);
  await waitFor(() => window.__SBMB.state().flags.includes("niche_lit"), "the niche candle lights", 15000);
  await playing();
  await interact("candle", [], 0.8);
  expect(await holds("offering_candle"), "a family song lights the wedding candle");
  // the gazebo roof
  await teleport(13.4, 0, 11.2, 0);
  const gz = [
    [13.4, 9.6, 0.8],
    [13.9, 8.1, 1.6],
    [12.9, 6.2, 2.4],
    [11.2, 6.0, 3.22],
  ];
  let gzOk = 0;
  for (const [x, z, top] of gz) if (await hop(x, z, top, { label: `gazebo climb (${x},${z})` })) gzOk++;
  else break;
  expect(gzOk === gz.length, "climb planters → trellis → gazebo roof", `${gzOk}/${gz.length}`);
  if (gzOk < gz.length) await teleport(10.5, 3.22, 6.2, 0);
  await interact("shoes", [], 0.6);
  expect(await holds("offering_shoes"), "offering: the dancing shoes on the gazebo roof");
  // the lily pads
  await teleport(6.2, 0, -3.0, Math.PI);
  const pads = [
    [6.2, -5.6],
    [7.6, -7.6],
    [6.8, -9.8],
    [8.4, -11.6],
    [10.2, -12.9],
    [9.6, -14.6],
    [9.4, -16.4],
  ];
  let padOk = 0;
  let retries = 0;
  for (let i = 0; i < pads.length; i++) {
    const [x, z] = pads[i];
    let ok = false;
    for (let attempt = 0; attempt < 2 && !ok; attempt++) {
      // settle in the middle of the pad we're on (after a slip the pond puts Nico back on it)
      if (i > 0) await walkTo(pads[i - 1][0], pads[i - 1][1], 0.25, { label: `centre of pad ${i}`, quiet: true, timeout: 6000 });
      ok = await hop(x, z, z < -15.5 ? 0 : 0.1, { run: true, label: `lily pad (${x},${z})${attempt ? " (retry)" : ""}`, quiet: attempt === 0 });
      if (!ok) retries++;
    }
    if (ok) padOk++;
    else break;
  }
  expect(padOk === pads.length, "jump the lily pads to the far bank (a slip puts Nico back on the last pad)", `${padOk}/${pads.length}, ${retries} slip(s)`);
  if (padOk < pads.length) await teleport(9.2, 0, -16.0, Math.PI);
  await interact("ring", [], 0.6);
  expect(await holds("offering_ring"), "offering: the woven ring on the far bank");
  // falling in: the pond respawns Nico safely
  await teleport(4.2, 0, -2.4, Math.PI);
  await page.keyboard.down("KeyW"); // straight into the water
  const fellIn = await page
    .waitForFunction(() => /careful near the edge/i.test(document.querySelector("#hint")?.textContent ?? ""), null, { timeout: 15000 })
    .then(() => true, () => false);
  await page.keyboard.up("KeyW");
  await waitFor(() => window.__SBMB.player().grounded && window.__SBMB.player().y > -0.2, "respawn after falling into the pond", 15000);
  const pf = await P();
  expect(fellIn && pf.y > -0.2 && pf.z > -4.6, "falling into the pond respawns Nico on solid ground", `(${pf.x.toFixed(1)},${pf.y.toFixed(2)},${pf.z.toFixed(1)})`);
  await teleport(12.2, 0.1, -7.4, 0);
  await interact("veil", [], 0.6);
  expect(await holds("offering_veil"), "optional: the veil on the island");
  // the loom: one wrong check, then put the day in order by hand
  await teleport(-1.6, 0, -0.8, Math.PI);
  await interact("loom");
  expect((await mode()) === "arrange", "the memory loom opens");
  const a0 = await api(() => window.__SBMB.arrangement());
  expect(a0 && a0.ids.length === 5 && a0.ids.includes("veil"), "the veil adds a bonus memory card");
  await page.keyboard.press("KeyF");
  await wait(300);
  const fb = await page.locator("#arrange .feedback").innerText();
  expect(fb.length > 10 && (await mode()) === "arrange", "checking a wrong order gives feedback, not a fail", fb.slice(0, 50));
  await shot("c16_loom");
  await solveLoomByHand();
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Rosalba remembers", 30000);
  await converse([0]);
  expect((await mode()) === "lesson", "Rosalba teaches the Garden Waltz");
  await lesson([3, 4, 5, 4, 3, 1]);
  if ((await mode()) === "dialogue") await converse();
  const sg = await S();
  expect(sg.flags.includes("rosalba_restored") && sg.inventory.includes("seal_garden") && sg.melodies.includes("var_garden") && (await trust("rosalba")) === 3, "Rosalba's day woven back → waltz, seal, trust (veil bonus, capped at +3)");
  await shot("c17_rosalba");

  // ------------------------------------------------------------------ Pita's letters
  await page.evaluate(() => window.__SBMB.goTo("market", "from_landing"));
  await playing();
  await interact("pita");
  expect((await has("letters_delivered")) && (await trust("pita")) === 2, "optional quest: deliver Pita's letters");

  // ------------------------------------------------------------------ Chapter VII: the Archive
  await page.evaluate(() => window.__SBMB.goTo("bridges", "from_archive"));
  await playing();
  await teleport(2, 8, -24.6, 0);
  await interact("severo", [], 1.4);
  await playing(30000);
  expect(await has("archive_open"), "three seals open the Archive");
  await exitTo(2, -29.5, "archive", "terrace → the Archive's great door");
  await shot("c18_archive");
  const shelfPush = await pushInto(Math.PI / 2, 2000); // run west into the shelves
  expect(shelfPush.x > -9.9, "archive shelves and walls hold", `x=${shelfPush.x.toFixed(2)}`);
  // Nico carries Celestina's letter from the roof, so Severo reads that first
  await interact("severo", [0], 1.6);
  expect((await has("severo_letter_seen")) && (await trust("severo")) === 2, "giving Severo Celestina's letter changes what he says, and his trust");
  await playing();
  await interact("severo", [], 1.6);
  expect(await has("severo_drawer"), "Severo explains the lecterns and the loom");
  await playing();
  for (const [x, notes, flag] of [
    [-5, [5, 4, 3, 4, 5, 6], "lectern_1"],
    [0, [6, 5, 4, 5, 6, 7], "lectern_2"],
    [5, [3, 4, 5, 4, 3, 1], "lectern_3"],
  ]) {
    await teleport(x, 0, -4.6, Math.PI);
    await raiseGuitar();
    await playNotes(notes);
    await page.waitForFunction((f) => window.__SBMB.state().flags.includes(f), flag, { timeout: 20000 }).catch(() => undefined);
    await playing();
    expect(await has(flag), `lectern answers its variation (${flag})`);
  }
  await walkTo(0, -12.8, 0.4, { label: "up the dais ramp" });
  expect(Math.abs((await P()).y - 0.6) < 0.15, "ramp onto the dais", `y=${(await P()).y.toFixed(2)}`);
  await interact("archive_loom", [], 1.0);
  expect((await mode()) === "arrange", "the archive loom opens");
  for (let i = 0; i < 6 && (await mode()) === "arrange"; i++) {
    await page.keyboard.press("KeyH");
    await wait(400);
  }
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Celestina's night", 30000);
  await shot("c19_celestina_memory");
  await converse([0]);
  expect((await has("celestina_restored")) && (await knows("celestina_motif")) && (await holds("memory_last_page")), "hints alone can finish a loom; Celestina's whole motif learned");
  await walkTo(-2.3, -14.0, 0.4, { label: "round the loom" });
  await walkTo(-2.3, -16.4, 0.4, { label: "behind the loom" });
  await walkTo(0, -19.6, 0.4, { label: "to the last door" });
  await raiseGuitar();
  await playNotes([3, 2, 1, 2, 3, 6, 7, 6]);
  await waitFor(() => window.__SBMB.state().flags.includes("part2_complete"), "the last door opens", 20000);
  await wait(2500);
  await shot("c20_last_door");
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Severo's farewell", 30000);
  await converse();
  expect((await has("part2_complete")) && (await has("severo_joins")), "Part Two complete; Severo's trust decides that he comes along");

  // ------------------------------------------------------------------ save / continue
  await playing();
  const before = await S();
  await page.keyboard.press("Escape");
  await wait(300);
  await page.click("#menu button:has-text('Save Game')");
  await wait(300);
  await page.reload();
  await waitFor(() => window.__SBMB && window.__SBMB.mode() === "title", "title after reload", 120000);
  await page.click('[data-test="continue"]');
  await waitFor(() => window.__SBMB.mode() === "playing", "continued game", 30000);
  const after = await S();
  expect(
    after.scene === "archive" && JSON.stringify(after.trust) === JSON.stringify(before.trust) && after.flags.length === before.flags.length && after.inventory.join() === before.inventory.join() && after.trustLog.length === before.trustLog.length,
    "save restores district, flags, items, songs and relationships",
    JSON.stringify(after.trust),
  );
  expect((await page.locator("#notebar .note-btn").count()) === 7 && (await page.evaluate(() => window.__SBMB.state().flags.includes("seven_strings"))), "seven strings survive a reload");
  await page.keyboard.press("Tab");
  await wait(300);
  await page.click('#journal button:has-text("People")');
  await wait(200);
  await shot("c21_journal_people");
  await page.click('#journal button:has-text("Map")');
  await wait(200);
  await shot("c22_journal_map");
  await page.keyboard.press("Tab");
} catch (e) {
  fail("exception", e.stack || String(e));
  await shot("zz_city_exception").catch(() => undefined);
}

await h.finish();
