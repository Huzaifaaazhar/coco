import * as THREE from "three";
import { Player } from "./actors/player";
import type { Npc } from "./actors/npc";
import { Palette } from "./config/palette";
import { Input, keyLabel, type Action } from "./core/input";
import { DIALOGUES } from "./data/dialogues";
import { ITEMS } from "./data/items";
import { MELODIES } from "./data/melodies";
import { QUESTS } from "./data/quests";
import { Assets, CHARACTER_IDS } from "./engine/assets";
import { AudioEngine } from "./engine/audio";
import { CAMERA_PROFILES, CameraRig } from "./engine/cameraRig";
import { Renderer } from "./engine/renderer";
import { glowTexture, petalTexture } from "./engine/textures";
import { buildAfterlife } from "./scenes/afterlife";
import { buildHome } from "./scenes/home";
import { buildStreet } from "./scenes/street";
import type { GameContext, GameScene, Interactable, MusicTarget } from "./scenes/types";
import { check } from "./systems/conditions";
import { DialogueRunner, type DialogueView } from "./systems/dialogue";
import { MelodyLesson, NoteBuffer, type Note } from "./systems/melody";
import { currentQuest } from "./systems/quests";
import { SaveSystem, browserStore, type Quality, type Settings } from "./systems/save";
import { GameState, emptyState } from "./systems/state";
import { DialogueBox } from "./ui/dialogueBox";
import { Hud, NOTE_COLOURS } from "./ui/hud";
import { Journal } from "./ui/journal";
import { Menus } from "./ui/menus";

type Mode = "loading" | "title" | "playing" | "paused" | "dialogue" | "journal" | "cutscene" | "lesson" | "transition";

const SCENES: Record<string, (ctx: GameContext) => GameScene> = {
  home: buildHome,
  street: buildStreet,
  afterlife: buildAfterlife,
};

const TITLE_FOCUS = new THREE.Vector3(-1.5, 2.6, -57);

interface Timer {
  at: number;
  fn: () => void;
}

interface Marker {
  sprite: THREE.Sprite;
  target: Interactable;
}

interface NoteFx {
  sprite: THREE.Sprite;
  life: number;
  vel: THREE.Vector3;
}

export interface GameOptions {
  quality?: Quality;
  e2e?: boolean;
}

/**
 * Orchestrates everything: boot, title, scene loading with fades, the frame
 * loop, interaction, dialogue, music mode, lessons, cinematics and saving.
 */
export class Game {
  private renderer: Renderer;
  private input: Input;
  private audio = new AudioEngine();
  private assets = new Assets();
  private saves = new SaveSystem(browserStore());
  private settings: Settings;
  private state = new GameState();
  private hud: Hud;
  private dialogue: DialogueBox;
  private journal: Journal;
  private menus: Menus;
  private camera: CameraRig;
  private player!: Player;
  private current: GameScene | null = null;
  private ctx!: GameContext;
  private mode: Mode = "loading";
  private clock = new THREE.Timer();
  private time = 0;
  private timers: Timer[] = [];
  private markers: Marker[] = [];
  private markerGroup = new THREE.Group();
  private fx: NoteFx[] = [];
  private fxGroup = new THREE.Group();
  private focused: Interactable | null = null;
  private runner: DialogueRunner | null = null;
  private talkingTo: Npc | null = null;
  private pendingEvents: string[] = [];
  private notes = new NoteBuffer(16, 3);
  private lesson: MelodyLesson | null = null;
  private lessonTeacher: Npc | null = null;
  private dirty = false;
  private saveTimer = 0;
  private lockedAt = 0;
  private wasLocked = false;
  private questText = "";

