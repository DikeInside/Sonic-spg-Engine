import { baseBiome } from './biome';
import { Camera } from '../engine/camera';
import { PHYS } from '../engine/constants';
import { CharacterId, InputState, Player } from '../engine/player';
import { SeededRandom } from '../engine/rng';
import { TailsSidekick } from '../engine/sidekick';
import type { LevelData } from './levelEmeraldCoast';
import { resetBoss } from './objects';
import type { ObjectUpdateState } from './objectTypes';

/** Punteggio, anelli, vite, tempo e punto di rinascita della partita in corso. */
export interface StageState extends ObjectUpdateState {
  score: number;
  rings: number;
  lives: number;
  nextLifeRings: number;
  timeFrames: number;
  respawnX: number;
  respawnY: number;
  actClear: boolean;
}

/** Stato di partenza di un Act: 3 vite, punteggio 0, anelli a scelta. */
export function freshStageState(level: LevelData, rings = 0): StageState {
  return {
    score: 0,
    rings,
    lives: 3,
    nextLifeRings: 100,
    timeFrames: 0,
    respawnX: level.spawnX,
    respawnY: level.spawnY,
    actClear: false,
  };
}

/** Che partita è: decide come si parte e come si rinasce. */
export interface RunKind {
  superTest?: boolean;
  bossRush?: boolean;
  /** Playtest dell'editor dal cursore (F6) o da un segnapunti (F7), non dall'inizio del livello. */
  fromPoint?: boolean;
}

/** Anelli e fotogrammi di protezione dai colpi con cui si parte e si rinasce. */
export interface RunStart {
  rings: number;
  invulnFrames: number;
}

/**
 * Partenza di una partita. Un playtest da un punto può cominciare addosso a un nemico, con i comandi ancora bloccati dal
 * cartello del titolo: senza anelli si moriva al primo fotogramma, e con i soli anelli si perdevano subito. Perciò dà 10
 * anelli e la stessa protezione che segue un colpo. Il playtest dall'inizio (F5) resta come una partita vera.
 */
export function runStart(kind: RunKind): RunStart {
  if (kind.superTest) return { rings: 50, invulnFrames: 0 };
  if (kind.bossRush) return { rings: 10, invulnFrames: 0 };
  if (kind.fromPoint) return { rings: 10, invulnFrames: PHYS.HURT_INVULN_FRAMES };
  return { rings: 0, invulnFrames: 0 };
}

/** Come comincia un Act dopo un altro (o dopo un menu): vedi `StageSim.nextAct`. */
export interface NextActOptions {
  character: CharacterId;
  /** Tails guidato dal computer accanto all'eroe. */
  sidekick: boolean;
  /** Anelli e protezione di partenza (il gioco li prende da `runStart`); di serie nessuno. */
  start?: RunStart;
  /** Punteggio e vite con cui si continua; se manca, partita nuova: 0 punti e 3 vite. */
  progress?: { score: number; lives: number };
  /** L'eroe tiene scudo, scarpe, invincibilità e Super dell'Act prima. */
  keepPowers?: boolean;
  /** Dall'Act 1 all'Act 2 senza stacco: restano anche gli anelli e l'eroe entra già di corsa. */
  running?: boolean;
}

/**
 * Quello che un passo chiede alla presentazione (suoni, musica, schermate), nell'ordine in cui è successo. La
 * simulazione non suona e non disegna: il gioco legge questi segnali, i test li possono ignorare.
 */
export type StageCue =
  | { kind: 'sfx'; name: string; rate?: number }
  /** Frenata: il gioco limita da sé quante volte suona. */
  | { kind: 'skid' }
  /** Morte o annegamento: la musica si ferma e suona l'effetto. */
  | { kind: 'death'; name: 'death' | 'drown' }
  | { kind: 'boss_start' }
  | { kind: 'boss_defeated' }
  | { kind: 'act_clear' }
  | { kind: 'extra_life' }
  /** Anello gigante o bonus: il passo finisce qui e il gioco cambia schermata. */
  | { kind: 'warp'; to: 'special' | 'bonus' };

/** Come è finito un passo. */
export type StageStepResult = 'ok' | 'hitstop' | 'dead' | 'warp';

