import * as THREE from "three";
import { css, Palette } from "../config/palette";

/**
 * Procedural "handmade" textures drawn on canvases at startup: plaster with
 * brush blotches, terracotta tiles, cobbles, wood, papel picado cut-outs.
 * No image files are needed and every colour comes from the palette.
 */

let seed = 1337;
export function rand(): number {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
export function setSeed(s: number): void {
  seed = s;
}

const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

function finish(c: HTMLCanvasElement, repeat = true, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function shade(hex: number, f: number): string {
  const r = Math.min(255, Math.max(0, ((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.max(0, ((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.max(0, (hex & 255) * f));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number): void {
  for (let i = 0; i < n; i++) {
    const v = rand() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`;
    const s = 1 + rand() * 2;
    g.fillRect(rand() * w, rand() * h, s, s);
  }
}

const normalCache = new Map<string, THREE.Texture>();

/**
 * Tangent-space normal map derived from a procedural texture's luminance
 * (brighter = raised), so plaster, cobbles, tiles and wood catch the light
 * with real relief instead of reading as flat colour.
 */
export function normalMapFor(src: THREE.Texture, strength = 2): THREE.Texture | null {
  const img = src.image as HTMLCanvasElement | undefined;
  if (!img || !(img as HTMLCanvasElement).getContext) return null;
  const hit = normalCache.get(src.uuid);
  if (hit) return hit;
  const w = img.width;
  const h = img.height;
  const data = img.getContext("2d")!.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
  // one box-blur pass so the relief reads as form rather than pixel noise
  const bl = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += lum[((y + dy + h) % h) * w + ((x + dx + w) % w)];
      bl[y * w + x] = a / 9;
    }
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const H = (x: number, y: number) => bl[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  g.putImageData(out, 0, 0);
  const t = finish(c, true, false);
  t.repeat.copy(src.repeat);
  normalCache.set(src.uuid, t);
  return t;
}

/** Neutral plaster (tinted by the material colour): soft blotches, brush strokes, hairline cracks. */
export function plasterTexture(): THREE.Texture {
  const key = "plaster";
  if (cache.has(key)) return cache.get(key)!;
  setSeed(11);
  const [c, g] = canvas(512, 512);
  g.fillStyle = "#e9e2d6";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 30 + rand() * 90;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const v = rand() > 0.5 ? 255 : 150;
    grd.addColorStop(0, `rgba(${v},${v},${v - 20},${0.08 + rand() * 0.08})`);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      g.save();
      g.translate(ox, oy);
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.restore();
    }
  }
  g.lineCap = "round";
  for (let i = 0; i < 140; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.03 + rand() * 0.05})`;
    g.lineWidth = 4 + rand() * 10;
    const x = rand() * 512;
    const y = rand() * 512;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 20 + rand() * 30, y + rand() * 10 - 5, x + 40 + rand() * 50, y + rand() * 16 - 8);
    g.stroke();
  }
  g.strokeStyle = "rgba(60,40,30,0.25)";
  g.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    let x = rand() * 512;
    let y = rand() * 512;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += rand() * 20 - 10;
      y += 6 + rand() * 10;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  speckle(g, 512, 512, 5000, 0.12);
  const t = finish(c);
  t.userData.relief = 1.6;
  cache.set(key, t);
  return t;
}

/** Terracotta floor tiles with uneven grout and per-tile colour variation. */
export function tileTexture(): THREE.Texture {
  const key = "tile";
  if (cache.has(key)) return cache.get(key)!;
  setSeed(21);
  const [c, g] = canvas(512, 512);
  g.fillStyle = "#6e4a3a";
  g.fillRect(0, 0, 512, 512);
  const n = 4;
  const s = 512 / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const f = 0.85 + rand() * 0.3;
      g.fillStyle = shade(Palette.terracotta, f);
      g.fillRect(i * s + 4, j * s + 4, s - 8, s - 8);
      const grd = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
      grd.addColorStop(0, "rgba(255,220,180,0.12)");
      grd.addColorStop(1, "rgba(60,20,10,0.15)");
      g.fillStyle = grd;
      g.fillRect(i * s + 4, j * s + 4, s - 8, s - 8);
      if (rand() > 0.6) {
        // painted talavera-style dot on some tiles
        g.fillStyle = css(Palette.teal, 0.5);
        g.beginPath();
        g.arc(i * s + s / 2, j * s + s / 2, 8 + rand() * 6, 0, Math.PI * 2);
        g.fill();
      }
    }
  speckle(g, 512, 512, 6000, 0.15);
  const t = finish(c);
  t.userData.relief = 2.2;
  cache.set(key, t);
  return t;
}

/** Rounded cobblestones for the street. */
export function cobbleTexture(): THREE.Texture {
  const key = "cobble";
  if (cache.has(key)) return cache.get(key)!;
  setSeed(31);
  const [c, g] = canvas(512, 512);
  g.fillStyle = "#2f2734";
  g.fillRect(0, 0, 512, 512);
  const rows = 10;
  const h = 512 / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -h / 2 : 0;
    while (x < 512) {
      const w = h * (0.8 + rand() * 0.6);
      const f = 0.75 + rand() * 0.45;
      const tint = [Palette.cobble, Palette.stone, Palette.stoneDark, Palette.adobe][Math.floor(rand() * 4)];
      g.fillStyle = shade(tint, f * (tint === Palette.adobe ? 0.6 : 1));
      const rr = 10;
      const bx = x + 3;
      const by = r * h + 3;
      const bw = w - 6;
      const bh = h - 6;
      g.beginPath();
      g.roundRect(bx, by, bw, bh, rr);
      g.fill();
      for (const ox of [-512, 512]) {
        g.beginPath();
        g.roundRect(bx + ox, by, bw, bh, rr);
        g.fill();
      }
      const grd = g.createLinearGradient(bx, by, bx, by + bh);
      grd.addColorStop(0, "rgba(255,240,220,0.18)");
      grd.addColorStop(1, "rgba(0,0,0,0.25)");
      g.fillStyle = grd;
      g.beginPath();
      g.roundRect(bx, by, bw, bh, rr);
      g.fill();
      x += w;
    }
  }
  speckle(g, 512, 512, 7000, 0.18);
  const t = finish(c);
  t.userData.relief = 3.0;
  cache.set(key, t);
  return t;
}

/** Wooden planks. */
export function woodTexture(): THREE.Texture {
  const key = "wood";
  if (cache.has(key)) return cache.get(key)!;
  setSeed(41);
  const [c, g] = canvas(256, 512);
  const planks = 4;
  const w = 256 / planks;
  for (let i = 0; i < planks; i++) {
    g.fillStyle = shade(Palette.wood, 0.8 + rand() * 0.35);
    g.fillRect(i * w, 0, w, 512);
    g.strokeStyle = "rgba(40,20,10,0.25)";
    for (let k = 0; k < 14; k++) {
      g.lineWidth = 1 + rand() * 1.5;
      g.beginPath();
      const x = i * w + rand() * w;
      g.moveTo(x, 0);
      g.bezierCurveTo(x + rand() * 10 - 5, 170, x + rand() * 10 - 5, 340, x + rand() * 8 - 4, 512);
      g.stroke();
    }
    g.fillStyle = "rgba(30,15,8,0.6)";
    g.fillRect(i * w, 0, 2, 512);
    g.beginPath();
    g.arc(i * w + w / 2, rand() * 512, 2.5, 0, Math.PI * 2);
    g.fill();
  }
  speckle(g, 256, 512, 2000, 0.12);
  const t = finish(c);
  t.userData.relief = 1.8;
  cache.set(key, t);
  return t;
}

/** Papel picado: tissue paper with symmetric cut-out motifs (alpha channel). */
export function papelTexture(variant: number): THREE.Texture {
  const key = "papel" + variant;
  if (cache.has(key)) return cache.get(key)!;
  setSeed(100 + variant * 7);
  const [c, g] = canvas(128, 160);
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 128, 160);
  g.globalCompositeOperation = "destination-out";
  // scalloped bottom edge
  for (let x = 0; x <= 128; x += 16) {
    g.beginPath();
    g.arc(x, 160, 9, 0, Math.PI * 2);
    g.fill();
  }
  // border of small holes
  for (let x = 12; x < 128; x += 12) {
    g.fillRect(x - 2, 10, 4, 4);
    g.fillRect(x - 2, 136, 4, 4);
  }
  for (let y = 22; y < 136; y += 12) {
    g.fillRect(8, y, 4, 4);
    g.fillRect(116, y, 4, 4);
  }
  const cx = 64;
  const cy = 76;
  const motif = variant % 4;
  if (motif === 0) {
    // flower: ring of petals around a centre
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, 10, 5, a, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
  } else if (motif === 1) {
    // bird with spread wings
    g.beginPath();
    g.moveTo(cx - 40, cy - 10);
    g.quadraticCurveTo(cx - 15, cy - 30, cx, cy);
    g.quadraticCurveTo(cx + 15, cy - 30, cx + 40, cy - 10);
    g.quadraticCurveTo(cx + 15, cy - 5, cx + 4, cy + 22);
    g.lineTo(cx - 4, cy + 22);
    g.quadraticCurveTo(cx - 15, cy - 5, cx - 40, cy - 10);
    g.fill();
  } else if (motif === 2) {
    // guitar
    g.beginPath();
    g.arc(cx, cy + 18, 18, 0, Math.PI * 2);
    g.arc(cx, cy - 4, 13, 0, Math.PI * 2);
    g.fill();
    g.fillRect(cx - 3, cy - 50, 6, 40);
    g.fillRect(cx - 6, cy - 58, 12, 10);
  } else {
    // diamonds and hearts lattice
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const x = cx + i * 28;
        const y = cy + j * 30;
        g.beginPath();
        g.moveTo(x, y - 11);
        g.lineTo(x + 9, y);
        g.lineTo(x, y + 11);
        g.lineTo(x - 9, y);
        g.closePath();
        g.fill();
      }
  }
  // fine slits radiating — the "cut by hand" look
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    g.save();
    g.translate(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46);
    g.rotate(a);
    g.fillRect(-5, -1, 10, 2);
    g.restore();
  }
  const t = finish(c, false);
  cache.set(key, t);
  return t;
}

/** Radial glow sprite (flames, halos, markers). */
export function glowTexture(): THREE.Texture {
  const key = "glow";
  if (cache.has(key)) return cache.get(key)!;
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,0.55)");
  grd.addColorStop(0.6, "rgba(255,255,255,0.12)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = finish(c, false);
  cache.set(key, t);
  return t;
}

/** A single marigold petal silhouette for particles. */
export function petalTexture(): THREE.Texture {
  const key = "petal";
  if (cache.has(key)) return cache.get(key)!;
  const [c, g] = canvas(64, 64);
  const grd = g.createRadialGradient(32, 40, 2, 32, 32, 30);
  grd.addColorStop(0, "#fff1c4");
  grd.addColorStop(0.5, "#ffb13b");
  grd.addColorStop(1, "#ff7a00");
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(32, 4);
  g.bezierCurveTo(56, 16, 52, 50, 32, 60);
  g.bezierCurveTo(12, 50, 8, 16, 32, 4);
  g.fill();
  const t = finish(c, false);
  cache.set(key, t);
  return t;
}

/** Portrait for the ofrenda: a painted silhouette on a tinted background. */
export function portraitTexture(bg: number, figure: number, variant: number, faded = false): THREE.Texture {
  const key = `portrait${bg}-${figure}-${variant}-${faded}`;
  if (cache.has(key)) return cache.get(key)!;
  setSeed(300 + variant);
  const [c, g] = canvas(128, 160);
  const grd = g.createLinearGradient(0, 0, 0, 160);
  grd.addColorStop(0, shade(bg, 1.15));
  grd.addColorStop(1, shade(bg, 0.7));
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 160);
  g.fillStyle = shade(figure, 1);
  g.beginPath();
  g.ellipse(64, 150, 46, 50, 0, Math.PI, 0);
  g.fill();
  g.beginPath();
  g.arc(64, 70, 26, 0, Math.PI * 2);
  g.fill();
  if (variant % 3 === 0) {
    g.fillRect(30, 40, 68, 8); // hat brim
    g.fillRect(46, 22, 36, 22);
  } else if (variant % 3 === 1) {
    g.beginPath();
    g.arc(64, 52, 22, Math.PI, 0);
    g.fill(); // hair bun
    g.beginPath();
    g.arc(64, 34, 10, 0, Math.PI * 2);
    g.fill();
  }
  if (variant % 2 === 0) {
    g.fillStyle = "rgba(20,10,10,0.6)";
    g.fillRect(50, 82, 28, 5); // moustache
  }
  if (faded) {
    g.fillStyle = "rgba(240,225,200,0.82)";
    g.fillRect(0, 0, 128, 160);
    g.strokeStyle = "rgba(120,80,60,0.5)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(64, 78, 10, 0.2, Math.PI - 0.2); // only the smile remains
    g.stroke();
  }
  speckle(g, 128, 160, 900, 0.15);
  const t = finish(c, false);
  cache.set(key, t);
  return t;
}

/** Hand-lettered poster / sign. */
export function signTexture(lines: string[], bg: number, fg: number, w = 256, h = 320): THREE.Texture {
  const key = "sign" + lines.join("|") + bg + fg;
  if (cache.has(key)) return cache.get(key)!;
  const [c, g] = canvas(w, h);
  g.fillStyle = css(bg);
  g.fillRect(0, 0, w, h);
  g.strokeStyle = css(fg);
  g.lineWidth = 6;
  g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = css(fg);
  g.textAlign = "center";
  let y = 60;
  lines.forEach((l, i) => {
    const size = i === 0 ? 34 : 22;
    g.font = `${i === 0 ? "bold " : ""}${size}px Georgia, serif`;
    g.fillText(l, w / 2, y);
    y += size + 14;
  });
  speckle(g, w, h, 1500, 0.15);
  const t = finish(c, false);
  cache.set(key, t);
  return t;
}

/** Vertical gradient used for windows glowing from inside. */
export function windowTexture(): THREE.Texture {
  const key = "window";
  if (cache.has(key)) return cache.get(key)!;
  const [c, g] = canvas(64, 128);
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, "#ffd27a");
  grd.addColorStop(1, "#ff8a3a");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = "rgba(60,30,20,0.85)";
  g.fillRect(29, 0, 6, 128);
  g.fillRect(0, 58, 64, 6);
  g.fillStyle = "rgba(120,50,40,0.35)";
  g.fillRect(4, 70, 22, 50); // silhouettes of furniture behind curtains
  const t = finish(c, false);
  cache.set(key, t);
  return t;
}
