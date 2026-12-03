import "./ui/styles.css";
import { Game } from "./game";
import type { Quality } from "./systems/save";

const params = new URLSearchParams(location.search);
const q = params.get("quality");
const quality = q === "low" || q === "medium" || q === "high" ? (q as Quality) : undefined;
const e2e = params.has("e2e");

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ui = document.getElementById("ui") as HTMLElement;

function fatal(msg: string): void {
  ui.innerHTML = `<div class="overlay"><div class="panel"><h2>Something went wrong</h2><p>${msg}</p><p>Try reloading the page, or a browser with WebGL 2 support.</p></div></div>`;
}

try {
  const game = new Game(canvas, ui, { quality, e2e });
  (window as unknown as { __SBMB: unknown }).__SBMB = game.debugApi();
  game.boot().catch((e: unknown) => {
    console.error(e);
    fatal(e instanceof Error ? e.message : String(e));
  });
} catch (e) {
  console.error(e);
  fatal(e instanceof Error ? e.message : String(e));
}
