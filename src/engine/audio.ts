import { NOTE_FREQS } from "../data/melodies";

/**
 * All sound is synthesised at runtime with WebAudio — original music and
 * effects, no audio files. Buses: master → music / sfx / ambience.
 */
export type Timbre = "guitar" | "accordion" | "bell" | "musicbox" | "brass" | "marimba";
export type MusicTrack = "home" | "street" | "afterlife" | "title" | "market" | "plaza" | "garden" | "bridges" | "archive" | "quiet" | "dawn" | "finale" | "none";

/** Tempo (seconds per beat) and ambience bed per track. */
const TRACKS: Record<Exclude<MusicTrack, "none">, { spb: number; amb?: { type: BiquadFilterType; freq: number; q: number; gain: number } }> = {
  home: { spb: 60 / 92, amb: { type: "lowpass", freq: 260, q: 0.4, gain: 0.08 } },
  title: { spb: 60 / 84 },
  street: { spb: 60 / 168, amb: { type: "lowpass", freq: 500, q: 0.4, gain: 0.22 } },
  afterlife: { spb: 60 / 76, amb: { type: "bandpass", freq: 700, q: 0.6, gain: 0.18 } },
  market: { spb: 60 / 200, amb: { type: "lowpass", freq: 650, q: 0.5, gain: 0.24 } },
  plaza: { spb: 60 / 116, amb: { type: "lowpass", freq: 520, q: 0.4, gain: 0.2 } },
  garden: { spb: 60 / 72, amb: { type: "bandpass", freq: 2400, q: 0.3, gain: 0.07 } },
  bridges: { spb: 60 / 96, amb: { type: "bandpass", freq: 420, q: 0.7, gain: 0.2 } },
  archive: { spb: 60 / 50, amb: { type: "lowpass", freq: 180, q: 0.5, gain: 0.12 } },
  quiet: { spb: 60 / 54, amb: { type: "lowpass", freq: 900, q: 0.3, gain: 0.05 } },
  dawn: { spb: 60 / 80, amb: { type: "bandpass", freq: 3200, q: 0.4, gain: 0.025 } },
  finale: { spb: 60 / 92 },
};