export interface StageSimParts {
  level: LevelData;
  player: Player;
  sidekick?: TailsSidekick | null;
  camera?: Camera;
  state?: StageState;
  /** Smeraldi che contano per la trasformazione in Super (il gioco li legge dalle impostazioni). */
  emeralds?: () => number;
  /** Seme dei numeri casuali (particelle, bolle d'aria, tremolio dello schermo): stesso seme, stessa partita. */
  seed?: number;
}

export interface StageStartOptions {
  character: CharacterId;
  /** Tails guidato dal computer accanto all'eroe, come nella scelta SONIC & TAILS. */
  sidekick?: boolean;
  rings?: number;
  emeralds?: number;
  seed?: number;
  dropDash?: boolean;
  peelOut?: boolean;
  /** Coyote time e buffer del salto (opzioni del menu, attive di serie). */
  coyote?: boolean;
  jumpBuffer?: boolean;
}

/**
 * Un Act in corso senza grafica né suono: eroe, Tails, oggetti, camera e punteggio, mossi un fotogramma alla volta
 * esattamente come nel gioco. La usano il gioco (`main.ts`), i test e gli strumenti. Restano al gioco: menu e pausa,
 * cartello del titolo (che blocca i comandi: `step(input, true)`), cronometro, vite e Game Over (quando finisce la
 * morte il gioco toglie una vita e chiama `respawn`), conteggio di fine Act, suoni e disegno.
 */
export class StageSim {
  readonly level: LevelData;
  readonly player: Player;
  readonly sidekick: TailsSidekick | null;
  readonly camera: Camera;
  readonly state: StageState;
  /** Segnali dell'ultimo passo, per la presentazione. */
  readonly cues: StageCue[] = [];
  /** Fotogrammi simulati da quando l'Act è partito. */
  frame = 0;
  /** Fermo di qualche fotogramma sui colpi forti (boss, esplosioni, muri rotti); il salto premuto intanto vale dopo. */
  hitstopFrames = 0;
  hitstopJumpBuffer = false;
  private hitstopP2Jump = false;
  /** Il boss è comparso e l'arena è chiusa. */
  bossActive = false;
  readonly random = new SeededRandom(3);
  private readonly emeralds: () => number;

  constructor(parts: StageSimParts) {
    this.level = parts.level;
    this.player = parts.player;
    this.sidekick = parts.sidekick ?? null;
    this.camera = parts.camera ?? new Camera();
    if (!parts.camera) this.camera.snapTo(parts.player, parts.level.terrain.pixelWidth, parts.level.terrain.pixelHeight, parts.level.objects.cameraZones);
    else this.camera.zones = parts.level.objects.cameraZones;
    this.state = parts.state ?? freshStageState(parts.level);
    this.emeralds = parts.emeralds ?? (() => 0);
    const seed = parts.seed ?? 1;
    this.level.objects.random.reseed(seed);
    this.camera.random.reseed(seed + 0x9e3779b9);
    this.random.reseed(seed + 0x3c6ef372);
  }

  /** Un Act dall'inizio, con l'eroe al punto di partenza (per test e strumenti). */
  static start(level: LevelData, options: StageStartOptions): StageSim {
    const player = new Player(level.spawnX, level.spawnY, options.character);
    player.dropDashEnabled = options.dropDash ?? player.dropDashEnabled;
    player.peelOutEnabled = options.peelOut ?? player.peelOutEnabled;
    player.coyoteEnabled = options.coyote ?? player.coyoteEnabled;
    player.jumpBufferEnabled = options.jumpBuffer ?? player.jumpBufferEnabled;
    const sidekick = options.sidekick ? new TailsSidekick(level.spawnX, level.spawnY) : null;
    return new StageSim({
      level,
      player,
      sidekick,
      state: freshStageState(level, options.rings ?? 0),
      emeralds: () => options.emeralds ?? 0,
      seed: options.seed,
    });
  }

  /**
   * L'Act dopo: una simulazione nuova con lo stesso eroe e la stessa camera, rimessi alla partenza di `level`. Questa
   * non va più usata.
   */
  nextAct(level: LevelData, options: NextActOptions): StageSim {
    const { player, camera } = this;
    const start = options.start ?? { rings: 0, invulnFrames: 0 };
    const state = freshStageState(level, start.rings);
    if (options.progress) {
      state.score = options.progress.score;
      state.lives = options.progress.lives;
    }
    player.character = options.character;
    player.reset(level.spawnX, level.spawnY, !options.keepPowers);
    player.invulnTimer = start.invulnFrames;
    if (options.running) {
      state.rings = this.state.rings;
      state.nextLifeRings = this.state.nextLifeRings;
      player.gsp = 6;
      player.xsp = 6;
    }
    const sidekick = options.sidekick ? new TailsSidekick(level.spawnX - (options.running ? 24 : 0), level.spawnY) : null;
    camera.snapTo(player, level.terrain.pixelWidth, level.terrain.pixelHeight, level.objects.cameraZones);
    return new StageSim({ level, player, sidekick, camera, state, emeralds: this.emeralds });
  }

