import { OBJECT_FLOOR_RANGE, PHYS, SensorDir, TILE_SIZE } from '../engine/constants';
import { Player, ShieldType } from '../engine/player';
import { SeededRandom } from '../engine/rng';
import { TerrainMap } from '../engine/terrain';
import { isZoneBossKind, resetZoneBoss, updateZoneBoss } from './zoneBosses';
import { CAPSULE_ANIMAL_WAVES, CAPSULE_BOOMS, CAPSULE_BREAK_FRAME } from './capsuleBreak';
import {
  PLUGIN_EVENT_SOUNDS,
  PLUGIN_PROJECTILE_SKINS,
  PLUGIN_SIGNAL_CHANNELS,
  PLUGIN_SOUNDS,
  getBadnikPlugin,
  getGimmickPlugin,
  pluginConfigDefaults,
} from './plugins';
import type { BadnikInstance, GimmickInstance, PluginProjectile, PluginRespawnContext, PluginSound } from './plugins';
import {
  RingObj,
  SpringObj,
  DashPadObj,
  SpikeObj,
  MonitorKind,
  MonitorObj,
  CheckpointObj,
  BumperObj,
  PushBlockObj,
  RockObj,
  BreakableWallObj,
  BridgeObj,
  MovingPlatformObj,
  CollapsingLedgeObj,
  LEDGE_RESPAWN_FRAMES,
  LEDGE_SHAKE_FRAMES,
  LedgeStyle,
  PLANK_WIDTH,
  SIGNPOST_FALL_GRAVITY,
  SIGNPOST_HIT_BOUNCE,
  SIGNPOST_HIT_COOLDOWN,
  SIGNPOST_HIT_SCORE,
  SIGNPOST_MAX_VX,
  SIGNPOST_PANEL_RISE,
  SIGNPOST_SCORED_HITS,
  BONUS_PORTAL_FRAMES,
  BONUS_PORTAL_RADIUS,
  BONUS_PORTAL_RINGS,
  BONUS_PORTAL_RISE,
  DEFLECT_FRAMES,
  DEFLECT_SPEED,
  rebuildLedgePlanks,
  SwingingPlatformObj,
  SpeedTubeObj,
  GiantRingObj,
  AirBubblerObj,
  WaterBubbleObj,
  EnemyObj,
  NEWTRON_CLOAK_MIN,
  NEWTRON_FADE_IN,
  NEWTRON_FADE_OUT,
  NEWTRON_SHOW_RANGE_X,
  NEWTRON_SHOW_RANGE_Y,
  newtronAlpha,
  PluginBadnikObj,
  PluginGimmickObj,
  ProjectileObj,
  ProjectileSkin,
  LavaRiseObj,
  LAVA_SINK_SPEED,
  ConveyorObj,
  FlameJetObj,
  IceSheetObj,
  VineObj,
  VINE_HANG_OFFSET,
  QuicksandObj,
  QUICKSAND_DEATH_DEPTH,
  QUICKSAND_WALK_DEPTH,
  NeonPlatformObj,
  neonPlatformState,
  GravityZoneObj,
  CameraZoneObj,
  BackWallObj,
  CAMERA_ZONE_MIN_W,
  CAMERA_ZONE_MIN_H,
  flameJetPhase,
  flameJetHeight,
  INFERNO_FLAME_REACH,
  INFERNO_FLAME_OFFSET_Y,
  VULCAN_HEAD_W,
  VULCAN_HEAD_TOP,
  VULCAN_HEAD_BOTTOM,
  VULCAN_HULL_HALF_W,
  VULCAN_HULL_HALF_H,
  VULCAN_AIM_FRAMES,
  VULCAN_AIM_FRAMES_ENRAGED,
  BossObj,
  CapsuleObj,
  CritterObj,
  SignpostObj,
  SceneryProp,
  Particle,
  ObjectEvent,
  ObjectUpdateState,
} from './objectTypes';
export * from './objectTypes';

/** Plugin che hanno lanciato un errore: un plugin difettoso si spegne, il gioco continua. */
const failedPlugins = new Set<string>();
/** Gimmick spenti dopo un errore (i badnik usano `alive = false`). */
const disabledGimmicks = new WeakSet<GimmickInstance>();
/** Badnik dei plugin spenti per un errore (in create, step o onRespawn): restano spenti fino al prossimo Act. */
const disabledBadniks = new WeakSet<BadnikInstance>();

/** Canale dei collegamenti come intero da 0 a 255, o null. */
function signalChannel(channel: number): number | null {
  const c = Math.round(channel);
  return Number.isFinite(c) && c >= 0 && c < PLUGIN_SIGNAL_CHANNELS ? c : null;
}

function reportPluginFailure(id: string, err: unknown): void {
  if (failedPlugins.has(id)) return;
  failedPlugins.add(id);
  console.error(`[plugin] "${id}" ha generato un errore ed è stato disattivato in questo livello:`, err);
}

/** Crea l'istanza viva se manca e il plugin è registrato; null se il plugin non c'è (o fallisce). */
export function ensurePluginBadnik(obj: PluginBadnikObj): BadnikInstance | null {
  if (obj.inst) return obj.inst;
  const plugin = getBadnikPlugin(obj.kind);
  if (!plugin) return null;
  try {
    obj.inst = plugin.create(obj.startX, obj.startY, { ...pluginConfigDefaults(plugin.config), ...obj.config });
  } catch (err) {
    reportPluginFailure(`badnik:${obj.kind}`, err);
    obj.inst = { x: obj.startX, y: obj.startY, vx: 0, vy: 0, alive: false, data: {} };
    disabledBadniks.add(obj.inst);
  }
  return obj.inst;
}

export function ensurePluginGimmick(obj: PluginGimmickObj): GimmickInstance | null {
  if (obj.inst) return obj.inst;
  const plugin = getGimmickPlugin(obj.kind);
  if (!plugin) return null;
  try {
    obj.inst = plugin.create(obj.startX, obj.startY, { ...pluginConfigDefaults(plugin.config), ...obj.config });
  } catch (err) {
    reportPluginFailure(`gimmick:${obj.kind}`, err);
    obj.inst = { x: obj.startX, y: obj.startY, data: {} };
    disabledGimmicks.add(obj.inst);
  }
  return obj.inst;
}

/**
 * Riporta il boss allo stato di inizio livello (addormentato, vita piena, a casa).
 * Unico punto di reset: caricamento del livello, editor e respawn del giocatore.
 */
export function resetBoss(b: BossObj): void {
  const links = b.chainLinks ?? 4;
  b.x = b.homeX;
  b.y = b.homeY - 82;
  b.hp = b.maxHp;
  b.spikeOrbitAngle = 0;
  b.ballAngle = 0;
  b.ballX = b.homeX;
  b.ballY = b.homeY + 20 + links * 16;
  b.laserState = 'sweep';
  b.laserTimer = 96;
  b.laserX = b.homeX;
  b.flameState = 'patrol';
  b.flameTimer = 0;
  b.bombCount = 0;
  b.hammerState = 'patrol';
  b.hammerTimer = 0;
  b.hammerX = b.homeX;
  b.facing = -1;
  b.enraged = false;
  b.phase = 0;
  b.state = 'sleeping';
  b.hurtTimer = 0;
  b.attackTimer = 0;
  b.diveTimer = 0;
  b.defeatTimer = 0;
  if (isZoneBossKind(b.kind)) resetZoneBoss(b);
}

const COMBO_SCORES = [100, 200, 500, 1000];
/** Il secondo giocatore uscito dall'arena del boss di non più di tanto ci viene riportato; più in là resta dov'è. */
const ARENA_PULL_IN = 48;

/** Tenuto da un gimmick che lo ripara (il tubo di vetro): nemici, colpi e pericoli non lo feriscono. */
function shieldedByHolder(player: Player): boolean {
  return player.objectControl && (player.objectHolder as GimmickInstance | null)?.shieldsHeld === true;
}

/** Il colpo fermato rimbalza via nella direzione opposta all'eroe e non ferisce più. */
function deflectProjectile(pr: ProjectileObj, player: Player): void {
  const dx = pr.x - player.x;
  const dy = pr.y - player.y;
  const dist = Math.hypot(dx, dy);
  pr.deflected = true;
  pr.vx = dist > 0.01 ? (dx / dist) * DEFLECT_SPEED : 0;
  pr.vy = dist > 0.01 ? (dy / dist) * DEFLECT_SPEED : -DEFLECT_SPEED;
  pr.life = DEFLECT_FRAMES;
}

/**
 * Distanza fra il centro dell'eroe e quello di un boss a cerchio, tolto quanto si allarga la scatola dell'Insta-Shield:
 * 16 px di lato, 13 (in palla) sopra e sotto. Senza Insta-Shield è la distanza fra i centri.
 */
function reachDistance(player: Player, dx: number, dy: number): number {
  return Math.hypot(Math.max(0, Math.abs(dx) - player.attackReachX), Math.max(0, Math.abs(dy) - player.attackReachY));
}

export class LevelObjects {
  rings: RingObj[] = [];
  springs: SpringObj[] = [];
  dashPads: DashPadObj[] = [];
  spikes: SpikeObj[] = [];
  monitors: MonitorObj[] = [];
  checkpoints: CheckpointObj[] = [];
  bumpers: BumperObj[] = [];
  pushBlocks: PushBlockObj[] = [];
  rocks: RockObj[] = [];
  breakableWalls: BreakableWallObj[] = [];
  bridges: BridgeObj[] = [];
  movingPlatforms: MovingPlatformObj[] = [];
  collapsingLedges: CollapsingLedgeObj[] = [];
  swingingPlatforms: SwingingPlatformObj[] = [];
  speedTubes: SpeedTubeObj[] = [];
  giantRings: GiantRingObj[] = [];
  airBubblers: AirBubblerObj[] = [];
  waterBubbles: WaterBubbleObj[] = [];
  conveyors: ConveyorObj[] = [];
  flameJets: FlameJetObj[] = [];
  /** Zone 4 Glacier: slippery ice sheets. */
  iceSheets: IceSheetObj[] = [];
  /** Zone 5 Jungle: swinging lianas. */
  vines: VineObj[] = [];
  /** Zone 6 Desert: quicksand pools. */
  quicksands: QuicksandObj[] = [];
  /** Zone 7 Neon: blinking neon platforms. */
  neonPlatforms: NeonPlatformObj[] = [];
  /** Zone 8 Fortress: anti-gravity columns. */
  gravityZones: GravityZoneObj[] = [];
  /** Confini della camera per zona (vedi `Camera`). */
  cameraZones: CameraZoneObj[] = [];
  /** Pareti di fondo: roccia scura dietro il terreno, senza collisione (solo disegno). */
  backWalls: BackWallObj[] = [];
  /** Vine the hero is hanging from (null = none). */
  /** Chi è appeso a una liana, e a quale: l'eroe e il Tails del secondo giocatore, anche alla stessa. */
  private readonly vineRiders = new Map<Player, VineObj>();
  /** Volcano Foundry lava surface Y (solid, burns on contact); null = no lava. */
  lavaLevelY: number | null = null;
  /** Volcano Foundry Act 2 rising-lava escape (moves `lavaLevelY`); null = static lava. */
  lavaRise: LavaRiseObj | null = null;
  enemies: EnemyObj[] = [];
  /** Badnik e gimmick dei plugin (vedi `plugins.ts`). */
  pluginBadniks: PluginBadnikObj[] = [];
  pluginGimmicks: PluginGimmickObj[] = [];
  /** Contatore di frame passato ai plugin come `tick`. */
  private pluginTick = 0;
  /** Suoni dei plugin che non sono eventi degli oggetti: lo StageSim li suona e svuota l'elenco. */
  pluginSounds: PluginSound[] = [];
  /** Canali dei collegamenti fra oggetti: come li vedono i plugin in questo fotogramma… */
  private signalsSeen = new Uint8Array(PLUGIN_SIGNAL_CHANNELS);
  /** …e come li lasciano (diventano visibili al fotogramma dopo). */
  private signalsSet = new Uint8Array(PLUGIN_SIGNAL_CHANNELS);
  projectiles: ProjectileObj[] = [];
  critters: CritterObj[] = [];
  scenery: SceneryProp[] = [];
  particles: Particle[] = [];
  boss: BossObj | null = null;
  capsule: CapsuleObj | null = null;
  signpost: SignpostObj | null = null;

  events: ObjectEvent[] = [];
  /** Numeri casuali con seme di particelle, animali e bolle d'aria (la simulazione lo reimposta a ogni Act). */
  readonly random = new SeededRandom(1);
  private skidDustTick = 0;

  addBumper(x: number, y: number): void {
    this.bumpers.push({ x, y, hitTimer: 0, hitsLeft: 10 });
  }

  /** Stato di un canale dei collegamenti come lo vedono i plugin in questo fotogramma (false se il canale non esiste). */
  signal(channel: number): boolean {
    const c = signalChannel(channel);
    return c !== null && this.signalsSeen[c] === 1;
  }

  /** Accende o spegne un canale: lo stato resta, e i plugin lo vedono dal fotogramma dopo. */
  setSignal(channel: number, on: boolean): void {
    const c = signalChannel(channel);
    if (c !== null) this.signalsSet[c] = on ? 1 : 0;
  }

  /** Rende visibili i canali cambiati in questo fotogramma. */
  private publishSignals(): void {
    this.signalsSeen.set(this.signalsSet);
  }

  /** Suono chiesto da un plugin: i suoni storici passano come eventi degli oggetti, gli altri solo come suono. */
  private playPluginSound(sound: PluginSound): void {
    if (!(PLUGIN_SOUNDS as readonly string[]).includes(sound)) return;
    if (PLUGIN_EVENT_SOUNDS.includes(sound)) this.events.push(sound as ObjectEvent);
    else if (this.pluginSounds.length < 32) this.pluginSounds.push(sound);
  }

  /**
   * Rinascita dell'eroe a un segnapunti: i plugin con `onRespawn` rimettono a posto i loro oggetti (e i canali dei
   * collegamenti, che valgono subito). Un plugin che va in errore viene spento come in `step`.
   */
  respawnPlugins(): void {
    const ctx: PluginRespawnContext = { tick: this.pluginTick, setSignal: (ch, on) => this.setSignal(ch, on) };
    for (const g of this.pluginGimmicks) {
      const plugin = getGimmickPlugin(g.kind);
      if (!plugin?.onRespawn || !g.inst || disabledGimmicks.has(g.inst)) continue;
      try {
        plugin.onRespawn(g.inst, ctx);
      } catch (err) {
        reportPluginFailure(`gimmick:${g.kind}`, err);
        disabledGimmicks.add(g.inst);
      }
    }
    for (const b of this.pluginBadniks) {
      const plugin = getBadnikPlugin(b.kind);
      // Un badnik spento per un errore resta spento: onRespawn non lo rimette in vita.
      if (!plugin?.onRespawn || !b.inst || disabledBadniks.has(b.inst)) continue;
      try {
        plugin.onRespawn(b.inst, ctx);
      } catch (err) {
        reportPluginFailure(`badnik:${b.kind}`, err);
        b.inst.alive = false;
        disabledBadniks.add(b.inst);
      }
    }
    this.publishSignals();
  }

  /** Badnik di un plugin; i parametri mancanti prendono i valori di default del plugin. */
  addPluginBadnik(kind: string, x: number, y: number, config: Record<string, number> = {}): PluginBadnikObj {
    const obj: PluginBadnikObj = { kind, startX: x, startY: y, config: { ...config }, inst: null };
    this.pluginBadniks.push(obj);
    return obj;
  }

  addPluginGimmick(kind: string, x: number, y: number, config: Record<string, number> = {}): PluginGimmickObj {
    const obj: PluginGimmickObj = { kind, startX: x, startY: y, config: { ...config }, inst: null };
    this.pluginGimmicks.push(obj);
    return obj;
  }

  addPushBlock(x: number, y: number): void {
    this.pushBlocks.push({ x, y, vx: 0, vy: 0, pushSfxTick: 0 });
  }

  addConveyor(centerX: number, topY: number, width = 128, speed = 2): void {
    this.conveyors.push({ x: centerX, y: topY, width, speed, scroll: 0 });
  }

  addFlameJet(x: number, floorY: number, period = 150, activeFrames = 54, height = 80, timer = 0): void {
    this.flameJets.push({ x, y: floorY, period, activeFrames, height, timer });
  }

  addIceSheet(centerX: number, floorY: number, width = 160): void {
    this.iceSheets.push({ x: centerX, y: floorY, width });
  }

  addVine(pivotX: number, pivotY: number, length = 96, maxAngle = 0.85, speed = 0.035, phase = 0): void {
    const v: VineObj = { pivotX, pivotY, length, maxAngle, speed, phase, x: pivotX, y: pivotY + length };
    LevelObjects.placeVine(v);
    this.vines.push(v);
  }

  /** Recomputes the vine handle from its current phase. */
  static placeVine(v: VineObj): void {
    const ang = Math.sin(v.phase) * v.maxAngle;
    v.x = v.pivotX + Math.sin(ang) * v.length;
    v.y = v.pivotY + Math.cos(ang) * v.length;
  }

  addQuicksand(centerX: number, surfaceY: number, width = 128): void {
    this.quicksands.push({ x: centerX, y: surfaceY, width, sink: 0 });
  }

  addNeonPlatform(centerX: number, topY: number, width = 64, period = 150, onFrames = 100, timer = 0): void {
    this.neonPlatforms.push({ x: centerX, y: topY, width, period, onFrames, timer: timer % Math.max(1, period) });
  }

