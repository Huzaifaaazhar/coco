import * as THREE from "three";
import { Player } from "./actors/player";
import { addGuitarStrings } from "./actors/props";
import { Npc } from "./actors/npc";
import { Palette } from "./config/palette";
import { Input, keyLabel, type Action } from "./core/input";
import { DIALOGUES } from "./data/dialogues";
import { ITEMS, PEOPLE } from "./data/items";
import { MELODIES } from "./data/melodies";
import { QUESTS } from "./data/quests";
import { ARRANGEMENTS, CHARTS, type ArrangementDef, type ChartDef } from "./data/puzzles";
import { PLACES, routeVia } from "./data/world";
import { Assets, CHARACTER_IDS } from "./engine/assets";
import { AudioEngine, type Timbre } from "./engine/audio";
import { CAMERA_PROFILES, CameraRig } from "./engine/cameraRig";
import { Renderer } from "./engine/renderer";
import { glowTexture, petalTexture } from "./engine/textures";
import { buildAfterlife } from "./scenes/afterlife";
import { buildArchive } from "./scenes/archive";
import { buildBridges } from "./scenes/bridges";
import { buildGarden } from "./scenes/garden";
import { buildMarket } from "./scenes/market";
import { buildPlaza } from "./scenes/plaza";
import { buildHome } from "./scenes/home";
import { buildStreet } from "./scenes/street";
import { buildQuiet } from "./scenes/quiet";
import { ENDINGS, epilogue, loadProfile, memoryTally, recordEnding, resolveEnding, saveProfile, type EndingId } from "./systems/endings";
import { questStatus } from "./systems/quests";
import { PetalDrift } from "./engine/decor";
import { Storybook, type Page } from "./ui/storybook";
import type { GameContext, GameScene, Interactable, MusicTarget } from "./scenes/types";
import { Arrangement } from "./systems/arrangement";
import { check } from "./systems/conditions";
import { DialogueRunner, type DialogueView } from "./systems/dialogue";
import { MelodyLesson, NoteBuffer, type Note } from "./systems/melody";
import { currentQuest } from "./systems/quests";
import { RhythmChallenge } from "./systems/rhythm";
import { SaveSystem, browserStore, type Quality, type Settings } from "./systems/save";
import { GameState, emptyState } from "./systems/state";
import { DialogueBox } from "./ui/dialogueBox";
import { Hud, NOTE_COLOURS } from "./ui/hud";
import { Journal } from "./ui/journal";
import { Menus } from "./ui/menus";
import { ArrangementView, RhythmView } from "./ui/puzzles";

type Mode = "loading" | "title" | "playing" | "paused" | "dialogue" | "journal" | "cutscene" | "lesson" | "transition" | "rhythm" | "arrange" | "story";

const SCENES: Record<string, (ctx: GameContext) => GameScene> = {
  home: buildHome,
  street: buildStreet,
  afterlife: buildAfterlife,
  market: buildMarket,
  plaza: buildPlaza,
  garden: buildGarden,
  bridges: buildBridges,
  archive: buildArchive,
  quiet: buildQuiet,
};

/** The characters needed before the first scene can show; the rest load in the background. */
// everyone the home and street scenes need (the title screen builds the street as its backdrop)
/** How far from Nico characters keep their full-detail bodies, per quality preset. */
const LOD_DISTANCE = { low: 6, medium: 11, high: 16 } as const;

const CORE_CHARACTERS = ["nico", "abuela_ines", "don_teo", "paloma", "pilar", "band_trumpet", "band_drum", "street_dancer"] as const;