  /**
   * Un fotogramma di gioco. `locked`: comandi bloccati dal gioco (cartello del titolo); a fine Act e da morti lo sono
   * comunque. Durante il fermo sui colpi forti si muove solo la camera. `p2Input`: comandi del secondo giocatore, che
   * guidano Tails (vedi `TailsSidekick`); bloccati quando lo sono quelli dell'eroe.
   */
  step(input: InputState, locked = false, p2Input?: InputState): StageStepResult {
    const { level, player, sidekick, camera, state } = this;
    const objects = level.objects;
    const terrain = level.terrain;
    this.cues.length = 0;
    this.frame++;

    if (this.hitstopFrames > 0) {
      if (input.jumpPressed) this.hitstopJumpBuffer = true;
      if (p2Input?.jumpPressed) this.hitstopP2Jump = true;
      this.hitstopFrames--;
      camera.update(player, terrain.pixelWidth, terrain.pixelHeight, this.cameraPartner());
      return 'hitstop';
    }

    const controlsLocked = locked || state.actClear || player.dead;
    const bufferedJump = input.jumpPressed || this.hitstopJumpBuffer;
    this.hitstopJumpBuffer = false;
    const p2Commands = p2Input && !controlsLocked ? { ...p2Input, jumpPressed: p2Input.jumpPressed || this.hitstopP2Jump } : undefined;
    this.hitstopP2Jump = false;
    const effectiveInput: InputState = controlsLocked
      ? { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false }
      : { ...input, jumpPressed: bufferedJump };

    // Super Sonic: salto in aria con almeno 3 smeraldi e 50 anelli
    if (
      !controlsLocked &&
      player.character === 'sonic' &&
      !player.isSuper &&
      player.jumping &&
      effectiveInput.jumpPressed &&
      this.emeralds() >= 3 &&
      state.rings >= 50
    ) {
      player.tryTransformSuper(state.rings, this.emeralds());
    }

    const wasGrounded = player.grounded;
    const preStepYsp = player.ysp;
    player.step(effectiveInput, terrain);
    player.updateWater(level.waterLevelY, terrain);
    if (!wasGrounded && player.grounded && preStepYsp >= 4.2 && !player.underwater && !player.skimmingWater) {
      objects.spawnLandDust(player.x, player.y + player.heightRadius);
      objects.spawnBiomeBurst(player.x, player.y + player.heightRadius, baseBiome(level.biome), 5);
    }

    // Super Sonic consuma un anello al secondo a terra, più in fretta in volo; scia di scintille
    if (player.isSuper && !player.dead && !state.actClear) {
      player.superRingTick--;
      if (player.superRingTick <= 0) {
        player.superRingTick = player.superFlying ? PHYS.SUPER_FLY_RING_TICKS : 60;
        if (state.rings > 0) state.rings--;
        if (state.rings <= 0) {
          player.isSuper = false;
          player.superFlying = false;
          player.superDashTimer = 0;
        }
      }
      // In volo dentro l'arena del boss non si esce dall'alto dello schermo
      if (player.superFlying && camera.arenaLocked) {
        const minY = camera.y + 24;
        if (player.y < minY) {
          player.y = minY;
          if (player.ysp < 0) player.ysp = 0;
        }
      }
      const sparkleStep = player.superFlying ? (player.superDashTimer > 0 ? 2 : 5) : 9;
      if (player.superTransformTimer === 0 && this.frame % sparkleStep === 0) {
        objects.spawnSuperSparkle(
          player.x + (this.random.next() - 0.5) * 16,
          player.y + (this.random.next() - 0.5) * 16
        );
      }
    }

    if (sidekick && !player.dead) {
      sidekick.step(player, effectiveInput, terrain, state.actClear, p2Commands, camera.outOfView(sidekick.player));
      sidekick.player.updateWater(level.waterLevelY, terrain);
      if (!sidekick.playerTwo || sidekick.player.returning) {
        // Guidato dal computer (o mentre torna in volo) Tails non annega
        sidekick.player.airTimer = PHYS.UNDERWATER_AIR_FRAMES;
        sidekick.player.drownCountdown = 0;
      }
      if (sidekick.carryingLeader && !sidekick.playerTwo) {
        for (const sev of sidekick.player.events) {
          if (sev === 'flight' || sev === 'flight_tired') this.cues.push({ kind: 'sfx', name: sev });
        }
      }
    }

    if (!player.dead && player.y > terrain.pixelHeight + 32) {
      player.y = terrain.pixelHeight + 24;
      player.die();
    }

    if (!player.dead) {
      const pushInputDir: -1 | 0 | 1 =
        effectiveInput.right && !effectiveInput.left ? 1 : effectiveInput.left && !effectiveInput.right ? -1 : 0;
      objects.update(player, terrain, state, level.waterLevelY, sidekick?.player, pushInputDir);
      // Volcano Foundry Act 2: la lava che sale fa tremare il terreno
      if (objects.lavaRise?.state === 'rising' && this.frame % 30 === 0) camera.triggerShake(5);
    } else {
      // Da morti gli oggetti sono fermi: gli eventi del loro ultimo aggiornamento non valgono di nuovo (prima si
      // ripetevano a ogni fotogramma, con suoni doppi e fermi sui colpi che allungavano la morte)
      objects.events.length = 0;
      objects.pluginSounds.length = 0;
    }

    this.playerEvents(player);
    // Il Tails del secondo giocatore si sente e solleva polvere e schizzi come l'eroe
    if (sidekick?.playerTwo && !player.dead) this.playerEvents(sidekick.player);
    if (this.objectEvents()) return 'warp';

    if (player.dead) return 'dead';
    camera.update(player, terrain.pixelWidth, terrain.pixelHeight, this.cameraPartner());
    return 'ok';
  }