  addCameraZone(x: number, y: number, w: number, h: number): void {
    this.cameraZones.push({ x, y, w: Math.max(CAMERA_ZONE_MIN_W, w), h: Math.max(CAMERA_ZONE_MIN_H, h) });
  }

  /** Parete di fondo, allineata alle tile (almeno una tile per lato). */
  addBackWall(x: number, y: number, w: number, h: number): void {
    const snap = (v: number) => Math.round(v / TILE_SIZE) * TILE_SIZE;
    this.backWalls.push({ x: snap(x), y: snap(y), w: Math.max(TILE_SIZE, snap(w)), h: Math.max(TILE_SIZE, snap(h)) });
  }

  addGravityZone(centerX: number, width = 128, scale = 0.45): void {
    this.gravityZones.push({ x: centerX, width, scale });
  }

  /** Fortress laser gate: a flame-jet rhythm that ignores the Flame Shield. */
  addLaserGate(x: number, floorY: number, period = 150, activeFrames = 54, height = 96, timer = 0): void {
    this.flameJets.push({ x, y: floorY, period, activeFrames, height, timer, laser: true });
  }

  /** Rising lava between `triggerX` and `stopX`; the act's current lava level becomes its resting level. */
  setLavaRise(triggerX: number, stopX: number, topY: number, speed = 0.6, rumbleFrames = 70): void {
    if (this.lavaLevelY === null) return;
    this.lavaRise = {
      triggerX,
      stopX,
      baseY: this.lavaLevelY,
      topY,
      speed,
      rumbleFrames,
      state: 'idle',
      timer: 0,
    };
  }

  /** Back to resting lava (respawn / restart): the escape can be retried from the start. */
  /** Respawn: empty the quicksand pools and let go of any vine. */
  resetZoneGimmicks(): void {
    for (const qs of this.quicksands) qs.sink = 0;
    this.vineRiders.clear();
  }

  resetLavaRise(): void {
    const lr = this.lavaRise;
    if (!lr) return;
    lr.state = 'idle';
    lr.timer = 0;
    if (this.lavaLevelY !== null) this.lavaLevelY = lr.baseY;
  }

  private updateLavaRise(player: Player): void {
    const lr = this.lavaRise;
    if (!lr || this.lavaLevelY === null) return;
    const escaped = !player.dead && player.x >= lr.stopX;
    switch (lr.state) {
      case 'idle':
        if (!player.dead && player.x >= lr.triggerX) {
          if (escaped) {
            lr.state = 'done';
          } else {
            lr.state = 'rumble';
            lr.timer = lr.rumbleFrames;
            this.events.push('lava_rumble');
          }
        }
        break;
      case 'rumble':
        lr.timer--;
        if (escaped) lr.state = 'sinking';
        else if (lr.timer <= 0) lr.state = 'rising';
        break;
      case 'rising':
        this.lavaLevelY = Math.max(lr.topY, this.lavaLevelY - lr.speed);
        if (escaped) lr.state = 'sinking';
        break;
      case 'sinking':
        this.lavaLevelY = Math.min(lr.baseY, this.lavaLevelY + LAVA_SINK_SPEED);
        if (this.lavaLevelY >= lr.baseY) lr.state = 'done';
        break;
      case 'done':
        break;
    }
  }

  /** Rock dust where a ceiling rock shatters. */
  /** Zone 4–8 gimmicks (ice sheets, vines, quicksand, neon platforms, anti-gravity fields). */
  private updateZoneGimmicks(player: Player, sidekick?: Player): void {
    const actors: Player[] = sidekick ? [player, sidekick] : [player];

    // Glacier ice sheets: low traction while the feet are on the sheet
    for (const ice of this.iceSheets) {
      const halfW = ice.width / 2;
      for (const a of actors) {
        if (a.dead || !a.grounded) continue;
        const feetY = a.y + a.heightRadius;
        if (Math.abs(a.x - ice.x) <= halfW && feetY >= ice.y - 6 && feetY <= ice.y + 6) a.iceTimer = 2;
      }
    }

    // Jungle vines: swing; grab in mid-air; whoever holds the handle rides it until they jump
    for (const v of this.vines) {
      const prevX = v.x;
      const prevY = v.y;
      v.phase += v.speed;
      LevelObjects.placeVine(v);
      for (const [a, held] of this.vineRiders) {
        if (held !== v || !a.vineHold) continue;
        a.vineHold.vx = v.x - prevX;
        a.vineHold.vy = v.y - prevY;
        a.x = v.x;
        a.y = v.y + VINE_HANG_OFFSET;
      }
    }
    for (const a of this.vineRiders.keys()) if (!a.vineHold) this.vineRiders.delete(a);
    // Ci si appendono l'eroe e il Tails del secondo giocatore; quello del computer no, e chi porta l'eroe in volo nemmeno
    for (const a of actors) {
      if (a !== player && !a.secondPlayer) continue;
      if (a.vineHold || a.dead || a.grounded || a.hurt || a.vineCooldown > 0 || a.carryingPartner) continue;
      for (const v of this.vines) {
        if (Math.abs(a.x - v.x) < 16 && Math.abs(a.y - VINE_HANG_OFFSET - v.y) < 18) {
          this.vineRiders.set(a, v);
          a.attachToVine(0, 0);
          a.x = v.x;
          a.y = v.y + VINE_HANG_OFFSET;
          this.events.push('push');
          break;
        }
      }
    }

    // Desert quicksand: a sinking surface; slow, weak jumps, swallowed at QUICKSAND_DEATH_DEPTH
    for (const qs of this.quicksands) {
      const halfW = qs.width / 2;
      const top = qs.y + qs.sink;
      if (this.isStandingOnSolidTop(player, qs.x, top, halfW - 4, 6)) {
        player.landOnSolidObject(top);
        player.quicksandTimer = 2;
        // Standing still sinks; walking keeps the hero afloat near the surface (and slowly lifts him back up)
        const moving = Math.abs(player.gsp) > 1.2;
        const maxSink = player.isSuper || player.invincibilityTimer > 0 ? 8 : QUICKSAND_DEATH_DEPTH;
        if (moving) {
          qs.sink =
            qs.sink > QUICKSAND_WALK_DEPTH
              ? Math.max(QUICKSAND_WALK_DEPTH, qs.sink - 0.25)
              : Math.min(QUICKSAND_WALK_DEPTH, qs.sink + 0.12);
        } else {
          qs.sink = Math.min(maxSink, qs.sink + 0.3);
        }
        if (Math.floor(qs.sink * 4) % 6 === 0 && this.particles.length < 260) {
          this.particles.push({
            x: player.x + (Math.floor(qs.sink * 7) % 3 - 1) * 6,
            y: qs.y - 2,
            vx: (Math.floor(qs.sink * 13) % 3 - 1) * 0.4,
            vy: -0.9,
            gravity: 0.08,
            life: 18,
            color: '#e8c070',
            size: 2,
            kind: 'dot',
          });
        }
        if (qs.sink >= QUICKSAND_DEATH_DEPTH && !player.dead) {
          player.die();
        }
      } else {
        qs.sink = Math.max(0, qs.sink - 1.2);
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, qs.x, qs.y, halfW - 4)) {
        sidekick.landOnSolidObject(qs.y);
        sidekick.quicksandTimer = 2;
      }
    }

    // Neon platforms: solid top only while lit
    for (const np of this.neonPlatforms) {
      np.timer = (np.timer + 1) % Math.max(1, np.period);
      if (neonPlatformState(np) === 'off') continue;
      const halfW = np.width / 2;
      for (const a of actors) {
        if (this.isStandingOnSolidTop(a, np.x, np.y, halfW)) a.landOnSolidObject(np.y);
      }
    }

    // Fortress anti-gravity fields
    for (const a of actors) {
      let scale = 1;
      for (const gz of this.gravityZones) {
        if (Math.abs(a.x - gz.x) <= gz.width / 2) scale = Math.min(scale, gz.scale);
      }
      a.gravityScale = scale;
    }
  }