/** Captions for sounds and music (accessibility option). */
const SOUND_CAPTIONS: Record<string, string> = {
  door: "[a door opens]",
  magic: "[a shimmer of bells]",
  success: "[a bright chord]",
  error: "[a sour note]",
  memory: "[a music box chimes: a memory]",
  trust: "[a warm chord]",
  lift: "[a bell-lift rattles]",
  crank: "[a crank turns]",
  pickup: "[a soft chime]",
  offkey: "[an off-key twang]",
  "track:home": "♪ a tender waltz on a music box",
  "track:street": "♪ a lively street band",
  "track:afterlife": "♪ slow, glittering bells",
  "track:market": "♪ a bustling marimba dance",
  "track:plaza": "♪ a brass-band two-step",
  "track:garden": "♪ a moonlit waltz",
  "track:bridges": "♪ an airy, climbing guitar",
  "track:archive": "♪ low drones and a ticking clock",
  "track:quiet": "♪ near silence; a clock that keeps stopping",
  "track:dawn": "♪ open guitar at first light",
  "track:finale": "♪ the whole song, as a waltz",
  "track:title": "♪ a tender waltz",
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
  private store = browserStore();
  private saves = new SaveSystem(this.store);
  private story: Storybook;
  private charactersReady: Promise<void> = Promise.resolve();
  private lastCaption = "";
  private lastCaptionAt = 0;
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
  private faceLight = new THREE.PointLight(0xffe4c8, 0, 6, 1.6);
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
  private lessonAfter = "teo";
  private rhythmView: RhythmView;
  private arrangeView: ArrangementView;
  private rhythm: RhythmChallenge | null = null;
  private rhythmDef: ChartDef | null = null;
  private rhythmPhase: "ready" | "playing" | "result" = "ready";
  private rhythmTempo = 1;
  private rhythmBeat = -1;
  private arrangement: Arrangement | null = null;
  private arrangeDef: ArrangementDef | null = null;
  private hintKey = "";
  private hintLevel = 0;
  private waypointT = 0;
  private lastPad = false;
  private progressDone = 0;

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
    this.camera.blockers = () => (this.current?.npcs ?? []).filter((n) => n.root.visible).map((n) => n.position);
    this.hud = new Hud(ui);
    this.dialogue = new DialogueBox(ui);
    this.journal = new Journal(ui, this.state);
    this.rhythmView = new RhythmView(ui);
    this.arrangeView = new ArrangementView(ui);
    this.story = new Storybook(ui);
    this.story.onSound = () => this.audio.sfxPlay("ui");
    this.renderer.adaptive = !opts.e2e;
    this.audio.onSound = (k) => this.captionSound(k);
    this.arrangeView.onCheck = () => this.checkArrangement();
    this.arrangeView.onHint = () => this.arrangementHint();
    this.arrangeView.onLeave = () => this.closeArrangement(false);
    this.arrangeView.onChange = () => this.audio.sfxPlay("card");
    this.menus = new Menus(ui, this.settings, this.input, {
      newGame: () => this.newGame(),
      continueGame: () => this.continueGame(),
      finalChoice: () => this.returnToFinalChoice(),
      playOpening: () => void this.playOpening(),
      titleInfo: () => this.titleInfo(),
      pauseInfo: () => this.pauseInfo(),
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
    this.state.events.on("trust", (e) => {
      const name = PEOPLE[e.who]?.name ?? e.who;
      const up = e.delta > 0;
      this.hud.toast(up ? "♥" : "♡", `Trust ${up ? "↑" : "↓"} · ${name}`, e.why, up ? "trust-up" : "trust-down");
      this.audio.sfxPlay(up ? "trust" : "offkey");
    });
    this.state.events.on("flag", ({ flag, value }) => {
      if (flag === "seven_strings" && value) {
        this.applyStrings();
        this.hud.toast("♫", "Guitarrita restrung", "Seven strings: notes 6 and 7");
      }
    });
    this.markerGroup.name = "markers";
    this.fxGroup.name = "fx";
  }

  /**
   * Characters are see-through to the camera arm (so it never snaps in a crowd),
   * which means the lens can end up inside someone: hide anyone whose body is
   * within reach of it, and show them again once the camera moves on.
   */
  private clearLens(npcs: Npc[]): void {
    const c = this.camera.camera.position;
    for (const n of npcs) {
      const p = n.position;
      const dy = c.y - p.y;
      const near = dy > -0.3 && dy < 2.1 && Math.hypot(c.x - p.x, c.z - p.z) < 0.75;
      n.char.model.visible = !near;
    }
  }

  /**
   * A soft key from beside the lens while someone talks, as a film crew would
   * use, so faces read even against bright lanterns and sunset skies. It always
   * exists in the scene (at zero) so the light count never changes mid-scene.
   */
  private updateFaceLight(): void {
    const blend = this.camera.conversationBlend;
    const face = this.camera.conversationTarget;
    this.faceLight.intensity = face ? blend * 3.2 : 0;
    if (face) this.faceLight.position.copy(this.camera.camera.position).lerp(face, 0.4).add(new THREE.Vector3(0, 0.45, 0));
  }

  // ======================================================================= boot
  async boot(): Promise<void> {
    this.menus.setLoading(0.05, "Lighting the candles…");
    // only the family and the street are needed to start; everyone else arrives while the title screen shows
    await this.assets.loadCharacters(CORE_CHARACTERS, (d, t) => this.menus.setLoading(0.05 + 0.85 * (d / t), `Waking the family… ${d}/${t}`));
    this.charactersReady = this.assets.loadCharacters(CHARACTER_IDS).catch((e) => {
      console.error(e);
      this.hud.hint("Some characters could not be loaded. Try reloading the page.", 8);
    });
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
      event: (e) => this.fireEvent(e),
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
    this.menus.showTitle();
    // the title screen sits over a slow orbit of the celebration street
    if (!this.current || this.current.id !== "street") this.loadScene("street", "from_home", true);
    this.audio.setTrack("title");
  }

  private async newGame(): Promise<void> {
    this.audio.unlock();
    this.menus.hideTitle();
    await this.playOpening(false);
    this.saves.clear();
    this.state.load(emptyState());
    await this.goTo("home", "start", true);
  }

  /** The storybook prologue, over the slowly turning street. Skippable. */
  private async playOpening(backToTitle = true): Promise<void> {
    this.menus.hideTitle();
    this.mode = "story";
    const pages: Page[] = [
      {
        kicker: "Songs Beyond the Marigold Bridge",
        text: "Every year, on the night the marigolds bloom, the Calle de las Velas leaves every door open and every candle lit, so the remembered can find their way home.",
      },
      { text: "In Casa Altamar, Abuela Inés keeps an ofrenda for everyone the family has loved. Every frame holds a face — except the one at the very top, which has been fading all year." },
      { text: "The Altamars have a song. Everybody hums it. Nobody remembers who wrote it, or how it ends." },
      { text: "Tonight Nico Altamar — twelve years old, owner of one five-string guitarrita and absolutely no stage experience — is supposed to play at the plaza." },
      { cls: "title-page", title: "He is about to find out how the song ends.", accent: "#FF9A1F" },
    ];
    await this.story.play(pages);
    this.story.hide();
    const p = loadProfile(this.store);
    if (!p.seenOpening) saveProfile(this.store, { ...p, seenOpening: true });
    if (this.mode === "story") {
      this.mode = "title";
      if (backToTitle) this.menus.showTitle();
    }
  }

  private async continueGame(): Promise<void> {
    this.audio.unlock();
    const file = this.saves.load();
    if (!file) {
      this.hud.hint(this.saves.lastLoad === "discarded" ? "Your save couldn't be read, so a new game has started. (The damaged data was set aside, not deleted.)" : "No save found — starting a new game.", 7);
      return this.newGame();
    }
    await this.resumeFrom(file.state);
    this.hud.hint(this.saves.lastLoad === "recovered" ? "Your last save was damaged, so the previous one was loaded instead." : "Welcome back.", this.saves.lastLoad === "recovered" ? 7 : 2.5);
  }

  private async resumeFrom(data: ReturnType<GameState["toJSON"]>, scene?: string, spawn?: string): Promise<void> {
    this.state.load(data);
    this.menus.hideTitle();
    this.menus.closeOverlay();
    const id = scene ?? (data.scene in SCENES ? data.scene : "home");
    const pos = !scene && data.position ? new THREE.Vector3(...data.position) : undefined;
    await this.goTo(id, spawn ?? data.spawn, true, pos, scene ? undefined : data.yaw);
  }

  /** Load the checkpoint written just before the final choice, and put the choice in front of the player again. */
  private async returnToFinalChoice(): Promise<void> {
    this.audio.unlock();
    const cp = this.saves.loadCheckpoint();
    if (!cp) return;
    await this.resumeFrom(cp.state, "quiet", "gate");
    const cel = this.current?.npcs.find((n) => n.id === "celestina");
    this.after(0.4, () => this.talk("final_choice", cel));
  }

  private titleInfo() {
    const file = this.saves.hasSave() ? this.saves.load() : null;
    let save: string | null = null;
    if (file) {
      const st = new GameState(file.state);
      const q = currentQuest(QUESTS, st, file.state.scene);
      const where = PLACES[file.state.scene]?.name ?? "";
      const chapter = st.has("game_complete") ? "The song is whole" : q ? q.quest.chapter : where;
      save = `${chapter}${where && !chapter.includes(where) ? ` · ${where}` : ""} — ${formatTime(file.state.playtime)}`;
    }
    return { save, checkpoint: this.saves.loadCheckpoint() !== null, endings: loadProfile(this.store).endings };
  }

  private pauseInfo() {
    const q = currentQuest(QUESTS, this.state, this.current?.id);
    return {
      chapter: q ? `${q.quest.chapter} — ${q.quest.title}` : PLACES[this.current?.id ?? ""]?.name ?? "",
      objective: q?.current?.text ?? this.fallbackObjective()[0],
      optional: this.optionalLeft(),
      playtime: formatTime(this.state.playtime),
    };
  }

  /** Optional objectives still open in quests that have started. */
  private optionalLeft(): number {
    let n = 0;
    for (const q of QUESTS) {
      const s = questStatus(q, this.state);
      if (!s.active) continue;
      if (q.id === "quiet" && s.complete) continue;
      n += q.objectives.filter((o) => o.optional && !s.doneIds.includes(o.id)).length;
    }
    return n;
  }

  private fallbackObjective(): [string, string] {
    if (this.state.has("game_complete")) return ["The song is whole. Wander as long as you like — or start again for another ending.", "Songs Beyond the Marigold Bridge"];
    if (this.state.has("chapter1_complete")) return ["Explore the City of the Remembered", "The City of the Remembered awaits"];
    return ["Explore", "Casa Altamar"];
  }

  private captionSound(kind: string): void {
    if (!this.settings.captions || !this.isInGame()) return;
    const text = SOUND_CAPTIONS[kind];
    if (!text) return;
    const now = performance.now();
    if (text === this.lastCaption && now - this.lastCaptionAt < 900) return;
    this.lastCaption = text;
    this.lastCaptionAt = now;
    this.hud.caption(text);
  }

  private quitToTitle(): void {
    this.saveNow();
    this.menus.closeOverlay();
    this.closeDialogue(false);
    this.endLesson();
    this.closeRhythm(false);
    this.closeArrangement(false);
    this.player.setMode("free");
    this.showTitle();
  }

  private isInGame(): boolean {
    return this.mode !== "loading" && this.mode !== "title" && !(this.mode === "story" && this.backdrop);
  }

  /** The current scene is only the slowly turning backdrop behind the title screen. */
  private backdrop = false;

  // ======================================================================= scenes
  private async goTo(id: string, spawn: string, fromTitle = false, pos?: THREE.Vector3, yaw?: number): Promise<void> {
    if (this.mode === "transition") return;
    this.mode = "transition";
    this.input.releaseAll();
    this.player.setMode("locked");
    if (!fromTitle) this.audio.sfxPlay("door");
    await this.hud.fadeOut();
    await this.charactersReady;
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
    s.scene.add(this.player.root, this.markerGroup, this.fxGroup, this.faceLight);
    this.renderer.applyMaterialDetail(s.scene);
    Npc.lodDistance = LOD_DISTANCE[this.renderer.quality];
    const spawn = s.spawns[spawnId] ?? Object.values(s.spawns)[0];
    const p = pos ?? spawn.pos;
    const y = yaw ?? spawn.yaw;
    this.player.teleport(p, y);
    this.player.setGuitarVisible(this.state.hasItem("guitarrita"));
    this.applyStrings();
    this.hintKey = "";
    this.player.root.visible = !backdrop;
    this.backdrop = backdrop;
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
    this.renderer.precompile(s.scene, this.camera.camera);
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
    const raw = this.clock.getDelta();
    this.renderer.adapt(raw);
    const dt = Math.min(0.05, raw);
    this.time += dt;
    const s = this.current;
    if (!s) return;
    const playing = this.mode === "playing";
    const inGame = this.isInGame();
    const frozen = this.mode === "paused" || this.mode === "journal";

    this.input.pollGamepad();
    if (this.input.padActive !== this.lastPad) {
      this.lastPad = this.input.padActive;
      this.refreshHud();
    }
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
      dx += this.input.padLook.x * 2.4 * dt * sens;
      dy += this.input.padLook.y * 1.5 * dt * sens * (this.settings.invertY ? -1 : 1);
      if (this.mode === "title" || (this.mode === "story" && this.backdrop)) dx = dt * 0.05;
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
      if (this.mode === "rhythm") this.updateRhythm(dt);

      const target = this.backdrop ? TITLE_FOCUS : this.player.position;
      this.camera.update(dt, target, this.player.yaw, this.player.isMoving, this.time, s.world, this.settings.reduceMotion);
      this.updateFaceLight();
      this.clearLens(s.npcs);
      this.audio.setProximity(s.musicProximity ? s.musicProximity(this.player.position) : 0);

      if (playing) {
        this.updateInteraction();
        this.updateTriggers();
        this.updateMusicTip();
      } else if (this.mode !== "lesson") {
        this.hud.showPrompt(null);
      }
      this.waypointT -= dt;
      if (this.waypointT <= 0) {
        this.waypointT = 0.15;
        this.updateWaypoint();
      }
      // autosave
      this.saveTimer += dt;
      if (inGame && this.dirty && this.saveTimer > 2 && (playing || this.mode === "lesson")) this.saveNow();
    }

    if (this.player) {
      // keep the player (or the person they're talking to) in the focal plane
      const f = this.talkingTo ? this.talkingTo.headPosition : this.player.position.clone().setY(this.player.position.y + 1.1);
      this.renderer.focusDistance = this.camera.camera.position.distanceTo(f);
    }
    this.renderer.render(s.scene, this.camera.camera);
    this.input.endFrame();
  }

  private maxNote(): number {
    return this.state.has("seven_strings") ? 7 : 5;
  }

  /** Note actions pressed this frame (keyboard, or pad when `pad` is true). */
  private notesPressed(pad = true): Note[] {
    const out: Note[] = [];
    for (let n = 1; n <= 7; n++) {
      const a = `note${n}` as Action;
      if (pad ? this.input.pressed(a) : this.input.keyPressed(a)) out.push(n as Note);
    }
    return out;
  }

  private handleGlobalKeys(): void {
    const i = this.input;
    switch (this.mode) {
      case "title":
        // settings, controls, the endings gallery and confirmations open over the title
        if (!this.menus.overlay.hidden) {
          if (i.keyPressed("pause")) this.menus.goBack();
          else this.padNav(this.menus.overlay, () => this.menus.goBack());
        } else this.padNav(this.menus.title, null);
        break;
      case "playing":
        if (i.pressed("pause")) this.pause();
        else if (i.pressed("journal")) this.openJournal();
        else if (i.pressed("instrument")) this.toggleInstrument();
        else if (this.player.mode === "music") {
          for (const n of this.notesPressed()) this.playNote(n);
          if (i.keyPressed("hint")) this.showHint();
        } else if (i.pressed("hint")) this.showHint();
        else if (i.pressed("interact") && this.focused) {
          const f = this.focused;
          this.hud.showPrompt(null);
          f.action();
        }
        break;
      case "lesson":
        for (const n of this.notesPressed()) this.playNote(n);
        if (i.pressed("interact") && this.lesson && (this.lesson.phase === "listen" || this.lesson.phase === "retry")) this.lesson.replay();
        if (i.keyPressed("hint")) this.lessonHint();
        if (i.pressed("pause")) this.endLesson(true);
        break;
      case "rhythm":
        this.rhythmKeys();
        break;
      case "arrange":
        this.arrangeKeys();
        break;
      case "story":
        if (this.story.choosing) this.padNav(this.story.el, null);
        else if (i.pressed("interact") || i.pressed("jump") || i.keyPressed("instrument")) this.story.next();
        else if (i.pressed("pause")) this.story.skip();
        break;
      case "dialogue": {
        const choosing = this.runner?.view().kind === "choices";
        if (choosing) {
          for (const n of this.notesPressed(false)) this.choose(n - 1);
          this.padNav(this.dialogue.el, null);
        } else if (i.pressed("interact") || i.pressed("jump")) this.advanceDialogue();
        if (i.pressed("pause") && !choosing) this.advanceDialogue();
        break;
      }
      case "journal":
        if (i.pressed("journal") || i.keyPressed("pause")) this.closeJournal();
        else this.padNav(this.journal.el, () => this.closeJournal(), true);
        break;
      case "paused":
        if (i.keyPressed("pause") || i.padTapped("Pad9")) {
          if (!this.menus.goBack()) this.resume();
        } else
          this.padNav(this.menus.overlay, () => {
            if (!this.menus.goBack()) this.resume();
          });
        break;
    }
  }

  /**
   * Gamepad navigation for any panel of buttons: D-pad / left stick moves
   * focus, A presses, B goes back. Tabs (role=tab) move with left/right.
   */
  private padNav(root: HTMLElement, back: (() => void) | null, tabs = false): void {
    const i = this.input;
    const up = i.padTapped("Pad12") || i.padTapped("PadLY-");
    const down = i.padTapped("Pad13") || i.padTapped("PadLY+");
    const left = i.padTapped("Pad14") || i.padTapped("PadLX-");
    const right = i.padTapped("Pad15") || i.padTapped("PadLX+");
    if (i.padTapped("Pad1") && back) {
      back();
      return;
    }
    const visible = (e: Element) => (e as HTMLElement).offsetParent !== null && !(e as HTMLButtonElement).disabled;
    const active = document.activeElement as HTMLElement | null;
    if (tabs && (left || right)) {
      const ts = [...root.querySelectorAll("[role=tab]")].filter(visible) as HTMLElement[];
      const cur = ts.findIndex((t) => t.getAttribute("aria-selected") === "true");
      const next = ts[(cur + (right ? 1 : -1) + ts.length) % ts.length];
      next?.click();
      (root.querySelector("[role=tab][aria-selected=true]") as HTMLElement | null)?.focus();
      return;
    }
    const els = [...root.querySelectorAll("button, input, select")].filter(visible) as HTMLElement[];
    if (!els.length) return;
    const idx = active ? els.indexOf(active) : -1;
    if (up || down || (!tabs && (left || right) && !(active instanceof HTMLInputElement))) {
      const d = up || left ? -1 : 1;
      els[idx < 0 ? 0 : (idx + d + els.length) % els.length].focus();
    } else if ((left || right) && active instanceof HTMLInputElement && active.type === "range") {
      active.value = String(Number(active.value) + (right ? 1 : -1) * Number(active.step || 1));
      active.dispatchEvent(new Event("input", { bubbles: true }));
      active.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (i.padTapped("Pad0")) {
      if (idx < 0) els[0].focus();
      else active?.click();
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
    // every ending can be reached from one playthrough: remember the moment before the choice
    if (id === "final_choice" && !this.state.has("final_choice_made")) {
      this.saveNow();
      this.saves.saveCheckpoint(this.state.toJSON());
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
      const memory = v.line.speaker === "Memory";
      document.body.classList.toggle("memory-vision", memory);
      this.dialogue.el.classList.toggle("memory", memory);
      this.dialogue.showLine(v.line, this.key("interact"));
      const npc = this.talkingTo;
      if (npc && v.line.speaker && v.line.speaker === npc.name) {
        npc.emote(v.line.anim);
        npc.char.speak(v.line.text);
      } else if (v.line.speaker === "Nico") {
        if (v.line.anim) this.player.char.playOnce(v.line.anim, "Idle");
        this.player.char.speak(v.line.text);
      }
      this.player.char.lookTarget = npc ? npc.headPosition : null;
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
    document.body.classList.remove("memory-vision");
    this.dialogue.el.classList.remove("memory");
    this.talkingTo?.stopTalking();
    this.talkingTo = null;
    this.player.char.lookTarget = null;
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
      case "finale:homeward":
        void this.goTo("afterlife", "return");
        break;
      case "ending:play":
        void this.playEnding();
        break;
      case "teo:lesson":
        this.startLesson("calling_tune", this.current?.npcs.find((n) => n.id === "teo") ?? null, "teo");
        break;
      default: {
        const [kind, ...rest] = e.split(":");
        if (kind === "lesson") {
          const [melody, npcId, after, timbre] = rest;
          this.startLesson(melody, this.current?.npcs.find((n) => n.id === npcId) ?? null, after, (timbre as Timbre) || "accordion");
        } else if (kind === "rhythm") this.startRhythm(rest[0]);
        else if (kind === "arrange") this.startArrangement(rest[0]);
        else if (kind === "say") this.hud.hint(rest.join(":"), 6);
        else console.warn(`Unhandled dialogue event ${e}`);
      }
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
    this.hud.setProgress(null);
  }

  private applyStrings(): void {
    const n = this.maxNote();
    this.hud.setStrings(n);
    if (n === 7 && this.player) addGuitarStrings(this.player.guitar);
  }

  private playNote(n: Note): void {
    if (n > this.maxNote()) {
      this.hud.hint("Your guitarrita only has five strings. Someone in the City could add more.", 3);
      return;
    }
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
    this.updateProgress(true);
    this.checkMelodies();
  }

  /** How many notes at the end of what was played match the start of `melody`. */
  private matchedPrefix(melody: readonly number[]): number {
    const r = this.notes.recent;
    for (let k = Math.min(melody.length, r.length); k > 0; k--) {
      let ok = true;
      for (let i = 0; i < k; i++) if (r[r.length - k + i] !== melody[i]) ok = false;
      if (ok) return k;
    }
    return 0;
  }

  /** Progress dots for the melody the nearest listening place wants; an off-key note shakes them. */
  private updateProgress(played = false): void {
    if (this.player.mode !== "music" || this.lesson) {
      this.hud.setProgress(null);
      return;
    }
    const t = this.nearbyTargets()[0];
    if (!t) {
      this.hud.setProgress(null);
      this.progressDone = 0;
      return;
    }
    const m = MELODIES[t.melody];
    const known = this.state.knows(t.melody);
    const done = this.matchedPrefix(m.notes);
    if (played && known && done === 0 && this.progressDone > 0) {
      this.hud.shakeProgress();
      this.audio.sfxPlay("offkey");
    }
    this.progressDone = done;
    this.hud.setProgress(m.notes as number[], done, known);
  }

  private nearbyTargets(): MusicTarget[] {
    const p = this.player.position;
    const list = (this.current?.musicTargets ?? []).filter((t) => (t.repeatable || !t.solved()) && Math.hypot(t.position.x - p.x, t.position.z - p.z) <= t.radius && Math.abs(t.position.y - p.y) < (t.heightRange ?? 4));
    // a known tune first, so the dots show something playable
    return list.sort((a, b) => Number(this.state.knows(b.melody)) - Number(this.state.knows(a.melody)));
  }

  private checkMelodies(): void {
    for (const t of this.nearbyTargets()) {
      const m = MELODIES[t.melody];
      if (!m || !this.notes.endsWith(m.notes)) continue;
      this.notes.clear();
      this.hud.setTrail([]);
      this.hud.setProgress(null);
      if (check(t.cond, this.state)) {
        this.audio.sfxPlay("success");
        this.after(0.5, () => {
          if (!t.repeatable) this.lowerInstrument();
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
    const near = this.nearbyTargets();
    this.updateProgress();
    if (near.length) {
      const html = near
        .slice(0, 2)
        .map((t) => {
          const m = MELODIES[t.melody];
          const known = this.state.knows(t.melody);
          const notes = known ? m.notes.map((n) => `<b style="color:${NOTE_COLOURS[n]}">${n}</b>`).join(" ") : "? ? ?";
          return `Something here is listening${known ? ` for <b>${m.name}</b>` : ""}: ${notes}`;
        })
        .join("<br>") + ` · <kbd>${this.key("hint")}</kbd> hint`;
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
  private startLesson(id: string, teacher: Npc | null, after = "teo", timbre: Timbre = "accordion"): void {
    const melody = MELODIES[id];
    if (!melody) return;
    this.mode = "lesson";
    this.lessonTeacher = teacher;
    this.lessonAfter = after;
    this.player.setMode("music");
    this.hud.showNotebar(true, this.settings.bindings);
    this.hud.setNoteTip(`Listen, then repeat · <kbd>${this.key("interact")}</kbd> hear it again · <kbd>${this.key("hint")}</kbd> hint · <kbd>${this.key("pause")}</kbd> stop`);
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
        this.audio.note(n, timbre, 0.5);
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
    const after = this.lessonAfter;
    if (teacher) {
      teacher.char.playOnce("Cheer", "Play", 1);
      this.after(1.0, () => this.talk(after, teacher));
    } else if (after) this.after(1.0, () => this.talk(after));
  }

  private endLesson(cancelled = false): void {
    if (!this.lesson) return;
    const who = this.lessonTeacher?.name ?? "your teacher";
    this.lesson = null;
    this.hud.hideLesson();
    this.hud.demoNote(null);
    this.hud.expectNote(null);
    this.lowerInstrument();
    this.camera.setFocus(null);
    this.lessonTeacher = null;
    if (this.mode === "lesson") this.mode = "playing";
    if (cancelled) this.hud.hint(`Talk to ${who} again whenever you're ready for the lesson.`, 4);
  }

  // ======================================================================= hints & compass
  /** Escalating hints: pressing the hint key again for the same problem gives the next, more direct one. */
  private showHint(): void {
    const list = this.current?.hints?.() ?? [];
    const q = currentQuest(QUESTS, this.state, this.current?.id);
    if (!list.length) {
      const w = q?.current?.where;
      const via = w && this.current && w.scene !== this.current.id ? routeVia(this.current.id, w.scene) : null;
      const msg = q?.current ? `${q.current.text}${via ? ` — head for ${PLACES[w!.scene]?.name ?? w!.scene} via ${via}.` : ""}` : `Your journal (<kbd>${this.key("journal")}</kbd>) keeps track of everything you've found.`;
      this.hud.hint(`<b>Hint</b> · ${msg}`, 7);
      return;
    }
    const key = list.join("|");
    this.hintLevel = key === this.hintKey ? Math.min(this.hintLevel + 1, list.length - 1) : 0;
    this.hintKey = key;
    const more = this.hintLevel < list.length - 1 ? ` <small>(press <kbd>${this.key("hint")}</kbd> again for more)</small>` : "";
    this.hud.hint(`<b>Hint ${this.hintLevel + 1}/${list.length}</b> · ${list[this.hintLevel]}${more}`, 9);
    this.audio.sfxPlay("ui");
  }

  private lessonHint(): void {
    if (!this.lesson) return;
    const m = this.lesson.melody;
    const i = Math.max(0, this.lesson.expectedIndex);
    const next = m.notes[i];
    if (next !== undefined) this.hud.expectNote(next);
    this.hud.hint(`The tune is <b>${m.notes.join(" · ")}</b>. Next: <b style="color:${NOTE_COLOURS[next ?? 1]}">${next ?? "—"}</b> (<kbd>${this.key(`note${next ?? 1}` as Action)}</kbd>).`, 6);
  }

  /** Point the HUD compass at the current objective, or name the exit toward it. */
  private updateWaypoint(): void {
    const s = this.current;
    if (!s || !this.isInGame() || this.mode === "title" || this.mode === "transition") {
      this.hud.setWaypoint(null);
      return;
    }
    const q = currentQuest(QUESTS, this.state, s.id);
    const w = q?.current?.where;
    if (!w) {
      this.hud.setWaypoint(null);
      return;
    }
    if (w.scene !== s.id) {
      const via = routeVia(s.id, w.scene);
      this.hud.setWaypoint(via ? { label: PLACES[w.scene]?.name ?? w.label, via } : null);
      return;
    }
    if (!w.pos) {
      this.hud.setWaypoint({ label: w.label });
      return;
    }
    const p = this.player.position;
    const dx = w.pos[0] - p.x;
    const dz = w.pos[2] - p.z;
    const dist = Math.hypot(dx, dz, w.pos[1] - p.y);
    if (dist < 2.5) {
      this.hud.setWaypoint({ label: w.label });
      return;
    }
    const y = this.camera.yaw;
    const f = { x: -Math.sin(y), z: -Math.cos(y) };
    const r = { x: Math.cos(y), z: -Math.sin(y) };
    const rel = Math.atan2(dx * r.x + dz * r.z, dx * f.x + dz * f.z);
    const up = w.pos[1] - p.y > 2.5 ? " ↑" : w.pos[1] - p.y < -2.5 ? " ↓" : "";
    this.hud.setWaypoint({ label: w.label + up, angle: rel - Math.PI / 2, dist });
  }

  // ======================================================================= rhythm challenge
  private rhythmAuto = false;

  private startRhythm(id: string): void {
    const def = CHARTS[id];
    if (!def) return console.warn(`No chart ${id}`);
    this.rhythmDef = def;
    this.rhythmTempo = 1;
    this.mode = "rhythm";
    this.input.exitPointerLock();
    if (this.player.hasGuitar) this.player.setMode("music");
    const npc = this.current?.npcs.find((n) => n.id === def.npc);
    if (npc) {
      this.player.face(npc.position);
      this.camera.setFocus(npc.headPosition);
    }
    this.newRhythmRun();
  }

  private newRhythmRun(): void {
    const def = this.rhythmDef!;
    this.rhythm = new RhythmChallenge(def.cues, this.rhythmTempo);
    this.rhythmPhase = "ready";
    this.rhythmBeat = -1;
    this.rhythmView.show(`${def.title}${this.rhythmTempo < 1 ? " · slower" : ""}`, this.rhythm, this.settings.bindings, this.input.padActive);
    this.rhythmView.setStatus(`Pluck each string as its note reaches the line. <kbd>${this.key("interact")}</kbd> count in · <kbd>${this.key("pause")}</kbd> step away`);
  }

  private rhythmKeys(): void {
    const i = this.input;
    const ch = this.rhythm;
    if (!ch) return;
    if (i.pressed("pause")) return this.closeRhythm(false);
    if (this.rhythmPhase === "ready") {
      if (i.pressed("interact")) {
        this.rhythmPhase = "playing";
        this.rhythmView.setStatus("Here we go — one, two, three, four…");
      }
      return;
    }
    if (this.rhythmPhase === "playing") {
      for (const n of this.notesPressed()) {
        this.audio.note(n, "guitar", 0.5);
        this.hud.flashNote(n);
        const r = ch.input(n);
        if (r?.judgement === "wrong") this.audio.sfxPlay("offkey");
      }
      return;
    }
    // result
    const res = ch.result();
    if (res.passed) {
      if (i.pressed("interact")) this.closeRhythm(true);
    } else if (i.pressed("interact")) this.newRhythmRun();
    else if (i.pressed("hint")) {
      this.rhythmTempo = 0.75;
      this.newRhythmRun();
    }
  }

  private updateRhythm(dt: number): void {
    const ch = this.rhythm;
    const def = this.rhythmDef;
    if (!ch || !def || this.rhythmPhase !== "playing") return;
    if (this.rhythmAuto) {
      ch.cues.forEach((c, i) => {
        if (ch.judgement(i) === null && Math.abs(c.t - ch.time) < 0.06) ch.input(c.note);
      });
    }
    ch.update(dt);
    const spb = 60 / (def.bpm * this.rhythmTempo);
    const beat = Math.floor(ch.time / spb);
    if (beat !== this.rhythmBeat) {
      this.rhythmBeat = beat;
      this.audio.note(beat % 4 === 0 ? 1 : 5, "marimba", beat < 4 ? 0.4 : 0.18);
    }
    this.rhythmView.update(ch);
    if (ch.finished) {
      this.rhythmPhase = "result";
      const r = ch.result();
      const pct = Math.round(r.score * 100);
      if (r.passed) {
        this.state.set(def.passFlag);
        this.audio.sfxPlay("success");
        this.rhythmView.setStatus(`¡Bravo! ${pct}% · ${r.perfect} perfect, ${r.hits - r.perfect} good · <kbd>${this.key("interact")}</kbd> take a bow`);
      } else {
        this.audio.sfxPlay("error");
        this.rhythmView.setStatus(
          `${pct}% — the band needs ${Math.round(ch.passMark * 100)}%. <kbd>${this.key("interact")}</kbd> try again · <kbd>${this.key("hint")}</kbd> ask the band to play slower · <kbd>${this.key("pause")}</kbd> step away`,
        );
      }
    }
  }

  private closeRhythm(passed: boolean): void {
    if (!this.rhythmDef) return;
    const def = this.rhythmDef;
    this.rhythmView.hide();
    this.rhythm = null;
    this.rhythmDef = null;
    this.camera.setFocus(null);
    this.lowerInstrument();
    if (this.mode === "rhythm") this.mode = "playing";
    this.player.setMode("free");
    if (passed) {
      this.current?.hooks["band:cheer"]?.();
      const npc = this.current?.npcs.find((n) => n.id === def.npc);
      this.after(0.6, () => this.talk(def.after, npc));
    } else if (!this.state.has(def.passFlag)) this.hud.hint("Talk to the bandleader whenever you want another go.", 4);
    this.refreshHud();
  }

  // ======================================================================= memory loom
  private startArrangement(id: string): void {
    const def = ARRANGEMENTS[id];
    if (!def) return console.warn(`No arrangement ${id}`);
    const frags = [...def.fragments];
    if (def.bonus && this.state.hasItem(def.bonus.item)) frags.splice(def.bonus.at, 0, def.bonus.fragment);
    this.arrangeDef = def;
    this.arrangement = new Arrangement(frags);
    this.mode = "arrange";
    this.player.setMode("locked");
    this.input.exitPointerLock();
    this.lowerInstrument();
    const k = (a: Action) => `<kbd>${this.key(a)}</kbd>`;
    const keys = this.input.padActive
      ? "<kbd>D-pad</kbd> choose · <kbd>A</kbd> pick up / swap · <kbd>X</kbd> check · <kbd>Y</kbd> hint · <kbd>B</kbd> step away"
      : `${k("left")}${k("right")} choose · ${k("interact")} pick up / swap (or click) · ${k("instrument")} check · ${k("hint")} hint · ${k("pause")} step away`;
    this.arrangeView.show(def.title, def.intro, this.arrangement, keys);
    this.audio.sfxPlay("open");
  }

  private arrangeKeys(): void {
    const i = this.input;
    const v = this.arrangeView;
    if (i.keyPressed("pause") || i.padTapped("Pad1")) return this.closeArrangement(false);
    if (i.keyPressed("left") || i.keyPressed("camLeft") || i.padTapped("Pad14") || i.padTapped("PadLX-")) v.move(-1);
    if (i.keyPressed("right") || i.keyPressed("camRight") || i.padTapped("Pad15") || i.padTapped("PadLX+")) v.move(1);
    if (i.keyPressed("interact") || i.keyPressed("jump") || i.padTapped("Pad0")) v.pick();
    if (i.keyPressed("instrument") || i.padTapped("Pad2")) this.checkArrangement();
    if (i.keyPressed("hint") || i.padTapped("Pad3")) this.arrangementHint();
  }

  private checkArrangement(): void {
    const a = this.arrangement;
    if (!a) return;
    const n = a.check();
    this.arrangeView.held = null;
    this.arrangeView.render();
    if (a.solved) {
      this.audio.sfxPlay("memory");
      this.arrangeView.say("The threads pull tight. The memory holds.");
      this.after(1.0, () => this.closeArrangement(true));
    } else {
      this.audio.sfxPlay(n > 0 ? "card" : "offkey");
      const wrong = a.size - n;
      this.arrangeView.say(
        n === 0
          ? "None of them sit right yet. Read the clues at the bottom of each card — they tell the time of day."
          : `${n} of ${a.size} are in their place and lock. ${wrong} still ${wrong === 1 ? "drifts" : "drift"}. Swap the loose cards and check again.${a.checks >= 2 ? " (Stuck? Ask for a hint.)" : ""}`,
      );
    }
  }

  private arrangementHint(): void {
    const a = this.arrangement;
    if (!a) return;
    const slot = a.hint();
    this.arrangeView.held = null;
    this.arrangeView.render();
    if (slot >= 0) {
      this.audio.sfxPlay("card");
      this.arrangeView.say(`"${a.fragmentAt(slot).title}" belongs there — ${a.fragmentAt(slot).clue.toLowerCase()}`);
    }
    if (a.solved) this.checkArrangement();
  }

  private closeArrangement(solved: boolean): void {
    if (!this.arrangeDef) return;
    const def = this.arrangeDef;
    this.arrangeView.hide();
    this.arrangement = null;
    this.arrangeDef = null;
    if (this.mode === "arrange") this.mode = "playing";
    this.player.setMode("free");
    if (solved) {
      this.state.set(`${def.id}_woven`);
      this.fireEvent(def.solvedEvent);
    } else this.hud.hint("You can come back to the loom whenever you like — the clues on the cards won't change.", 5);
    this.refreshHud();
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
    const q = currentQuest(QUESTS, this.state, this.current?.id);
    const [fallback, fallbackTitle] = this.fallbackObjective();
    this.hud.setObjective(q, fallback, this.optionalLeft(), fallbackTitle);
    this.hud.setKeys(this.settings.bindings, this.player.hasGuitar, this.input.padActive);
    const text = q?.current?.text ?? "";
    if (text && text !== this.questText && this.questText) this.audio.sfxPlay("ui");
    this.questText = text;
  }

  // ======================================================================= the ending
  /** Wait on the game clock (respects pause). */
  private wait(seconds: number): Promise<void> {
    return new Promise((r) => this.after(seconds, r));
  }

  private async playEnding(): Promise<void> {
    if (this.state.has("game_complete") || this.mode === "story") return;
    const id: EndingId = resolveEnding(this.state) ?? "leave";
    const e = ENDINGS[id];
    this.state.set("game_complete");
    this.state.set(`ending_${id}`);
    const isNew = recordEnding(this.store, id);
    this.saveNow();
    this.lowerInstrument();
    this.audio.setTrack("finale");
    this.celebrate();
    const focus = this.current?.id === "home" ? new THREE.Vector3(0, 1.9, -3.8) : new THREE.Vector3(0, 2.2, -31);
    this.cinematic(focus, 60);
    await this.wait(3.2);
    this.mode = "story";
    this.hud.setVisible(false);
    this.input.exitPointerLock();
    const cards = epilogue(this.state);
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const pages: Page[] = [
      { kicker: "Ending", title: e.title, text: e.tagline, cls: "title-page", accent: e.colour },
      ...e.beats.map((b): Page => ({ text: b, accent: e.colour })),
      { cls: "closing", title: e.closing, accent: e.colour },
      {
        kicker: "Afterwards",
        cls: "epilogue",
        accent: e.colour,
        html: cards.map(([who, what]) => `<div class="epi"><b>${esc(who)}</b><span>${esc(what)}</span></div>`).join(""),
      },
      {
        kicker: "Songs Beyond the Marigold Bridge",
        cls: "credits",
        accent: e.colour,
        html: [
          "<p><b>An original story</b> about a family song, three generations and one very long night.</p>",
          "<p><b>Characters</b> modelled, rigged and animated procedurally in Blender.</p>",
          "<p><b>World</b> built by hand in three.js. <b>Music and sound</b> synthesised live with the Web Audio API — no recordings.</p>",
          "<p><b>The Altamar family</b> Nico · Abuela Inés · Amalia · Celestina</p>",
          "<p><b>With</b> Don Teo · Paloma · Señora Pilar · Warden Ofelio · Marisol · Lucho · Doña Quica · Maestro Ruperto · Chela · Rosalba · Pita · Archivist Severo · the Quiet Ones</p>",
          "<p class='thanks'>Thank you for playing.</p>",
        ].join(""),
      },
    ];
    await this.story.play(pages);
    const profile = loadProfile(this.store);
    const { found, total } = memoryTally(this.state);
    const buttons = [
      { id: "title", label: "Return to the title screen" },
      { id: "explore", label: "Stay a while (keep exploring)" },
    ];
    const cp = this.saves.loadCheckpoint() !== null;
    if (cp) buttons.push({ id: "again", label: "Return to the final choice" });
    const choice = await this.story.choose(
      {
        kicker: isNew ? "New ending found" : "Ending",
        title: e.title,
        accent: e.colour,
        html: `<p>Endings found: <b>${profile.endings.length} of ${Object.keys(ENDINGS).length}</b>. Memories recovered: <b>${found} of ${total}</b>.</p><p>${profile.endings.length < Object.keys(ENDINGS).length ? (cp ? "Other endings wait behind other choices — and behind how much Amalia trusts you." : "Other endings wait behind other choices.") : "You have found every ending."}</p>`,
      },
      buttons,
    );
    this.story.hide();
    this.camera.setFocus(null);
    this.timers = [];
    if (choice === "title") {
      this.mode = "playing";
      this.quitToTitle();
    } else if (choice === "again") {
      this.mode = "playing";
      this.showTitle();
      await this.returnToFinalChoice();
    } else {
      this.mode = "playing";
      this.player.setMode("free");
      this.hud.setVisible(true);
      this.refreshHud();
    }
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
    if (this.renderer.quality !== s.quality) {
      this.renderer.applyQuality(s.quality);
      if (this.current) this.renderer.applyMaterialDetail(this.current.scene);
      Npc.lodDistance = LOD_DISTANCE[s.quality];
    }
    if (this.current) this.renderer.setBloom(this.current.env.bloom, 0.85);
    this.dialogue.speed = s.textSpeed;
    document.documentElement.style.setProperty("--ui-scale", String(s.uiScale));
    document.documentElement.style.setProperty("--text-scale", String(s.textScale));
    document.body.classList.toggle("reduce-motion", s.reduceMotion);
    document.body.classList.toggle("high-contrast", s.highContrast);
    document.body.classList.toggle("readable-font", s.readableFont);
    PetalDrift.calm = s.reduceMotion;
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
      trust: (who: string) => this.state.trust(who),
      rhythm: () => (this.rhythm ? { phase: this.rhythmPhase, time: this.rhythm.time, tempo: this.rhythmTempo, result: this.rhythm.result(), finished: this.rhythm.finished } : null),
      rhythmAutoplay: (on: boolean) => (this.rhythmAuto = on),
      arrangement: () => (this.arrangement ? { order: [...this.arrangement.order], locked: [...this.arrangement.locked], ids: this.arrangement.fragments.map((f) => f.id), solved: this.arrangement.solved, cursor: this.arrangeView.cursor, held: this.arrangeView.held } : null),
      setPads: (fn: () => (Gamepad | null)[]) => (this.input.getPads = fn),
      padActive: () => this.input.padActive,
      fire: (e: string) => this.fireEvent(e),
      setFlag: (f: string, v = true) => this.state.set(f, v),
      give: (id: string) => this.state.addItem(id),
      learn: (id: string) => this.state.learn(id),
      nearbyTargets: () => this.nearbyTargets().map((t) => t.id),
      waypoint: () => (document.getElementById("waypoint")?.hidden ? null : (document.getElementById("waypoint")?.textContent ?? null)),
      scene3d: () => this.current?.scene,
      renderer3d: () => this.renderer,
      renderInfo: () => ({ ...this.renderer.renderer.info.render, programs: this.renderer.renderer.info.programs?.length ?? 0 }),
      story: () => ({ active: this.story.active, page: this.story.page, choosing: this.story.choosing }),
      storyNext: () => this.story.next(),
      profile: () => loadProfile(this.store),
      saveStatus: () => this.saves.lastLoad,
      ending: () => resolveEnding(this.state),
      npc: (id: string) => {
        const n = this.current?.npcs.find((x) => x.id === id);
        return n ? { x: n.position.x, y: n.position.y, z: n.position.z, visible: n.root.visible } : null;
      },
      audioLevels: () => this.audio.levels,
      camera: () => ({ x: this.camera.camera.position.x, y: this.camera.camera.position.y, z: this.camera.camera.position.z, swing: this.camera.conversationSwing, blockers: this.camera.blockers().length }),
      captions: () => [...document.querySelectorAll("#captions .caption")].map((c) => c.textContent),
      objective: () => document.getElementById("objective")?.innerText ?? "",
      trustSet: (who: string, v: number) => this.state.changeTrust(who, v - this.state.trust(who), "test"),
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

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}