  /** Chi la camera deve tenere dentro insieme all'eroe: il Tails del secondo giocatore, se è in gioco per conto suo. */
  private cameraPartner(): Player | undefined {
    const s = this.sidekick;
    return s?.playerTwo && !s.carryingLeader && !s.player.dead && !s.player.returning ? s.player : undefined;
  }

  /**
   * Rinascita all'ultimo segnapunti, con gli anelli e la protezione dati (il gioco li prende da `runStart`): oggetti
   * che si rimettono a posto, boss non ancora battuto da capo. La vita la toglie chi chiama.
   */
  respawn(rings = 0, invulnFrames = 0): void {
    const { level, player, sidekick, camera, state } = this;
    state.rings = rings;
    level.objects.resetLavaRise();
    level.objects.resetZoneGimmicks();
    level.objects.respawnPlugins();
    // Un boss già battuto (anche se sta ancora esplodendo) resta battuto; gli altri ripartono da capo.
    const boss = level.objects.boss;
    if (boss && boss.state !== 'defeated' && boss.state !== 'dying') {
      resetBoss(boss);
      level.objects.projectiles.length = 0;
    }
    this.bossActive = false;
    this.hitstopFrames = 0;
    this.hitstopJumpBuffer = false;
    camera.unlockArena();
    player.reset(state.respawnX, state.respawnY, true);
    player.invulnTimer = invulnFrames;
    if (sidekick) sidekick.reset(state.respawnX, state.respawnY);
    camera.snapTo(player, level.terrain.pixelWidth, level.terrain.pixelHeight, level.objects.cameraZones);
  }