  constructor(
    canvas: HTMLCanvasElement,
    private ui: HTMLElement,
    private opts: GameOptions = {},
  ) {
    this.settings = this.saves.loadSettings();
    if (opts.quality) this.settings.quality = opts.quality;
    this.renderer = new Renderer(canvas, this.settings.quality);
    this.input = new Input(this.settings.bindings, canvas);
    this.camera = new CameraRig(this.renderer.aspect);
    this.hud = new Hud(ui);
    this.dialogue = new DialogueBox(ui);
    this.journal = new Journal(ui, this.state);
    this.menus = new Menus(ui, this.settings, this.input, {
      newGame: () => this.newGame(),
      continueGame: () => this.continueGame(),
      resume: () => this.resume(),
      save: () => {
        this.saveNow();
        this.hud.hint("Game saved.", 2.5);
        this.resume();
      },
      loadLast: () => {
        this.menus.closeOverlay();
        this.continueGame();
      },
      quitToTitle: () => this.quitToTitle(),
      settingsChanged: (s) => this.applySettings(s),
      click: () => {
        this.audio.unlock();
        this.audio.sfxPlay("ui");
      },
    });
    this.hud.setVisible(false);
    this.dialogue.onAdvance = () => this.advanceDialogue();
    this.dialogue.onChoose = (i) => this.choose(i);
    this.dialogue.onBlip = () => this.audio.sfxPlay("talk");
    this.journal.onClose = () => this.closeJournal();
    this.hud.onNoteClick = (n) => {
      if (this.player?.mode === "music") this.playNote(n as Note);
    };
    this.ui.append(this.dialogue.el);
    window.addEventListener("resize", () => this.onResize());
    canvas.addEventListener("click", () => {
      this.audio.unlock();
      if (this.mode === "playing" && !this.opts.e2e) this.input.requestPointerLock();
    });
    document.addEventListener("pointerlockchange", () => {
      const locked = document.pointerLockElement === canvas;
      if (locked) this.lockedAt = performance.now();
      // the browser releases the lock on Esc: treat that as "pause"
      if (!locked && this.wasLocked && this.mode === "playing" && performance.now() - this.lockedAt > 300) this.pause();
      this.wasLocked = locked;
    });
    window.addEventListener("beforeunload", () => {
      if (this.isInGame()) this.saveNow();
    });
    this.applySettings(this.settings, false);
    this.state.events.on("changed", () => (this.dirty = true));
    this.state.events.on("itemAdded", ({ id }) => this.onItemAdded(id));
    this.state.events.on("melodyLearned", ({ id }) => {
      const m = MELODIES[id];
      if (m) {
        this.hud.toast("♫", "Song learned", m.name);
        this.audio.sfxPlay("success");
      }
    });
    this.markerGroup.name = "markers";
    this.fxGroup.name = "fx";
  }

  // ======================================================================= boot
  async boot(): Promise<void> {
    this.menus.setLoading(0.05, "Lighting the candles…");
    await this.assets.loadCharacters(CHARACTER_IDS, (d, t) => this.menus.setLoading(0.05 + 0.85 * (d / t), `Waking the family… ${d}/${t}`));
    this.player = new Player(this.assets.character("nico"), this.audio);
    this.player.onRespawn = () => {
      this.hud.hint("Whoa — careful near the edge!", 3);
      this.camera.addShake(0.1);
    };
    this.ctx = this.makeContext();
    this.menus.setLoading(1, "Ready");
    this.menus.hideLoading();
    this.showTitle();
    this.clock.connect(document);
    this.renderer.renderer.setAnimationLoop((t) => this.frame(t));
  }

  private makeContext(): GameContext {
    return {
      state: this.state,
      audio: this.audio,
      assets: this.assets,
      player: this.player,
      camera: this.camera,
      talk: (id, npc) => this.talk(id, npc),
      hint: (html, s) => this.hud.hint(html, s),
      goTo: (id, spawn) => void this.goTo(id, spawn),
      celebrate: () => this.celebrate(),
      chapterCard: (n, name, line) => this.hud.chapterCard(n, name, line, 4.5),
      key: (a) => this.key(a),
      cinematic: (focus, s, done) => this.cinematic(focus, s, done),
    };
  }

  private key(a: Action): string {
    return keyLabel(this.settings.bindings[a][0]);
  }

  // ======================================================================= title / flow
  private showTitle(): void {
    this.mode = "title";
    this.hud.setVisible(false);
    this.menus.showTitle(this.saves.hasSave());
    // the title screen sits over a slow orbit of the celebration street
    if (!this.current || this.current.id !== "street") this.loadScene("street", "from_home", true);
    this.audio.setTrack("title");
  }

  private async newGame(): Promise<void> {
    this.audio.unlock();
    this.saves.clear();
    this.state.load(emptyState());
    this.menus.hideTitle();
    await this.goTo("home", "start", true);
  }

