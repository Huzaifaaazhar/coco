/**
 * Automated playthrough of Part One in a real (headless) browser.
 *
 *   npm run test:e2e              # starts its own vite server
 *   BASE_URL=http://localhost:5173 npm run test:e2e   # use a running server
 *
 * Drives the game through the keyboard the way a player would: walks with
 * WASD (camera-relative), jumps, talks with E, raises the guitarrita with F
 * and plays notes with 1-5. Long street crossings use the debug teleport to
 * keep the run short; every walk that is attempted must arrive, or the test
 * fails. Screenshots go to tests/e2e/output/.
 *
 * Needs Playwright with Chromium (resolved from the environment; the game
 * itself has no dependency on it).
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = path.join(root, "tests/e2e/output");
mkdirSync(outDir, { recursive: true });

const QUALITY = process.env.QUALITY ?? "low";
let base = process.env.BASE_URL;
let server = null;

async function startServer() {
  // test the production bundle (no hot reload can interrupt the run)
  await new Promise((resolve, reject) => {
    const b = spawn("npx", ["vite", "build"], { cwd: root, stdio: "inherit" });
    b.on("exit", (c) => (c === 0 ? resolve() : reject(new Error(`vite build failed (${c})`))));
  });
  server = spawn(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "preview", "--port", "5199", "--strictPort"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("vite did not start")), 30000);
    server.stdout.on("data", (d) => {
      if (String(d).includes("Local:")) {
        clearTimeout(t);
        resolve();
      }
    });
    server.on("exit", (c) => reject(new Error(`vite exited ${c}`)));
  });
  base = "http://localhost:5199";
}

const results = [];
const problems = [];
function pass(name, detail = "") {
  results.push(`PASS  ${name}${detail ? " — " + detail : ""}`);
  console.log(`PASS  ${name}${detail ? " — " + detail : ""}`);
}
function fail(name, detail) {
  problems.push(`${name}: ${detail}`);
  console.log(`FAIL  ${name} — ${detail}`);
}
function expect(cond, name, detail = "") {
  if (cond) pass(name, detail);
  else fail(name, detail || "condition false");
  return cond;
}

if (!base) await startServer();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
const consoleErrors = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
  if (m.type() === "warning" && !m.text().includes("GL Driver") && !m.text().includes("THREE.Clock")) consoleErrors.push("[warn] " + m.text());
});
page.on("pageerror", (e) => consoleErrors.push("[pageerror] " + e.message));

const api = (expr) => page.evaluate(expr);
const S = () => api(() => window.__SBMB.state());
const P = () => api(() => window.__SBMB.player());
const mode = () => api(() => window.__SBMB.mode());
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });

async function waitFor(fn, desc, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn)) return true;
    await wait(100);
  }
  const diag = await page.evaluate(() => ({ mode: window.__SBMB.mode(), scene: window.__SBMB.scene(), lesson: window.__SBMB.lesson(), player: window.__SBMB.player(), focused: window.__SBMB.focused() }));
  fail("wait", `timed out waiting for ${desc} :: ${JSON.stringify(diag)}`);
  return false;
}

/** Walk toward (x,z) holding W, steering by pointing the camera behind the player. */
async function walkTo(x, z, stop = 0.9, { run = false, timeout = 70000, label, until } = {}) {
  const t0 = Date.now();
  let last = await P();
  let lastMoveT = Date.now();
  await page.keyboard.down("KeyW");
  if (run) await page.keyboard.down("ShiftLeft");
  let ok = false;
  try {
    while (Date.now() - t0 < timeout) {
      const p = await P();
      const dx = x - p.x;
      const dz = z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < stop || (until && (await page.evaluate(until)))) {
        ok = true;
        break;
      }
      await page.evaluate((yaw) => window.__SBMB.setCameraYaw(yaw), Math.atan2(-dx, -dz));
      if (Math.hypot(p.x - last.x, p.z - last.z) > 0.05) {
        lastMoveT = Date.now();
        last = p;
      } else if (Date.now() - lastMoveT > 4000) break; // stuck (generous: software rendering can run the game at a quarter speed)
      await wait(50);
    }
  } finally {
    await page.keyboard.up("KeyW");
    if (run) await page.keyboard.up("ShiftLeft");
  }
  await wait(250);
  const p = await P();
  if (!ok) fail(`walk ${label ?? `to (${x},${z})`}`, `stopped at (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
  return ok;
}

async function walkToInteractable(id, stop = 1.1, opts = {}) {
  const it = (await api(() => window.__SBMB.interactables())).find((i) => i.id === id);
  if (!it) return fail(`find ${id}`, "interactable not present/enabled");
  return walkTo(it.x, it.z, stop, { label: id, ...opts });
}

/** Read through a dialogue. `picks` lists choice indexes to use in order. */
async function converse(picks = []) {
  let guard = 0;
  while ((await mode()) === "dialogue" && guard++ < 80) {
    const nChoices = await page.locator("#dialogue .choices button").count();
    if (nChoices > 0) {
      const i = picks.length ? picks.shift() : 0;
      await page.keyboard.press(`Digit${i + 1}`);
    } else {
      await page.keyboard.press("KeyE"); // first press completes the typewriter
      await wait(60);
      if ((await mode()) === "dialogue" && (await page.locator("#dialogue .choices button").count()) === 0) await page.keyboard.press("KeyE");
    }
    await wait(140);
  }
}

async function interact(id, picks = [], stop = 1.1, opts = {}) {
  await walkToInteractable(id, stop, opts);
  const focused = await api(() => window.__SBMB.focused());
  if (focused !== id) {
    fail(`focus ${id}`, `focused=${focused}`);
    return false;
  }
  await page.keyboard.press("KeyE");
  await wait(200);
  await converse(picks);
  return true;
}

async function playNotes(notes, gap = 240) {
  for (const n of notes) {
    await page.keyboard.press(`Digit${n}`);
    await wait(gap);
  }
}

async function raiseGuitar() {
  const p = await P();
  if (p.mode !== "music") await page.keyboard.press("KeyF");
  await wait(250);
}

async function teleport(x, y, z, yaw) {
  await page.evaluate(([x, y, z, yaw]) => window.__SBMB.teleport(x, y, z, yaw), [x, y, z, yaw]);
  await wait(400);
}

try {
  // ------------------------------------------------------------------ boot
  await page.addInitScript(() => localStorage.setItem("sbmb.settings", JSON.stringify({ textSpeed: 0 })));
  await page.goto(`${base}/?quality=${QUALITY}&e2e=1`);
  await waitFor(() => window.__SBMB && window.__SBMB.mode() === "title", "title screen", 120000);
  await wait(800);
  await shot("01_title");
  pass("boot", "title screen shown");

  await page.click('[data-test="new-game"]');
  // the opening storybook: read every page with Next
  await waitFor(() => window.__SBMB.story().active, "opening storybook");
  await wait(600);
  await shot("01b_opening");
  let pages = 0;
  while ((await page.evaluate(() => window.__SBMB.story().active && window.__SBMB.mode() === "story")) && pages < 10) {
    await page.click('[data-test="story-next"]');
    pages++;
    await wait(250);
  }
  expect(pages === 5, "the opening sequence reads through page by page", `${pages} pages`);
  await waitFor(() => window.__SBMB.mode() === "playing" && window.__SBMB.scene() === "home", "home scene");
  await wait(1200);
  await shot("02_home_start");

  // ------------------------------------------------------------------ movement
  const p0 = await P();
  await page.keyboard.down("KeyW");
  await wait(900);
  await page.keyboard.up("KeyW");
  await wait(300);
  const p1 = await P();
  expect(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.8, "walk with W", `moved ${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2)} m`);
  let maxY = 0;
  await page.keyboard.press("Space");
  for (let i = 0; i < 12; i++) {
    maxY = Math.max(maxY, (await P()).y);
    await wait(50);
  }
  await wait(600);
  expect(maxY > 0.4 && (await P()).grounded, "jump and land", `apex ${maxY.toFixed(2)} m`);
  const yaw0 = await api(() => window.__SBMB.cameraYaw());
  await page.keyboard.down("KeyQ");
  await wait(400);
  await page.keyboard.up("KeyQ");
  expect(Math.abs((await api(() => window.__SBMB.cameraYaw())) - yaw0) > 0.2, "camera orbit with Q");

  // ------------------------------------------------------------------ Chapter I: the home
  await interact("abuela", [1, 0]);
  expect((await S()).flags.includes("talked_abuela"), "talk to Abuela Inés");
  await shot("03_abuela");
  await interact("guitar");
  expect((await S()).inventory.includes("guitarrita"), "take the guitarrita");
  await interact("cabinet");
  expect((await S()).inventory.includes("memory_portrait"), "collect a family memory (portrait)");
  await shot("04_memory");
  await interact("music_box");
  await waitFor(() => window.__SBMB.state().melodies.includes("music_box_phrase"), "music box phrase learned", 30000);
  expect((await S()).melodies.includes("music_box_phrase"), "music box teaches Celestina's Phrase");
  await page.keyboard.press("Tab");
  await wait(300);
  expect((await mode()) === "journal", "journal opens");
  await page.click('#journal button:has-text("Memories")');
  await wait(200);
  await shot("05_journal");
  await page.keyboard.press("Tab");
  await wait(200);
  await interact("door");
  await waitFor(() => window.__SBMB.scene() === "street" && window.__SBMB.mode() === "playing", "street scene");
  expect((await api(() => window.__SBMB.scene())) === "street", "door leads to the street");
  await wait(1500);
  await shot("06_street");

  // ------------------------------------------------------------------ Chapter II: the street
  await walkTo(3.0, -5, 1.0, { run: true, label: "down the street" });
  await teleport(1.5, 0, -21.5, Math.PI);
  await interact("teo", [0]);
  expect((await mode()) === "lesson", "Don Teo starts the lesson");
  await shot("07_lesson_demo");
  await waitFor(() => window.__SBMB.lesson()?.phase === "listen", "lesson listen phase", 60000);
  // one deliberate mistake to exercise the retry path
  await page.keyboard.press("Digit5");
  await waitFor(() => window.__SBMB.lesson()?.phase !== "listen", "lesson reacts to a wrong note", 10000);
  expect((await api(() => window.__SBMB.lesson()?.phase)) === "retry", "wrong note → teacher replays the phrase");
  await waitFor(() => window.__SBMB.lesson()?.phase === "listen", "lesson listen after retry", 60000);
  await playNotes([1, 3, 4, 5, 4], 260);
  await shot("08_lesson_done");
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Teo follow-up dialogue", 20000);
  await converse();
  expect((await S()).melodies.includes("calling_tune"), "learn the Calling Tune (musical sequence)");

  await interact("paloma");
  expect((await S()).flags.includes("met_paloma"), "meet Paloma");
  await interact("paloma");
  await raiseGuitar();
  await playNotes([1, 3, 4, 5, 4]);
  await waitFor(() => window.__SBMB.mode() === "dialogue", "Paloma serenade", 20000);
  await shot("09_paloma");
  await converse();
  expect((await S()).inventory.includes("marigold_garland"), "music helps Paloma → garland");

  await teleport(0, 1.6, -72, Math.PI);
  await shot("10_arch_approach");
  await interact("arch");
  expect((await S()).flags.includes("arch_dressed"), "dress the Arco Viejo");
  await raiseGuitar();
  await playNotes([1, 3, 4, 5, 4]);
  await waitFor(() => window.__SBMB.state().flags.includes("arch_awake"), "arch awakens", 15000);
  await wait(2500);
  await shot("11_arch_awake");
  await waitFor(() => window.__SBMB.mode() === "playing", "cinematic ends", 30000);
  expect((await S()).flags.includes("arch_awake"), "music opens the gateway");
  await walkTo(0, -84, 0.5, { label: "through the arch", until: () => window.__SBMB.scene() === "afterlife" || window.__SBMB.mode() === "transition" });
  await waitFor(() => window.__SBMB.scene() === "afterlife" && window.__SBMB.mode() === "playing", "afterlife scene", 20000);
  expect((await api(() => window.__SBMB.scene())) === "afterlife", "reach the first afterlife area");
  await wait(2500);
  await shot("12_afterlife_arrival");

  // ------------------------------------------------------------------ Chapter III: the Petal Landing
  await walkTo(0, 6, 1.0, { run: true, label: "across the bridge" });
  await shot("13_landing");
  await interact("ofelio", [1]);
  expect((await S()).flags.includes("met_ofelio"), "meet Warden Ofelio");
  await interact("marisol");
  expect((await S()).flags.includes("met_marisol"), "meet Marisol");
  await shot("14_marisol");

  // the rooftop climb: real jumps between platforms
  await walkTo(4.0, -4.6, 0.35, { label: "foot of the crates" });
  const climb = [
    [5.0, -5.4, 0.9],
    [6.2, -6.2, 1.8],
    [7.6, -6.6, 2.65],
    [7.9, -8.1, 3.5],
    [10.1, -8.2, 3.5],
    [10.1, -9.4, 4.35],
    [8.6, -9.8, 5.2],
  ];
  let climbed = 0;
  for (const [x, z, top] of climb) {
    const p = await P();
    await page.evaluate((yaw) => window.__SBMB.setCameraYaw(yaw), Math.atan2(-(x - p.x), -(z - p.z)));
    if (top - p.y > 0.2) {
      await page.keyboard.down("KeyW");
      await wait(60);
      await page.keyboard.press("Space");
    } else {
      await page.keyboard.down("KeyW");
    }
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) {
      const q = await P();
      if (Math.hypot(x - q.x, z - q.z) < 0.35) break;
      await page.evaluate((yaw) => window.__SBMB.setCameraYaw(yaw), Math.atan2(-(x - q.x), -(z - q.z)));
      await wait(40);
    }
    await page.keyboard.up("KeyW");
    await wait(500);
    const q = await P();
    if (Math.abs(q.y - top) < 0.15 && q.grounded) climbed++;
    else {
      fail("rooftop climb", `missed platform at (${x},${z}) top ${top}: player at (${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)})`);
      break;
    }
  }
  expect(climbed === climb.length, "climb crates → awning → balconies → roof by jumping", `${climbed}/${climb.length} platforms`);
  if (climbed < climb.length) await teleport(8.0, 5.2, -9.6, 0);
  await shot("15_rooftop");
  await interact("verse", [], 1.2);
  expect((await S()).inventory.includes("song_lost_verse"), "recover the Lost Verse (song fragment)");
  await teleport(7.5, 0, 3.5, Math.PI);
  await interact("marisol");
  const st3 = await S();
  expect(st3.flags.includes("marisol_restored") && st3.melodies.includes("welcome_chime") && st3.inventory.includes("memory_ribbon"), "music helps Marisol → Welcome Chime + ribbon memory");

  // optional shrine
  await walkTo(-7.6, -4.2, 0.6, { label: "shrine" });
  await raiseGuitar();
  await playNotes([3, 2, 1, 2, 3]);
  await waitFor(() => window.__SBMB.state().flags.includes("shrine_awake"), "shrine wakes", 15000);
  await waitFor(() => window.__SBMB.mode() === "playing", "shrine cinematic ends", 30000);
  expect((await S()).flags.includes("shrine_awake"), "music reveals the hidden petal path");
  await shot("16_shrine");
  await teleport(-10.0, 3.6, -10.0, 0);
  await interact("waltz", [], 0.6);
  expect((await S()).inventory.includes("memory_waltz"), "optional memory: the dance card");

  // Bell Gate
  await teleport(0, 0, -9, Math.PI);
  await raiseGuitar();
  await playNotes([5, 4, 3, 1, 2, 3]);
  await waitFor(() => window.__SBMB.state().flags.includes("gate_open"), "gate opens", 15000);
  await wait(2500);
  await shot("17_gate_open");
  await waitFor(() => window.__SBMB.mode() === "playing", "gate cinematic ends", 30000);
  await walkTo(0, -16.4, 0.4, { label: "to the stair" });
  await shot("17b_stair");
  await walkTo(Math.sin(15 * 0.35) * 0.6, -16.7 - 15 * 0.85 - 2.2, 0.8, { label: "up the petal stair", timeout: 40000, until: () => window.__SBMB.state().flags.includes("chapter1_complete") });
  await waitFor(() => window.__SBMB.state().flags.includes("chapter1_complete"), "chapter complete", 10000);
  expect((await S()).flags.includes("chapter1_complete"), "climb the petal stair — Part One complete");
  await wait(2500);
  await shot("18_finale");

  // ------------------------------------------------------------------ save / continue
  await waitFor(() => window.__SBMB.mode() === "playing", "finale cinematic ends", 40000);
  await page.keyboard.press("Escape");
  await wait(300);
  expect((await mode()) === "paused", "pause menu");
  await page.click("#menu button:has-text('Save Game')");
  await wait(300);
  const before = await S();
  await page.reload();
  await waitFor(() => window.__SBMB && window.__SBMB.mode() === "title", "title after reload", 120000);
  expect(!(await page.locator('[data-test="continue"]').isDisabled()), "Continue enabled after reload");
  await page.click('[data-test="continue"]');
  await waitFor(() => window.__SBMB.mode() === "playing", "continued game", 20000);
  const after = await S();
  expect(
    after.scene === "afterlife" && after.flags.length === before.flags.length && after.inventory.join() === before.inventory.join() && after.melodies.join() === before.melodies.join(),
    "save restores scene, flags, items and songs",
    `${after.flags.length} flags, ${after.inventory.length} items, ${after.melodies.length} songs`,
  );
  await wait(1500);
  await shot("19_continued");
} catch (e) {
  fail("exception", e.stack || String(e));
  await shot("zz_exception").catch(() => undefined);
}

const errs = consoleErrors.filter((e) => !e.includes("favicon"));
if (errs.length) fail("console", `${errs.length} errors/warnings:\n  ${errs.slice(0, 15).join("\n  ")}`);
else pass("console", "no errors or warnings");

await browser.close();
server?.kill();
console.log(`\n${results.length} passed, ${problems.length} failed`);
if (problems.length) {
  console.log("\nProblems:\n- " + problems.join("\n- "));
  process.exit(1);
}