/** Celestina's motif in MIDI (notes 1..7 → G3 A3 B3 D4 E4 G4 A4). */
const NOTE_MIDI = [0, 55, 57, 59, 62, 64, 67, 69];
const motif = (ns: number[]) => ns.map((n) => (n > 0 ? NOTE_MIDI[n] : -1));

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private amb!: GainNode;
  private musicDuck!: GainNode;
  private pluckCache = new Map<number, AudioBuffer>();
  private noiseBuf: AudioBuffer | null = null;
  private track: MusicTrack = "none";
  private nextBeat = 0;
  private beat = 0;
  private scheduler: number | null = null;
  private ambSource: AudioBufferSourceNode | null = null;
  private ambFilter: BiquadFilterNode | null = null;
  volumes = { master: 0.8, music: 0.7, sfx: 0.8 };
  /** Called for every effect and music change, so the game can caption them. */
  onSound?: (kind: string) => void;
  proximity = 1;

  /** Must be called from a user gesture. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(c.destination);
    this.music = c.createGain();
    this.musicDuck = c.createGain();
    this.music.connect(this.musicDuck).connect(this.master);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    this.amb = c.createGain();
    this.amb.connect(this.master);
    this.applyVolumes();
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.scheduler = window.setInterval(() => this.schedule(), 40);
    if (this.track !== "none") this.startTrack(this.track);
  }

  /** The volume settings in effect (for tests). */
  get levels(): { master: number; music: number; sfx: number } {
    return { ...this.volumes };
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = { master, music, sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.master, t, 0.05);
    this.music.gain.setTargetAtTime(this.volumes.music * 0.55 * this.proximity, t, 0.3);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx, t, 0.05);
    this.amb.gain.setTargetAtTime(this.volumes.sfx * 0.35, t, 0.3);
  }

  /** 0..1 — e.g. louder near the street band. */
  setProximity(p: number): void {
    this.proximity = 0.55 + 0.45 * p;
    if (this.ctx) this.music.gain.setTargetAtTime(this.volumes.music * 0.55 * this.proximity, this.ctx.currentTime, 0.5);
  }

  /** Lower the music while the player performs. */
  duck(on: boolean): void {
    if (!this.ctx) return;
    this.musicDuck.gain.setTargetAtTime(on ? 0.35 : 1, this.ctx.currentTime, 0.25);
  }

  // ------------------------------------------------------------------ voices
  private pluckBuffer(freq: number): AudioBuffer {
    const key = Math.round(freq * 10);
    const hit = this.pluckCache.get(key);
    if (hit) return hit;
    const c = this.ctx!;
    const dur = 2.2;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const out = buf.getChannelData(0);
    const period = Math.max(2, Math.round(c.sampleRate / freq));
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) ring[i] = (Math.random() * 2 - 1) * 0.8;
    let idx = 0;
    for (let i = 0; i < n; i++) {
      const next = (idx + 1) % period;
      const v = (ring[idx] + ring[next]) * 0.5 * 0.996;
      out[i] = ring[idx];
      ring[idx] = v;
      idx = next;
    }
    for (let i = 0; i < 200; i++) out[i] *= i / 200;
    this.pluckCache.set(key, buf);
    return buf;
  }

  private voice(timbre: Timbre, freq: number, when: number, gain: number, dest: AudioNode, dur = 1): void {
    const c = this.ctx!;
    const g = c.createGain();
    g.connect(dest);
    if (timbre === "guitar") {
      const s = c.createBufferSource();
      s.buffer = this.pluckBuffer(freq);
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 3200;
      s.connect(f).connect(g);
      g.gain.setValueAtTime(gain, when);
      s.start(when);
      s.stop(when + 2.2);
      return;
    }
    if (timbre === "accordion") {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 1800;
      f.connect(g);
      for (const det of [-6, 6]) {
        const o = c.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = freq;
        o.detune.value = det;
        o.connect(f);
        o.start(when);
        o.stop(when + dur + 0.1);
      }
      const trem = c.createOscillator();
      const tg = c.createGain();
      trem.frequency.value = 5.5;
      tg.gain.value = gain * 0.15;
      trem.connect(tg).connect(g.gain);
      trem.start(when);
      trem.stop(when + dur + 0.1);
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(gain * 0.35, when + 0.05);
      g.gain.setValueAtTime(gain * 0.35, when + dur - 0.08);
      g.gain.linearRampToValueAtTime(0, when + dur);
      return;
    }
    if (timbre === "brass") {
      // sawtooth through a filter that opens with the attack: a soft, round horn
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.Q.value = 2;
      f.frequency.setValueAtTime(freq * 1.2, when);
      f.frequency.linearRampToValueAtTime(freq * 5, when + 0.06);
      f.frequency.exponentialRampToValueAtTime(freq * 2.2, when + Math.max(0.12, dur));
      f.connect(g);
      for (const det of [-4, 5]) {
        const o = c.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = freq;
        o.detune.value = det;
        o.connect(f);
        o.start(when);
        o.stop(when + dur + 0.12);
      }
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(gain * 0.3, when + 0.04);
      g.gain.setValueAtTime(gain * 0.26, when + Math.max(0.05, dur - 0.06));
      g.gain.linearRampToValueAtTime(0, when + dur + 0.1);
      return;
    }
    // bell / music box / marimba: additive partials with exponential decay
    if (timbre === "marimba") {
      [1, 4.0].forEach((p, i) => {
        const o = c.createOscillator();
        o.type = "sine";
        o.frequency.value = freq * p;
        const pg = c.createGain();
        pg.gain.setValueAtTime(0, when);
        pg.gain.linearRampToValueAtTime(gain * (i ? 0.12 : 0.55), when + 0.004);
        pg.gain.exponentialRampToValueAtTime(0.0001, when + (i ? 0.12 : 0.55));
        o.connect(pg).connect(g);
        o.start(when);
        o.stop(when + 0.6);
      });
      return;
    }
    const partials = timbre === "bell" ? [1, 2.0, 2.76, 5.4] : [1, 3.0];
    const decay = timbre === "bell" ? 2.8 : 0.9;
    partials.forEach((p, i) => {
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.value = freq * p;
      const pg = c.createGain();
      pg.gain.setValueAtTime(0, when);
      pg.gain.linearRampToValueAtTime((gain * (i === 0 ? 0.6 : 0.25)) / (i + 1), when + 0.005);
      pg.gain.exponentialRampToValueAtTime(0.0001, when + decay / (1 + i * 0.6));
      o.connect(pg).connect(g);
      o.start(when);
      o.stop(when + decay + 0.1);
    });
  }

  /** Play one of the guitarrita's notes (or another timbre's version of it). */
  note(n: number, timbre: Timbre = "guitar", gain = 0.5): void {
    if (!this.ctx) return;
    const base = NOTE_FREQS[n] ?? 220;
    const freq = timbre === "musicbox" ? base * 4 : timbre === "bell" || timbre === "marimba" ? base * 2 : base;
    this.voice(timbre, freq, this.ctx.currentTime + 0.01, gain, this.sfx, 0.45);
    if (timbre === "guitar") this.voice("guitar", freq * 2, this.ctx.currentTime + 0.012, gain * 0.25, this.sfx);
  }

  // ------------------------------------------------------------------ sfx
  private noise(when: number, dur: number, gain: number, f0: number, f1: number, type: BiquadFilterType = "bandpass", dest?: AudioNode): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, when);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur);
    f.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(f).connect(g).connect(dest ?? this.sfx);
    s.start(when, Math.random());
    s.stop(when + dur + 0.05);
  }

  private tone(when: number, f0: number, f1: number, dur: number, gain: number, type: OscillatorType = "sine"): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, when);
    o.frequency.exponentialRampToValueAtTime(f1, when + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g).connect(this.sfx);
    o.start(when);
    o.stop(when + dur + 0.05);
  }

  sfxPlay(kind: "pickup" | "memory" | "ui" | "step" | "jump" | "land" | "door" | "magic" | "success" | "error" | "open" | "talk" | "lift" | "crank" | "trust" | "card" | "offkey"): void {
    this.onSound?.(kind);
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const v = 1 + (Math.random() - 0.5) * 0.16;
    switch (kind) {
      case "pickup":
        this.tone(t, 880 * v, 1320 * v, 0.12, 0.25);
        this.tone(t + 0.07, 1320 * v, 1760 * v, 0.15, 0.15);
        break;
      case "memory":
        [0, 4, 7, 12].forEach((s, i) => this.voice("musicbox", midi(84 + s), t + i * 0.09, 0.35, this.sfx));
        this.noise(t, 1.2, 0.08, 4000, 9000, "highpass");
        break;
      case "ui":
        this.noise(t, 0.03, 0.15, 2500, 2000);
        break;
      case "step":
        this.noise(t, 0.07, 0.06 * v, 700 * v, 300, "lowpass");
        break;
      case "jump":
        this.noise(t, 0.18, 0.08, 400, 1600);
        break;
      case "land":
        this.noise(t, 0.12, 0.18, 300, 80, "lowpass");
        break;
      case "door":
        this.tone(t, 120, 70, 0.18, 0.3, "triangle");
        this.tone(t + 0.12, 110, 60, 0.2, 0.25, "triangle");
        break;
      case "talk":
        this.tone(t, 420 * v, 380 * v, 0.06, 0.06, "triangle");
        break;
      case "magic":
        this.noise(t, 2.4, 0.18, 300, 6000);
        [0, 4, 7, 11, 14].forEach((s, i) => this.voice("bell", midi(60 + s), t + 0.3 + i * 0.16, 0.25, this.sfx));
        break;
      case "success":
        [0, 4, 7].forEach((s, i) => this.voice("guitar", midi(67 + s), t + i * 0.11, 0.45, this.sfx));
        this.voice("bell", midi(79), t + 0.33, 0.25, this.sfx);
        break;
      case "error":
        this.tone(t, 330, 300, 0.18, 0.12, "triangle");
        this.tone(t + 0.15, 262, 240, 0.25, 0.12, "triangle");
        break;
      case "lift":
        this.noise(t, 1.4, 0.1, 180, 420, "bandpass");
        [0, 7, 12].forEach((s2, i) => this.voice("bell", midi(67 + s2), t + i * 0.2, 0.18, this.sfx));
        break;
      case "crank":
        for (let i = 0; i < 6; i++) this.noise(t + i * 0.09, 0.05, 0.14, 1800, 900, "bandpass");
        this.tone(t + 0.5, 90, 60, 0.4, 0.25, "triangle");
        break;
      case "trust":
        this.voice("marimba", midi(72), t, 0.3, this.sfx);
        this.voice("marimba", midi(79), t + 0.1, 0.25, this.sfx);
        break;
      case "card":
        this.noise(t, 0.08, 0.12, 3000, 1200, "bandpass");
        break;
      case "offkey":
        this.tone(t, 300, 285, 0.12, 0.06, "triangle");
        break;
      case "open":
        [0, 7, 12, 16, 19, 24].forEach((s, i) => this.voice("bell", midi(55 + s), t + i * 0.22, 0.35, this.sfx));
        break;
    }
  }

  // ------------------------------------------------------------------ music
  setTrack(track: MusicTrack): void {
    if (track === this.track) return;
    this.track = track;
    this.onSound?.(`track:${track}`);
    if (this.ctx) this.startTrack(track);
  }

  private startTrack(track: MusicTrack): void {
    const c = this.ctx!;
    this.beat = 0;
    this.nextBeat = c.currentTime + 0.3;
    // ambience bed per track
    this.ambSource?.stop();
    this.ambSource = null;
    const amb = track === "none" ? undefined : TRACKS[track].amb;
    if (!amb) return;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = amb.type;
    f.frequency.value = amb.freq;
    f.Q.value = amb.q;
    const g = c.createGain();
    g.gain.value = amb.gain;
    s.connect(f).connect(g).connect(this.amb);
    s.start();
    this.ambSource = s;
    this.ambFilter = f;
  }

  /** Lookahead step sequencer — original pieces for each area. */
  private schedule(): void {
    const c = this.ctx;
    if (!c || this.track === "none") return;
    if (this.ambFilter && (this.track === "afterlife" || this.track === "bridges")) this.ambFilter.frequency.value = (this.track === "bridges" ? 380 : 600) + Math.sin(c.currentTime * 0.3) * 250;
    const spb = TRACKS[this.track].spb;
    while (this.nextBeat < c.currentTime + 0.25) {
      this.playBeat(this.beat, this.nextBeat, spb);
      this.nextBeat += spb;
      this.beat++;
    }
  }

  private playBeat(b: number, t: number, spb: number): void {
    const m = this.music;
    if (this.track === "market" || this.track === "plaza" || this.track === "garden" || this.track === "bridges" || this.track === "archive" || this.track === "quiet" || this.track === "dawn" || this.track === "finale") {
      this.playDistrict(b, t, spb);
      return;
    }
    // chord progressions (roots in midi), one chord per bar
    if (this.track === "street") {
      // lively 3/4 son: bass on 1, strum on 2 and 3; accordion melody over it
      const prog = [43, 48, 50, 43, 43, 48, 50, 55];
      const bar = Math.floor(b / 3) % prog.length;
      const root = prog[bar];
      const pos = b % 3;
      const third = bar === 2 || bar === 6 ? 4 : 4;
      if (pos === 0) this.voice("guitar", midi(root - 12), t, 0.55, m);
      else {
        [0, third, 7, 12].forEach((s, i) => this.voice("guitar", midi(root + s), t + i * 0.012, 0.14, m));
      }
      const mel = [71, 74, 76, 74, 71, 69, 67, 69, 71, 72, 71, 69, 67, -1, 66, 67, 69, 71, 72, 74, 72, 71, 69, 67];
      const note = mel[b % mel.length];
      if (note > 0 && (Math.floor(b / 24) % 2 === 1 || b % 2 === 0)) this.voice("accordion", midi(note), t, 0.22, m, spb * 0.9);
    } else if (this.track === "afterlife") {
      // slow, glittering 4/4: bell arpeggios over a soft pad
      const prog = [52, 48, 55, 50];
      const bar = Math.floor(b / 4) % prog.length;
      const root = prog[bar];
      const arp = [0, 7, 12, 16, 19, 16, 12, 7];
      this.voice("bell", midi(root + 12 + arp[(b * 2) % 8]), t, 0.12, m);
      this.voice("bell", midi(root + 12 + arp[(b * 2 + 1) % 8]), t + spb / 2, 0.08, m);
      if (b % 4 === 0) {
        this.voice("guitar", midi(root - 12), t, 0.35, m);
        this.voice("accordion", midi(root), t, 0.06, m, spb * 3.8);
        this.voice("accordion", midi(root + 7), t, 0.05, m, spb * 3.8);
      }
    } else if (this.track === "home" || this.track === "title") {
      // tender waltz on music box and guitar — never states Celestina's phrase outright
      const prog = [55, 52, 48, 50];
      const bar = Math.floor(b / 3) % prog.length;
      const root = prog[bar];
      const pos = b % 3;
      if (pos === 0) this.voice("guitar", midi(root - 12), t, 0.3, m);
      else this.voice("guitar", midi(root + (pos === 1 ? 4 : 7)), t, 0.12, m);
      const mel = [79, -1, 76, 74, -1, 76, 72, -1, 71, 74, -1, -1];
      const note = mel[b % mel.length];
      if (note > 0) this.voice("musicbox", midi(note), t, 0.16, m);
    }
  }

  /** Bars of the City districts, each built on Celestina's motif. Set by scenes as the story advances. */
  variation = 0;

  private playDistrict(b: number, t: number, spb: number): void {
    const m = this.music;
    const v = this.variation;
    if (this.track === "market") {
      // bustling 6/8: marimba arpeggios, guitar bass, the luthier's tuning on top once Lucho remembers it
      const prog = [43, 48, 50, 43, 40, 45, 50, 43];
      const bar = Math.floor(b / 6) % prog.length;
      const root = prog[bar];
      const pos = b % 6;
      if (pos === 0 || pos === 3) this.voice("guitar", midi(root - 12 + (pos === 3 ? 7 : 0)), t, 0.4, m);
      const arp = [12, 16, 19, 24, 19, 16];
      this.voice("marimba", midi(root + arp[pos]), t, pos === 0 ? 0.22 : 0.13, m);
      const mel = motif(v >= 1 ? [5, 4, 3, 4, 5, 6, 0, 0, 6, 5, 4, 3] : [3, 0, 2, 1, 0, 2, 3, 0, 0, 0, 0, 0]);
      const note = mel[b % 12];
      if (note > 0 && Math.floor(b / 12) % 2 === 1) this.voice("accordion", midi(note + 12), t, 0.16, m, spb * 2.6);
    } else if (this.track === "plaza") {
      // brass-band two-step: tuba on 1, guitar chop on 2, trumpet answer when Chela is back
      const prog = [43, 50, 43, 48, 43, 50, 48, 43];
      const bar = Math.floor(b / 2) % prog.length;
      const root = prog[bar];
      if (b % 2 === 0) this.voice("brass", midi(root - 12), t, 0.5, m, spb * 0.8);
      else [0, 4, 7].forEach((s2, i) => this.voice("guitar", midi(root + 12 + s2), t + i * 0.01, 0.12, m));
      this.voice("marimba", midi(root + 24 + (b % 4 === 3 ? 7 : 4)), t + spb / 2, 0.05, m);
      const mel = motif(v >= 2 ? [6, 5, 4, 5, 6, 7, 0, 0] : [3, 2, 1, 2, 3, 0, 0, 0]);
      const note = mel[b % 8];
      if (note > 0 && Math.floor(b / 8) % 2 === 1) this.voice("brass", midi(note + 12), t, 0.22, m, spb * 0.9);
    } else if (this.track === "garden") {
      // slow moonlit waltz on music box; the garden waltz blooms once Rosalba remembers
      const prog = [48, 43, 45, 50];
      const bar = Math.floor(b / 3) % prog.length;
      const root = prog[bar];
      const pos = b % 3;
      if (pos === 0) this.voice("guitar", midi(root - 12), t, 0.28, m);
      else this.voice("bell", midi(root + 12 + (pos === 1 ? 4 : 7)), t, 0.05, m);
      if (pos === 0 && bar % 2 === 0) this.voice("accordion", midi(root), t, 0.04, m, spb * 5.8);
      const mel = motif(v >= 3 ? [3, 0, 4, 5, 0, 4, 3, 0, 1, 0, 0, 0] : [3, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 0]);
      const note = mel[b % 12];
      if (note > 0) this.voice("musicbox", midi(note + 12), t, 0.14, m);
    } else if (this.track === "bridges") {
      // airy 4/4: a plucked ostinato that climbs like the lifts, bells far away
      const prog = [52, 48, 55, 50];
      const bar = Math.floor(b / 4) % prog.length;
      const root = prog[bar];
      const osti = [0, 7, 12, 7, 14, 7, 12, 7];
      this.voice("guitar", midi(root + osti[(b * 2) % 8]), t, 0.13, m);
      this.voice("guitar", midi(root + osti[(b * 2 + 1) % 8]), t + spb / 2, 0.09, m);
      if (b % 4 === 0) this.voice("guitar", midi(root - 12), t, 0.3, m);
      if (b % 8 === 6) this.voice("bell", midi(NOTE_MIDI[1 + ((b >> 3) % 5)] + 24), t, 0.1, m);
    } else if (this.track === "archive") {
      // hush: low drones, a clock, and the motif drifting in fragments
      if (b % 8 === 0) {
        this.voice("accordion", midi(43), t, 0.05, m, spb * 7.6);
        this.voice("accordion", midi(50), t, 0.035, m, spb * 7.6);
      }
      this.noise(t, 0.03, 0.03, 3200, 2400, "bandpass", m);
      const mel = motif([3, 0, 2, 0, 1, 0, 0, 0, 2, 0, 3, 0, 0, 0, 0, 0]);
      const note = mel[b % 16];
      if (note > 0 && Math.floor(b / 16) % 2 === 0) this.voice("musicbox", midi(note + 12), t, 0.1, m);
    } else if (this.track === "quiet") {
      // the Quiet Quarter: a clock that ticks and stops, a muffled drone, and (as things wake) the lullaby.
      // variation counts the woken things (0..3); 4 means mother and daughter have made peace.
      if (v >= 4) {
        const prog = [43, 48, 40, 50];
        const bar = Math.floor(b / 3) % prog.length;
        const root = prog[bar];
        const pos = b % 3;
        if (pos === 0) this.voice("guitar", midi(root - 12), t, 0.3, m);
        else this.voice("guitar", midi(root + (pos === 1 ? 4 : 7)), t, 0.1, m);
        const mel = motif([3, 2, 1, 2, 3, 0, 6, 7, 6, 0, 0, 0, 5, 6, 5, 3, 2, 1, 0, 0, 0, 0, 0, 0]);
        const note = mel[b % 24];
        if (note > 0) this.voice("musicbox", midi(note + 12), t, 0.15, m);
        return;
      }
      if (b % 8 === 0) this.voice("accordion", midi(43), t, 0.03, m, spb * 7.6);
      // the clock: four ticks, then a held breath
      if (b % 8 < 4) this.noise(t, 0.02, 0.025, 2600, 1800, "bandpass", m);
      const lull = motif([5, 0, 6, 0, 5, 0, 3, 0, 2, 0, 1, 0, 0, 0, 0, 0]);
      const note = lull[b % 16];
      if (note > 0 && v >= 1 && Math.floor(b / 16) % (v >= 2 ? 1 : 2) === 0) this.voice(v >= 3 ? "guitar" : "musicbox", midi(note + (v >= 3 ? 0 : 12)), t, 0.07 + v * 0.02, m);
    } else if (this.track === "dawn") {
      // first light over the street: open guitar arpeggios and birds of bell
      const prog = [43, 48, 52, 50];
      const bar = Math.floor(b / 4) % prog.length;
      const root = prog[bar];
      const arp = [0, 7, 12, 16];
      this.voice("guitar", midi(root + arp[b % 4]), t, b % 4 === 0 ? 0.24 : 0.12, m);
      if (b % 4 === 0) this.voice("guitar", midi(root - 12), t, 0.24, m);
      if (b % 16 === 11) this.voice("bell", midi(91 + ((b >> 4) % 3) * 2), t, 0.04, m);
      if (b % 16 === 13) this.voice("bell", midi(88), t, 0.03, m);
    } else if (this.track === "finale") {
      // the whole song as a waltz: three generations in one tune
      const prog = [43, 40, 48, 50, 43, 48, 50, 43];
      const bar = Math.floor(b / 3) % prog.length;
      const root = prog[bar];
      const pos = b % 3;
      if (pos === 0) this.voice("guitar", midi(root - 12), t, 0.36, m);
      else [0, 4, 7].forEach((s2, i) => this.voice("guitar", midi(root + 12 + s2), t + i * 0.012, 0.1, m));
      const mel = motif([3, 2, 1, 2, 3, 0, 6, 7, 6, 0, 0, 0, 5, 6, 5, 3, 2, 1, 0, 0, 0, 0, 0, 0]);
      const note = mel[b % 24];
      if (note > 0) this.voice(Math.floor(b / 24) % 2 ? "accordion" : "musicbox", midi(note + 12), t, 0.18, m, spb * 0.9);
      if (b % 24 === 0) this.voice("bell", midi(79), t, 0.06, m);
    }
  }

  /** Short demonstration phrase (teacher playing, music box, bells). */
  phrase(notes: number[], timbre: Timbre, interval = 0.5, onNote?: (i: number) => void): number {
    if (!this.ctx) {
      notes.forEach((_, i) => onNote && window.setTimeout(() => onNote(i), i * interval * 1000));
      return notes.length * interval;
    }
    notes.forEach((n, i) => {
      window.setTimeout(() => {
        this.note(n, timbre, 0.55);
        onNote?.(i);
      }, i * interval * 1000);
    });
    return notes.length * interval;
  }

  dispose(): void {
    if (this.scheduler) window.clearInterval(this.scheduler);
    void this.ctx?.close();
  }
}