  private async continueGame(): Promise<void> {
    this.audio.unlock();
    const file = this.saves.load();
    if (!file) {
      this.hud.hint("No save found — starting a new game.", 3);
      return this.newGame();
    }
    this.state.load(file.state);
    this.menus.hideTitle();
    const pos = file.state.position;
    await this.goTo(file.state.scene in SCENES ? file.state.scene : "home", file.state.spawn, true, pos ? new THREE.Vector3(...pos) : undefined, file.state.yaw);
    this.hud.hint("Welcome back.", 2.5);
  }

  private quitToTitle(): void {
    this.saveNow();
    this.menus.closeOverlay();
    this.closeDialogue(false);
    this.endLesson();
    this.player.setMode("free");
    this.showTitle();
  }

  private isInGame(): boolean {
    return this.mode !== "loading" && this.mode !== "title";
  }

  // ======================================================================= scenes
  private async goTo(id: string, spawn: string, fromTitle = false, pos?: THREE.Vector3, yaw?: number): Promise<void> {
    if (this.mode === "transition") return;
    this.mode = "transition";
    this.input.releaseAll();
    this.player.setMode("locked");
    if (!fromTitle) this.audio.sfxPlay("door");
    await this.hud.fadeOut();
    this.loadScene(id, spawn, false, pos, yaw);
    this.hud.setVisible(true);
    this.player.setMode("free");
    this.mode = "playing";
    this.current?.onEnter?.();
    this.refreshHud();
    this.saveNow();
    await this.hud.fadeIn();
  }

  private loadScene(id: string, spawnId: string, backdrop = false, pos?: THREE.Vector3, yaw?: number): void {
    if (this.current) {
      this.current.scene.remove(this.player.root, this.markerGroup, this.fxGroup);
      this.current.dispose();
    }
    this.markers = [];
    this.markerGroup.clear();
    this.fx = [];
    this.fxGroup.clear();
    const s = SCENES[id](this.ctx);
    this.current = s;
    s.scene.add(this.player.root, this.markerGroup, this.fxGroup);
    const spawn = s.spawns[spawnId] ?? Object.values(s.spawns)[0];
    const p = pos ?? spawn.pos;
    const y = yaw ?? spawn.yaw;
    this.player.teleport(p, y);
    this.player.setGuitarVisible(this.state.hasItem("guitarrita"));
    this.player.root.visible = !backdrop;
    this.camera.setProfile(CAMERA_PROFILES[s.env.camera]);
    this.camera.snap(backdrop ? TITLE_FOCUS : p, y + Math.PI);
    this.camera.setFocus(null);
    if (backdrop) {
      this.camera.yaw = 0.25;
      this.camera.pitch = 0.1;
      this.camera.zoom = 1.7;
    } else this.camera.zoom = 1;
    this.renderer.setBloom(s.env.bloom, 0.85);
    this.renderer.renderer.toneMappingExposure = s.env.exposure;
    this.audio.setTrack(backdrop ? "title" : s.env.track);
    for (const it of s.interactables) if (it.marker) this.addMarker(it);
    if (!backdrop) {
      this.state.scene = id;
      this.state.spawn = spawnId;
    }
    this.notes.clear();
    this.hud.setTrail([]);
    for (const t of s.triggers) t.inside = false;
    // warm up: run one update so animated decor is placed before the fade-in
    for (const u of s.updatables) u(0.016, this.time);
  }

