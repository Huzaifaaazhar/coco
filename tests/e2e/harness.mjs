/**
 * Shared browser harness for the automated playthroughs: starts a production
 * build + preview server (unless BASE_URL is set), opens SwiftShader Chromium
 * and returns helpers that drive the game the way a player would.
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const outDir = path.join(root, "tests/e2e/output");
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

export async function setup() {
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
async function walkTo(x, z, stop = 0.9, { run = false, timeout = 70000, label, until, quiet = false } = {}) {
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
  if (!ok && !quiet) fail(`walk ${label ?? `to (${x},${z})`}`, `stopped at (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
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

async function finish() {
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
}

return { browser, page, consoleErrors, api, S, P, mode, wait, shot, waitFor, walkTo, walkToInteractable, converse, interact, playNotes, raiseGuitar, teleport, pass, fail, expect, finish, base };
}