  private playerEvents(player: Player): void {
    const { level, state, camera } = this;
    const objects = level.objects;
    for (const ev of player.events) {
      if ((ev === 'death' || ev === 'drown') && player === this.player) {
        this.cues.push({ kind: 'death', name: ev });
      } else if (ev === 'spindash_rev') {
        this.cues.push({ kind: 'sfx', name: 'spindash_rev', rate: 1.0 + player.spindashRev * 0.065 });
      } else if (ev === 'drop_dash') {
        objects.spawnDropDashDust(player.x, player.y + player.heightRadius, player.facing);
        objects.spawnBiomeBurst(player.x, player.y + player.heightRadius, baseBiome(level.biome), 6);
        this.cues.push({ kind: 'sfx', name: 'drop_dash' });
      } else if (ev === 'splash') {
        if (level.waterLevelY !== undefined) objects.spawnWaterSplash(player.x, level.waterLevelY);
        this.cues.push({ kind: 'sfx', name: 'splash' });
      } else if (ev === 'lightning_jump') {
        objects.spawnLightningSparks(player.x, player.y);
        this.cues.push({ kind: 'sfx', name: 'lightning_jump' });
      } else if (ev === 'skid') {
        if (this.frame % 4 === 0) objects.spawnBiomeBurst(player.x, player.y + player.heightRadius, baseBiome(level.biome), 2);
        this.cues.push({ kind: 'skid' });
      } else if (ev === 'super_fly') {
        objects.spawnSuperDashBurst(player.x, player.y);
        this.cues.push({ kind: 'sfx', name: 'dash_pad', rate: 1.18 });
      } else if (ev === 'super_dash') {
        if (state.rings > PHYS.SUPER_DASH_RING_COST) {
          state.rings -= PHYS.SUPER_DASH_RING_COST;
        } else {
          state.rings = 0;
          player.isSuper = false;
          player.superFlying = false;
          player.superDashTimer = 0;
        }
        objects.spawnSuperDashBurst(player.x, player.y);
        camera.triggerShake(6);
        this.cues.push({ kind: 'sfx', name: 'dash_pad', rate: 1.38 });
      } else {
        this.cues.push({ kind: 'sfx', name: ev });
      }
    }
  }

  /** Gli eventi degli oggetti; vero se un anello gigante o un bonus chiude il passo. */
  private objectEvents(): boolean {
    const { level, camera } = this;
    const objects = level.objects;
    // Suoni dei plugin che non sono eventi: solo il suono, nessun effetto sul gioco.
    for (const name of objects.pluginSounds) this.cues.push({ kind: 'sfx', name });
    objects.pluginSounds.length = 0;
    for (const ev of objects.events) {
      if (ev === 'boss_start' && objects.boss) {
        const b = objects.boss;
        this.bossActive = true;
        camera.lockArena(b.arenaMinX, b.arenaMaxX, Math.max(0, b.homeY - 76));
        this.cues.push({ kind: 'boss_start' });
      } else if (ev === 'boss_hit') {
        this.hitstopFrames = 3;
        camera.triggerShake(8);
        this.cues.push({ kind: 'sfx', name: 'boss_hit' });
      } else if (ev === 'explosion') {
        this.hitstopFrames = Math.max(this.hitstopFrames, 2);
        this.cues.push({ kind: 'sfx', name: 'explosion' });
      } else if (ev === 'boss_explode') {
        camera.triggerShake(12);
        this.cues.push({ kind: 'sfx', name: 'boss_explode' });
      } else if (ev === 'boss_defeated') {
        this.bossActive = false;
        camera.unlockArena();
        this.cues.push({ kind: 'boss_defeated' });
      } else if (ev === 'giant_ring') {
        this.cues.push({ kind: 'sfx', name: 'giant_ring' }, { kind: 'sfx', name: 'warp_enter' }, { kind: 'warp', to: 'special' });
        return true;
      } else if (ev === 'bonus_warp') {
        this.cues.push({ kind: 'sfx', name: 'warp_enter' }, { kind: 'warp', to: 'bonus' });
        return true;
      } else if (ev === 'laser_beam') {
        camera.triggerShake(6);
        this.cues.push({ kind: 'sfx', name: 'lightning_jump' });
      } else if (ev === 'boss_slam') {
        camera.triggerShake(12);
        this.cues.push({ kind: 'sfx', name: 'wall_break' });
      } else if (ev === 'lava_rumble') {
        camera.triggerShake(50);
        this.cues.push({ kind: 'sfx', name: 'boss_explode' });
      } else if (ev === 'signpost_hit') {
        this.cues.push({ kind: 'sfx', name: 'bumper' });
      } else if (ev === 'act_clear') {
        this.bossActive = false;
        this.cues.push({ kind: 'act_clear' });
      } else if (ev === 'wall_break' || ev === 'break_ledge') {
        if (ev === 'wall_break') this.hitstopFrames = Math.max(this.hitstopFrames, 2);
        camera.triggerShake(8);
        this.cues.push({ kind: 'sfx', name: ev });
      } else if (ev === 'extra_life') {
        this.cues.push({ kind: 'extra_life' });
      } else {
        this.cues.push({ kind: 'sfx', name: ev });
      }
    }
    return false;
  }
}