  private addMarker(target: Interactable): void {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: petalTexture(), color: new THREE.Color(Palette.marigold).multiplyScalar(1.8), transparent: true, depthWrite: false, depthTest: true }),
    );
    sprite.scale.setScalar(0.42);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(Palette.candle), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    halo.scale.setScalar(2.4);
    sprite.add(halo);
    this.markerGroup.add(sprite);
    this.markers.push({ sprite, target });
  }

  // ======================================================================= frame loop
  private frame(timestamp: number): void {
    this.clock.update(timestamp);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;
    const s = this.current;
    if (!s) return;
    const playing = this.mode === "playing";
    const inGame = this.isInGame();
    const frozen = this.mode === "paused" || this.mode === "journal";

    this.handleGlobalKeys();

    if (!frozen) {
      // timers
      if (this.timers.length) {
        const due = this.timers.filter((t) => t.at <= this.time);
        this.timers = this.timers.filter((t) => t.at > this.time);
        for (const t of due) t.fn();
      }
      // camera orbit
      const sens = this.settings.mouseSensitivity;
      let dx = this.input.mouseDX * 0.0028 * sens;
      let dy = this.input.mouseDY * 0.0022 * sens * (this.settings.invertY ? -1 : 1);
      if (this.input.held("camLeft")) dx -= 1.9 * dt;
      if (this.input.held("camRight")) dx += 1.9 * dt;
      if (this.input.held("camUp")) dy -= 1.1 * dt;
      if (this.input.held("camDown")) dy += 1.1 * dt;
      if (this.mode === "title") dx = dt * 0.05;
      this.camera.orbit(dx, dy, this.time);
      if (this.input.wheel) this.camera.zoom = THREE.MathUtils.clamp(this.camera.zoom + this.input.wheel * 0.08, 0.6, 1.5);

      if (inGame) {
        this.player.update(dt, this.input, this.camera, s.world, s.env.killY);
        this.state.playtime += dt;
      }
      for (const n of s.npcs) n.update(dt, this.player.position);
      for (const u of s.updatables) u(dt, this.time);
      this.updateMarkers(dt);
      this.updateFx(dt);
      if (this.mode === "dialogue") this.dialogue.update(dt);
      if (this.lesson) this.lesson.update(dt);

      const target = this.mode === "title" ? TITLE_FOCUS : this.player.position;
      this.camera.update(dt, target, this.player.yaw, this.player.isMoving, this.time, s.world, this.settings.reduceMotion);
      this.audio.setProximity(s.musicProximity ? s.musicProximity(this.player.position) : 0);

      if (playing) {
        this.updateInteraction();
        this.updateTriggers();
        this.updateMusicTip();
      } else if (this.mode !== "lesson") {
        this.hud.showPrompt(null);
      }
      // autosave
      this.saveTimer += dt;
      if (inGame && this.dirty && this.saveTimer > 2 && (playing || this.mode === "lesson")) this.saveNow();
    }

    this.renderer.render(s.scene, this.camera.camera);
    this.input.endFrame();
  }

  private handleGlobalKeys(): void {
    const i = this.input;
    switch (this.mode) {
      case "playing":
        if (i.pressed("pause")) this.pause();
        else if (i.pressed("journal")) this.openJournal();
        else if (i.pressed("instrument")) this.toggleInstrument();
        else if (this.player.mode === "music") {
          for (let n = 1; n <= 5; n++) if (i.pressed(`note${n}` as Action)) this.playNote(n as Note);
        } else if (i.pressed("interact") && this.focused) {
          const f = this.focused;
          this.hud.showPrompt(null);
          f.action();
        }
        break;
      case "lesson":
        for (let n = 1; n <= 5; n++) if (i.pressed(`note${n}` as Action)) this.playNote(n as Note);
        if (i.pressed("interact") && this.lesson && (this.lesson.phase === "listen" || this.lesson.phase === "retry")) this.lesson.replay();
        if (i.pressed("pause")) this.endLesson(true);
        break;
      case "dialogue":
        if (i.pressed("interact") || i.pressed("jump")) this.advanceDialogue();
        for (let n = 1; n <= 5; n++) if (i.pressed(`note${n}` as Action)) this.choose(n - 1);
        if (i.pressed("pause")) this.advanceDialogue();
        break;
      case "journal":
        if (i.pressed("journal") || i.pressed("pause")) this.closeJournal();
        break;
      case "paused":
        if (i.pressed("pause")) {
          if (!this.menus.goBack()) this.resume();
        }
        break;
    }
  }

  // ======================================================================= interaction
  private interactableActive(it: Interactable): boolean {
    return it.enabled ? it.enabled() : true;
  }

  private updateInteraction(): void {
    const s = this.current!;
    const p = this.player.position;
    let best: Interactable | null = null;
    let bestScore = Infinity;
    if (this.player.mode === "free") {
      const fwd = new THREE.Vector3(Math.sin(this.player.yaw), 0, Math.cos(this.player.yaw));
      for (const it of s.interactables) {
        if (!this.interactableActive(it)) continue;
        const dx = it.position.x - p.x;
        const dz = it.position.z - p.z;
        const dy = it.position.y - p.y;
        if (dy > 2.2 || dy < -1.6) continue;
        const d = Math.hypot(dx, dz);
        if (d > it.radius) continue;
        const facing = d > 0.01 ? (dx * fwd.x + dz * fwd.z) / d : 1;
        const score = d - facing * 0.8;
        if (score < bestScore) {
          bestScore = score;
          best = it;
        }
      }
    }
    this.focused = best;
    if (best) this.hud.showPrompt(this.key("interact"), typeof best.label === "function" ? best.label() : best.label);
    else this.hud.showPrompt(null);
  }

  private updateTriggers(): void {
    const p = this.player.position;
    for (const t of this.current!.triggers) {
      const inside = p.x >= t.min.x && p.x <= t.max.x && p.y >= t.min.y && p.y <= t.max.y && p.z >= t.min.z && p.z <= t.max.z;
      if (inside && !t.inside && (!t.enabled || t.enabled())) {
        t.inside = true;
        t.onEnter();
        if (this.mode !== "playing") return;
      } else if (!inside) t.inside = false;
    }
  }

  private updateMarkers(dt: number): void {
    for (const m of this.markers) {
      const it = m.target;
      const on = this.interactableActive(it) && this.mode !== "title";
      m.sprite.visible = on;
      if (!on) continue;
      const base = it.npc ? it.npc.position : it.position;
      const near = this.focused === it;
      m.sprite.position.set(base.x, base.y + (it.marker ?? 2) + Math.sin(this.time * 2.4 + base.x) * 0.08, base.z);
      const target = near ? 0.0 : 0.42;
      const sc = THREE.MathUtils.damp(m.sprite.scale.x, target, 8, dt);
      m.sprite.scale.setScalar(Math.max(0.0001, sc));
      m.sprite.material.rotation = this.time * 0.8;
    }
  }

  // ======================================================================= dialogue
  private talk(id: string, npc?: Npc): void {
    const script = DIALOGUES[id];
    if (!script) {
      console.warn(`No dialogue ${id}`);
      return;
    }
    this.runner = new DialogueRunner(script, this.state, (e) => this.pendingEvents.push(e));
    this.talkingTo = npc ?? null;
    this.mode = "dialogue";
    this.player.setMode("locked");
    this.input.exitPointerLock();
    if (npc) {
      npc.startTalking();
      this.player.face(npc.position);
      this.camera.setFocus(npc.headPosition);
    } else if (this.focused) {
      this.player.face(this.focused.position);
    }
    this.audio.sfxPlay("open");
    this.renderView(this.runner.view());
  }

  private renderView(v: DialogueView): void {
    if (v.kind === "end") {
      this.closeDialogue(true);
      return;
    }
    if (v.kind === "line") {
      this.dialogue.showLine(v.line, this.key("interact"));
      const npc = this.talkingTo;
      if (npc && v.line.speaker && v.line.speaker === npc.name) npc.emote(v.line.anim);
      else if (v.line.speaker === "Nico" && v.line.anim) this.player.char.playOnce(v.line.anim, "Idle");
    } else {
      this.dialogue.showChoices(v.choices);
    }
  }

  private advanceDialogue(): void {
    if (this.mode !== "dialogue" || !this.runner) return;
    if (this.dialogue.skipTyping()) return;
    const v = this.runner.view();
    if (v.kind === "choices") return;
    this.audio.sfxPlay("ui");
    this.renderView(this.runner.advance());
  }

  private choose(i: number): void {
    if (this.mode !== "dialogue" || !this.runner) return;
    const v = this.runner.view();
    if (v.kind !== "choices" || !v.choices[i]) return;
    this.audio.sfxPlay("ui");
    this.renderView(this.runner.choose(i));
  }

  private closeDialogue(runEvents: boolean): void {
    this.dialogue.close();
    this.talkingTo?.stopTalking();
    this.talkingTo = null;
    this.runner = null;
    this.camera.setFocus(null);
    if (this.mode === "dialogue") {
      this.mode = "playing";
      this.player.setMode("free");
    }
    const events = this.pendingEvents;
    this.pendingEvents = [];
    if (runEvents) for (const e of events) this.fireEvent(e);
    this.refreshHud();
    this.dirty = true;
  }

  private fireEvent(e: string): void {
    const sceneHook = this.current?.hooks[e];
    if (sceneHook) return sceneHook();
    switch (e) {
      case "hint:instrument":
        this.hud.hint(`Press <kbd>${this.key("instrument")}</kbd> to raise your guitarrita, then pluck notes with <kbd>${this.key("note1")}</kbd>–<kbd>${this.key("note5")}</kbd>.`, 7);
        break;
      case "hint:play_here":
        this.hud.hint(`Raise your guitarrita here (<kbd>${this.key("instrument")}</kbd>) and play the tune. Your journal (<kbd>${this.key("journal")}</kbd>) lists the songs you know.`, 7);
        break;
      case "teo:lesson":
        this.startLesson("calling_tune", this.current?.npcs.find((n) => n.id === "teo") ?? null);
        break;
      default:
        console.warn(`Unhandled dialogue event ${e}`);
    }
  }

  // ======================================================================= music
  private toggleInstrument(): void {
    if (!this.player.hasGuitar) {
      this.hud.hint("You don't have an instrument yet.", 2.5);
      return;
    }
    const on = this.player.mode !== "music";
    this.player.setMode(on ? "music" : "free");
    this.hud.showNotebar(on, this.settings.bindings);
    this.notes.clear();
    this.hud.setTrail([]);
    if (on) this.updateMusicTip();
  }

  private lowerInstrument(): void {
    if (this.player.mode === "music") this.player.setMode("free");
    this.hud.showNotebar(false);
  }

  private playNote(n: Note): void {
    this.audio.note(n, "guitar", 0.55);
    this.hud.flashNote(n);
    this.spawnNoteFx(n);
    this.player.char.root.userData.strum = this.time;
    if (this.lesson) {
      this.lesson.input(n);
      return;
    }
    this.notes.push(n, this.time);
    this.hud.setTrail(this.notes.recent);
    this.checkMelodies();
  }

  private nearbyTargets(): MusicTarget[] {
    const p = this.player.position;
    return (this.current?.musicTargets ?? []).filter((t) => !t.solved() && Math.hypot(t.position.x - p.x, t.position.z - p.z) <= t.radius && Math.abs(t.position.y - p.y) < 4);
  }

  private checkMelodies(): void {
    for (const t of this.nearbyTargets()) {
      const m = MELODIES[t.melody];
      if (!m || !this.notes.endsWith(m.notes)) continue;
      this.notes.clear();
      this.hud.setTrail([]);
      if (check(t.cond, this.state)) {
        this.audio.sfxPlay("success");
        this.after(0.5, () => {
          this.lowerInstrument();
          t.onSolved();
          this.refreshHud();
          this.dirty = true;
        });
      } else {
        this.audio.sfxPlay("error");
        t.onNotReady?.();
      }
      return;
    }
  }

  private updateMusicTip(): void {
    if (this.player.mode !== "music") return;
    const near = this.nearbyTargets()[0];
    if (near) {
      const m = MELODIES[near.melody];
      const known = this.state.knows(near.melody);
      const notes = known ? m.notes.map((n) => `<b style="color:${NOTE_COLOURS[n]}">${n}</b>`).join(" ") : "? ? ?";
      const html = `Something here is listening${known ? ` for <b>${m.name}</b>` : ""}: ${notes}`;
      if (html !== this.lastTip) this.hud.setNoteTip((this.lastTip = html));
    } else if (this.lastTip) {
      this.lastTip = "";
      this.hud.showNotebar(true, this.settings.bindings);
    }
  }
  private lastTip = "";

  private spawnNoteFx(n: Note): void {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTexture(n), transparent: true, depthWrite: false, color: 0xffffff }));
    const p = this.player.position;
    sprite.position.set(p.x + (Math.random() - 0.5) * 0.4, p.y + 1.3, p.z + (Math.random() - 0.5) * 0.4);
    sprite.scale.setScalar(0.45);
    this.fxGroup.add(sprite);
    this.fx.push({ sprite, life: 1.4, vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.1, (Math.random() - 0.5) * 0.6) });
  }

  private burst(at: THREE.Vector3, count = 24): void {
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: petalTexture(), color: new THREE.Color(i % 3 ? Palette.marigold : Palette.rose).multiplyScalar(1.5), transparent: true, depthWrite: false }));
      sprite.position.copy(at);
      sprite.scale.setScalar(0.22);
      this.fxGroup.add(sprite);
      const a = Math.random() * Math.PI * 2;
      this.fx.push({ sprite, life: 1.6, vel: new THREE.Vector3(Math.cos(a) * 2.2, 2.5 + Math.random() * 2, Math.sin(a) * 2.2) });
    }
  }

  private updateFx(dt: number): void {
    for (const f of this.fx) {
      f.life -= dt;
      f.vel.y -= dt * (f.sprite.material.map === null ? 0 : 1.2);
      f.sprite.position.addScaledVector(f.vel, dt);
      f.sprite.material.opacity = Math.max(0, Math.min(1, f.life));
      f.sprite.material.rotation += dt * 2;
    }
    const dead = this.fx.filter((f) => f.life <= 0);
    for (const d of dead) {
      this.fxGroup.remove(d.sprite);
      d.sprite.material.dispose();
    }
    if (dead.length) this.fx = this.fx.filter((f) => f.life > 0);
  }

  // ======================================================================= lesson
  private startLesson(id: string, teacher: Npc | null): void {
    const melody = MELODIES[id];
    if (!melody) return;
    this.mode = "lesson";
    this.lessonTeacher = teacher;
    this.player.setMode("music");
    this.hud.showNotebar(true, this.settings.bindings);
    this.hud.setNoteTip(`Listen, then repeat · <kbd>${this.key("interact")}</kbd> hear it again · <kbd>${this.key("pause")}</kbd> stop`);
    if (teacher) {
      this.player.face(teacher.position);
      this.camera.setFocus(teacher.headPosition);
      teacher.setBase("Play");
    }
    const notes = melody.notes as number[];
    const show = (status: string, done: number, current: number | null) => this.hud.showLesson(`${teacher?.name ?? "Lesson"} — ${melody.name}`, status, notes, done, current);
    this.lesson = new MelodyLesson(melody, {
      onPhase: (ph) => {
        if (ph === "demo") show("Listen…", 0, null);
        if (ph === "listen") {
          this.hud.demoNote(null);
          this.hud.expectNote(melody.notes[0]);
          show("Your turn — play it back", 0, 0);
        }
        if (ph === "retry") {
          this.hud.expectNote(null);
          show("Not quite — listen once more", 0, null);
        }
        if (ph === "success") {
          this.hud.expectNote(null);
          show("¡Perfecto!", notes.length, null);
          this.after(1.1, () => this.finishLesson(id));
        }
      },
      onDemoNote: (n, i) => {
        this.audio.note(n, "accordion", 0.5);
        this.hud.demoNote(n);
        show("Listen…", i + 1, i);
        this.after(0.35, () => this.hud.demoNote(null));
      },
      onCorrect: (i) => {
        const next = melody.notes[i + 1] ?? null;
        this.hud.expectNote(next);
        show("Your turn — play it back", i + 1, next === null ? null : i + 1);
      },
      onMistake: () => this.audio.sfxPlay("error"),
    }, 0.6, 1.0);
  }

  private finishLesson(id: string): void {
    const teacher = this.lessonTeacher;
    this.endLesson();
    this.state.learn(id);
    this.celebrate();
    if (teacher) {
      teacher.char.playOnce("Cheer", "Play", 1);
      this.after(1.0, () => this.talk("teo", teacher));
    }
  }

  private endLesson(cancelled = false): void {
    if (!this.lesson) return;
    this.lesson = null;
    this.hud.hideLesson();
    this.hud.demoNote(null);
    this.hud.expectNote(null);
    this.lowerInstrument();
    this.camera.setFocus(null);
    this.lessonTeacher = null;
    if (this.mode === "lesson") this.mode = "playing";
    if (cancelled) this.hud.hint("Talk to Don Teo again whenever you're ready for the lesson.", 4);
  }

  // ======================================================================= cinematic & feedback
  private cinematic(focus: THREE.Vector3, seconds: number, done?: () => void): void {
    this.mode = "cutscene";
    this.lowerInstrument();
    this.player.setMode("locked");
    this.camera.setFocus(focus);
    this.hud.showPrompt(null);
    this.after(seconds, () => {
      this.camera.setFocus(null);
      this.player.setMode("free");
      if (this.mode === "cutscene") this.mode = "playing";
      done?.();
      this.refreshHud();
    });
  }

  private celebrate(): void {
    this.player.celebrate();
    this.audio.sfxPlay("success");
    this.burst(this.player.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
  }

  private after(seconds: number, fn: () => void): void {
    this.timers.push({ at: this.time + seconds, fn });
  }

  private onItemAdded(id: string): void {
    const item = ITEMS[id];
    if (!item) return;
    this.hud.toastItem(id);
    this.audio.sfxPlay(item.kind === "memory" ? "memory" : "pickup");
    if (item.kind === "memory" && this.player) this.burst(this.player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 14);
    if (id === "guitarrita") this.player?.setGuitarVisible(true);
    this.refreshHud();
  }

  private refreshHud(): void {
    if (!this.isInGame()) return;
    const q = currentQuest(QUESTS, this.state);
    this.hud.setObjective(q, this.state.has("chapter1_complete") ? "Part One complete — thank you for playing!" : "Explore");
    this.hud.setKeys(this.settings.bindings, this.player.hasGuitar);
    const text = q?.current?.text ?? "";
    if (text && text !== this.questText && this.questText) this.audio.sfxPlay("ui");
    this.questText = text;
  }

  // ======================================================================= menus
  private pause(): void {
    if (this.mode !== "playing") return;
    this.mode = "paused";
    this.input.releaseAll();
    this.input.exitPointerLock();
    this.menus.openPause();
    this.audio.duck(true);
  }

  private resume(): void {
    this.menus.closeOverlay();
    if (this.mode === "paused") this.mode = "playing";
    this.audio.duck(this.player.mode === "music");
    this.clock.reset();
  }

  private openJournal(): void {
    this.mode = "journal";
    this.input.exitPointerLock();
    this.journal.show();
    this.audio.sfxPlay("open");
  }

  private closeJournal(): void {
    this.journal.hide();
    if (this.mode === "journal") this.mode = "playing";
    this.clock.reset();
  }

  private applySettings(s: Settings, persist = true): void {
    this.settings = s;
    this.input.bindings = s.bindings;
    this.audio.setVolumes(s.masterVolume, s.musicVolume, s.sfxVolume);
    if (this.renderer.quality !== s.quality) this.renderer.applyQuality(s.quality);
    if (this.current) this.renderer.setBloom(this.current.env.bloom, 0.85);
    this.dialogue.speed = s.textSpeed;
    document.documentElement.style.setProperty("--ui-scale", String(s.uiScale));
    document.body.classList.toggle("reduce-motion", s.reduceMotion);
    if (this.isInGame()) this.refreshHud();
    if (persist) this.saves.saveSettings(s);
  }

  private saveNow(): void {
    if (!this.isInGame() || !this.current || !this.player) return;
    const p = this.player.position;
    if (this.player.grounded) {
      this.state.position = [p.x, p.y, p.z];
      this.state.yaw = this.player.yaw;
    }
    this.saves.save(this.state.toJSON());
    this.dirty = false;
    this.saveTimer = 0;
  }

  private onResize(): void {
    this.renderer.resize();
    this.camera.camera.aspect = this.renderer.aspect;
    this.camera.camera.updateProjectionMatrix();
  }

  // ======================================================================= test hooks
  /** Read-only snapshot + a few helpers used by the automated playthrough. */
  debugApi() {
    return {
      mode: () => this.mode,
      scene: () => this.current?.id,
      state: () => this.state.toJSON(),
      player: () => ({ x: this.player.position.x, y: this.player.position.y, z: this.player.position.z, yaw: this.player.yaw, mode: this.player.mode, grounded: this.player.grounded }),
      focused: () => this.focused?.id ?? null,
      interactables: () => this.current?.interactables.filter((i) => this.interactableActive(i)).map((i) => ({ id: i.id, x: (i.npc?.position ?? i.position).x, y: i.position.y, z: (i.npc?.position ?? i.position).z })) ?? [],
      teleport: (x: number, y: number, z: number, yaw?: number) => {
        this.player.teleport(new THREE.Vector3(x, y, z), yaw ?? this.player.yaw);
        this.camera.snap(this.player.position, this.player.yaw + Math.PI);
      },
      lesson: () => (this.lesson ? { phase: this.lesson.phase, expected: this.lesson.expectedIndex, t: this.time } : null),
      goTo: (id: string, spawn: string) => this.goTo(id, spawn),
      time: () => this.time,
      cameraYaw: () => this.camera.yaw,
      setCameraYaw: (y: number) => (this.camera.yaw = y),
      renderInfo: () => ({ ...this.renderer.renderer.info.render, programs: this.renderer.renderer.info.programs?.length ?? 0 }),
    };
  }
}

const noteTexCache = new Map<number, THREE.CanvasTexture>();
function noteTexture(n: number): THREE.CanvasTexture {
  let t = noteTexCache.get(n);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = NOTE_COLOURS[n];
  g.shadowColor = NOTE_COLOURS[n];
  g.shadowBlur = 10;
  g.font = "bold 46px Georgia, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(n % 2 ? "♪" : "♫", 32, 34);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  noteTexCache.set(n, t);
  return t;
}