/** Zone 4–8 boss shots breaking on the floor. */
  private burstProjectile(pr: ProjectileObj, floorY: number): void {
    if (pr.burst === 'seed') {
      // Seed pod: three thorns spring out of the ground
      for (const k of [-1, 0, 1]) {
        this.projectiles.push({
          x: pr.x + k * 4,
          y: floorY - 6,
          vx: k * 1.6,
          vy: k === 0 ? -4.4 : -3.4,
          gravity: 0.18,
          life: 70,
          skin: 'thorn',
          radius: 5,
        });
      }
      this.events.push('projectile');
    } else if (pr.burst === 'mine') {
      this.spawnExplosion(pr.x, floorY - 10);
      for (const dir of [-1, 1]) {
        this.projectiles.push({
          x: pr.x + dir * 6,
          y: floorY - 6,
          vx: dir * 2.2,
          vy: -2.6,
          gravity: 0.16,
          life: 90,
          fireball: true,
          bounceFloor: true,
        });
      }
      this.events.push('explosion');
      return;
    }
    const icy = pr.skin === 'icicle' || pr.skin === 'snowball';
    const colors = icy ? ['#e8f8ff', '#88c8f0'] : pr.skin === 'sand' ? ['#e8c070', '#a87838'] : ['#ffe860', '#ff60d0'];
    for (let k = 0; k < 6; k++) {
      this.particles.push({
        x: pr.x + (k - 2.5) * 3,
        y: floorY - 4,
        vx: (k - 2.5) * 0.6,
        vy: -1.8 - (k % 3) * 0.5,
        gravity: 0.15,
        life: 24,
        color: colors[k % 2],
        size: 3,
        kind: 'dot',
      });
    }
    this.events.push('break_ledge');
  }

  private shatterDebris(x: number, floorY: number): void {
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: x + (i - 2.5) * 3,
        y: floorY - 4,
        vx: (i - 2.5) * 0.6,
        vy: -1.8 - (i % 3) * 0.5,
        gravity: 0.15,
        life: 24,
        color: i % 2 === 0 ? '#5a3a34' : '#ff7a14',
        size: 3,
        kind: 'dot',
      });
    }
    this.events.push('break_ledge');
  }

  /** Two bouncing fireballs + blast where a magma bomb lands. */
  private splitMagmaBomb(x: number, y: number): void {
    for (const dir of [-1, 1]) {
      this.projectiles.push({
        x: x + dir * 6,
        y: y - 6,
        vx: dir * 2.1,
        vy: -3.4,
        gravity: 0.16,
        life: 96,
        fireball: true,
        bounceFloor: true,
      });
    }
    this.spawnExplosion(x, y - 8);
    this.events.push('projectile');
  }

  /** World-space trailing Super Sonic sparkle star (S3&K iconic trail!) */
  spawnSuperSparkle(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: (this.random.next() - 0.5) * 0.4,
      vy: (this.random.next() - 0.5) * 0.4 - 0.15,
      life: 18,
      maxLife: 18,
      color: '#ffe848',
      size: 24,
      kind: 'sprite',
      sprite: 'spr_super_star',
    });
  }

  /** Radial burst of golden stars when entering Super Flight or Super Dash! */
  spawnSuperDashBurst(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * 2.6,
        vy: Math.sin(a) * 2.6,
        life: 16,
        maxLife: 16,
        color: '#fff890',
        size: 24,
        kind: 'sprite',
        sprite: 'spr_super_star',
      });
    }
  }

  /** Biome-themed landing / skid kick-up particles (snow, sand, magma embers, neon sparks, leaves!). */
  spawnBiomeBurst(x: number, feetY: number, biome: string | undefined, count = 5): void {
    const palettes: Record<string, [string, string]> = {
      ice: ['#ffffff', '#80ecff'],
      desert: ['#ffe484', '#dc8c2c'],
      foundry: ['#ff8c18', '#ffd860'],
      neon: ['#ff24a4', '#24f4ff'],
      fortress: ['#d8e8f8', '#38ecff'],
      jungle: ['#9cf438', '#28b030'],
      ruins: ['#88f0ff', '#e8c060'],
      emerald: ['#9cf438', '#f0f8d0'],
    };
    const [colA, colB] = palettes[biome ?? 'emerald'] ?? palettes.emerald;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.particles.push({
        x: x + (this.random.next() - 0.5) * 10,
        y: feetY - 2,
        vx: side * (0.6 + this.random.next() * 1.4),
        vy: -(0.8 + this.random.next() * 1.6),
        gravity: 0.11,
        life: 16 + Math.floor(this.random.next() * 8),
        maxLife: 24,
        color: i % 2 === 0 ? colA : colB,
        size: i % 3 === 0 ? 3 : 2,
        kind: 'dot',
      });
    }
  }

  spawnLandDust(x: number, feetY: number): void {
    // Frames 0..2 of spr_explosion_dust are an orange badnik blast flash; pure white dust dissipates across frames 3..18!
    this.particles.push({
      x,
      y: feetY - 8,
      vx: 0,
      vy: -0.12,
      life: 32,
      maxLife: 32,
      color: '#ffffff',
      size: 32,
      kind: 'sprite',
      sprite: 'spr_explosion_dust',
      startFrame: 3,
      frameDelay: 2,
    });
  }

  addRing(x: number, y: number): void {
    this.rings.push({ x, y, vx: 0, vy: 0, collected: false, scattered: false, life: 999999, pickupDelay: 0 });
  }

  addRingLine(x0: number, y0: number, count: number, dx = 24, dy = 0): void {
    for (let i = 0; i < count; i++) {
      this.addRing(x0 + i * dx, y0 + i * dy);
    }
  }

  addRingArc(cx: number, cy: number, radius: number, startAngle: number, endAngle: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const a = startAngle + (endAngle - startAngle) * t;
      this.addRing(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    }
  }

  addBridge(leftX: number, topY: number, logCount: number): void {
    this.bridges.push({
      x: leftX,
      y: topY,
      logCount,
      logOffsets: new Array(logCount).fill(0),
    });
  }

  addCollapsingLedge(centerX: number, topY: number, width = 64, style: LedgeStyle = 'floor'): CollapsingLedgeObj {
    const cl: CollapsingLedgeObj = {
      x: centerX,
      y: topY,
      width,
      style,
      state: 'intact',
      timer: 0,
      respawnTimer: 0,
      planks: [],
    };
    rebuildLedgePlanks(cl);
    this.collapsingLedges.push(cl);
    return cl;
  }

  addSwingingPlatform(pivotX: number, pivotY: number, chainLinks = 5, maxAngle = 1.0, speed = 0.032, phase = 0): void {
    const len = chainLinks * 16;
    const ang = Math.sin(phase) * maxAngle;
    this.swingingPlatforms.push({
      pivotX,
      pivotY,
      chainLinks,
      maxAngle,
      speed,
      phase,
      x: pivotX + Math.sin(ang) * len,
      y: pivotY + Math.cos(ang) * len,
    });
  }

  spawnDropDashDust(x: number, feetY: number, facing: 1 | -1): void {
    this.particles.push({
      x: x - facing * 4,
      y: feetY,
      vx: -facing * 0.4,
      vy: 0,
      life: 20,
      maxLife: 20,
      color: '#ffffff',
      size: 32,
      kind: 'sprite',
      sprite: 'spr_drop_dash_dust',
      frameDelay: 2,
      facing,
    });
  }

  spawnWaterSplash(x: number, waterY: number): void {
    this.particles.push({
      x,
      y: waterY + 2,
      vx: 0,
      vy: 0,
      life: 21,
      maxLife: 21,
      color: '#ffffff',
      size: 32,
      kind: 'sprite',
      sprite: 'spr_water_splash',
      frameDelay: 3,
    });
  }

  spawnExplosion(x: number, y: number, scoreText?: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 24,
      maxLife: 24,
      color: '#ffffff',
      size: 32,
      kind: 'sprite',
      sprite: 'spr_explosion',
      frameDelay: 4,
    });
    if (scoreText) {
      this.particles.push({
        x: x - 8,
        y: y - 10,
        vx: 0,
        vy: -0.65,
        life: 48,
        color: '#ffffff',
        size: 8,
        kind: 'score',
        text: scoreText,
      });
    }
  }

  spawnCritter(x: number, y: number): void {
    const types: CritterObj['sprite'][] = ['spr_animal_flicky', 'spr_animal_pocky', 'spr_animal_ricky'];
    const sprite = types[Math.floor(this.random.next() * types.length)];
    const dir = this.random.next() < 0.5 ? -1 : 1;
    this.critters.push({
      x,
      y,
      vx: dir * (1.2 + this.random.next() * 0.8),
      vy: -4.2,
      sprite,
      life: 240,
    });
  }

  spawnLightningSparks(x: number, y: number): void {
    const dirs = [
      [-2.2, -2.2],
      [2.2, -2.2],
      [-2.2, 2.2],
      [2.2, 2.2],
    ];
    for (const [vx, vy] of dirs) {
      this.particles.push({
        x,
        y,
        vx,
        vy,
        life: 20,
        maxLife: 20,
        color: '#ffffff',
        size: 16,
        kind: 'sprite',
        sprite: 'spr_shield_sparkle',
        frameDelay: 4,
      });
    }
  }

  spawnWallDebris(x: number, yBottom: number, pushDir: 1 | -1): void {
    const colors = ['#c86c18', '#98480c', '#e89c30', '#582408'];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 2; col++) {
        this.particles.push({
          x: x - 8 + col * 16,
          y: yBottom - 8 - row * 16,
          vx: pushDir * (2.2 + col * 1.4 + this.random.next() * 1.2),
          vy: -2.0 - row * 0.8 - this.random.next() * 1.2,
          gravity: 0.22,
          life: 55,
          color: colors[(row + col) % colors.length],
          size: 12,
          kind: 'debris',
        });
      }
    }
  }

  spawnLedgeCrumble(cx: number, topY: number, width: number): void {
    const cols = Math.max(2, Math.floor(width / 16));
    const startX = cx - width / 2 + 8;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < 2; r++) {
        this.particles.push({
          x: startX + c * 16,
          y: topY + 8 + r * 14,
          vx: (c - cols / 2) * 0.25,
          vy: -0.4 + r * 0.3,
          gravity: 0.22,
          life: 60 + c * 4,
          color: r === 0 ? '#28b828' : '#b86018',
          size: 14,
          kind: 'debris',
        });
      }
    }
  }

  spawnRingSparkle(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 20,
      maxLife: 20,
      color: '#ffd820',
      size: 16,
      kind: 'sprite',
      sprite: 'spr_sparkle',
      frameDelay: 5,
    });
  }

  scatterRings(x: number, y: number, count: number): void {
    const n = Math.min(32, count);
    for (let i = 0; i < n; i++) {
      const ringIdx = Math.floor(i / 2);
      const angle = (101.25 - ringIdx * 11.25) * (Math.PI / 180);
      const speed = i < 16 ? 4 : 2;
      const sign = i % 2 === 0 ? 1 : -1;
      this.rings.push({
        x,
        y: y - 4,
        vx: Math.cos(angle) * speed * sign,
        vy: -Math.sin(angle) * speed,
        collected: false,
        scattered: true,
        life: 256,
        pickupDelay: 40,
      });
    }
  }

  /** Fire hazards (lava, flame jets, Inferno flamethrower) cannot hurt these heroes. */
  isFireproof(p: Player): boolean {
    return p.shield === 'flame' || p.isSuper || p.invincibilityTimer > 0;
  }

  /** Helper: smooth solid-top landing & continuous standing check (prevents 2-frame rock/monitor micro-bounce!) */
  private isStandingOnSolidTop(player: Player, objX: number, topY: number, halfW: number, extraDown = 0): boolean {
    if (player.dead || player.ysp < 0) return false;
    const feetY = player.y + player.heightRadius;
    return (
      Math.abs(player.x - objX) <= halfW + player.widthRadius - 2 &&
      feetY >= topY - 4 &&
      feetY <= topY + 12 + extraDown
    );
  }

  update(
    player: Player,
    terrain: TerrainMap,
    state: ObjectUpdateState,
    waterLevelY?: number,
    sidekick?: Player,
    pushInputDir: -1 | 0 | 1 = 0
  ): void {
    this.events.length = 0;
    this.pluginSounds.length = 0;
    // Chi tocca gli oggetti: l'eroe e, quando lo guida il secondo giocatore, anche Tails (non mentre torna in volo). Il
    // Tails del computer sta solo sulle piattaforme, raccoglie anelli e abbatte nemici, come prima
    // Mentre torna in volo niente lo ferma: né piani, né gimmick (una porta, un tubo o un aquilone lo terrebbero lontano)
    const tails = sidekick?.returning ? undefined : sidekick;
    const second = tails?.secondPlayer ? tails : undefined;
    const actors: readonly Player[] = second ? [player, second] : [player];

    // 0. Physical Sagging Log Bridges
    this.updateBridges(player, tails);

    // 0b. Moving Floating EHZ Platforms
    this.updateMovingPlatforms(player, tails);

    // 0c. Collapsing Ledges (crumble cleanly 26 frames after stepping on them!)
    this.updateCollapsingLedges(player, tails);

    // 0d. Swinging Pendulum Platforms (chain + arc momentum!)
    this.updateSwingingPlatforms(player, tails);

    // 0e. High-Speed S-Tubes (force rolling tunnel momentum!)
    this.updateSpeedTubes(actors);

    // 0e2. Volcano Foundry Conveyor Belts (one-way solid top that carries the rider with wall check)
    this.updateConveyors(player, terrain, tails);

    // 0e3. Volcano Foundry Flame Jets (idle -> smoking warning -> lethal fire column)
    this.updateFlameJets(player, actors, state);

    // 0e3b. Zone 4–8 gimmicks: ice, vines, quicksand, neon platforms, anti-gravity
    this.updateZoneGimmicks(player, tails);

    // 0e4. Volcano Foundry Lava: a solid surface that burns (Flame Shield / Super / Invincible walk on it)
    this.updateLava(player, state, sidekick, second);

    // 0f. Underwater Air Bubblers & Rising Breathable Bubbles!
    this.updateAirBubbles(actors, waterLevelY);

    // 1. Rings (with Lightning Shield magnet, scattered bounce, and 100-ring 1UP!)
    this.updateRings(player, terrain, state, sidekick);

    // 1b. Hidden Giant Rings (Special Stage Chaos Emerald portal!)
    this.updateGiantRings(player);

    // 2. Springs
    this.updateSprings(actors);

    // 2b. Speed Dash Pads (16-bit Booster Pad with speed sparks + dash_pad SFX!)
    this.updateDashPads(actors);

    // 2c. Pinball Bumpers (radial 7.0 px/f bounce, +10 score while hitsLeft > 0!)
    this.updateBumpers(actors, state);

    // 2d. Pushable Temple / Emerald Blocks (32x32 solid block with gravity & side pushing!)
    this.updatePushBlocks(actors, terrain, tails, pushInputDir);

    // 3. Monitors (smooth solid-top standing without micro-bounce!)
    this.updateMonitors(player, actors, state);

    // 3b. Solid Rocks (FIXED: butter-smooth standing on top with zero 2-frame bounce!)
    this.updateRocks(actors);

    // 3c. Breakable Checkered Walls (shatter on fast roll / spindash / Knuckles / Super / Flame Dash!)
    this.updateBreakableWalls(actors);

    // 4. Authentic 1:1 Mega Drive Vertical Spikes!
    this.updateSpikes(actors, terrain, state);

    // 5. Checkpoints (Starpost + S3&K 25-Ring Bonus Stage Portal!)
    this.updateCheckpoints(player, state);

    // 6. Smarter Badniks (Moto Bug, Buzz Bomber, Chopper, AND Crabmeat!)
    this.updateEnemies(player, actors, terrain, state, waterLevelY, sidekick);

    // 6a. Badnik e gimmick dei plugin
    this.pluginTick++;
    this.updatePluginGimmicks(player, terrain, tails);
    this.updatePluginBadniks(player, actors, terrain, state, sidekick);
    this.publishSignals();

    // 6b. Enemy & Boss Projectiles
    this.updateProjectiles(player, actors, terrain, state);

    // 6c. Rescued Critters
    this.updateCritters(terrain);

    // 6d. Mini-Boss Arena & AI (Giganorbi / Eggmobile Wrecking-Ball / Eggmobile Poseidon Laser!)
    this.updateBoss(player, actors, state);

    // 6e. End-of-Act-2 Animal Capsule
    this.updateCapsule(player, actors, state);

    // 7. Goal Signpost
    this.updateSignpost(player, actors, state);

    // 8. Deterministic Skid Dust (every 5 frames instead of jittery Math.random!)
    this.updateSkidDust(actors);

    // 9. Update particles
    this.updateParticles();
  }

  /** 0. Physical Sagging Log Bridges */
  private updateBridges(player: Player, sidekick: Player | undefined): void {
    for (const br of this.bridges) {
      const spanW = br.logCount * 16;
      const onSpanX = player.x >= br.x - 4 && player.x <= br.x + spanW + 4;
      let playerOnBridge = false;
      let playerLogT = 0.5;
      let activeDip = 0;

      if (onSpanX && !player.dead) {
        playerLogT = Math.max(0, Math.min(1, (player.x - br.x) / spanW));
        const maxSag = Math.sin(playerLogT * Math.PI) * 16;
        const surfaceY = br.y + maxSag;
        const feetY = player.y + player.heightRadius;
        if (player.ysp >= 0 && feetY >= br.y - 6 && feetY <= surfaceY + 14) {
          player.landOnSolidObject(surfaceY);
          playerOnBridge = true;
          activeDip = maxSag;
        }
      }

      if (sidekick && !sidekick.dead && sidekick.x >= br.x - 4 && sidekick.x <= br.x + spanW + 4) {
        const sT = Math.max(0, Math.min(1, (sidekick.x - br.x) / spanW));
        const sSurf = br.y + Math.sin(sT * Math.PI) * 12;
        const sFeet = sidekick.y + sidekick.heightRadius;
        if (sidekick.ysp >= 0 && sFeet >= br.y - 6 && sFeet <= sSurf + 14) {
          sidekick.landOnSolidObject(sSurf);
        }
      }

      for (let i = 0; i < br.logCount; i++) {
        let target = 0;
        if (playerOnBridge) {
          const logT = (i + 0.5) / br.logCount;
          const distRatio =
            logT <= playerLogT
              ? playerLogT > 0.001
                ? logT / playerLogT
                : 0
              : playerLogT < 0.999
                ? (1 - logT) / (1 - playerLogT)
                : 0;
          target = Math.sin(Math.max(0, Math.min(1, distRatio)) * (Math.PI / 2)) * activeDip;
        }
        br.logOffsets[i] += (target - br.logOffsets[i]) * 0.35;
      }
    }
  }

  /** 0b. Moving Floating EHZ Platforms */
  private updateMovingPlatforms(player: Player, sidekick: Player | undefined): void {
    for (const mp of this.movingPlatforms) {
      const prevX = mp.x;
      const prevY = mp.y;
      mp.phase += mp.speed;
      mp.x = mp.baseX + Math.sin(mp.phase) * mp.ampX;
      mp.y = mp.baseY + Math.cos(mp.phase) * mp.ampY;
      const dxMove = mp.x - prevX;
      const dyMove = mp.y - prevY;
      const topY = mp.y - 10;

      if (this.isStandingOnSolidTop(player, mp.x, topY, 32, Math.max(0, dyMove))) {
        player.x += dxMove;
        player.landOnSolidObject(topY);
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, mp.x, topY, 32, Math.max(0, dyMove))) {
        sidekick.x += dxMove;
        sidekick.landOnSolidObject(topY);
      }
    }
  }

  /** 0c. Collapsing Ledges (crumble cleanly 26 frames after stepping on them!) */
  private updateCollapsingLedges(player: Player, sidekick: Player | undefined): void {
    for (const cl of this.collapsingLedges) {
      if (cl.style === 'planks') {
        this.updatePlankBridge(cl, player, sidekick);
        continue;
      }
      if (cl.state === 'collapsed') {
        cl.respawnTimer--;
        if (cl.respawnTimer <= 0) {
          cl.state = 'intact';
          cl.timer = 0;
        }
        continue;
      }

      const halfW = cl.width / 2;
      if (this.isStandingOnSolidTop(player, cl.x, cl.y, halfW)) {
        player.landOnSolidObject(cl.y);
        if (cl.state === 'intact') {
          cl.state = 'shaking';
          cl.timer = LEDGE_SHAKE_FRAMES;
        }
      }
      // Anche Tails la fa crollare, come in S3K (il crollo guarda tutti e due i giocatori)
      if (sidekick && this.isStandingOnSolidTop(sidekick, cl.x, cl.y, halfW)) {
        sidekick.landOnSolidObject(cl.y);
        if (cl.state === 'intact') {
          cl.state = 'shaking';
          cl.timer = LEDGE_SHAKE_FRAMES;
        }
      }

      if (cl.state === 'shaking') {
        cl.timer--;
        if (cl.timer <= 0) {
          cl.state = 'collapsed';
          cl.respawnTimer = LEDGE_RESPAWN_FRAMES;
          this.spawnLedgeCrumble(cl.x, cl.y, cl.width);
          this.events.push('break_ledge');
        }
      }
    }
  }

  /**
   * Ponte di assi che crolla: ogni asse è una piccola mensola. Chi ci sta sopra la fa tremare; dopo 26 fotogrammi cade,
   * dopo 5 secondi torna. Di corsa si passa, perché le assi cadono dietro; fermandosi si cade. Come la mensola, le fa
   * cadere sia l'eroe sia Tails: chi resta indietro su un'asse cade anche se l'altro è già passato.
   */
  private updatePlankBridge(cl: CollapsingLedgeObj, player: Player, sidekick: Player | undefined): void {
    const left = cl.x - cl.width / 2;
    const half = PLANK_WIDTH / 2;
    // Chi è lontano dal ponte non ci sta sopra: il ciclo fa solo correre i tempi delle assi
    const near = (a: Player) => a.x >= left - 32 && a.x <= left + cl.width + 32;
    const leader = near(player);
    const follower = sidekick !== undefined && near(sidekick);
    let broke = false;
    for (let i = 0; i < cl.planks.length; i++) {
      const pk = cl.planks[i];
      const cx = left + i * PLANK_WIDTH + half;
      if (pk.state === 'collapsed') {
        pk.respawnTimer--;
        if (pk.respawnTimer <= 0) {
          pk.state = 'intact';
          pk.timer = 0;
        }
        continue;
      }
      if (leader && this.isStandingOnSolidTop(player, cx, cl.y, half)) {
        player.landOnSolidObject(cl.y);
        if (pk.state === 'intact') {
          pk.state = 'shaking';
          pk.timer = LEDGE_SHAKE_FRAMES;
        }
      }
      if (follower && sidekick && this.isStandingOnSolidTop(sidekick, cx, cl.y, half)) {
        sidekick.landOnSolidObject(cl.y);
        if (pk.state === 'intact') {
          pk.state = 'shaking';
          pk.timer = LEDGE_SHAKE_FRAMES;
        }
      }
      if (pk.state === 'shaking') {
        pk.timer--;
        if (pk.timer <= 0) {
          pk.state = 'collapsed';
          pk.respawnTimer = LEDGE_RESPAWN_FRAMES;
          this.spawnPlankFall(cx, cl.y, i);
          broke = true;
        }
      }
    }
    // Un suono solo per ponte e per fotogramma, anche se cadono più assi insieme
    if (broke) this.events.push('break_ledge');
  }

  /** L'asse che cade: un pezzo di legno che ruzzola giù. */
  private spawnPlankFall(cx: number, topY: number, index: number): void {
    this.particles.push({
      x: cx,
      y: topY + 3,
      vx: index % 2 === 0 ? -0.3 : 0.3,
      vy: 0.5,
      gravity: 0.22,
      life: 50,
      color: '#a8682c',
      size: 8,
      kind: 'debris',
    });
  }

  /** 0d. Swinging Pendulum Platforms (chain + arc momentum!) */
  private updateSwingingPlatforms(player: Player, sidekick: Player | undefined): void {
    for (const sw of this.swingingPlatforms) {
      const prevX = sw.x;
      const prevY = sw.y;
      sw.phase += sw.speed;
      const len = sw.chainLinks * 16;
      const ang = Math.sin(sw.phase) * sw.maxAngle;
      sw.x = sw.pivotX + Math.sin(ang) * len;
      sw.y = sw.pivotY + Math.cos(ang) * len;
      const dxMove = sw.x - prevX;
      const dyMove = sw.y - prevY;
      const topY = sw.y - 8;

      if (this.isStandingOnSolidTop(player, sw.x, topY, 24, Math.max(0, dyMove))) {
        player.x += dxMove;
        player.landOnSolidObject(topY);
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, sw.x, topY, 24, Math.max(0, dyMove))) {
        sidekick.x += dxMove;
        sidekick.landOnSolidObject(topY);
      }
    }
  }

  /** 0e. High-Speed S-Tubes (force rolling tunnel momentum!) */
  private updateSpeedTubes(actors: readonly Player[]): void {
    for (const tb of this.speedTubes) for (const player of actors) {
      if (
        !player.dead &&
        Math.abs(player.x - tb.x) < tb.w / 2 &&
        Math.abs(player.y - tb.y) < tb.h / 2
      ) {
        if (!player.rolling) {
          player.rolling = true;
          this.events.push('dash_pad');
        }
        player.tubeTimer = 24;
        player.facing = tb.exitDir;
        player.gsp = tb.boostSpeed * tb.exitDir;
        player.xsp = player.gsp;
        player.controlLock = 14;
      }
    }
  }

  /** 0e2. Volcano Foundry Conveyor Belts (one-way solid top that carries the rider with wall check) */
  private updateConveyors(player: Player, terrain: TerrainMap, sidekick: Player | undefined): void {
    for (const cv of this.conveyors) {
      cv.scroll = (cv.scroll + cv.speed) % 1024;
      const halfW = cv.width / 2;
      if (this.isStandingOnSolidTop(player, cv.x, cv.y, halfW)) {
        player.landOnSolidObject(cv.y);
        const dir = cv.speed >= 0 ? SensorDir.RIGHT : SensorDir.LEFT;
        const wallHit = terrain.castSensor(
          player.x + (cv.speed >= 0 ? PHYS.PUSH_RADIUS : -PHYS.PUSH_RADIUS) + cv.speed,
          player.y,
          dir,
          player.layer,
          true
        );
        if (!wallHit.found || wallHit.distance >= 0) {
          player.x += cv.speed;
        }
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, cv.x, cv.y, halfW)) {
        sidekick.landOnSolidObject(cv.y);
        sidekick.x += cv.speed;
      }
    }
  }

  /** 0e3. Volcano Foundry Flame Jets (idle -> smoking warning -> lethal fire column) */
  private updateFlameJets(hero: Player, actors: readonly Player[], state: ObjectUpdateState): void {
    for (const fj of this.flameJets) {
      const prevPhase = flameJetPhase(fj);
      fj.timer = (fj.timer + 1) % Math.max(1, fj.period);
      const ph = flameJetPhase(fj);
      if (ph === 'active' && prevPhase !== 'active' && Math.abs(hero.x - fj.x) < 260) {
        this.events.push(fj.laser ? 'laser_beam' : 'flame_jet');
      }
      if (ph !== 'active') continue;
      const colH = flameJetHeight(fj);
      for (const player of actors) {
        if (
          !player.dead &&
          Math.abs(player.x - fj.x) < player.widthRadius + 9 &&
          player.y + player.heightRadius > fj.y - colH &&
          player.y - player.heightRadius < fj.y &&
          (fj.laser || !this.isFireproof(player)) &&
          player.instaShieldTimer === 0
        ) {
          this.damagePlayer(player, fj.x, state, false);
        }
      }
    }
  }

  /** 0e4. Volcano Foundry Lava: a solid surface that burns (Flame Shield / Super / Invincible walk on it) */
  private updateLava(player: Player, state: ObjectUpdateState, sidekick: Player | undefined, second: Player | undefined): void {
    this.updateLavaRise(player);
    if (this.lavaLevelY !== null) {
      const lavaY = this.lavaLevelY;
      const touchLava = (actor: Player, canBurn: boolean) => {
        if (actor.dead || actor.ysp < 0) return;
        if (actor.y + actor.heightRadius < lavaY) return;
        if (!canBurn) {
          // CPU sidekick: pits are walled steel shafts it cannot jump out of, so it flies back to the leader
          if (actor.flying) return;
          actor.landOnSolidObject(lavaY);
          actor.rescueRequested = true;
          return;
        }
        if (actor.hurt || actor.invulnTimer > 0 || this.isFireproof(actor)) {
          actor.landOnSolidObject(lavaY);
          return;
        }
        this.damagePlayer(actor, actor.x - actor.facing * 8, state, false);
        if (actor.dead) return;
        // Bounce high out of the magma, like the official lava hazards
        actor.y = lavaY - actor.heightRadius;
        actor.ysp = -7.5;
        actor.grounded = false;
        for (let i = 0; i < 4; i++) {
          this.particles.push({
            x: actor.x + (i - 1.5) * 6,
            y: lavaY - 2,
            vx: (i - 1.5) * 0.5,
            vy: -1.6 - i * 0.3,
            gravity: 0.12,
            life: 26,
            color: i % 2 === 0 ? '#ffb030' : '#ff5010',
            size: 3,
            kind: 'dot',
          });
        }
      };
      touchLava(player, true);
      if (sidekick) touchLava(sidekick, sidekick === second);
    }
  }

  /** 0f. Underwater Air Bubblers & Rising Breathable Bubbles! */
  private updateAirBubbles(actors: readonly Player[], waterLevelY: number | undefined): void {
    if (waterLevelY !== undefined) {
      for (const ab of this.airBubblers) {
        ab.timer++;
        if (ab.timer === 45 || ab.timer === 85) {
          this.waterBubbles.push({
            x: ab.x,
            y: ab.y - 8,
            baseX: ab.x,
            vy: -0.65,
            phase: this.random.next() * 6,
            big: false,
            life: 260,
          });
        } else if (ab.timer >= 120) {
          ab.timer = 0;
          this.waterBubbles.push({
            x: ab.x,
            y: ab.y - 10,
            baseX: ab.x,
            vy: -0.75,
            phase: this.random.next() * 6,
            big: true,
            life: 320,
          });
        }
      }

      for (let i = this.waterBubbles.length - 1; i >= 0; i--) {
        const wb = this.waterBubbles[i];
        wb.phase += 0.08;
        wb.y += wb.vy;
        wb.x = wb.baseX + Math.sin(wb.phase) * 5;
        wb.life--;
        if (wb.life <= 0 || wb.y <= waterLevelY + 2) {
          this.waterBubbles.splice(i, 1);
          continue;
        }
        const breather = wb.big
          ? actors.find((a) => a.underwater && !a.dead && Math.hypot(a.x - wb.x, a.y - wb.y) < 18)
          : undefined;
        if (breather) {
          breather.breatheAirBubble();
          this.particles.push({
            x: wb.x,
            y: wb.y,
            vx: 0,
            vy: 0,
            life: 12,
            maxLife: 12,
            color: '#ffffff',
            size: 32,
            kind: 'sprite',
            sprite: 'spr_bubble_burst',
            frameDelay: 6,
          });
          this.waterBubbles.splice(i, 1);
        }
      }
    }
  }

  /** 1. Rings (with Lightning Shield magnet, scattered bounce, and 100-ring 1UP!) */
  private updateRings(player: Player, terrain: TerrainMap, state: ObjectUpdateState, sidekick: Player | undefined): void {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (r.collected) continue;

      if (r.scattered) {
        r.life--;
        if (r.pickupDelay > 0) r.pickupDelay--;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.09375;
        if (r.vy > 0) {
          const hit = terrain.castSensor(r.x, r.y + 8, SensorDir.DOWN, 0, false);
          if (hit.found && hit.distance <= 0 && hit.distance >= -12) {
            r.y += hit.distance;
            r.vy *= -0.75;
          } else if (this.lavaLevelY !== null && r.y + 8 >= this.lavaLevelY) {
            r.y = this.lavaLevelY - 8;
            r.vy *= -0.75;
          }
        }
      } else if (player.shield === 'lightning' && !player.hurt && !player.dead) {
        const dx = player.x - r.x;
        const dy = player.y - r.y;
        const dist = Math.hypot(dx, dy);
        if (dist < PHYS.LIGHTNING_MAGNET_RADIUS && dist > 1) {
          r.x += (dx / dist) * 5.5;
          r.y += (dy / dist) * 5.5;
        }
      }

      const checkRingPickup = (actor: Player) => {
        if (r.collected || r.pickupDelay > 0 || actor.hurt || actor.dead) return;
        const dx = Math.abs(actor.x - r.x);
        const dy = Math.abs(actor.y - r.y);
        if (dx < actor.widthRadius + 8 && dy < actor.heightRadius + 8) {
          r.collected = true;
          state.rings++;
          state.score += 10;
          this.spawnRingSparkle(r.x, r.y);
          this.events.push('ring');

          const threshold = state.nextLifeRings ?? 100;
          if (state.rings >= threshold) {
            if (state.lives !== undefined) state.lives++;
            state.nextLifeRings = threshold + 100;
            this.events.push('extra_life');
          }
        }
      };
      checkRingPickup(player);
      if (sidekick) checkRingPickup(sidekick);
    }
  }

  /** 1b. Hidden Giant Rings (Special Stage Chaos Emerald portal!) */
  private updateGiantRings(player: Player): void {
    for (const gr of this.giantRings) {
      if (gr.flashTimer > 0) gr.flashTimer--;
      if (gr.collected || player.dead) continue;
      if (Math.hypot(player.x - gr.x, player.y - gr.y) < 30) {
        gr.collected = true;
        gr.flashTimer = 24;
        this.events.push('giant_ring');
      }
    }
  }

  /** 2. Springs */
  private updateSprings(actors: readonly Player[]): void {
    for (const s of this.springs) if (s.animTimer > 0) s.animTimer--;
    for (const s of this.springs) for (const player of actors) {
      if (player.dead) continue;
      const dx = Math.abs(player.x - s.x);
      const dy = player.y - s.y;
      if (s.dir === 'up') {
        if (dx < 18 && dy > -34 && dy < 4 && player.ysp >= -1) {
          player.launchFromSpring(0, s.color === 'red' ? -16 : -10);
          s.animTimer = 20;
          this.events.push('spring');
        }
      } else if (s.dir === 'up_right' || s.dir === 'up_left') {
        if (Math.abs(player.x - s.x) < 20 && Math.abs(player.y - (s.y - 14)) < 22) {
          const spd = s.color === 'red' ? 11.5 : 8.5;
          player.launchFromSpring(s.dir === 'up_left' ? -spd : spd, -spd, 14);
          s.animTimer = 20;
          this.events.push('spring');
        }
      } else {
        if (Math.abs(player.x - s.x) < 16 && Math.abs(player.y - (s.y - 16)) < 20) {
          const spd = s.color === 'red' ? 16 : 10;
          player.launchFromSpring(s.dir === 'left' ? -spd : spd, 0, 16);
          s.animTimer = 20;
          this.events.push('spring');
        }
      }
    }
  }

  /** 2b. Speed Dash Pads (16-bit Booster Pad with speed sparks + dash_pad SFX!) */
  private updateDashPads(actors: readonly Player[]): void {
    for (const dp of this.dashPads) {
      if (dp.cooldown > 0) dp.cooldown--;
      if (dp.cooldown2) dp.cooldown2--;
      for (const player of actors) {
        const hero = player === actors[0];
        if (
          !(hero ? dp.cooldown : dp.cooldown2) &&
          !player.dead &&
          player.grounded &&
          Math.abs(player.x - dp.x) < 24 &&
          Math.abs(player.y + player.heightRadius - dp.y) < 14
        ) {
          player.gsp = 13.5 * dp.dir;
          player.facing = dp.dir;
          player.controlLock = 14;
          if (hero) dp.cooldown = 16;
          else dp.cooldown2 = 16;
          this.spawnRingSparkle(dp.x, dp.y - 10);
          this.events.push('dash_pad');
        }
      }
    }
  }

  /** 2c. Pinball Bumpers (radial 7.0 px/f bounce, +10 score while hitsLeft > 0!) */
  private updateBumpers(actors: readonly Player[], state: ObjectUpdateState): void {
    for (const bp of this.bumpers) if (bp.hitTimer > 0) bp.hitTimer--;
    for (const bp of this.bumpers) for (const player of actors) {
      if (player.dead || bp.hitTimer > 10) continue;
      const dx = player.x - bp.x;
      const dy = player.y - bp.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 16 + player.widthRadius) {
        const ang = dist > 0.01 ? Math.atan2(dy, dx) : -Math.PI / 2;
        player.xsp = Math.cos(ang) * 7.0;
        player.ysp = Math.sin(ang) * 7.0;
        player.gsp = player.xsp;
        player.grounded = false;
        player.gliding = false;
        player.glideSliding = false;
        player.glideFalling = false;
        player.flying = false;
        player.x = bp.x + Math.cos(ang) * (17 + player.widthRadius);
        player.y = bp.y + Math.sin(ang) * (17 + player.widthRadius);
        bp.hitTimer = 16;
        if (bp.hitsLeft > 0) {
          bp.hitsLeft--;
          state.score += 10;
        }
        this.spawnRingSparkle(bp.x + Math.cos(ang) * 14, bp.y + Math.sin(ang) * 14);
        this.events.push('bumper');
      }
    }
  }

  /** 2d. Pushable Temple / Emerald Blocks (32x32 solid block with gravity & side pushing!) */
  private updatePushBlocks(actors: readonly Player[], terrain: TerrainMap, sidekick: Player | undefined, heroPushDir: -1 | 0 | 1): void {
    for (let i = 0; i < this.pushBlocks.length; i++) {
      const pb = this.pushBlocks[i];
      // Gravity & floor snapping
      const hL = terrain.castSensor(pb.x - 12, pb.y, SensorDir.DOWN, 0, false);
      const hR = terrain.castSensor(pb.x + 12, pb.y, SensorDir.DOWN, 0, false);
      let floorDist: number | null = null;
      if (hL.found && hR.found) floorDist = Math.min(hL.distance, hR.distance);
      else if (hL.found) floorDist = hL.distance;
      else if (hR.found) floorDist = hR.distance;

      if (floorDist !== null && floorDist <= 2 && floorDist >= -12) {
        pb.y += floorDist;
        pb.vy = 0;
      } else {
        pb.vy = Math.min(8, pb.vy + 0.21875);
        pb.y += pb.vy;
      }

      if (actors[0].dead) continue;
      const halfW = 16;
      const halfH = 16;
      for (const player of actors) {
        if (player.dead) continue;
        const pushInputDir = player === actors[0] ? heroPushDir : player.inputDir;
        // Un attore può averlo appena spinto: si riparte da dove sta ora
        const topY = pb.y - 32;
        const cy = pb.y - 16;
        const dx = player.x - pb.x;
        const dy = player.y - cy;

        if (this.isStandingOnSolidTop(player, pb.x, topY, halfW, Math.max(0, pb.vy))) {
          player.landOnSolidObject(topY);
        } else {
          const overlapX = player.widthRadius + halfW - Math.abs(dx);
          const overlapY = player.heightRadius + halfH - Math.abs(dy);
          if (overlapX >= -0.5 && overlapY > 0) {
            if (overlapX > 0 && overlapY <= overlapX && dy > 0 && player.ysp < 0) {
              player.y = cy + halfH + player.heightRadius;
              player.ysp = 0;
            } else if (player.y + player.heightRadius > topY + 6) {
              const pushDir: 1 | -1 = dx < 0 ? 1 : -1;
              const wallHit = terrain.castSensor(
                pb.x + pushDir * 16,
                cy,
                pushDir === 1 ? SensorDir.RIGHT : SensorDir.LEFT,
                0,
                false
              );
              const blockedByWall = wallHit.found && wallHit.distance <= 1;
              const blockedByOther = this.pushBlocks.some(
                (other, oi) =>
                  oi !== i &&
                  Math.abs(other.y - pb.y) < 28 &&
                  (pushDir === 1
                    ? other.x > pb.x && other.x - pb.x <= 33
                    : other.x < pb.x && pb.x - other.x <= 33)
              );
              // In due: chi sta dall'altra parte con un muro alle spalle non viene schiacciato
              const pinned = actors.some(
                (o) =>
                  o !== player &&
                  !o.dead &&
                  Math.abs(o.y - cy) < halfH + o.heightRadius &&
                  (o.x - pb.x) * pushDir > 0 &&
                  (o.x - pb.x) * pushDir <= halfW + o.widthRadius + 1 &&
                  terrain.castSensor(o.x + pushDir * o.widthRadius, o.y, pushDir === 1 ? SensorDir.RIGHT : SensorDir.LEFT, o.layer, false).distance <= 1
              );
              const tryingToPush = player.grounded && pushInputDir === pushDir;

              if (tryingToPush && !blockedByWall && !blockedByOther && !pinned) {
                pb.x += pushDir * 0.9;
                player.x = pb.x - pushDir * (halfW + player.widthRadius);
                player.gsp = pushDir * 0.9;
                player.xsp = player.gsp;
                player.pushing = true;
                pb.pushSfxTick = (pb.pushSfxTick ?? 0) + 1;
                if (pb.pushSfxTick % 18 === 1) {
                  this.events.push('push');
                }
              } else {
                player.x = pb.x - pushDir * (halfW + player.widthRadius);
                if (pushDir === 1 ? player.gsp > 0 : player.gsp < 0) {
                  player.gsp = 0;
                }
                player.pushing = tryingToPush && (blockedByWall || blockedByOther || pinned);
                if (pushDir === 1 ? player.xsp > 0 : player.xsp < 0) {
                  player.xsp = 0;
                }
              }
            }
          }
        }
      }
      if (sidekick && !actors.includes(sidekick) && this.isStandingOnSolidTop(sidekick, pb.x, pb.y - 32, halfW, Math.max(0, pb.vy))) {
        sidekick.landOnSolidObject(pb.y - 32);
      }
    }
  }

  /**
   * 3. Monitors (smooth solid-top standing without micro-bounce!). Li rompe anche il secondo giocatore: quello che c'è
   * dentro va sempre all'eroe, così Tails può andarlo a prendere dove l'eroe non arriva.
   */
  private updateMonitors(hero: Player, actors: readonly Player[], state: ObjectUpdateState): void {
    const cardFrames: Record<MonitorKind, number> = {
      ring: 2,
      shoes: 3,
      bubble: 5,
      flame: 6,
      lightning: 7,
      invincibility: 8,
    };
    for (const m of this.monitors) for (const player of actors) {
      if (m.broken || player.dead) continue;
      const mx = m.x;
      const my = m.y - 15;
      const topY = my - 15;
      const dx = player.x - mx;
      const dy = player.y - my;
      // L'Insta-Shield allunga la scatola che rompe il monitor (Player.attackReachX/Y)
      const overlapX = player.widthRadius + 14 + player.attackReachX - Math.abs(dx);
      const overlapY = player.heightRadius + 15 + player.attackReachY - Math.abs(dy);
      const touchingTop = this.isStandingOnSolidTop(player, mx, topY, 14 + player.attackReachX);

      const hitFromBelow = overlapX > 0 && overlapY > 0 && dy > 6 && player.ysp < 0;
      const canBreak =
        player.rolling ||
        player.jumping ||
        player.spindashing ||
        player.gliding ||
        player.glideSliding ||
        player.isSuper ||
        player.instaShieldTimer > 0 ||
        player.flameDashTimer > 0 ||
        player.invincibilityTimer > 0 ||
        player.bubbleDropping ||
        hitFromBelow;

      if (((overlapX > 0 && overlapY > 0) || touchingTop) && canBreak) {
        m.broken = true;
        if (!player.grounded && player.ysp >= 0) {
          player.ysp = -Math.max(4.5, Math.abs(player.ysp));
        } else if (hitFromBelow) {
          player.ysp = Math.abs(player.ysp) * 0.5;
        }
        // Sott'acqua fuoco e fulmine si spengono subito: rotti da Tails non tolgono all'eroe lo scudo che ha
        const fizzles = player !== hero && hero.underwater && hero.shield !== 'none' && (m.kind === 'flame' || m.kind === 'lightning');
        if (!fizzles) this.applyMonitorReward(m.kind, hero, state);
        this.spawnExplosion(mx, my);
        this.particles.push({
          x: mx,
          y: my - 4,
          vx: 0,
          vy: -1.1,
          life: 44,
          maxLife: 44,
          color: '#ffffff',
          size: 16,
          kind: 'card',
          sprite: 'spr_item_card',
          fixedFrame: cardFrames[m.kind],
        });
        this.events.push('explosion');
      } else if (touchingTop) {
        player.landOnSolidObject(topY);
      } else if (overlapX > 0 && overlapY > 0 && player.y + player.heightRadius > topY + 6) {
        if (dx < 0) {
          player.x = mx - 14 - player.widthRadius;
          if (player.gsp > 0) {
            player.gsp = 0;
            player.pushing = true;
          }
          if (player.xsp > 0) player.xsp = 0;
        } else {
          player.x = mx + 14 + player.widthRadius;
          if (player.gsp < 0) {
            player.gsp = 0;
            player.pushing = true;
          }
          if (player.xsp < 0) player.xsp = 0;
        }
      }
    }
  }

  /** 3b. Solid Rocks (FIXED: butter-smooth standing on top with zero 2-frame bounce!) */
  private updateRocks(actors: readonly Player[]): void {
    for (const rk of this.rocks) for (const player of actors) {
      if (player.dead) continue;
      const rx = rk.x;
      const halfW = 20;
      const halfH = 14;
      const ry = rk.y - halfH;
      const topY = rk.y - halfH * 2;
      const dx = player.x - rx;
      const dy = player.y - ry;

      if (this.isStandingOnSolidTop(player, rx, topY, halfW)) {
        player.landOnSolidObject(topY);
      } else {
        const overlapX = player.widthRadius + halfW - Math.abs(dx);
        const overlapY = player.heightRadius + halfH - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          if (overlapY <= overlapX && dy > 0 && player.ysp < 0) {
            player.y = ry + halfH + player.heightRadius;
            player.ysp = 0;
          } else if (player.y + player.heightRadius > topY + 6) {
            if (dx < 0) {
              player.x = rx - halfW - player.widthRadius;
              if (player.gsp > 0) {
                player.gsp = 0;
                player.pushing = true;
              }
              if (player.xsp > 0) player.xsp = 0;
            } else {
              player.x = rx + halfW + player.widthRadius;
              if (player.gsp < 0) {
                player.gsp = 0;
                player.pushing = true;
              }
              if (player.xsp < 0) player.xsp = 0;
            }
          }
        }
      }
    }
  }

  /** 3c. Breakable Checkered Walls (shatter on fast roll / spindash / Knuckles / Super / Flame Dash!) */
  private updateBreakableWalls(actors: readonly Player[]): void {
    for (const bw of this.breakableWalls) for (const player of actors) {
      if (bw.broken || player.dead) continue;
      const wx = bw.x;
      const halfW = 16;
      const halfH = 32;
      const wy = bw.y - halfH;
      const topY = bw.y - halfH * 2;
      const dx = player.x - wx;
      const dy = player.y - wy;
      const overlapX = player.widthRadius + halfW - Math.abs(dx);
      const overlapY = player.heightRadius + halfH - Math.abs(dy);

      const fastRoll = player.rolling && Math.abs(player.gsp) >= 4.0;
      const knucklesSmash =
        player.character === 'knuckles' &&
        (overlapX < overlapY || player.gliding || player.glideSliding || Math.abs(player.gsp) > 0.2);
      const canSmash =
        fastRoll ||
        knucklesSmash ||
        player.isSuper ||
        player.spindashing ||
        player.flameDashTimer > 0 ||
        player.invincibilityTimer > 0;

      if (overlapX > 0 && overlapY > 0 && canSmash && player.y + player.heightRadius > topY + 8) {
        bw.broken = true;
        const pushDir: 1 | -1 = dx < 0 ? 1 : -1;
        this.spawnWallDebris(wx, bw.y, pushDir);
        this.events.push('wall_break');
      } else if (this.isStandingOnSolidTop(player, wx, topY, halfW)) {
        player.landOnSolidObject(topY);
      } else if (overlapX > 0 && overlapY > 0 && player.y + player.heightRadius > topY + 6) {
        if (dx < 0) {
          player.x = wx - halfW - player.widthRadius;
          if (player.gsp > 0) {
            player.gsp = 0;
            player.pushing = true;
          }
          if (player.xsp > 0) player.xsp = 0;
        } else {
          player.x = wx + halfW + player.widthRadius;
          if (player.gsp < 0) {
            player.gsp = 0;
            player.pushing = true;
          }
          if (player.xsp < 0) player.xsp = 0;
        }
      }
    }
  }

  /** 4. Authentic 1:1 Mega Drive Vertical Spikes!
   * SOLID BLOCK ON LEFT/RIGHT SIDES (NO DAMAGE when walking into side — stops & pushes!),
   * LETHAL ONLY ON THE SHARP TOP TIPS when landing/falling from above!
   */
  private updateSpikes(actors: readonly Player[], terrain: TerrainMap, state: ObjectUpdateState): void {
    for (const sp of this.spikes) for (const player of actors) {
      if (player.dead) continue;
      const sx = sp.x;
      const halfW = 14;
      const halfH = 16;
      const sy = sp.y - halfH;
      const topY = sp.y - 32;
      const dx = player.x - sx;
      const dy = player.y - sy;
      const feetY = player.y + player.heightRadius;

      // Top tips check FIRST
      if (
        Math.abs(dx) <= halfW + player.widthRadius - 3 &&
        player.ysp >= 0 &&
        feetY >= topY - 3 &&
        feetY <= topY + 12
      ) {
        // Chi è già stato colpito (rimbalzo all'indietro) atterra sulle punte come su un blocco,
        // come nell'originale: prima ci passava attraverso e finiva dentro la spina.
        if (
          !player.hurt &&
          player.instaShieldTimer === 0 &&
          player.invulnTimer === 0 &&
          player.invincibilityTimer === 0 &&
          !player.isSuper
        ) {
          this.damagePlayer(player, sx, state, true);
        } else {
          player.landOnSolidObject(topY);
        }
      } else {
        // Solid side wall check (ZERO damage when bumping into the side of spikes!)
        const overlapX = player.widthRadius + halfW - Math.abs(dx);
        const overlapY = player.heightRadius + halfH - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0 && feetY > topY + 6) {
          // Una spina contro un muro non spinge l'eroe dentro il terreno (cadrebbe fuori dal mondo):
          // lo spinge dall'altra parte, oppure, se è chiuso da tutte e due, lo posa sulle punte.
          const intoWall = (side: -1 | 1) => {
            const hit = terrain.castSensor(
              sx + side * (halfW + player.widthRadius),
              player.y,
              side === 1 ? SensorDir.RIGHT : SensorDir.LEFT,
              player.layer,
              true
            );
            return hit.found && hit.distance < 0;
          };
          let pushLeft = dx < 0;
          if (intoWall(pushLeft ? -1 : 1)) pushLeft = !pushLeft;
          if (intoWall(pushLeft ? -1 : 1)) {
            if (
              !player.hurt &&
              player.instaShieldTimer === 0 &&
              player.invulnTimer === 0 &&
              player.invincibilityTimer === 0 &&
              !player.isSuper
            ) {
              this.damagePlayer(player, sx, state, true);
            } else {
              player.landOnSolidObject(topY);
            }
          } else if (pushLeft) {
            player.x = sx - halfW - player.widthRadius;
            if (player.gsp > 0) {
              player.gsp = 0;
              player.pushing = true;
            }
            if (player.xsp > 0) player.xsp = 0;
          } else {
            player.x = sx + halfW + player.widthRadius;
            if (player.gsp < 0) {
              player.gsp = 0;
              player.pushing = true;
            }
            if (player.xsp < 0) player.xsp = 0;
          }
        }
      }
    }
  }

  /** 5. Segnapunti; con BONUS_PORTAL_RINGS anelli sopra si apre per poco il portale del bonus, che si prende saltando. */
  private updateCheckpoints(player: Player, state: ObjectUpdateState): void {
    for (const cp of this.checkpoints) {
      if (cp.spinTimer && cp.spinTimer > 0) cp.spinTimer--;
      if (cp.bonusPortalTimer && cp.bonusPortalTimer > 0) {
        cp.bonusPortalTimer--;
        if (
          !player.dead &&
          !player.grounded &&
          Math.hypot(player.x - cp.x, player.y - (cp.y - BONUS_PORTAL_RISE)) < BONUS_PORTAL_RADIUS
        ) {
          cp.bonusPortalTimer = 0;
          cp.bonusUsed = true;
          this.events.push('bonus_warp');
        }
      }
      if (cp.activated || player.dead) continue;
      if (Math.abs(player.x - cp.x) < 16 && Math.abs(player.y - (cp.y - 28)) < 36) {
        cp.activated = true;
        cp.spinTimer = 36;
        state.respawnX = cp.x;
        state.respawnY = cp.y - 24;
        if (state.rings >= BONUS_PORTAL_RINGS && !cp.bonusUsed) {
          cp.bonusPortalTimer = BONUS_PORTAL_FRAMES;
        }
        this.events.push('checkpoint');
      }
    }
  }

  /** 6. Smarter Badniks (Moto Bug, Buzz Bomber, Chopper, AND Crabmeat!) */
  private updateEnemies(
    player: Player,
    actors: readonly Player[],
    terrain: TerrainMap,
    state: ObjectUpdateState,
    waterLevelY: number | undefined,
    sidekick: Player | undefined
  ): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.phase += 0.08;

      if (e.kind === 'motobug') {
        e.x += e.vx;
        if (Math.abs(e.x - e.startX) > e.patrolRange) {
          e.vx *= -1;
        }
        const floorHit = terrain.castSensor(e.x, e.y + 14, SensorDir.DOWN, 0, false);
        if (floorHit.found && Math.abs(floorHit.distance) <= OBJECT_FLOOR_RANGE) {
          e.y += floorHit.distance;
        }
        e.smokeTimer = (e.smokeTimer ?? 0) + 1;
        if (e.smokeTimer >= 18) {
          e.smokeTimer = 0;
          this.particles.push({
            x: e.x - Math.sign(e.vx) * 16,
            y: e.y - 2,
            vx: -Math.sign(e.vx) * 0.25,
            vy: -0.3,
            life: 24,
            maxLife: 24,
            color: '#ffffff',
            size: 8,
            kind: 'sprite',
            sprite: 'spr_moto_bug_smoke',
            frameDelay: 3,
          });
        }
      } else if (e.kind === 'crabmeat') {
        // Authentic Green Hill Crabmeat: patrols ledge, stops, fires twin arcing plasma orbs!
        if (e.fireCooldown && e.fireCooldown > 0) e.fireCooldown--;
        const stateAI = e.aiState ?? 'roam';
        if (stateAI === 'roam') {
          e.x += e.vx;
          const floorHit = terrain.castSensor(e.x, e.y + 15, SensorDir.DOWN, 0, false);
          if (floorHit.found && Math.abs(floorHit.distance) <= OBJECT_FLOOR_RANGE) {
            e.y += floorHit.distance;
          }
          if (Math.abs(e.x - e.startX) > e.patrolRange) {
            e.vx *= -1;
            e.aiState = 'hover';
            e.aiTimer = 32;
          }
        } else if (stateAI === 'hover') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'fire';
            e.aiTimer = 28;
            if (Math.abs(player.x - e.x) < 220) {
              // Fire twin arcing plasma orbs left & right!
              this.projectiles.push({
                x: e.x - 16,
                y: e.y - 10,
                vx: -1.6,
                vy: -3.5,
                gravity: 0.14,
                life: 110,
                crabOrb: true,
              });
              this.projectiles.push({
                x: e.x + 16,
                y: e.y - 10,
                vx: 1.6,
                vy: -3.5,
                gravity: 0.14,
                life: 110,
                crabOrb: true,
              });
              this.events.push('projectile');
            }
          }
        } else if (stateAI === 'fire') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'roam';
          }
        }
      } else if (e.kind === 'buzzbomber') {
        if (e.fireCooldown && e.fireCooldown > 0) e.fireCooldown--;
        const stateAI = e.aiState ?? 'roam';

        if (stateAI === 'roam') {
          e.x += e.vx;
          e.y = e.startY + Math.sin(e.phase) * 6;
          if (Math.abs(e.x - e.startX) > e.patrolRange) {
            e.vx *= -1;
          }
          const distX = player.x - e.x;
          const distY = player.y - e.y;
          if (
            !player.dead &&
            (!e.fireCooldown || e.fireCooldown <= 0) &&
            Math.abs(distX) < 120 &&
            Math.abs(distX) > 28 &&
            distY > 0 &&
            distY < 130
          ) {
            e.aiState = 'hover';
            e.aiTimer = 24;
            e.vx = Math.abs(e.vx) * (distX >= 0 ? 1 : -1);
          }
        } else if (stateAI === 'hover') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'fire';
            e.aiTimer = 20;
            const dir = Math.sign(e.vx) || -1;
            this.projectiles.push({
              x: e.x + dir * 14,
              y: e.y + 10,
              vx: dir * 2.2,
              vy: 2.2,
              life: 140,
            });
            this.events.push('projectile');
          }
        } else if (stateAI === 'fire') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'roam';
            e.fireCooldown = 140;
          }
        }
      } else if (e.kind === 'chopper') {
        e.vy = (e.vy ?? -7.0) + 0.16;
        e.y += e.vy;
        if (e.y >= e.startY) {
          e.y = e.startY;
          e.vy = -7.0;
        }
      } else if (e.kind === 'coconuts') {
        // Authentic Sonic 2 Emerald Hill palm-climbing monkey with overhead windup before throwing!
        if (e.fireCooldown && e.fireCooldown > 0) e.fireCooldown--;
        e.facing = player.x >= e.x ? 1 : -1;
        const stateAI = e.aiState ?? 'roam';
        if (stateAI === 'roam') {
          const climbSpeed = e.vy ?? 0.75;
          e.y += climbSpeed;
          const range = Math.max(18, e.patrolRange || 34);
          if (Math.abs(e.y - e.startY) > range) {
            e.vy = -climbSpeed;
          }
          if (
            !player.dead &&
            (!e.fireCooldown || e.fireCooldown <= 0) &&
            Math.abs(player.x - e.x) < 160 &&
            Math.abs(player.y - e.y) < 140
          ) {
            // Brief 12-frame arm windup before releasing coconut
            e.aiState = 'hover';
            e.aiTimer = 12;
          }
        } else if (stateAI === 'hover') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'fire';
            e.aiTimer = 16;
            this.projectiles.push({
              x: e.x + e.facing * 12,
              y: e.y + 4,
              vx: e.facing * 2.2,
              vy: -3.2,
              gravity: 0.13,
              life: 130,
              coconut: true,
            });
            e.fireCooldown = 110;
            this.events.push('projectile');
          }
        } else {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'roam';
          }
        }
      } else if (e.kind === 'newtron') {
        // Camaleonte mimetico: compare quando l'eroe si avvicina e resta pieno finché l'eroe gli sta vicino
        if (e.fireCooldown && e.fireCooldown > 0) e.fireCooldown--;
        const stateAI = e.aiState ?? 'roam';
        const watching =
          !player.dead && Math.abs(player.x - e.x) < NEWTRON_SHOW_RANGE_X && Math.abs(player.y - e.y) < NEWTRON_SHOW_RANGE_Y;
        const alpha = newtronAlpha(e);
        e.cloakAlpha =
          watching || stateAI !== 'roam' ? Math.min(1, alpha + NEWTRON_FADE_IN) : Math.max(NEWTRON_CLOAK_MIN, alpha - NEWTRON_FADE_OUT);
        if (stateAI === 'roam') {
          if (
            !player.dead &&
            (!e.fireCooldown || e.fireCooldown <= 0) &&
            Math.abs(player.x - e.x) < 175 &&
            Math.abs(player.y - e.y) < 120
          ) {
            e.facing = player.x >= e.x ? 1 : -1;
            e.aiState = 'hover';
            e.aiTimer = 24;
          }
        } else if (stateAI === 'hover') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            // In 24 fotogrammi è comparso del tutto da tempo
            e.cloakAlpha = 1;
            e.aiState = 'fire';
            e.aiTimer = 32;
            const dir = e.facing ?? (player.x >= e.x ? 1 : -1);
            this.projectiles.push({
              x: e.x + dir * 16,
              y: e.y - 4,
              vx: dir * 3.0,
              vy: 0,
              life: 120,
              plasmaBolt: true,
            });
            this.events.push('projectile');
          }
        } else if (stateAI === 'fire') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'roam';
            e.fireCooldown = 120;
          }
        }
      } else if (e.kind === 'sol') {
        // Authentic Sonic 1 Star Light / Ruins fire-orbiting Sol badnik!
        e.x += e.vx;
        e.y = e.startY + Math.sin(e.phase * 0.7) * 8;
        if (Math.abs(e.x - e.startX) > Math.max(16, e.patrolRange)) {
          e.vx *= -1;
        }
        e.facing = e.vx >= 0 ? 1 : -1;
        for (const player of actors) {
          if (
            player.dead ||
            player.shield === 'flame' ||
            player.instaShieldTimer > 0 ||
            player.invulnTimer > 0 ||
            player.invincibilityTimer > 0 ||
            player.isSuper
          ) {
            continue;
          }
          for (let fi = 0; fi < 4; fi++) {
            const ang = e.phase * 1.15 + fi * (Math.PI / 2);
            const fx = e.x + Math.cos(ang) * 26;
            const fy = e.y + Math.sin(ang) * 26;
            if (Math.hypot(player.x - fx, player.y - fy) < 8 + player.widthRadius) {
              this.damagePlayer(player, fx, state, false);
              break;
            }
          }
        }
      } else if (e.kind === 'masher') {
        // Authentic Sonic 2 Emerald Hill / Hydro Ruins snapping piranha!
        const prevY = e.y;
        e.vy = (e.vy ?? -6.8) + 0.15;
        e.y += e.vy;
        if (
          waterLevelY !== undefined &&
          ((prevY >= waterLevelY && e.y < waterLevelY) || (prevY <= waterLevelY && e.y > waterLevelY))
        ) {
          this.spawnWaterSplash(e.x, waterLevelY);
        }
        if (e.y >= e.startY) {
          e.y = e.startY;
          e.vy = -6.8;
        }
      }

      if (player.dead) continue;

      // Sidekick Tails can also bash badniks safely! (guidato dal secondo giocatore vale la regola dell'eroe, qui sotto)
      if (sidekick && !actors.includes(sidekick) && sidekick.isAttacking) {
        if (Math.abs(sidekick.x - e.x) < 22 && Math.abs(sidekick.y - e.y) < 22) {
          e.alive = false;
          state.score += 100;
          this.spawnExplosion(e.x, e.y, '100');
          this.spawnCritter(e.x, e.y);
          this.events.push('explosion');
          continue;
        }
      }

      const bodyCenterY = e.kind === 'coconuts' ? e.y + 8 : e.y;
      for (const a of actors) {
        if (a.dead) continue;
        const dx = Math.abs(a.x - e.x);
        const dy = Math.abs(a.y - bodyCenterY);
        if (dx >= a.widthRadius + 15 + a.attackReachX || dy >= a.heightRadius + 13 + a.attackReachY) continue;
        const tailsPropellerHit = a.hitsFromFlight(e.x, bodyCenterY);
        if (a.isAttacking || tailsPropellerHit) {
          e.alive = false;
          const pts = COMBO_SCORES[Math.min(COMBO_SCORES.length - 1, a.comboCount)];
          a.comboCount++;
          state.score += pts;
          if (!a.grounded && !a.gliding && !a.flying && a.ysp > 0) {
            a.ysp = -Math.max(4.5, Math.abs(a.ysp));
          }
          this.spawnExplosion(e.x, e.y, pts.toString());
          this.spawnCritter(e.x, e.y);
          this.events.push('explosion');
          break;
        }
        this.damagePlayer(a, e.x, state, false);
      }
    }
  }

  /** 6b. Enemy & Boss Projectiles */
  private updateProjectiles(player: Player, actors: readonly Player[], terrain: TerrainMap, state: ObjectUpdateState): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (pr.deflected) {
        pr.x += pr.vx;
        pr.y += pr.vy;
        if (--pr.life <= 0) this.projectiles.splice(i, 1);
        continue;
      }
      if (pr.homing && !player.dead) {
        const ang = Math.atan2(player.y - pr.y, player.x - pr.x);
        pr.vx += Math.cos(ang) * pr.homing;
        pr.vy += Math.sin(ang) * pr.homing;
        const spd = Math.hypot(pr.vx, pr.vy);
        if (spd > 3.2) {
          pr.vx *= 3.2 / spd;
          pr.vy *= 3.2 / spd;
        }
      }
      pr.x += pr.vx;
      pr.y += pr.vy;
      if (pr.gravity) pr.vy += pr.gravity;
      const pr_r = pr.radius ?? 6;
      if (pr.rollFloor && pr.vy >= 0) {
        const hit = terrain.castSensor(pr.x, pr.y + pr_r, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 2 && hit.distance >= -16) {
          pr.y += hit.distance;
          pr.vy = 0;
        }
      }
      if (pr.burst && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + pr_r, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -16) {
          this.projectiles.splice(i, 1);
          this.burstProjectile(pr, pr.y + pr_r + hit.distance);
          continue;
        }
      }
      if (pr.bounceFloor && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + 6, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -14) {
          pr.y += hit.distance;
          pr.vy = -2.2;
        }
      }
      if (pr.magmaBomb && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + 7, SensorDir.DOWN, 0, false);
        const onLava = this.lavaLevelY !== null && pr.y + 7 >= this.lavaLevelY;
        if ((hit.found && hit.distance <= 0 && hit.distance >= -16) || onLava) {
          const groundY = onLava && !(hit.found && hit.distance <= 0) ? this.lavaLevelY! : pr.y + 7 + hit.distance;
          this.projectiles.splice(i, 1);
          this.splitMagmaBomb(pr.x, groundY);
          continue;
        }
      }
      if (pr.debris && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + 7, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -16) {
          this.projectiles.splice(i, 1);
          this.shatterDebris(pr.x, pr.y + 7 + hit.distance);
          continue;
        }
      }
      if (pr.popOnFloor && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + 4, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -16) {
          this.projectiles.splice(i, 1);
          this.popPluginProjectile(pr.x, pr.y + 4 + hit.distance, pr.skin);
          continue;
        }
      }
      pr.life--;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      // L'Insta-Shield ferma il proiettile nella sua scatola più grande; Tails in volo quello che arriva da sopra (SPG);
      // il vetro del tubo quello che lo tocca. Il colpo fermato rimbalza via, quello che ferisce sparisce
      const hit = actors.find(
        (a) =>
          !a.dead &&
          Math.abs(a.x - pr.x) < a.widthRadius + pr_r + a.attackReachX &&
          Math.abs(a.y - pr.y) < a.heightRadius + pr_r + a.attackReachY
      );
      if (hit) {
        const isFireProj = Boolean(pr.fireball || pr.magmaBomb);
        if (
          hit.isSuper ||
          hit.instaShieldTimer > 0 ||
          hit.invincibilityTimer > 0 ||
          (hit.shield === 'flame' && isFireProj) ||
          hit.hitsFromFlight(pr.x, pr.y) ||
          shieldedByHolder(hit)
        ) {
          deflectProjectile(pr, hit);
        } else {
          this.damagePlayer(hit, pr.x, state, false);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  /** 6c. Rescued Critters */
  private updateCritters(terrain: TerrainMap): void {
    for (let i = this.critters.length - 1; i >= 0; i--) {
      const c = this.critters[i];
      c.life--;
      if (c.life <= 0) {
        this.critters.splice(i, 1);
        continue;
      }
      c.x += c.vx;
      c.y += c.vy;
      c.vy += c.sprite === 'spr_animal_flicky' ? 0.08 : 0.18;
      if (c.vy > 0) {
        const hit = terrain.castSensor(c.x, c.y + 10, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -14) {
          c.y += hit.distance;
          c.vy = c.sprite === 'spr_animal_flicky' ? -2.4 : -3.8;
        }
      }
    }
  }

  /** 6d. Mini-Boss Arena & AI (Giganorbi / Eggmobile Wrecking-Ball / Eggmobile Poseidon Laser!) */
  private updateBoss(player: Player, actors: readonly Player[], state: ObjectUpdateState): void {
    if (this.boss && this.boss.state !== 'defeated') {
      const b = this.boss;
      if (b.hurtTimer > 0) b.hurtTimer--;
      const isEggmobile = b.kind === 'eggmobile';
      const isPoseidon = b.kind === 'eggmobile_laser';
      const isInferno = b.kind === 'eggmobile_flame';
      const isVulcan = b.kind === 'eggmobile_hammer';
      const chainLen = (b.chainLinks ?? 4) * 16;

      if (b.state === 'sleeping') {
        if (!player.dead && player.x >= b.triggerX) {
          b.state = 'intro';
          b.x = b.homeX;
          b.y = b.homeY - 120;
          b.facing = -1;
          b.enraged = false;
          if (isEggmobile) {
            b.ballAngle = 0;
            b.ballX = b.x;
            b.ballY = b.y + 20 + chainLen;
          } else if (isPoseidon) {
            b.laserState = 'sweep';
            b.laserTimer = 96;
            b.laserX = b.homeX;
          } else if (isInferno) {
            b.flameState = 'patrol';
            b.flameTimer = 0;
            b.bombCount = 0;
          } else if (isVulcan) {
            b.hammerState = 'patrol';
            b.hammerTimer = 0;
            b.hammerX = b.homeX;
            b.phase = 0;
            b.attackTimer = 0;
          } else if (isZoneBossKind(b.kind)) {
            resetZoneBoss(b);
          }
          this.events.push('boss_start');
        }
      } else if (b.state === 'intro') {
        this.keepInArena(b, actors);
        b.y += (b.homeY - b.y) * 0.08;
        b.spikeOrbitAngle += 0.05;
        if (isEggmobile) {
          b.ballAngle = 0;
          b.ballX = b.x;
          b.ballY = b.y + 20 + chainLen;
        } else if (isPoseidon) {
          b.laserState = 'sweep';
          b.laserTimer = 96;
          b.laserX = b.x;
        }
        if (Math.abs(b.y - b.homeY) < 3) {
          b.y = b.homeY;
          b.state = 'active';
        }
      } else if (b.state === 'active') {
        this.keepInArena(b, actors);

        if (isZoneBossKind(b.kind)) {
          updateZoneBoss(this, b, player, state, actors);
        } else if (isVulcan) {
          this.updateVulcan(b, player, actors, state);
        } else if (isInferno) {
          // EGGMOBILE INFERNO: Volcano Foundry magma-bomber with a low-sweeping flamethrower!
          const enraged = b.hp <= Math.ceil(b.maxHp / 2);
          b.enraged = enraged;
          const floorY = b.homeY + 112;
          const fState = b.flameState ?? 'patrol';
          const prevBx = b.x;

          if (fState === 'patrol') {
            b.phase += 0.026 * (enraged ? 1.35 : 1.0);
            const targetX = b.homeX + Math.sin(b.phase) * 120;
            const targetY = b.homeY + Math.sin(b.phase * 2) * 10;
            b.x += (targetX - b.x) * 0.08;
            b.y += (targetY - b.y) * 0.08;
            if (Math.abs(b.x - prevBx) > 0.15) b.facing = b.x > prevBx ? 1 : -1;
            b.attackTimer++;
            if (b.attackTimer >= (enraged ? 68 : 92)) {
              b.attackTimer = 0;
              this.projectiles.push({
                x: b.x,
                y: b.y + 26,
                vx: Math.max(-1.6, Math.min(1.6, (player.x - b.x) * 0.012)),
                vy: 0.4,
                gravity: 0.16,
                life: 240,
                magmaBomb: true,
              });
              this.events.push('projectile');
              b.bombCount = (b.bombCount ?? 0) + 1;
              if (b.bombCount >= (enraged ? 2 : 3)) {
                b.bombCount = 0;
                b.flameState = 'charge';
                b.flameTimer = enraged ? 34 : 46;
              }
            }
          } else if (fState === 'charge') {
            // Telegraph: drop to flamethrower height and turn towards the hero while the nozzle glows
            b.flameTimer = (b.flameTimer ?? 1) - 1;
            b.y += (floorY - 58 - b.y) * 0.12;
            b.facing = player.x < b.x ? -1 : 1;
            if (b.flameTimer <= 0) {
              b.flameState = 'blast';
              b.flameTimer = enraged ? 64 : 52;
              this.events.push('flame_jet');
            }
          } else {
            // Blast: horizontal fire jet skimming the floor — jump over it or roll/crouch under it!
            b.flameTimer = (b.flameTimer ?? 1) - 1;
            const dir = b.facing ?? -1;
            b.x = Math.max(b.arenaMinX + 40, Math.min(b.arenaMaxX - 40, b.x + dir * (enraged ? 0.9 : 0.6)));
            b.y += (floorY - 58 - b.y) * 0.12;
            for (const player of actors) {
              if (player.dead || this.isFireproof(player) || player.instaShieldTimer > 0) continue;
              const nearX = b.x + dir * 34;
              const farX = nearX + dir * INFERNO_FLAME_REACH;
              const flameY = b.y + INFERNO_FLAME_OFFSET_Y;
              const minX = Math.min(nearX, farX);
              const maxX = Math.max(nearX, farX);
              if (
                player.x + player.widthRadius > minX &&
                player.x - player.widthRadius < maxX &&
                Math.abs(player.y - flameY) < player.heightRadius + 11
              ) {
                this.damagePlayer(player, b.x, state, false);
              }
            }
            if (b.flameTimer <= 0) {
              b.flameState = 'patrol';
              b.attackTimer = 0;
            }
          }

          for (const a of actors) this.touchHull(b, a, 32, state);
        } else if (isPoseidon) {
          // EGGMOBILE POSEIDON: Hydro Ruins Act 2 Laser-Beam Final Boss!
          const enraged = b.hp <= Math.ceil(b.maxHp / 2);
          b.enraged = enraged;
          const speedMult = enraged ? 1.45 : 1.0;
          const lState = b.laserState ?? 'sweep';
          b.laserTimer = (b.laserTimer ?? 96) - 1;
          const prevBx = b.x;

          if (lState === 'sweep') {
            b.phase += 0.03 * speedMult;
            const targetX = b.homeX + Math.sin(b.phase) * 110;
            const targetY = b.homeY + Math.sin(b.phase * 2) * 12;
            b.x += (targetX - b.x) * 0.09;
            b.y += (targetY - b.y) * 0.09;
            if (b.laserTimer <= 0) {
              b.laserState = 'aim';
              b.laserTimer = enraged ? 18 : 28;
              b.laserX = Math.max(b.arenaMinX + 44, Math.min(b.arenaMaxX - 44, b.x));
            }
          } else if (lState === 'aim') {
            const aimX = b.laserX ?? b.x;
            b.x += (aimX - b.x) * 0.25;
            b.y += (b.homeY - 4 - b.y) * 0.15;
            if (b.laserTimer <= 0) {
              b.laserState = 'beam';
              b.laserTimer = 24;
              b.laserX = b.x;
              this.events.push('laser_beam');
              // Twin floor-skimming aqua-plasma shockwaves left & right (NOT fireball so Flame Shield cannot cheese Poseidon!)
              const floorImpactY = b.homeY + 104;
              const waveSpd = enraged ? 3.2 : 2.3;
              this.projectiles.push({
                x: b.laserX - 10,
                y: floorImpactY,
                vx: -waveSpd,
                vy: -2.2,
                gravity: 0.14,
                life: 110,
                skin: 'neon',
                bounceFloor: true,
              });
              this.projectiles.push({
                x: b.laserX + 10,
                y: floorImpactY,
                vx: waveSpd,
                vy: -2.2,
                gravity: 0.14,
                life: 110,
                skin: 'neon',
                bounceFloor: true,
              });
            }
          } else if (lState === 'beam') {
            // Phase 2 tracking plasma sweep gently follows the player!
            if (enraged && !player.dead) {
              const step = Math.max(-0.95, Math.min(0.95, (player.x - b.x) * 0.04));
              b.x = Math.max(b.arenaMinX + 44, Math.min(b.arenaMaxX - 44, b.x + step));
            }
            b.laserX = b.x;
            for (const a of actors) {
              if (
                !a.dead &&
                Math.abs(a.x - b.laserX) < 12 + a.widthRadius &&
                a.y >= b.y + 16 &&
                a.y <= b.homeY + 124 &&
                a.instaShieldTimer === 0 &&
                a.invulnTimer === 0 &&
                a.invincibilityTimer === 0 &&
                !a.isSuper
              ) {
                this.damagePlayer(a, b.laserX, state, false);
              }
            }
            if (b.laserTimer <= 0) {
              b.laserState = 'sweep';
              b.laserTimer = enraged ? 68 : 104;
            }
          }

          if (Math.abs(b.x - prevBx) > 0.15) {
            b.facing = b.x > prevBx ? 1 : -1;
          }

          for (const a of actors) this.touchHull(b, a, 32, state);
        } else if (isEggmobile) {
          const enraged = b.hp <= Math.ceil(b.maxHp / 2);
          b.enraged = enraged;
          const speedMult = enraged ? 1.42 : 1.0;
          b.phase += 0.028 * speedMult;
          b.attackTimer++;

          const prevBx = b.x;
          const targetX = b.homeX + Math.sin(b.phase) * 112;
          let targetY = b.homeY + Math.sin(b.phase * 2) * 16;
          if (b.diveTimer > 0) {
            b.diveTimer--;
            targetY = b.homeY + 34;
          } else if (enraged && b.attackTimer >= 100) {
            b.attackTimer = 0;
            b.diveTimer = 42;
            const dir = player.x < b.x ? -1 : 1;
            this.projectiles.push({
              x: b.x + dir * 18,
              y: b.y + 12,
              vx: dir * 2.4,
              vy: -1.6,
              gravity: 0.11,
              life: 140,
              fireball: true,
            });
            this.projectiles.push({
              x: b.x - dir * 12,
              y: b.y + 12,
              vx: -dir * 1.9,
              vy: -1.8,
              gravity: 0.11,
              life: 140,
              fireball: true,
            });
            this.events.push('projectile');
          }

          b.x += (targetX - b.x) * 0.085;
          b.y += (targetY - b.y) * 0.085;
          if (Math.abs(b.x - prevBx) > 0.15) {
            b.facing = b.x > prevBx ? 1 : -1;
          }

          // Pendulum Wrecking Ball!
          const maxSwing = enraged ? 1.18 : 0.88;
          b.ballAngle = Math.sin(b.phase * (enraged ? 1.48 : 1.05)) * maxSwing;
          b.ballX = b.x + Math.sin(b.ballAngle) * chainLen;
          b.ballY = b.y + 20 + Math.cos(b.ballAngle) * chainLen;

          for (const player of actors) {
            if (player.dead) continue;
            // Wrecking ball collision (lethal solid hazard!)
            const bdist = Math.hypot(player.x - b.ballX, player.y - b.ballY);
            if (
              bdist < 17 + player.widthRadius &&
              player.instaShieldTimer === 0 &&
              player.invulnTimer === 0 &&
              player.invincibilityTimer === 0 &&
              !player.isSuper
            ) {
              this.damagePlayer(player, b.ballX, state, true);
            }

            // Eggmobile hull collision (jump-attack target!)
            this.touchHull(b, player, 32, state);
          }
        } else {
          // GIGANORBI MK.II (Emerald Coast Act 2) — now with true Phase 2 Overdrive!
          const enraged = b.hp <= Math.ceil(b.maxHp / 2);
          b.enraged = enraged;
          const speedMult = (b.maxHp >= 8 ? 1.25 : 1.0) * (enraged ? 1.28 : 1.0);
          b.phase += 0.03 * speedMult;
          b.spikeOrbitAngle += 0.055 * speedMult;
          b.attackTimer++;

          const targetX = b.homeX + Math.sin(b.phase) * 116;
          let targetY = b.homeY + Math.sin(b.phase * 2) * 26;
          const attackInterval = enraged ? 86 : 110;
          if (b.diveTimer > 0) {
            b.diveTimer--;
            targetY = b.homeY + (enraged ? 58 : 52);
          } else if (b.attackTimer >= attackInterval) {
            b.attackTimer = 0;
            b.diveTimer = enraged ? 48 : 54;
            const dir = player.x < b.x ? -1 : 1;
            this.projectiles.push({
              x: b.x,
              y: b.y + 18,
              vx: dir * (enraged ? 2.8 : 2.4),
              vy: 1.8,
              life: 160,
              fireball: true,
            });
            if (b.maxHp >= 8) {
              this.projectiles.push({
                x: b.x,
                y: b.y + 18,
                vx: -dir * (enraged ? 2.4 : 2.0),
                vy: 2.1,
                life: 160,
                fireball: true,
              });
            }
            if (enraged) {
              // Phase 2 center downward burst completing a 3-way fireball fan!
              this.projectiles.push({
                x: b.x,
                y: b.y + 20,
                vx: 0,
                vy: 2.4,
                life: 160,
                fireball: true,
              });
            }
            this.events.push('projectile');
          }

          b.x += (targetX - b.x) * 0.08;
          b.y += (targetY - b.y) * 0.08;

          const orbitR = enraged ? 46 + Math.sin(b.phase * 4) * 8 : 46;
          for (const player of actors) {
            if (player.dead) continue;
            for (let i = 0; i < b.spikeCount; i++) {
              const ang = b.spikeOrbitAngle + (i * Math.PI * 2) / b.spikeCount;
              const depth = Math.sin(ang);
              if (depth > 0.2) {
                const sx = b.x + Math.cos(ang) * orbitR;
                const sy = b.y + depth * 18;
                if (
                  Math.abs(player.x - sx) < player.widthRadius + 12 &&
                  Math.abs(player.y - sy) < player.heightRadius + 12 &&
                  player.instaShieldTimer === 0
                ) {
                  this.damagePlayer(player, sx, state, true);
                }
              }
            }

            this.touchHull(b, player, 30, state, 3.6, 5.6);
          }
        }
      } else if (b.state === 'dying') {
        this.keepInArena(b, actors);
        b.defeatTimer--;
        b.y += 0.35;
        if (b.defeatTimer % 10 === 0) {
          this.spawnExplosion(
            b.x + (this.random.next() - 0.5) * 56,
            b.y + (this.random.next() - 0.5) * 48
          );
          this.events.push('boss_explode');
        }
        if (b.defeatTimer <= 0) {
          b.state = 'defeated';
          this.spawnExplosion(b.x, b.y);
          for (let i = 0; i < 4; i++) this.spawnCritter(b.x, b.y);
          this.events.push('boss_defeated');

          if (b.dropSignpostOnDefeat && this.signpost) {
            this.signpost.hidden = false;
            this.signpost.falling = true;
            this.signpost.x = Math.max(b.arenaMinX + 80, Math.min(b.arenaMaxX - 80, b.homeX + 40));
            this.signpost.y = b.homeY - 140;
            this.signpost.vy = 1.5;
            this.signpost.vx = 0;
            this.signpost.minX = b.arenaMinX + 24;
            this.signpost.maxX = b.arenaMaxX - 24;
            this.signpost.hits = 0;
            this.signpost.hitCooldown = 0;
            this.signpost.spinTimer = 110;
          }
        }
      }
    }
  }

  /** 6e. End-of-Act-2 Animal Capsule */
  private updateCapsule(player: Player, actors: readonly Player[], state: ObjectUpdateState): void {
    if (this.capsule) {
      const cap = this.capsule;
      if (cap.opened) {
        cap.openTimer++;
        // Trema con tre piccoli scoppi, poi si spacca e gli animali saltano fuori a ondate (capsuleBreak.ts)
        const t = cap.openTimer;
        for (const b of CAPSULE_BOOMS) {
          if (b.t !== t) continue;
          this.spawnExplosion(cap.x + b.dx, cap.y + b.dy);
          this.events.push('explosion');
        }
        if (t === CAPSULE_BREAK_FRAME) {
          this.spawnExplosion(cap.x - 12, cap.y - 40);
          this.spawnExplosion(cap.x + 12, cap.y - 34);
          this.events.push('boss_explode');
        }
        for (const w of CAPSULE_ANIMAL_WAVES) {
          if (w.t !== t) continue;
          for (let i = 0; i < w.count; i++) {
            this.spawnCritter(cap.x + (this.random.next() - 0.5) * 40, cap.y - 30 - this.random.next() * 12);
          }
        }
      } else if (!player.dead) {
        const cx = cap.x;
        const capTopY = cap.y - 64;
        const btnTopY = capTopY - 12;
        const dx = player.x - cx;
        // The capsule button stays locked while the boss fight is in progress (editor levels may place it inside the arena;
        // the arena trigger line always comes before it, so the boss is awake by the time the player reaches it).
        const bossPending =
          this.boss !== null &&
          (this.boss.state === 'intro' || this.boss.state === 'active' || this.boss.state === 'dying') &&
          cx >= this.boss.arenaMinX &&
          cx <= this.boss.arenaMaxX;

        if (
          !bossPending &&
          Math.abs(dx) < 22 &&
          player.y + player.heightRadius >= btnTopY - 4 &&
          player.y + player.heightRadius <= capTopY + 14 &&
          player.ysp >= 0
        ) {
          cap.opened = true;
          cap.openTimer = 1;
          player.ysp = -5.5;
          this.spawnExplosion(cx, capTopY + 12, '1000');
          state.score += 1000;
          state.actClear = true;
          this.events.push('explosion');
          this.events.push('act_clear');
        } else {
          this.standByCapsule(player, cx, cap.y);
        }
        // Il pulsante lo preme solo l'eroe: per Tails la capsula è un solido
        for (const a of actors) if (a !== player) this.standByCapsule(a, cx, cap.y);
      }
    }
  }

  /** La capsula chiusa è piena: sopra ci si sta, ai lati ci si ferma. */
  private standByCapsule(a: Player, cx: number, bottomY: number): void {
    const topY = bottomY - 64;
    if (this.isStandingOnSolidTop(a, cx, topY, 32)) {
      a.landOnSolidObject(topY);
    } else if (!a.dead && Math.abs(a.x - cx) < 32 + a.widthRadius && Math.abs(a.y - (bottomY - 32)) < 32 + a.heightRadius) {
      if (a.x < cx) {
        a.x = cx - 32 - a.widthRadius;
        if (a.gsp > 0) a.gsp = 0;
        if (a.xsp > 0) a.xsp = 0;
      } else {
        a.x = cx + 32 + a.widthRadius;
        if (a.gsp < 0) a.gsp = 0;
        if (a.xsp < 0) a.xsp = 0;
      }
    }
  }

  /** 7. Goal Signpost (il traguardo lo passa solo l'eroe; mentre cade lo può colpire anche Tails) */
  private updateSignpost(player: Player, actors: readonly Player[], state: ObjectUpdateState): void {
    if (this.signpost && !this.signpost.hidden) {
      const sg = this.signpost;
      if (sg.falling) {
        // Chi lo colpisce in volo lo fa saltare: in alto e verso il lato opposto a dove lo si prende
        if (sg.hitCooldown) sg.hitCooldown--;
        const hitter = sg.hitCooldown
          ? undefined
          : actors.find(
              (a) =>
                !a.dead &&
                !a.grounded &&
                Math.abs(a.x - sg.x) < 18 + a.widthRadius &&
                Math.abs(a.y - (sg.y - SIGNPOST_PANEL_RISE)) < 18 + a.heightRadius
            );
        if (hitter) {
          sg.vy = SIGNPOST_HIT_BOUNCE;
          const push = (sg.x - hitter.x) * 0.12 + hitter.xsp * 0.35;
          sg.vx = Math.max(-SIGNPOST_MAX_VX, Math.min(SIGNPOST_MAX_VX, push));
          sg.hitCooldown = SIGNPOST_HIT_COOLDOWN;
          sg.hits = (sg.hits ?? 0) + 1;
          if (sg.hits <= SIGNPOST_SCORED_HITS) {
            state.score += SIGNPOST_HIT_SCORE;
            this.particles.push({
              x: sg.x - 8,
              y: sg.y - SIGNPOST_PANEL_RISE - 26,
              vx: 0,
              vy: -0.65,
              life: 48,
              color: '#ffffff',
              size: 8,
              kind: 'score',
              text: String(SIGNPOST_HIT_SCORE),
            });
          }
          this.spawnRingSparkle(sg.x, sg.y - SIGNPOST_PANEL_RISE);
          this.events.push('signpost_hit');
        }
        sg.vy = (sg.vy ?? 0) + SIGNPOST_FALL_GRAVITY;
        sg.y += sg.vy;
        sg.x += sg.vx ?? 0;
        if (sg.minX !== undefined && sg.x < sg.minX) {
          sg.x = sg.minX;
          sg.vx = Math.abs(sg.vx ?? 0) * 0.6;
        } else if (sg.maxX !== undefined && sg.x > sg.maxX) {
          sg.x = sg.maxX;
          sg.vx = -Math.abs(sg.vx ?? 0) * 0.6;
        }
        const floorY = sg.groundY ?? 26 * 16;
        if (sg.vy > 0 && sg.y >= floorY) {
          sg.y = floorY;
          sg.vx = 0;
          sg.falling = false;
          sg.triggered = true;
          sg.spinTimer = 90;
          state.actClear = true;
          this.events.push('act_clear');
        }
      } else if (!sg.triggered && !player.dead) {
        if (player.x >= sg.x) {
          sg.triggered = true;
          sg.spinTimer = 110;
          state.actClear = true;
          this.events.push('act_clear');
        }
      } else if (sg.spinTimer > 0) {
        sg.spinTimer--;
        if (sg.spinTimer % 8 === 0) {
          this.spawnRingSparkle(
            sg.x + (this.random.next() - 0.5) * 44,
            sg.y - 32 + (this.random.next() - 0.5) * 32
          );
        }
      }
    }
  }

  /** 8. Deterministic Skid Dust (every 5 frames instead of jittery Math.random!) */
  private updateSkidDust(actors: readonly Player[]): void {
    const skidders = actors.filter((a) => a.skidding);
    if (skidders.length > 0) {
      this.skidDustTick++;
      for (const player of this.skidDustTick % 5 === 1 ? skidders : []) {
        this.particles.push({
          x: player.x,
          y: player.y + player.heightRadius - 4,
          vx: -player.facing * 0.4,
          vy: -0.3,
          life: 16,
          maxLife: 16,
          color: '#e8f0ff',
          size: 16,
          kind: 'sprite',
          sprite: 'spr_skid_dust',
          frameDelay: 4,
        });
      }
    } else {
      this.skidDustTick = 0;
    }
  }

  /** 9. Update particles */
  private updateParticles(): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.gravity) p.vy += p.gravity;
      if (p.kind === 'card' && p.life < 22) {
        p.vy = 0;
      }
      p.life--;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  private applyMonitorReward(
    kind: MonitorKind,
    player: Player,
    state: { rings: number; score: number; lives?: number; nextLifeRings?: number }
  ): void {
    if (kind === 'ring') {
      state.rings += 10;
      state.score += 100;
      this.events.push('ring');
      const threshold = state.nextLifeRings ?? 100;
      if (state.rings >= threshold) {
        if (state.lives !== undefined) state.lives++;
        state.nextLifeRings = threshold + 100;
        this.events.push('extra_life');
      }
    } else if (kind === 'shoes') {
      player.speedShoesTimer = PHYS.SPEED_SHOES_FRAMES;
    } else if (kind === 'invincibility') {
      player.invincibilityTimer = PHYS.INVINCIBILITY_FRAMES;
    } else {
      player.shield = kind as ShieldType;
      if (kind === 'flame') this.events.push('shield_flame');
      else if (kind === 'bubble') this.events.push('shield_bubble');
      else if (kind === 'lightning') this.events.push('shield_lightning');
    }
  }

  /**
   * EGGMOBILE VULCAN (Volcano Foundry Act 2): hovers over the arena, locks onto the hero (glowing
   * hammer + floor marker), slams its forge hammer into the floor sending two shockwave fireballs
   * along the ground, then stays wedged low for a moment: the best time to hit the hull.
   * Phase 2 (≤ 50% HP): shorter aim, faster waves and two ceiling rocks shaken loose by each slam.
   */
  private updateVulcan(b: BossObj, player: Player, actors: readonly Player[], state: { rings: number; score: number }): void {
    const enraged = b.hp <= Math.ceil(b.maxHp / 2);
    b.enraged = enraged;
    const floorY = b.homeY + 112;
    const slamY = floorY - VULCAN_HEAD_BOTTOM;
    const minX = b.arenaMinX + 40;
    const maxX = b.arenaMaxX - 40;
    const hState = b.hammerState ?? 'patrol';
    const prevBx = b.x;

    if (hState === 'patrol') {
      b.phase += 0.024 * (enraged ? 1.4 : 1);
      const targetX = b.homeX + Math.sin(b.phase) * 116;
      const targetY = b.homeY + Math.sin(b.phase * 2) * 8;
      b.x += (targetX - b.x) * 0.07;
      b.y += (targetY - b.y) * 0.08;
      b.attackTimer++;
      if (b.attackTimer >= (enraged ? 64 : 96) && !player.dead) {
        b.attackTimer = 0;
        b.hammerState = 'aim';
        b.hammerTimer = enraged ? VULCAN_AIM_FRAMES_ENRAGED : VULCAN_AIM_FRAMES;
        b.hammerX = Math.max(minX, Math.min(maxX, player.x));
      }
    } else if (hState === 'aim') {
      // Telegraph: glide over the marked spot and lift slightly while the hammer glows
      b.hammerTimer = (b.hammerTimer ?? 1) - 1;
      const aimX = b.hammerX ?? b.x;
      b.x += (aimX - b.x) * 0.16;
      b.y += (b.homeY - 8 - b.y) * 0.12;
      if (b.hammerTimer <= 0) {
        b.x = aimX;
        b.hammerState = 'slam';
        b.hammerTimer = 0;
      }
    } else if (hState === 'slam') {
      b.hammerTimer = (b.hammerTimer ?? 0) + 1;
      b.y = Math.min(slamY, b.y + Math.min(10, 2 + b.hammerTimer * 1.1));
      // The falling hammer head crushes whoever is under it
      const headTop = b.y + VULCAN_HEAD_TOP;
      const headBottom = b.y + VULCAN_HEAD_BOTTOM;
      for (const a of actors) {
        if (
          !a.dead &&
          a.instaShieldTimer === 0 &&
          Math.abs(a.x - b.x) < VULCAN_HEAD_W / 2 + a.widthRadius - 2 &&
          a.y + a.heightRadius > headTop &&
          a.y - a.heightRadius < headBottom
        ) {
          this.damagePlayer(a, b.x, state, true);
        }
      }
      if (b.y >= slamY) {
        b.y = slamY;
        b.hammerState = 'stuck';
        b.hammerTimer = enraged ? 44 : 64;
        const waveSpd = enraged ? 3.0 : 2.3;
        for (const dir of [-1, 1]) {
          this.projectiles.push({
            x: b.x + dir * (VULCAN_HEAD_W / 2 + 4),
            y: floorY - 8,
            vx: dir * waveSpd,
            vy: -2.0,
            gravity: 0.14,
            life: 120,
            fireball: true,
            bounceFloor: true,
          });
        }
        if (enraged) {
          for (const dir of [-1, 1]) {
            const rx = Math.max(b.arenaMinX + 24, Math.min(b.arenaMaxX - 24, player.x + dir * 84));
            const ry = b.homeY - 84;
            this.projectiles.push({
              x: rx,
              y: ry,
              vx: 0,
              vy: 0.1,
              gravity: 0.11,
              life: 190,
              debris: true,
            });
            // Visible ceiling dust telegraph right where each rock detaches!
            for (let k = 0; k < 4; k++) {
              this.particles.push({
                x: rx + (k - 1.5) * 6,
                y: ry + 8,
                vx: (k - 1.5) * 0.4,
                vy: 0.6 + (k % 2) * 0.4,
                gravity: 0.04,
                life: 24,
                color: k % 2 === 0 ? '#ffd860' : '#d0b0a0',
                size: 3,
                kind: 'dot',
              });
            }
          }
        }
        for (let i = 0; i < 6; i++) {
          this.particles.push({
            x: b.x + (i - 2.5) * 8,
            y: floorY - 3,
            vx: (i - 2.5) * 0.7,
            vy: -1.2 - (i % 2) * 0.6,
            gravity: 0.1,
            life: 22,
            color: i % 2 === 0 ? '#c8c0b8' : '#ffb030',
            size: 3,
            kind: 'dot',
          });
        }
        this.events.push('boss_slam');
      }
    } else if (hState === 'stuck') {
      b.hammerTimer = (b.hammerTimer ?? 1) - 1;
      if (b.hammerTimer <= 0) b.hammerState = 'rise';
    } else {
      b.y += (b.homeY - b.y) * 0.09;
      if (Math.abs(b.y - b.homeY) < 2) {
        b.y = b.homeY;
        b.hammerState = 'patrol';
        b.attackTimer = 0;
        // Resume the patrol sweep from where the slam left the hull (no sudden swoop)
        b.phase = Math.asin(Math.max(-1, Math.min(1, (b.x - b.homeX) / 116)));
      }
    }

    if (Math.abs(b.x - prevBx) > 0.15) b.facing = b.x > prevBx ? 1 : -1;

    for (const a of actors) {
      if (
        !a.dead &&
        Math.abs(a.x - b.x) < VULCAN_HULL_HALF_W + a.widthRadius + a.attackReachX &&
        Math.abs(a.y - b.y) < VULCAN_HULL_HALF_H + a.heightRadius + a.attackReachY
      ) {
        this.hitHull(b, a, state);
      }
    }
  }

  /** Durante la lotta nessuno esce dall'arena; il secondo giocatore rimasto più indietro non ci viene trascinato dentro. */
  private keepInArena(b: BossObj, actors: readonly Player[]): void {
    const min = b.arenaMinX + 12;
    const max = b.arenaMaxX - 12;
    actors.forEach((a, i) => {
      if (i > 0 && (a.x < min - ARENA_PULL_IN || a.x > max + ARENA_PULL_IN)) return;
      if (a.x < min) {
        a.x = min;
        if (a.xsp < 0) a.xsp = 0;
        if (a.gsp < 0) a.gsp = 0;
      }
      if (a.x > max) {
        a.x = max;
        if (a.xsp > 0) a.xsp = 0;
        if (a.gsp > 0) a.gsp = 0;
      }
    });
  }

  /** Contatto con lo scafo rotondo di un boss (vedi `hitHull`). */
  private touchHull(b: BossObj, a: Player, radius: number, state: { rings: number; score: number }, pushX = 3.8, pushY = 5.8): void {
    if (a.dead || reachDistance(a, a.x - b.x, a.y - b.y) >= radius + a.widthRadius) return;
    this.hitHull(b, a, state, pushX, pushY);
  }

  /** Chi tocca lo scafo in attacco toglie un colpo al boss e rimbalza via; gli altri si fanno male. */
  hitHull(b: BossObj, a: Player, state: { rings: number; score: number }, pushX = 3.8, pushY = 5.8): void {
    if (b.hurtTimer !== 0) return;
    if (!a.isAttacking) {
      this.damagePlayer(a, b.x, state, false);
      return;
    }
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    b.hp--;
    b.hurtTimer = 34;
    a.gliding = false;
    a.glideSliding = false;
    a.xsp = (dx < 0 ? -1 : 1) * pushX;
    a.ysp = dy < 10 ? -pushY : 4.2;
    a.grounded = false;
    this.events.push('boss_hit');
    if (b.hp > 0) return;
    b.state = 'dying';
    if (b.kind === 'eggmobile_flame') b.flameState = 'patrol';
    else if (b.kind === 'eggmobile_laser') b.laserState = 'sweep';
    b.defeatTimer = 96;
    state.score += 1000;
    this.spawnExplosion(b.x, b.y, '1000');
    this.events.push('boss_explode');
  }

  private updatePluginGimmicks(player: Player, terrain: TerrainMap, sidekick?: Player): void {
    const actors = sidekick ? [player, sidekick] : [player];
    // Dove stavano gli attori prima del passo di fisica di questo frame, preso prima che i plugin cambino le velocità
    // (una molla lancia l'eroe): serve ai solidi a scatola per capire da che parte arriva.
    const previous = actors.map((a) => ({ x: a.x - a.xsp, y: a.y - a.ysp }));
    for (const g of this.pluginGimmicks) {
      const plugin = getGimmickPlugin(g.kind);
      const inst = plugin ? ensurePluginGimmick(g) : null;
      if (!plugin || !inst || disabledGimmicks.has(inst)) continue;
      const heldBefore = actors.map((a) => a.objectControl);
      try {
        plugin.step(inst, {
          player,
          terrain,
          tick: this.pluginTick,
          sidekick,
          playSound: (sound) => this.playPluginSound(sound),
          signal: (ch) => this.signal(ch),
          setSignal: (ch, on) => this.setSignal(ch, on),
        });
      } catch (err) {
        reportPluginFailure(`gimmick:${g.kind}`, err);
        disabledGimmicks.add(inst);
        // Il gimmick spento lascia chi teneva: nessuno resta appeso a un oggetto che non si muove più
        actors.forEach((a, i) => {
          if (a.objectControl && (a.objectHolder === inst || !heldBefore[i])) a.releaseFromObject(0, 0, false);
        });
        continue;
      }
      // Chi è stato preso in questo passo è tenuto da questo gimmick
      actors.forEach((a, i) => {
        if (a.objectControl && !heldBefore[i]) a.objectHolder = inst;
      });
      // Piattaforme dei plugin: stessa regola delle piattaforme mobili del gioco.
      const solid = inst.solid;
      let carrying = 0;
      if (solid && Number.isFinite(solid.topY) && Number.isFinite(solid.halfW) && solid.halfW > 0) {
        // Limiti di sicurezza: un piano largo al massimo 512 px, che si sposta al massimo di 32 px per frame.
        const halfW = Math.min(256, solid.halfW);
        const dx = Number.isFinite(solid.dx) ? Math.max(-32, Math.min(32, solid.dx as number)) : 0;
        const dy = Number.isFinite(solid.dy) ? Math.max(-32, Math.min(32, solid.dy as number)) : 0;
        // Lo spostamento vale per questo frame soltanto: un plugin che non lo riscrive non trascina nessuno.
        solid.dx = 0;
        solid.dy = 0;
        for (const a of actors) {
          // Chi stava sopra prima che il piano si muovesse: si controlla sulla posizione vecchia.
          if (!this.isStandingOnSolidTop(a, inst.x - dx, solid.topY - dy, halfW, Math.max(0, dy))) continue;
          carrying++;
          // Fermo e già appoggiato al terreno alla stessa altezza (piano a filo del pavimento): non serve agganciarlo.
          if (dx === 0 && dy === 0 && a.grounded && !a.standingOnObject && Math.abs(a.y + a.heightRadius - solid.topY) < 0.5) continue;
          a.x += dx;
          a.landOnSolidObject(solid.topY);
        }
      }
      // Solidi a scatola dei plugin: pieni su tutti i lati.
      const box = inst.solidBox;
      if (box && Number.isFinite(box.halfW) && Number.isFinite(box.halfH) && box.halfW > 0 && box.halfH > 0) {
        const halfW = Math.min(256, box.halfW);
        const halfH = Math.min(256, box.halfH);
        const cx = Number.isFinite(box.cx) ? (box.cx as number) : inst.x;
        const cy = Number.isFinite(box.cy) ? (box.cy as number) : inst.y;
        const bdx = Number.isFinite(box.dx) ? Math.max(-32, Math.min(32, box.dx as number)) : 0;
        const bdy = Number.isFinite(box.dy) ? Math.max(-32, Math.min(32, box.dy as number)) : 0;
        box.dx = 0;
        box.dy = 0;
        if (Number.isFinite(cx) && Number.isFinite(cy)) {
          actors.forEach((a, i) => {
            if (this.collideSolidBox(a, previous[i], terrain, cx, cy, halfW, halfH, bdx, bdy)) carrying++;
          });
        }
      }
      inst.carrying = carrying;
    }
  }

  /**
   * Solido a scatola: sopra ci si appoggia e si viene portati se la scatola si sposta; sotto si sbatte la testa solo
   * salendo (come i blocchi da spingere); ai lati ci si ferma. Da che parte si esce lo decide dove stava l'attore
   * rispetto alla scatola nel frame prima, così una scatola sottile o veloce non si attraversa. Se la scatola si muove
   * e l'unico posto libero è dentro il terreno (schiacciato contro un muro o contro il pavimento), l'attore muore come
   * nei giochi classici. true se l'attore ci sta sopra.
   */
  private collideSolidBox(
    a: Player,
    prev: { x: number; y: number },
    terrain: TerrainMap,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    dx: number,
    dy: number
  ): boolean {
    if (a.dead || a.objectControl) return false;
    const topY = cy - halfH;
    const moved = dx !== 0 || dy !== 0;
    // Chi stava sopra prima che la scatola si muovesse: si controlla sulla posizione vecchia.
    if (this.isStandingOnSolidTop(a, cx - dx, topY - dy, halfW, Math.max(0, dy))) {
      a.x += dx;
      a.landOnSolidObject(topY);
      return true;
    }
    const ox = a.x - cx;
    const oy = a.y - cy;
    if (a.widthRadius + halfW - Math.abs(ox) <= 0 || a.heightRadius + halfH - Math.abs(oy) <= 0) return false;
    // Dove stava l'attore rispetto alla scatola nel frame prima (le due posizioni vecchie).
    const px = prev.x - (cx - dx);
    const py = prev.y - (cy - dy);
    const wasAbove = py + a.heightRadius <= -halfH + 4;
    const wasBelow = py - a.heightRadius >= halfH - 0.5;
    if (wasAbove) {
      // dall'alto (anche cadendo veloce): ci si appoggia
      if (a.ysp < 0) return false;
      a.landOnSolidObject(topY);
      return true;
    }
    if (wasBelow) {
      if (a.ysp < 0) {
        // salendo: la testa contro il fondo
        a.y = cy + halfH + a.heightRadius;
        a.ysp = 0;
      } else if (dy > 0 && a.grounded) {
        // la scatola scende su chi sta a terra sotto di lei: schiacciato contro il pavimento
        a.die();
      } else {
        // in aria: spinto in giù, davanti alla scatola
        a.y = cy + halfH + a.heightRadius;
      }
      return false;
    }
    // di lato: fuori dalla scatola dalla parte in cui stava, ferma la corsa verso di lei
    const side: 1 | -1 = px < 0 || (px === 0 && ox < 0) ? -1 : 1;
    const targetX = cx + side * (halfW + a.widthRadius);
    const wall = terrain.castSensor(targetX + side * a.widthRadius, a.y, side > 0 ? SensorDir.RIGHT : SensorDir.LEFT, a.layer, false);
    if (wall.found && wall.distance < 0) {
      // fuori dalla scatola c'è il terreno: se la scatola spinge, schiaccia; se è ferma, l'attore resta dov'è
      if (moved) a.die();
      return false;
    }
    const into = side < 0 ? a.gsp > 0 || a.xsp > 0 : a.gsp < 0 || a.xsp < 0;
    a.x = targetX;
    if (side < 0 ? a.xsp > 0 : a.xsp < 0) a.xsp = 0;
    if (a.grounded && (side < 0 ? a.gsp > 0 : a.gsp < 0)) a.gsp = 0;
    if (a.grounded && into) a.pushing = true;
    return false;
  }

  private updatePluginBadniks(
    player: Player,
    actors: readonly Player[],
    terrain: TerrainMap,
    state: { score: number; rings: number },
    sidekick?: Player
  ): void {
    for (const b of this.pluginBadniks) {
      const plugin = getBadnikPlugin(b.kind);
      const e = plugin ? ensurePluginBadnik(b) : null;
      if (!plugin || !e || !e.alive) continue;
      try {
        plugin.step(e, {
          player,
          players: actors,
          terrain,
          tick: this.pluginTick,
          damagePlayer: (sourceX, isSpike = false, target = player) => {
            if (actors.includes(target)) this.damagePlayer(target, sourceX, state, isSpike);
          },
          awardScore: (points, x, y) => this.awardPluginScore(state, points, x, y),
          spawnProjectile: (p) => this.spawnPluginProjectile(p),
          playSound: (sound) => this.playPluginSound(sound),
          signal: (ch) => this.signal(ch),
        });
      } catch (err) {
        reportPluginFailure(`badnik:${b.kind}`, err);
        e.alive = false;
        disabledBadniks.add(e);
        continue;
      }
      if (!e.alive || player.dead || !Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
      // Sepolto o nascosto: in questo momento non si tocca.
      if (e.intangible) continue;

      // Stesse regole dei badnik classici: chi arriva in attacco vince, gli altri si fanno male.
      // Un badnik corazzato (punte fuori, metallo rovente) ferisce anche chi attacca, salvo invincibilità e Super.
      const r = Math.max(4, plugin.hitboxRadius);
      const armored = e.armored === true;
      if (!armored && sidekick && !actors.includes(sidekick) && sidekick.isAttacking && Math.abs(sidekick.x - e.x) < r + 7 && Math.abs(sidekick.y - e.y) < r + 7) {
        this.defeatPluginBadnik(e, state, 100);
        continue;
      }
      for (const a of actors) {
        if (a.dead) continue;
        const dx = Math.abs(a.x - e.x);
        const dy = Math.abs(a.y - e.y);
        // Il raggio in più dell'insta-shield allunga solo l'attacco: ci si fa male solo a contatto.
        const touching = dx < a.widthRadius + r && dy < a.heightRadius + r;
        if (dx >= a.widthRadius + r + a.attackReachX || dy >= a.heightRadius + r + a.attackReachY) continue;
        const tailsPropellerHit = a.hitsFromFlight(e.x, e.y);
        const unstoppable = a.isSuper || a.invincibilityTimer > 0;
        if (armored && !unstoppable) {
          if (touching) this.damagePlayer(a, e.x, state, false);
        } else if (a.isAttacking || tailsPropellerHit || (armored && unstoppable)) {
          const pts = COMBO_SCORES[Math.min(COMBO_SCORES.length - 1, a.comboCount)];
          a.comboCount++;
          if (!a.grounded && !a.gliding && !a.flying && a.ysp > 0) {
            a.ysp = -Math.max(4.5, Math.abs(a.ysp));
          }
          this.defeatPluginBadnik(e, state, pts);
          break;
        } else if (touching) {
          this.damagePlayer(a, e.x, state, false);
        }
      }
    }
  }

  private defeatPluginBadnik(e: BadnikInstance, state: { score: number }, points: number): void {
    e.alive = false;
    state.score += points;
    this.spawnExplosion(e.x, e.y, points.toString());
    this.spawnCritter(e.x, e.y);
    this.events.push('explosion');
  }

  private awardPluginScore(state: { score: number }, points: number, x: number, y: number): void {
    if (!Number.isFinite(points) || points <= 0) return;
    const pts = Math.min(100000, Math.round(points));
    state.score += pts;
    this.particles.push({ x: x - 8, y: y - 10, vx: 0, vy: -0.65, life: 48, color: '#ffffff', size: 8, kind: 'score', text: String(pts) });
  }

  /** Colpo di un badnik plugin; numeri non validi o troppi colpi a schermo vengono ignorati. */
  private spawnPluginProjectile(p: PluginProjectile): void {
    if (this.projectiles.length >= 200) return;
    if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) return;
    const life = Number.isFinite(p.life) ? Math.max(1, Math.min(600, Math.round(p.life!))) : 120;
    this.projectiles.push({
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      gravity: Number.isFinite(p.gravity) ? p.gravity : undefined,
      life,
      radius: Number.isFinite(p.radius) ? Math.max(2, Math.min(32, p.radius!)) : undefined,
      skin: typeof p.skin === 'string' && (PLUGIN_PROJECTILE_SKINS as readonly string[]).includes(p.skin) ? p.skin : undefined,
      popOnFloor: p.breakOnFloor === true ? true : undefined,
    });
    this.events.push('projectile');
  }

  /** Sbuffo di un colpo dei plugin che tocca terra. */
  private popPluginProjectile(x: number, floorY: number, skin: ProjectileSkin | undefined): void {
    const color = skin === 'glyph' ? '#7ff6ff' : skin === 'shard' ? '#cfeeff' : skin === 'laser' ? '#ff4fd8' : '#ffe14a';
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: x + (i - 1.5) * 2,
        y: floorY - 2,
        vx: (i - 1.5) * 0.5,
        vy: -1 - (i % 2) * 0.4,
        gravity: 0.12,
        life: 14,
        color,
        size: 2,
        kind: 'dot',
      });
    }
  }

  damagePlayer(
    player: Player,
    sourceX: number,
    state: { rings: number },
    isSpike: boolean
  ): void {
    // Con l'Insta-Shield acceso l'eroe è invincibile (SPG): vale per ogni oggetto, anche dei plugin. Chi è tenuto da un
    // gimmick che lo ripara (il tubo di vetro) non si fa male finché ci resta.
    if (
      player.dead ||
      player.isSuper ||
      player.invulnTimer > 0 ||
      player.invincibilityTimer > 0 ||
      player.instaShieldTimer > 0 ||
      player.hurt ||
      shieldedByHolder(player)
    ) {
      return;
    }

    // Tails del secondo giocatore: sbalzato via e protetto per un po', ma gli anelli dell'eroe restano dove sono e non
    // muore mai per un colpo
    if (player.secondPlayer) {
      if (player.applyHurt(sourceX) && isSpike) this.events.push('hurt_spikes');
      return;
    }

    if (player.shield === 'none' && state.rings === 0) {
      player.die();
      return;
    }

    if (!player.applyHurt(sourceX)) return;
    if (player.shield !== 'none') {
      player.shield = 'none';
      this.events.push(isSpike ? 'hurt_spikes' : 'hurt');
    } else if (state.rings > 0) {
      this.scatterRings(player.x, player.y, state.rings);
      state.rings = 0;
      this.events.push('ring_scatter');
    }
  }
}
