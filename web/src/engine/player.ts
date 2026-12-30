import {
  CollisionMode,
  PHYS,
  SensorDir,
  TILE_SIZE,
  angleDiff,
  angleToMode,
  byteAngleToRad,
  cardinalAngle,
} from './constants';
import { SensorResult, TerrainMap } from './terrain';

export type CharacterId = 'sonic' | 'tails' | 'knuckles';
export type ShieldType = 'none' | 'flame' | 'bubble' | 'lightning';

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
}

export type PlayerEventType =
  | 'jump'
  | 'roll'
  | 'spindash_rev'
  | 'spindash_release'
  | 'skid'
  | 'insta_shield'
  | 'flame_dash'
  | 'bubble_bounce'
  | 'lightning_jump'
  | 'flight'
  | 'flight_tired'
  | 'grab'
  | 'slide'
  | 'land'
  | 'drop_dash'
  | 'splash'
  | 'water_trail'
  | 'breathe'
  | 'drown'
  | 'drown_alert'
  | 'transform'
  | 'super_fly'
  | 'super_dash'
  | 'hurt'
  | 'death'
  | 'spring';

/**
 * Il centro dell'eroe va da (x0, y0) a (x1, y1) in un passo: si seguono le tile che attraversa, nell'ordine, fino alla
 * prima `lrb_only`, e si dice se ci è entrato dalla faccia di sopra scendendo. Le tile `lrb_only` sono aperte sopra:
 * chi ci entra così le attraversa, chi ci entra di lato o da sotto le trova solide.
 */
export function lrbEntryFromAbove(terrain: TerrainMap, layer: 0 | 1, x0: number, y0: number, x1: number, y1: number): boolean {
  let tx = Math.floor(x0 / TILE_SIZE);
  let ty = Math.floor(y0 / TILE_SIZE);
  const endTx = Math.floor(x1 / TILE_SIZE);
  const endTy = Math.floor(y1 / TILE_SIZE);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  // Frazione del passo a cui si passa il prossimo bordo verticale (tMaxX) od orizzontale (tMaxY) fra le tile
  let tMaxX = dx > 0 ? ((tx + 1) * TILE_SIZE - x0) / dx : dx < 0 ? (tx * TILE_SIZE - x0) / dx : Infinity;
  let tMaxY = dy > 0 ? ((ty + 1) * TILE_SIZE - y0) / dy : dy < 0 ? (ty * TILE_SIZE - y0) / dy : Infinity;
  const tDeltaX = dx !== 0 ? TILE_SIZE / Math.abs(dx) : Infinity;
  const tDeltaY = dy !== 0 ? TILE_SIZE / Math.abs(dy) : Infinity;
  for (let i = 0; i < 8 && (tx !== endTx || ty !== endTy); i++) {
    let viaTop: boolean;
    // Sullo spigolo esatto vale il bordo orizzontale
    if (tMaxX < tMaxY) {
      tx += stepX;
      tMaxX += tDeltaX;
      viaTop = false;
    } else {
      ty += stepY;
      tMaxY += tDeltaY;
      viaTop = stepY > 0;
    }
    if (terrain.getTileDefAt(tx, ty, layer).kind === 'lrb_only') return viaTop;
  }
  return false;
}

export interface DebugSensorViz {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

export class Player {
  character: CharacterId = 'sonic';

  // Position (center)
  x: number;
  y: number;
  // Velocities
  xsp = 0;
  ysp = 0;
  gsp = 0;

  // Orientation & collision
  facing: 1 | -1 = 1;
  angle = 0;
  mode: CollisionMode = CollisionMode.FLOOR;
  layer: 0 | 1 = 0;

  // Hitbox radii
  widthRadius: number = PHYS.STAND_WIDTH_RADIUS;
  heightRadius: number = PHYS.STAND_HEIGHT_RADIUS;

  // Core states
  grounded = false;
  standingOnObject = false;
  rolling = false;
  jumping = false;
  spindashing = false;
  spindashRev = 0;
  crouching = false;
  lookingUp = false;
  skidding = false;
  pushing = false;
  balancing: 0 | 1 | 2 = 0;
  springing = false;
  /** Sollevato da una corrente: fino alla cima della salita lasciare il tasto del salto non lo frena. */
  lifted = false;
  hurt = false;
  dead = false;
  deathTimer = 0;
  comboCount = 0;

  // Tails flight state (1:1 Sonic 3 & Knuckles!)
  flying = false;
  flyTimer = 0;
  flyTired = false;
  flySfxTick = 0;
  /** Volo di Tails: premendo il salto la gravità diventa negativa finché la salita non supera 1 (SPG). */
  flyLift = false;
  /** Fotogrammi di spinta di questa pressione: al più `PHYS.TAILS_FLY_LIFT_FRAMES`. */
  flyLiftFrames = 0;
  /**
   * In aria, dentro tile `lrb_only`: true se il centro ci è entrato dall'alto (le attraversa), false se di lato o da
   * sotto (sono solide); null finché non si è deciso, cioè a terra e al primo passo in aria.
   */
  private lrbDrop: boolean | null = null;
  carryingPartner = false;

  // Knuckles glide & climb states (1:1 Sonic 3 & Knuckles!)
  gliding = false;
  glideSpeed = 0;
  /** Direzione della planata in byte: 0 a destra, 128 a sinistra; in virata la velocità orizzontale è glideSpeed·cos. */
  glideAngle = 0;
  glideFalling = false;
  glideSliding = false;
  climbing = false;
  climbDir: 1 | -1 = 1;
  climbMoving = false;
  climbLedgeTimer = 0;
  private climbLedgeStartX = 0;
  private climbLedgeStartY = 0;
  private climbLedgeTargetX = 0;
  private climbLedgeTargetY = 0;

  // Modern 2D platformer responsiveness (calibrated for Sonic SPG!)
  coyoteTimer = 0;
  jumpBufferTimer = 0;
  /** Coyote time e buffer del salto: aggiunte moderne, opzioni del menu (attive di serie). */
  coyoteEnabled = true;
  jumpBufferEnabled = true;
  /**
   * Scatto di Sonic 3 & Knuckles (dal codice originale, non nelle pagine della SPG): a terra, se l'angolo nuovo
   * differisce di 45° o più da quello attuale, l'eroe tiene il proprio angolo arrotondato a 90°. Spento: i livelli
   * passano da piano a 45° senza raccordi e con lo scatto quelle salite resterebbero a 0°. Sui 45° esatti arrotonda come
   * la tabella delle modalità (32 → 0, 160 → 128), come le tile segnalate; il codice originale arrotonda in su (32 → 64).
   */
  s3kAngleSnap = false;

  // Speed Shoes / Flame Dash afterimage ghost trail
  afterimages: Array<{ x: number; y: number; facing: 1 | -1; sprite: string; frame: number; angle: number; roll?: number }> = [];

  // Sonic 3 & K shield / special states
  shield: ShieldType = 'none';
  shieldUsed = false;
  instaShieldTimer = 0;
  flameDashTimer = 0;
  bubbleDropping = false;
  bubbleBounceTimer = 0;

  // Sonic Mania Drop Dash
  dropDashEnabled = true;
  dropDashCharge = 0;
  dropDashReady = false;

  // Sonic CD / Mania Super Peel-Out
  peelOutEnabled = true;
  peelOutCharging = false;
  peelOutCharge = 0;

  // Tails Co-op Flight Carry (Sonic & Tails duo)
  carriedByTails = false;
  /** Zone gimmicks set these every frame (objects.ts): slippery ice, quicksand drag, low gravity. */
  iceTimer = 0;
  quicksandTimer = 0;
  gravityScale = 1;
  /** Hanging from a jungle vine: the vine drives the position; jump lets go with its swing speed. */
  vineHold: { vx: number; vy: number } | null = null;
  vineCooldown = 0;
  /** Set on the CPU sidekick when it lands in a hazard it cannot climb out of (e.g. lava): fly back to the leader. */
  rescueRequested = false;
  /**
   * Tails guidato dal secondo giocatore e non dal computer. Lo scrive `TailsSidekick` a ogni passo; gli oggetti e i
   * gimmick che lasciano stare il Tails che segue da solo (molle, spine, l'aquilone) lo trattano come l'eroe.
   */
  secondPlayer = false;
  /** Tails sta tornando in volo accanto all'eroe: passa davanti a tutto e gli oggetti non lo toccano. */
  returning = false;
  /** Direzione premuta nell'ultimo passo (0 se nessuna o tutte e due). */
  inputDir: -1 | 0 | 1 = 0;

  // Super Sonic state (+ Free 8-Way Flight & Super Dash)
  isSuper = false;
  superTransformTimer = 0;
  superRingTick = 0;
  superFlying = false;
  superDashTimer = 0;
  superDashCooldown = 0;
  superHoverTick = 0;

  // Underwater & Water Skimming state
  underwater = false;
  skimmingWater = false;
  private waterTrailSfxTick = 0;
  airTimer: number = PHYS.UNDERWATER_AIR_FRAMES;
  drownCountdown = 0;
  breatheTimer = 0;
  drowned = false;

  // S-Tube high-speed roll timer
  tubeTimer = 0;
  /**
   * Portato da un oggetto (per esempio un tubo con un percorso): finché è vero l'eroe non ha fisica né comandi, e
   * l'oggetto lo muove. I tempi (invulnerabilità, invincibilità, scarpe) scorrono lo stesso.
   */
  objectControl = false;
  /** Appeso a un oggetto (la maniglia di un aquilone): disegnato con la posa di chi si tiene, come alla liana. */
  objectHang = false;
  /**
   * Salto premuto in questo fotogramma mentre un oggetto lo porta (`objectControl`): l'oggetto decide se lasciarlo.
   * Lo scrive il passo dell'eroe, prima degli oggetti; fuori da `objectControl` vale sempre false.
   */
  objectJumpPressed = false;
  /** Il gimmick che lo ha preso (lo scrive il motore): se quel gimmick va in errore, il motore lascia l'eroe. */
  objectHolder: unknown = null;

  // Timers
  controlLock = 0;
  invulnTimer = 0;
  invincibilityTimer = 0;
  speedShoesTimer = 0;
  lookTimer = 0;
  idleTimer = 0;
  cameraLagTimer = 0;

  // Visual angle
  visualAngle = 0;
  /**
   * Giro attorno all'asse orizzontale dello schermo, in radianti, dato da un gimmick per il passo in corso (il
   * cavatappi): 0 in piedi, π capovolto. Chi corre si disegna visto da sopra o da sotto (`gfx/heroRollArt.ts`),
   * senza girare nel piano come in un giro della morte. Si azzera a ogni passo.
   */
  rollAngle = 0;

  events: PlayerEventType[] = [];
  debugSensors: DebugSensorViz[] = [];

  constructor(startX: number, startY: number, character: CharacterId = 'sonic') {
    this.x = startX;
    this.y = startY;
    this.character = character;
    this.heightRadius = this.standHeightRadius;
  }

  /** Raggio verticale in piedi: Tails è più basso (15), Sonic e Knuckles 19 (SPG). */
  get standHeightRadius(): number {
    return this.character === 'tails' ? PHYS.TAILS_STAND_HEIGHT_RADIUS : PHYS.STAND_HEIGHT_RADIUS;
  }

  reset(x: number, y: number, clearPowerups = false): void {
    this.x = x;
    this.y = y;
    this.xsp = 0;
    this.ysp = 0;
    this.gsp = 0;
    this.facing = 1;
    this.angle = 0;
    this.mode = CollisionMode.FLOOR;
    this.layer = 0;
    this.setStandingHitbox(false);
    this.vineHold = null;
    this.vineCooldown = 0;
    this.iceTimer = 0;
    this.quicksandTimer = 0;
    this.gravityScale = 1;
    this.grounded = false;
    this.standingOnObject = false;
    this.objectControl = false;
    this.objectHang = false;
    this.objectJumpPressed = false;
    this.objectHolder = null;
    this.rolling = false;
    this.jumping = false;
    this.spindashing = false;
    this.spindashRev = 0;
    this.crouching = false;
    this.lookingUp = false;
    this.skidding = false;
    this.pushing = false;
    this.balancing = 0;
    this.springing = false;
    this.lifted = false;
    this.hurt = false;
    this.dead = false;
    this.deathTimer = 0;
    this.comboCount = 0;
    this.flying = false;
    this.flyTimer = 0;
    this.flyTired = false;
    this.flySfxTick = 0;
    this.flyLift = false;
    this.flyLiftFrames = 0;
    this.lrbDrop = null;
    this.carryingPartner = false;
    this.gliding = false;
    this.glideSpeed = 0;
    this.glideAngle = 0;
    this.glideFalling = false;
    this.glideSliding = false;
    this.climbing = false;
    this.climbDir = 1;
    this.climbMoving = false;
    this.climbLedgeTimer = 0;
    this.climbLedgeStartX = 0;
    this.climbLedgeStartY = 0;
    this.climbLedgeTargetX = 0;
    this.climbLedgeTargetY = 0;
    this.rescueRequested = false;
    this.secondPlayer = false;
    this.returning = false;
    this.inputDir = 0;
    this.events = [];
    this.debugSensors = [];
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.afterimages = [];
    this.shieldUsed = false;
    this.instaShieldTimer = 0;
    this.flameDashTimer = 0;
    this.bubbleDropping = false;
    this.bubbleBounceTimer = 0;
    this.dropDashCharge = 0;
    this.dropDashReady = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.carriedByTails = false;
    this.superTransformTimer = 0;
    this.superRingTick = 0;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.superDashCooldown = 0;
    this.superHoverTick = 0;
    this.underwater = false;
    this.skimmingWater = false;
    this.waterTrailSfxTick = 0;
    this.airTimer = PHYS.UNDERWATER_AIR_FRAMES;
    this.drownCountdown = 0;
    this.breatheTimer = 0;
    this.drowned = false;
    this.tubeTimer = 0;
    this.controlLock = 0;
    this.invulnTimer = 0;
    this.lookTimer = 0;
    this.idleTimer = 0;
    this.cameraLagTimer = 0;
    this.visualAngle = 0;
    this.rollAngle = 0;
    if (clearPowerups) {
      this.shield = 'none';
      this.invincibilityTimer = 0;
      this.speedShoesTimer = 0;
      this.isSuper = false;
      this.superFlying = false;
      this.superDashTimer = 0;
      this.superDashCooldown = 0;
    }
  }

  get isAttacking(): boolean {
    return (
      this.isSuper ||
      this.rolling ||
      this.jumping ||
      this.spindashing ||
      this.gliding ||
      this.glideSliding ||
      this.instaShieldTimer > 0 ||
      this.flameDashTimer > 0 ||
      this.invincibilityTimer > 0
    );
  }

  /**
   * Di quanti px la scatola dell'eroe si allarga per colpire, in orizzontale. Con l'Insta-Shield la scatola diventa di
   * raggio 24 (SPG) invece di 8: ogni oggetto aggiunge questi px alla sua prova di contatto. Allunga solo l'attacco
   * (mentre è attivo l'eroe non si fa male); senza Insta-Shield è 0.
   */
  get attackReachX(): number {
    return this.instaShieldTimer > 0 ? PHYS.INSTA_SHIELD_RADIUS - PHYS.HITBOX_WIDTH_RADIUS : 0;
  }

  /** Come `attackReachX`, in verticale: da (raggio d'altezza − 3) a 24, cioè 13 px in palla e 8 in piedi. */
  get attackReachY(): number {
    if (this.instaShieldTimer <= 0) return 0;
    return Math.max(0, PHYS.INSTA_SHIELD_RADIUS - (this.heightRadius - PHYS.HITBOX_HEIGHT_INSET));
  }

  /**
   * Tails in volo distrugge il nemico (o ferma il proiettile) che lo tocca da sopra, in uno spicchio di 90° sopra il suo
   * centro: SPG («Special Abilities») e Orbinaut Framework (il quadrante sopra di lui). Di lato o da sotto lo ferisce.
   */
  hitsFromFlight(x: number, y: number): boolean {
    const above = this.y - y;
    return this.character === 'tails' && this.flying && above > 0 && Math.abs(x - this.x) <= above;
  }

  /** Transform into Super Sonic when Sonic has >= 3 Emeralds and >= 50 Rings! */
  tryTransformSuper(rings: number, emeralds: number): boolean {
    if (
      this.character !== 'sonic' ||
      this.isSuper ||
      this.dead ||
      this.hurt ||
      emeralds < 3 ||
      rings < 50
    ) {
      return false;
    }
    this.isSuper = true;
    this.superTransformTimer = 36;
    this.superRingTick = 60;
    this.shield = 'none';
    this.xsp = 0;
    this.ysp = 0;
    this.gsp = 0;
    this.dropDashCharge = 0;
    this.dropDashReady = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.carriedByTails = false;
    this.events.push('transform');
    return true;
  }

  /** Authentic Mega Drive underwater transition, Hydrocity Water Skimming, shield interactions & oxygen timer */
  updateWater(waterLevelY: number | undefined, terrain?: TerrainMap): void {
    if (waterLevelY === undefined || this.dead) {
      this.underwater = false;
      this.skimmingWater = false;
      this.airTimer = PHYS.UNDERWATER_AIR_FRAMES;
      this.drownCountdown = 0;
      return;
    }

    // Authentic Sonic 3 Hydrocity Zone Water Skimming!
    // At high horizontal speed (>= 7.5 px/f) skimming over OPEN water (not solid dry stone or elevated dry ramps!)
    // Any solid floor AT or ABOVE waterLevelY (hit.distance <= 6, including negative distance on dry ramps) is dry ground!
    const overSolidFloor = terrain
      ? (() => {
          const hit = terrain.castSensor(this.x, waterLevelY, SensorDir.DOWN, 0, false);
          return hit.found && hit.distance <= 6;
        })()
      : false;
    const horizSpeed = this.grounded ? Math.abs(this.gsp) : Math.abs(this.xsp);
    const feetY = this.y + this.heightRadius;
    const minSkimSpeed = this.skimmingWater ? 7.0 : 7.5;
    if (
      !overSolidFloor &&
      !this.underwater &&
      !this.hurt &&
      !this.carriedByTails &&
      !this.objectControl &&
      !this.flying &&
      !this.superFlying &&
      !this.climbing &&
      horizSpeed >= minSkimSpeed &&
      this.ysp >= -0.5 &&
      Math.abs(feetY - waterLevelY) <= 10
    ) {
      this.skimmingWater = true;
      this.y = waterLevelY - this.heightRadius;
      this.ysp = 0;
      this.grounded = true;
      this.standingOnObject = true;
      this.jumping = false;
      this.springing = false;
      this.mode = CollisionMode.FLOOR;
      this.angle = 0;
      if (Math.abs(this.gsp) < minSkimSpeed) {
        this.gsp = this.xsp;
      }
      this.waterTrailSfxTick++;
      if (this.waterTrailSfxTick % 18 === 1) {
        this.events.push('water_trail');
      }
      this.airTimer = PHYS.UNDERWATER_AIR_FRAMES;
      this.drownCountdown = 0;
      return;
    }
    this.skimmingWater = false;

    const nowUnder = this.y > waterLevelY;
    if (nowUnder !== this.underwater) {
      this.underwater = nowUnder;
      this.events.push('splash');
      if (nowUnder) {
        this.xsp *= 0.5;
        this.ysp *= 0.25;
        if (this.shield === 'flame' || this.shield === 'lightning') {
          this.shield = 'none';
        }
      } else {
        // Uscendo dall'acqua la velocità verticale raddoppia (SPG), ma non quando l'eroe è
        // stato colpito (come in Sonic 2 e S3K); in salita al massimo −16
        if (!this.hurt) this.ysp *= 2;
        this.ysp = Math.max(-PHYS.MAX_SPEED, this.ysp);
      }
    }

    if (this.underwater && this.shield !== 'bubble' && !this.isSuper) {
      this.airTimer--;
      if (
        this.airTimer === 300 ||
        this.airTimer === 240 ||
        this.airTimer === 180 ||
        this.airTimer === 120 ||
        this.airTimer === 60
      ) {
        this.drownCountdown = Math.round(this.airTimer / 60);
        this.events.push('drown_alert');
      } else if (this.airTimer <= 0) {
        this.drownCountdown = 0;
        this.drowned = true;
        this.die();
        this.ysp = 0.25;
        this.events.push('drown');
      }
    } else {
      this.airTimer = PHYS.UNDERWATER_AIR_FRAMES;
      this.drownCountdown = 0;
    }
  }

  breatheAirBubble(): void {
    this.airTimer = PHYS.UNDERWATER_AIR_FRAMES;
    this.drownCountdown = 0;
    this.breatheTimer = 30;
    this.xsp = 0;
    this.ysp = 0;
    this.gsp = 0;
    this.jumping = false;
    this.rolling = false;
    this.spindashing = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.flying = false;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.gliding = false;
    this.glideFalling = false;
    this.bubbleDropping = false;
    this.dropDashCharge = 0;
    this.dropDashReady = false;
    this.visualAngle = 0;
    this.setStandingHitbox(false);
    this.events.push('breathe');
  }

  /**
   * Drop dash (Sonic Mania, SPG). Parte dalla velocità a terra già calcolata dall'atterraggio: andando verso dove si
   * guarda, velocità/4 + 8; all'indietro 8 in piano, velocità/2 + 8 in pendenza; sempre al massimo 12 (Super: 12 e 13).
   */
  private triggerDropDashRelease(): void {
    const speed = this.isSuper ? PHYS.DROP_DASH_SPEED_SUPER : PHYS.DROP_DASH_SPEED;
    const max = this.isSuper ? PHYS.DROP_DASH_MAX_SUPER : PHYS.DROP_DASH_MAX;
    let g: number;
    if (Math.sign(this.xsp) === this.facing) g = this.gsp / 4 + speed * this.facing;
    else if ((this.angle & 0xff) === 0) g = speed * this.facing;
    else g = this.gsp / 2 + speed * this.facing;
    this.gsp = Math.max(-max, Math.min(max, g));
    this.rolling = true;
    this.setRollingHitbox(true);
    this.dropDashReady = false;
    this.dropDashCharge = 0;
    this.jumpBufferTimer = 0;
    this.cameraLagTimer = 16;
    this.events.push('drop_dash');
  }

  /** Called by TailsSidekick when Sonic grabs Tails' feet mid-air */
  attachToTailsCarry(): void {
    this.carriedByTails = true;
    this.grounded = false;
    this.standingOnObject = false;
    this.jumping = false;
    this.rolling = false;
    this.spindashing = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.springing = false;
    this.bubbleDropping = false;
    this.dropDashCharge = 0;
    this.dropDashReady = false;
    this.mode = CollisionMode.FLOOR;
    this.angle = 0;
    this.visualAngle = 0;
    this.setStandingHitbox(false);
  }

  /**
   * Si appende alla maniglia di un oggetto (un aquilone): da qui lo muove l'oggetto (`objectControl`), con la posa di
   * chi si tiene. Se Tails lo portava, lo lascia. Restituisce false, e non lo prende, mentre l'eroe sale su un bordo o
   * si trasforma in Super: sono mosse che non si interrompono. Per i plugin.
   */
  hangFromObject(): boolean {
    if (this.climbLedgeTimer > 0 || this.superTransformTimer > 0) return false;
    // I tempi che il passo dell'eroe ferma mentre un oggetto lo porta ripartono da zero
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.breatheTimer = 0;
    this.attachToTailsCarry();
    this.carriedByTails = false;
    this.objectControl = true;
    this.objectHang = true;
    this.objectJumpPressed = false;
    this.objectHolder = null;
    this.xsp = 0;
    this.ysp = 0;
    this.gsp = 0;
    this.flying = false;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.gliding = false;
    this.glideFalling = false;
    this.glideSliding = false;
    this.climbing = false;
    return true;
  }

  /** Lascia la maniglia con la velocità data: con `jump` in palla, come dopo un salto; senza, cade dritto. Per i plugin. */
  releaseFromObject(xsp: number, ysp: number, jump: boolean): void {
    this.objectControl = false;
    this.objectHang = false;
    this.objectJumpPressed = false;
    this.objectHolder = null;
    // Come dopo ogni salto: insta-shield, drop dash e mossa dello scudo tornano disponibili
    this.shieldUsed = false;
    this.grounded = false;
    this.standingOnObject = false;
    this.xsp = xsp;
    this.ysp = ysp;
    this.gsp = xsp;
    this.jumping = jump;
    this.rolling = jump;
    if (jump) this.setRollingHitbox(true);
  }

  /** Jungle vine: grab the handle (the vine moves the hero until he jumps off). */
  attachToVine(vx: number, vy: number): void {
    this.attachToTailsCarry();
    this.carriedByTails = false;
    this.vineHold = { vx, vy };
    this.xsp = 0;
    this.ysp = 0;
    this.gsp = 0;
    this.hurt = false;
    this.flying = false;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.gliding = false;
    this.glideFalling = false;
    this.climbing = false;
  }

  /** Lets go of the vine with its swing momentum plus a jump. */
  releaseVine(): void {
    const v = this.vineHold;
    if (!v) return;
    this.vineHold = null;
    this.vineCooldown = 24;
    // È un salto: insta-shield, drop dash e mossa dello scudo tornano disponibili, come da un aquilone
    this.shieldUsed = false;
    this.xsp = v.vx * 1.4;
    this.ysp = Math.min(-5.2, v.vy * 1.2 - 4.6);
    this.grounded = false;
    this.jumping = true;
    this.rolling = true;
    this.setRollingHitbox(true);
    this.events.push('jump');
  }

  /** Called by TailsSidekick when Sonic drops off or lands from Carry */
  /**
   * Tails lo lascia. Con `jumpOff` salta via come in S3K (Orbinaut Framework): velocità verticale −4 (−2 in acqua)
   * e, se tiene una direzione (`dir`), orizzontale ±2; senza direzione tiene quella del volo.
   */
  releaseFromTailsCarry(jumpOff = false, dir: -1 | 0 | 1 = 0): void {
    this.carriedByTails = false;
    if (jumpOff) {
      this.jumping = true;
      this.rolling = true;
      this.ysp = this.underwater ? PHYS.UNDERWATER_JMP_RELEASE : PHYS.JMP_RELEASE;
      if (dir !== 0) this.xsp = 2 * dir;
      this.setRollingHitbox(true);
      this.events.push('jump');
    }
  }

  /** Called by solid objects (bridges, platforms, rocks, monitors, spikes, collapsing ledges) when player lands on them */
  landOnSolidObject(surfaceY: number): void {
    const wasAirborne = !this.grounded;
    const fromGlideDrop = this.glideFalling;
    this.carriedByTails = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.y = surfaceY - this.heightRadius;
    this.ysp = 0;
    this.grounded = true;
    this.standingOnObject = true;
    this.jumping = false;
    this.springing = false;
    this.flying = false;
    this.flyTired = false;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.glideFalling = false;
    if (this.gliding) {
      this.gliding = false;
      this.glideSliding = true;
      this.gsp = this.xsp;
      this.events.push('slide');
    } else if (wasAirborne) {
      // Landing on a flat object top: the ground speed is the air speed (not the stale one from before the jump);
      // dopo una planata lasciata si resta fermi (SPG)
      this.gsp = fromGlideDrop ? 0 : this.xsp;
    }
    if (this.hurt) {
      this.hurt = false;
      this.invulnTimer = PHYS.HURT_INVULN_FRAMES;
      this.xsp = 0;
      this.gsp = 0;
    } else if (wasAirborne && this.dropDashReady) {
      this.triggerDropDashRelease();
      return;
    }
    this.dropDashCharge = 0;
    this.dropDashReady = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.carriedByTails = false;
    if (this.rolling && Math.abs(this.gsp) < PHYS.ROLL_MIN_KEEP) {
      this.rolling = false;
      this.setStandingHitbox(true);
    }
  }

  private setRollingHitbox(adjustY = true): void {
    this.setHitbox(PHYS.ROLL_WIDTH_RADIUS, PHYS.ROLL_HEIGHT_RADIUS, adjustY);
  }

  private setStandingHitbox(adjustY = true): void {
    this.setHitbox(PHYS.STAND_WIDTH_RADIUS, this.standHeightRadius, adjustY);
  }

  /** Cambia i raggi; con `adjustY` i piedi restano dove sono (il centro si sposta verso il terreno o se ne allontana). */
  private setHitbox(width: number, height: number, adjustY: boolean): void {
    if (this.heightRadius === height) return;
    if (adjustY) {
      const diff = this.heightRadius - height;
      if (this.mode === CollisionMode.FLOOR) this.y += diff;
      else if (this.mode === CollisionMode.CEILING) this.y -= diff;
      else if (this.mode === CollisionMode.RIGHT_WALL) this.x += diff;
      else if (this.mode === CollisionMode.LEFT_WALL) this.x -= diff;
    }
    this.widthRadius = width;
    this.heightRadius = height;
  }

  /** Perde la presa sulla liana, senza saltare: cade dritto. */
  dropVine(): void {
    this.vineHold = null;
    this.vineCooldown = 24;
  }

  die(): void {
    if (this.dead) return;
    this.dead = true;
    this.deathTimer = 0;
    this.grounded = false;
    this.standingOnObject = false;
    this.objectControl = false;
    this.objectHang = false;
    this.objectJumpPressed = false;
    this.objectHolder = null;
    this.hurt = false;
    this.rolling = false;
    this.jumping = false;
    this.spindashing = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.carriedByTails = false;
    this.vineHold = null;
    this.springing = false;
    this.flying = false;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.gliding = false;
    this.glideFalling = false;
    this.glideSliding = false;
    this.climbing = false;
    this.climbLedgeTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.bubbleDropping = false;
    this.flameDashTimer = 0;
    this.instaShieldTimer = 0;
    this.shield = 'none';
    this.mode = CollisionMode.FLOOR;
    this.angle = 0;
    this.visualAngle = 0;
    this.setStandingHitbox(false);
    this.xsp = 0;
    this.gsp = 0;
    this.ysp = -7.0;
    this.events.push('death');
  }

  applyHurt(sourceX: number): boolean {
    if (this.dead || this.isSuper || this.invulnTimer > 0 || this.invincibilityTimer > 0 || this.hurt) return false;

    this.hurt = true;
    this.vineHold = null;
    this.vineCooldown = 30;
    this.grounded = false;
    this.standingOnObject = false;
    this.rolling = false;
    this.jumping = false;
    this.spindashing = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.carriedByTails = false;
    this.breatheTimer = 0;
    this.flying = false;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.gliding = false;
    this.glideFalling = false;
    this.glideSliding = false;
    this.climbing = false;
    this.climbLedgeTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.bubbleDropping = false;
    this.flameDashTimer = 0;
    this.instaShieldTimer = 0;
    this.mode = CollisionMode.FLOOR;
    this.angle = 0;
    this.setStandingHitbox(false);

    const pushDir = this.x < sourceX ? -1 : 1;
    this.xsp = 2.0 * pushDir;
    this.ysp = -4.0;
    this.gsp = 0;
    this.events.push('hurt');
    return true;
  }

  /**
   * Una corrente lo sta portando in alto: il salto corto non lo frena, e chi non aveva i comandi (colpito, o in caduta
   * con lo scudo bolla) li riprende. Senza, non toccando mai terra, resterebbe a galleggiare per sempre.
   */
  liftByCurrent(): void {
    this.lifted = true;
    this.bubbleDropping = false;
    if (this.hurt) {
      this.hurt = false;
      this.invulnTimer = PHYS.HURT_INVULN_FRAMES;
    }
  }

  launchFromSpring(vx: number, vy: number, lockFrames = 0): void {
    this.hurt = false;
    this.carriedByTails = false;
    this.peelOutCharging = false;
    this.peelOutCharge = 0;
    this.flying = false;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.gliding = false;
    this.glideFalling = false;
    this.glideSliding = false;
    this.climbing = false;
    this.climbLedgeTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    if (vy !== 0) {
      this.ysp = vy;
      this.grounded = false;
      this.standingOnObject = false;
      this.jumping = false;
      this.rolling = false;
      this.spindashing = false;
      this.bubbleDropping = false;
      this.springing = vy < 0;
      this.mode = CollisionMode.FLOOR;
      this.angle = 0;
      this.setStandingHitbox(false);
    }
    if (vx !== 0) {
      if (this.grounded) {
        this.gsp = vx;
        this.xsp = vx;
      } else {
        this.xsp = vx;
      }
      this.facing = vx > 0 ? 1 : -1;
      // Solo le molle orizzontali bloccano i comandi: il blocco scende a terra, e quello di una molla diagonale
      // resterebbe fino all'atterraggio
      if (vy === 0) this.controlLock = Math.max(this.controlLock, lockFrames || 16);
    }
    this.events.push('spring');
  }

  step(input: InputState, terrain: TerrainMap): void {
    this.events.length = 0;
    this.inputDir = input.right && !input.left ? 1 : input.left && !input.right ? -1 : 0;
    this.debugSensors.length = 0;
    this.rollAngle = 0;
    // La spinta del volo vale solo in volo: atterrando, o finito il volo in altro modo, non resta accesa
    if (!this.flying) {
      this.flyLift = false;
      this.flyLiftFrames = 0;
    }

    if (this.dead) {
      this.deathTimer++;
      this.y += this.ysp;
      this.ysp += this.drowned ? 0.04 : PHYS.GRV;
      return;
    }

    // Portato da un oggetto: lo muove l'oggetto, qui scorrono solo i tempi.
    this.objectJumpPressed = this.objectControl && input.jumpPressed;
    if (this.objectControl) {
      if (this.invulnTimer > 0) this.invulnTimer--;
      if (this.invincibilityTimer > 0) this.invincibilityTimer--;
      if (this.speedShoesTimer > 0) this.speedShoesTimer--;
      return;
    }

    // Super Sonic dramatic transformation hover freeze!
    if (this.superTransformTimer > 0) {
      this.superTransformTimer--;
      return;
    }

    // Authentic Mega Drive underwater air-bubble gulp pause (0.5s breathe pose!)
    if (this.breatheTimer > 0) {
      this.breatheTimer--;
      this.xsp = 0;
      this.ysp = 0;
      this.gsp = 0;
      this.visualAngle = 0;
      if (this.invulnTimer > 0) this.invulnTimer--;
      if (this.invincibilityTimer > 0) this.invincibilityTimer--;
      return;
    }

    // Knuckles authentic 3-frame ledge pull-up animation (spr_knuckles_climb_ledge!)
    if (this.climbLedgeTimer > 0) {
      this.climbLedgeTimer--;
      const t = 1 - this.climbLedgeTimer / 15;
      this.x = this.climbLedgeStartX + (this.climbLedgeTargetX - this.climbLedgeStartX) * t;
      this.y = this.climbLedgeStartY + (this.climbLedgeTargetY - this.climbLedgeStartY) * Math.min(1, t * 1.15);
      this.xsp = 0;
      this.ysp = 0;
      this.gsp = 0;
      this.visualAngle = 0;
      if (this.invulnTimer > 0) this.invulnTimer--;
      if (this.invincibilityTimer > 0) this.invincibilityTimer--;
      if (this.climbLedgeTimer === 0) {
        this.x = this.climbLedgeTargetX;
        this.y = this.climbLedgeTargetY;
        this.grounded = true;
        this.mode = CollisionMode.FLOOR;
        this.angle = 0;
        this.events.push('land');
      }
      return;
    }

    if (this.coyoteTimer > 0) this.coyoteTimer--;
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer--;
    if (this.invulnTimer > 0) this.invulnTimer--;
    if (this.invincibilityTimer > 0) this.invincibilityTimer--;
    if (this.speedShoesTimer > 0) this.speedShoesTimer--;
    if (this.instaShieldTimer > 0) this.instaShieldTimer--;
    if (this.flameDashTimer > 0) this.flameDashTimer--;
    if (this.bubbleBounceTimer > 0) this.bubbleBounceTimer--;
    if (this.cameraLagTimer > 0) this.cameraLagTimer--;
    if (this.tubeTimer > 0) this.tubeTimer--;
    if (this.iceTimer > 0) this.iceTimer--;
    if (this.quicksandTimer > 0) this.quicksandTimer--;
    if (this.vineCooldown > 0) this.vineCooldown--;
    if (this.superDashTimer > 0) this.superDashTimer--;
    if (this.superDashCooldown > 0) this.superDashCooldown--;
    if (!this.isSuper && this.superFlying) {
      this.superFlying = false;
      this.superDashTimer = 0;
    }
    this.pushing = false;

    const prevX = this.x;
    const prevY = this.y;

    if (this.vineHold) {
      if (input.jumpPressed) {
        this.releaseVine();
      } else {
        if (input.left) this.facing = -1;
        else if (input.right) this.facing = 1;
        this.visualAngle = 0;
        this.idleTimer = 0;
      }
      return;
    }

    if (this.carriedByTails) {
      // Position and velocities are driven by TailsSidekick while carrying Sonic!
      this.checkPlaneSwitchers(prevX, prevY, terrain);
      this.visualAngle = 0;
      this.idleTimer = 0;
      return;
    }

    if (this.climbing) {
      this.stepClimbing(input, terrain);
    } else if (this.grounded) {
      // Safety net: landing on any surface ALWAYS clears hurt state!
      if (this.hurt) {
        this.hurt = false;
        this.invulnTimer = PHYS.HURT_INVULN_FRAMES;
        this.xsp = 0;
        this.gsp = 0;
      }
      this.lrbDrop = null;
      this.stepGrounded(input, terrain);
    } else {
      this.stepAirborne(input, terrain, prevX);
    }

    if (this.x < 16) {
      this.x = 16;
      if (this.xsp < 0) this.xsp = 0;
      if (this.grounded && this.gsp < 0) this.gsp = 0;
    } else if (this.x > terrain.pixelWidth - 16) {
      this.x = terrain.pixelWidth - 16;
      if (this.xsp > 0) this.xsp = 0;
      if (this.grounded && this.gsp > 0) this.gsp = 0;
    }

    this.checkPlaneSwitchers(prevX, prevY, terrain);

    if (this.grounded) {
      this.visualAngle = this.angle;
    } else if (this.visualAngle !== 0) {
      if (this.visualAngle > 128) {
        this.visualAngle = Math.min(256, this.visualAngle + 4) & 0xff;
      } else {
        this.visualAngle = Math.max(0, this.visualAngle - 4) & 0xff;
      }
    }

    if (this.grounded && Math.abs(this.gsp) < 0.05 && !this.crouching && !this.lookingUp && !this.spindashing && !this.peelOutCharging && !this.glideSliding) {
      this.idleTimer++;
    } else {
      this.idleTimer = 0;
    }
  }

  private checkPlaneSwitchers(prevX: number, prevY: number, terrain: TerrainMap): void {
    for (const sw of terrain.switchers) {
      if (sw.groundedOnly && !this.grounded) continue;
      if (
        this.x >= sw.x &&
        this.x <= sw.x + sw.w &&
        this.y >= sw.y &&
        this.y <= sw.y + sw.h
      ) {
        if (sw.mode === 'set') {
          this.layer = sw.targetLayerRight;
        } else if (sw.axis === 'y') {
          const dy = this.y - prevY;
          if (dy > 0.01) {
            this.layer = sw.targetLayerDown ?? sw.targetLayerRight;
          } else if (dy < -0.01) {
            this.layer = sw.targetLayerUp ?? sw.targetLayerLeft;
          }
        } else {
          const dx = this.x - prevX;
          if (dx > 0.01) {
            this.layer = sw.targetLayerRight;
          } else if (dx < -0.01) {
            this.layer = sw.targetLayerLeft;
          }
        }
      }
    }
  }

  /** Knuckles 1:1 Sonic 3 Wall Climb! */
  private stepClimbing(input: InputState, terrain: TerrainMap): void {
    this.climbMoving = false;
    this.xsp = 0;
    this.ysp = 0;
    this.gsp = 0;
    this.facing = this.climbDir;

    // Wall-kick jump off wall!
    if (input.jumpPressed) {
      this.climbing = false;
      this.facing = (this.climbDir * -1) as 1 | -1;
      this.xsp = this.facing * 4.0;
      this.ysp = -4.0;
      this.jumping = true;
      this.rolling = true;
      this.setRollingHitbox(true);
      this.events.push('jump');
      return;
    }

    const wallDir = this.climbDir === 1 ? SensorDir.RIGHT : SensorDir.LEFT;

    if (input.up) {
      this.y -= 1.5;
      this.climbMoving = true;
      // Check if top of wall reached -> pull up onto ledge!
      const topProbe = terrain.castSensor(
        this.x + this.climbDir * (PHYS.PUSH_RADIUS + 4),
        this.y - this.heightRadius + 4,
        wallDir,
        this.layer,
        true
      );
      if (!topProbe.found || topProbe.distance > 8) {
        this.climbing = false;
        this.climbLedgeStartX = this.x;
        this.climbLedgeStartY = this.y;
        const targetX = this.x + this.climbDir * (PHYS.PUSH_RADIUS + 6);
        const probeY = this.y - this.heightRadius;
        const ledgeFloor = terrain.castSensor(targetX, probeY, SensorDir.DOWN, this.layer, false);
        const targetY = ledgeFloor.found
          ? probeY + ledgeFloor.distance - this.heightRadius
          : this.y - this.heightRadius - 4;
        this.climbLedgeTargetX = targetX;
        this.climbLedgeTargetY = targetY;
        this.climbLedgeTimer = 15;
        this.xsp = 0;
        this.ysp = 0;
        this.gsp = 0;
        return;
      }
      // Un soffitto sopra la testa ferma la salita: la parete può finire contro la roccia (sporgenze, pance a gradini)
      const roof = terrain.castSensor(this.x, this.y - this.heightRadius, SensorDir.UP, this.layer, true);
      if (roof.found && roof.distance < 0) {
        this.y -= roof.distance;
        this.climbMoving = false;
      }
    } else if (input.down) {
      this.y += 1.5;
      this.climbMoving = true;
      // Touch floor -> release climb!
      const floorHit = terrain.castSensor(this.x, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false);
      if (floorHit.found && floorHit.distance <= 0) {
        this.y += floorHit.distance;
        this.climbing = false;
        this.grounded = true;
        this.mode = CollisionMode.FLOOR;
        this.angle = floorHit.angle;
        return;
      }
    }

    // Verify wall is still beside Knuckles; if not, drop off
    const midProbe = terrain.castSensor(
      this.x + this.climbDir * (PHYS.PUSH_RADIUS + 4),
      this.y,
      wallDir,
      this.layer,
      true
    );
    if (!midProbe.found || midProbe.distance > 10) {
      this.climbing = false;
      this.glideFalling = true;
    }
  }

  private stepGrounded(input: InputState, terrain: TerrainMap): void {
    const hasShoes = this.speedShoesTimer > 0;
    const waterMul = this.underwater ? 0.5 : 1.0;
    const onIce = this.iceTimer > 0;
    const inSand = this.quicksandTimer > 0;
    // Valori per stato (SPG): Super, scarpe e acqua; sott'acqua tutto a metà, anche la decelerazione. L'attrito in
    // palla è metà dell'accelerazione dello stato (0,0234375; scarpe 0,046875; Super 0,09375; acqua 0,01171875).
    const baseAcc = (this.isSuper ? PHYS.ACC_SUPER : hasShoes ? PHYS.ACC_SHOES : PHYS.ACC) * waterMul;
    const acc = baseAcc * (onIce ? 0.5 : 1);
    const frc = (hasShoes ? PHYS.FRC_SHOES : PHYS.FRC) * waterMul * (onIce ? 0.12 : 1);
    const dec = (this.isSuper ? PHYS.DEC_SUPER : PHYS.DEC) * waterMul * (onIce ? 0.25 : 1);
    const rollFrc = baseAcc / 2;
    const topBase = (this.isSuper ? PHYS.TOP_SUPER : hasShoes ? PHYS.TOP_SHOES : PHYS.TOP) * waterMul;
    const top = inSand ? Math.min(topBase, 2.4) : topBase;

    this.skidding = false;
    this.springing = false;
    this.lifted = false;
    this.flying = false;
    this.flyTired = false;
    this.superFlying = false;
    this.superDashTimer = 0;
    this.gliding = false;
    this.glideFalling = false;
    this.bubbleDropping = false;
    this.bubbleBounceTimer = 0;
    this.dropDashCharge = 0;
    this.dropDashReady = false;
    this.carriedByTails = false;
    this.shieldUsed = false;
    this.comboCount = 0;
    this.balancing = 0;

    // 0. Knuckles Glide Slide deceleration on landing!
    // Lasciando il tasto ci si ferma e ci si rialza (SPG); da lì un nuovo salto parte come sempre
    if (this.glideSliding) {
      if (!input.jumpHeld) {
        this.glideSliding = false;
        this.gsp = 0;
      } else {
        const dec = PHYS.GLIDE_SLIDE_FRC;
        if (Math.abs(this.gsp) <= dec) {
          this.gsp = 0;
          this.glideSliding = false;
        } else {
          this.gsp -= Math.sign(this.gsp) * dec;
        }
        this.xsp = this.gsp;
        this.ysp = 0;
        this.checkGroundWalls(terrain, this.xsp);
        this.x += this.xsp;
        if (this.standingOnObject) {
          this.standingOnObject = false;
        } else {
          this.snapToGround(terrain);
          if (!this.grounded) {
            // Scivolando oltre un bordo (SPG, come Orbinaut Framework): la scivolata finisce e si cade come dopo una
            // planata lasciata, con la velocità orizzontale che si aveva; da qui non si attacca e non si salta.
            this.glideSliding = false;
            this.glideFalling = true;
            this.coyoteTimer = 0;
          }
        }
        return;
      }
    }

    // 1. Spindash handling
    if (this.spindashing) {
      this.crouching = true;
      this.lookingUp = false;
      if (!input.down) {
        this.spindashing = false;
        this.crouching = false;
        this.rolling = true;
        this.setRollingHitbox(true);
        // SPG: 8 + ⌊carica⌋ / 2 (la parte intera della carica, poi la metà: da 9 a 12 a mezzi passi)
        const launchSpeed = PHYS.SPINDASH_BASE_SPEED + Math.floor(this.spindashRev) / 2;
        this.gsp = launchSpeed * this.facing;
        this.cameraLagTimer = Math.max(0, 16 - Math.floor(this.spindashRev));
        this.events.push('spindash_release');
      } else {
        if (this.spindashRev > 0) {
          this.spindashRev -= Math.floor(this.spindashRev / 0.125) / 256;
          if (this.spindashRev < 0) this.spindashRev = 0;
        }
        if (input.jumpPressed) {
          this.spindashRev = Math.min(PHYS.SPINDASH_REV_MAX, this.spindashRev + PHYS.SPINDASH_REV_INC);
          this.events.push('spindash_rev');
        }
        this.gsp = 0;
        this.xsp = 0;
        this.ysp = 0;
        if (!this.standingOnObject) this.snapToGround(terrain);
        else this.standingOnObject = false;
        return;
      }
    }

    // 1b. Sonic CD / Mania Super Peel-Out handling!
    if (this.peelOutCharging) {
      this.lookingUp = true;
      this.crouching = false;
      if (!input.up) {
        this.peelOutCharging = false;
        this.lookingUp = false;
        if (this.peelOutCharge >= PHYS.PEEL_OUT_CHARGE_FRAMES) {
          const launchSpeed = this.isSuper ? 14.0 : PHYS.PEEL_OUT_SPEED;
          this.gsp = launchSpeed * this.facing;
          this.xsp = this.gsp;
          this.cameraLagTimer = 16;
          this.events.push('spindash_release');
        }
        this.peelOutCharge = 0;
      } else {
        this.peelOutCharge = Math.min(PHYS.PEEL_OUT_CHARGE_FRAMES, this.peelOutCharge + 1);
        this.gsp = 0;
        this.xsp = 0;
        this.ysp = 0;
        if (!this.standingOnObject) this.snapToGround(terrain);
        else this.standingOnObject = false;
        return;
      }
    }

    const rad = byteAngleToRad(this.angle);
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);

    // 3. Crouch / Look Up / Start Spindash
    const nearlyStopped = Math.abs(this.gsp) < PHYS.ROLL_MIN_START && this.mode === CollisionMode.FLOOR;
    if (nearlyStopped && !this.rolling && this.controlLock === 0) {
      if (input.down) {
        this.crouching = true;
        this.lookingUp = false;
        this.lookTimer++;
        if (input.jumpPressed) {
          this.spindashing = true;
          this.spindashRev = 0;
          this.lookTimer = 0;
          this.events.push('spindash_rev');
          if (!this.standingOnObject) this.snapToGround(terrain);
          else this.standingOnObject = false;
          return;
        }
      } else if (input.up) {
        this.lookingUp = true;
        this.crouching = false;
        this.lookTimer++;
        if (this.character === 'sonic' && this.peelOutEnabled && input.jumpPressed) {
          this.peelOutCharging = true;
          this.peelOutCharge = 1;
          this.lookTimer = 0;
          this.events.push('spindash_rev');
          if (!this.standingOnObject) this.snapToGround(terrain);
          else this.standingOnObject = false;
          return;
        }
      } else {
        this.crouching = false;
        this.lookingUp = false;
        this.lookTimer = 0;
      }
    } else {
      this.crouching = false;
      this.lookingUp = false;
      this.lookTimer = 0;
    }

    // 4. Jump check (supports Jump Buffer on landing; Knuckles 6.0, Sonic/Tails 6.5, Super Sonic 8.0)
    const wantJump = input.jumpPressed || this.jumpBufferTimer > 0;
    if (wantJump && !this.crouching && !this.peelOutCharging && this.tubeTimer === 0) {
      if (this.hasCeilingClearance(terrain)) {
        this.jumpBufferTimer = 0;
        this.coyoteTimer = 0;
        const jmp = this.jumpImpulse();
        this.xsp = this.gsp * cosA - jmp * sinA;
        this.ysp = this.gsp * -sinA - jmp * cosA;
        this.grounded = false;
        this.standingOnObject = false;
        this.jumping = true;
        this.rolling = true;
        this.mode = CollisionMode.FLOOR;
        this.angle = 0;
        this.setRollingHitbox(true);
        this.events.push('jump');
        return;
      }
    }

    // 4b. Fattore di pendenza (SPG), dopo il salto: non in modalità soffitto; da fermi solo se vale almeno 13/256,
    // così non si sta fermi sulle pendenze ripide (Sonic 3 in poi)
    if (this.mode !== CollisionMode.CEILING) {
      if (this.rolling) {
        const sameSign = (this.gsp >= 0 && sinA >= 0) || (this.gsp < 0 && sinA < 0);
        const slp = sameSign ? PHYS.SLP_ROLL_UP : PHYS.SLP_ROLL_DOWN;
        this.gsp -= slp * sinA;
      } else {
        const slope = PHYS.SLP * sinA;
        if (this.gsp !== 0 || Math.abs(slope) >= 13 / 256) this.gsp -= slope;
      }
    }

    // 5. Horizontal input (con i comandi bloccati i tasti non contano; se non se ne tiene nessuno agisce l'attrito)
    const locked = this.controlLock > 0;
    if (!locked && !this.crouching && !this.lookingUp) {
      if (this.rolling) {
        if (input.left && this.gsp > 0) {
          this.gsp -= PHYS.ROLL_DEC;
          if (this.gsp < 0) this.gsp = -0.5;
        } else if (input.right && this.gsp < 0) {
          this.gsp += PHYS.ROLL_DEC;
          if (this.gsp > 0) this.gsp = 0.5;
        }
        if (Math.abs(this.gsp) <= rollFrc) {
          this.gsp = 0;
        } else {
          this.gsp -= Math.sign(this.gsp) * rollFrc;
        }
      } else {
        if (input.left) {
          if (this.gsp > 0) {
            this.gsp -= dec;
            if (this.gsp >= 4.0) {
              this.skidding = true;
              this.events.push('skid');
            }
            if (this.gsp <= 0) this.gsp = -0.5;
          } else if (this.gsp > -top) {
            this.gsp -= acc;
            if (this.gsp < -top) this.gsp = -top;
          }
          this.facing = -1;
        } else if (input.right) {
          if (this.gsp < 0) {
            this.gsp += dec;
            if (this.gsp <= -4.0) {
              this.skidding = true;
              this.events.push('skid');
            }
            if (this.gsp >= 0) this.gsp = 0.5;
          } else if (this.gsp < top) {
            this.gsp += acc;
            if (this.gsp > top) this.gsp = top;
          }
          this.facing = 1;
        } else {
          if (Math.abs(this.gsp) <= frc) {
            this.gsp = 0;
          } else {
            this.gsp -= Math.sign(this.gsp) * frc;
          }
        }

        if (input.down && Math.abs(this.gsp) >= PHYS.ROLL_MIN_START) {
          this.rolling = true;
          this.setRollingHitbox(true);
          this.events.push('roll');
        }
      }
    } else if (this.rolling) {
      if (Math.abs(this.gsp) <= rollFrc) {
        this.gsp = 0;
      } else {
        this.gsp -= Math.sign(this.gsp) * rollFrc;
      }
    } else if (!(locked && (input.left || input.right))) {
      if (Math.abs(this.gsp) <= frc) {
        this.gsp = 0;
      } else {
        this.gsp -= Math.sign(this.gsp) * frc;
      }
    }

    if (this.rolling && Math.abs(this.gsp) < PHYS.ROLL_MIN_KEEP) {
      this.rolling = false;
      this.setStandingHitbox(true);
    }

    if (this.gsp > PHYS.MAX_SPEED) this.gsp = PHYS.MAX_SPEED;
    if (this.gsp < -PHYS.MAX_SPEED) this.gsp = -PHYS.MAX_SPEED;

    // 6-9. High-speed Sub-Stepped Ground Movement (bulletproof 360° loops even with Speed Shoes at 16px/f!)
    if (this.standingOnObject) {
      this.angle = 0;
      this.mode = CollisionMode.FLOOR;
      this.xsp = this.gsp;
      this.ysp = 0;
      // Anche sopra un oggetto (spine, monitor, rocce, blocchi) i muri del terreno fermano l'eroe:
      // prima ci entrava, per esempio camminando sulle punte di una spina accanto a un muro.
      this.checkGroundWalls(terrain, this.xsp);
      this.x += this.xsp;
      this.standingOnObject = false;
    } else {
      const subSteps = Math.max(1, Math.min(3, Math.ceil(Math.abs(this.gsp) / 5.5)));
      for (let s = 0; s < subSteps; s++) {
        const subRad = byteAngleToRad(this.angle);
        this.xsp = this.gsp * Math.cos(subRad);
        this.ysp = this.gsp * -Math.sin(subRad);

        const stepXsp = this.xsp / subSteps;
        const stepYsp = this.ysp / subSteps;
        const subPrevX = this.x;
        const subPrevY = this.y;

        this.checkGroundWalls(terrain, stepXsp, stepYsp);
        this.x += this.xsp / subSteps;
        this.y += this.ysp / subSteps;

        this.checkPlaneSwitchers(subPrevX, subPrevY, terrain);
        this.snapToGround(terrain);
        if (!this.grounded) break;
      }
    }

    // 10. Sonic 3 & Knuckles Edge Balance detection
    if (
      this.grounded &&
      !this.standingOnObject &&
      this.mode === CollisionMode.FLOOR &&
      Math.abs(this.gsp) < 0.05 &&
      !this.crouching &&
      !this.lookingUp &&
      !this.spindashing &&
      !this.rolling
    ) {
      const centerFloor = terrain.castSensor(this.x, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false);
      if (!centerFloor.found || centerFloor.distance > 12) {
        const leftFloor = terrain.castSensor(this.x - this.widthRadius, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false);
        const rightFloor = terrain.castSensor(this.x + this.widthRadius, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false);
        const leftOff = !leftFloor.found || leftFloor.distance > 12;
        const rightOff = !rightFloor.found || rightFloor.distance > 12;
        if (rightOff && !leftOff) {
          this.facing = 1;
          const innerCheck = terrain.castSensor(this.x - 4, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false);
          this.balancing = !innerCheck.found || innerCheck.distance > 12 ? 2 : 1;
        } else if (leftOff && !rightOff) {
          this.facing = -1;
          const innerCheck = terrain.castSensor(this.x + 4, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false);
          this.balancing = !innerCheck.found || innerCheck.distance > 12 ? 2 : 1;
        }
      }
    }

    // 11. Scivolamento e distacco (SPG, Sonic 3): sotto 2,5 di velocità, nella fascia di scivolamento (da 35° a 326°)
    // i comandi si bloccano per 30 fotogrammi e si scivola di 0,5 verso valle; nella fascia di distacco (da 69° a
    // 293°) ci si stacca. Il blocco dei comandi scende solo a terra.
    if (this.grounded) {
      if (this.controlLock === 0) {
        const a = this.angle & 0xff;
        if (Math.abs(this.gsp) < PHYS.FALL_SPEED && a >= 25 && a <= 232) {
          this.controlLock = PHYS.CONTROL_LOCK_FRAMES;
          if (a >= 49 && a <= 208) {
            this.grounded = false;
            this.mode = CollisionMode.FLOOR;
            this.angle = 0;
          } else {
            this.gsp += a < 128 ? -0.5 : 0.5;
          }
        }
      } else {
        this.controlLock--;
      }
    }
  }

  /** Spinta del salto per personaggio e ambiente: la usano sia il salto da terra sia il salto coyote. */
  private jumpImpulse(): number {
    const base = this.underwater
      ? this.character === 'knuckles'
        ? PHYS.UNDERWATER_JMP_KNUCKLES
        : PHYS.UNDERWATER_JMP
      : this.isSuper
        ? PHYS.JMP_SUPER
        : this.character === 'knuckles'
          ? PHYS.JMP_KNUCKLES
          : PHYS.JMP;
    return (this.quicksandTimer > 0 ? PHYS.QUICKSAND_JMP_FACTOR : 1) * base;
  }

  private hasCeilingClearance(terrain: TerrainMap): boolean {
    if (this.mode !== CollisionMode.FLOOR) return true;
    const c = terrain.castSensor(this.x - this.widthRadius, this.y - this.heightRadius, SensorDir.UP, this.layer, true);
    const d = terrain.castSensor(this.x + this.widthRadius, this.y - this.heightRadius, SensorDir.UP, this.layer, true);
    const minDist = Math.min(c.found ? c.distance : 32, d.found ? d.distance : 32);
    return minDist >= 6;
  }

  /**
   * Sensori di spinta a terra (SPG): guardano nella direzione del moto, ruotati con la modalità; in piano e in pendenza
   * di lato, sulle pareti in alto o in basso. Lavorano dal piano fino alla parete verticale, non sulle pareti che
   * strapiombano né sul soffitto (come nel codice originale). In piano fermano l'eroe solo contro muri cardinali (non
   * contro le curve dei loop); sulle pareti, salendo, contro qualunque soffitto. Scendendo lungo una parete che finisce
   * ad angolo vivo su un pavimento (qualunque angolo nella fascia del pavimento) l'eroe passa sul pavimento con la sua
   * velocità, come su una curva stretta: fermarlo lo lascerebbe nell'angolo, dove raddrizzandosi entrerebbe nel
   * pavimento. In piano (angolo 0) stanno 8 px più in basso del centro.
   */
  private checkGroundWalls(terrain: TerrainMap, stepXsp: number, stepYsp = 0): void {
    const a = this.angle & 0xff;
    if (this.gsp === 0 || (a > 64 && a < 192)) return;
    const isCardinalWall = (ang: number) => ang === 0 || ang === 64 || ang === 128 || ang === 192;
    if (this.mode !== CollisionMode.FLOOR) {
      // Sulle pareti: verso l'alto o verso il basso, secondo il verso del moto lungo la parete
      const up = this.ysp < 0 || (this.ysp === 0 && (this.mode === CollisionMode.RIGHT_WALL) === this.gsp > 0);
      const sy = this.y + (up ? -PHYS.PUSH_RADIUS : PHYS.PUSH_RADIUS) + stepYsp;
      const s = terrain.castSensor(this.x, sy, up ? SensorDir.UP : SensorDir.DOWN, this.layer, true);
      this.debugSensors.push({ x1: this.x, y1: this.y, x2: this.x, y2: sy, color: '#ff4444' });
      if (s.found && s.distance < 0 && !up && angleToMode(s.angle) === CollisionMode.FLOOR) {
        this.y = sy + s.distance - this.heightRadius;
        this.angle = s.angle;
        this.mode = CollisionMode.FLOOR;
        const rad = byteAngleToRad(this.angle);
        this.xsp = this.gsp * Math.cos(rad);
        this.ysp = this.gsp * -Math.sin(rad);
        return;
      }
      if (s.found && s.distance < 0 && up && angleToMode(s.angle) === CollisionMode.CEILING) {
        this.y += up ? -s.distance : s.distance;
        this.gsp = 0;
        this.xsp = 0;
        this.ysp = 0;
        this.pushing = true;
      }
      return;
    }

    const pushY = this.y + (this.angle === 0 && !this.rolling ? 8 : 0);

    if (this.gsp > 0) {
      const f = terrain.castSensor(this.x + PHYS.PUSH_RADIUS + stepXsp, pushY, SensorDir.RIGHT, this.layer, true);
      this.debugSensors.push({
        x1: this.x,
        y1: pushY,
        x2: this.x + PHYS.PUSH_RADIUS,
        y2: pushY,
        color: '#ff4444',
      });
      // Only stop on true vertical cardinal walls — NEVER snag on sloped/curved loop entries!
      if (f.found && f.distance < 0 && isCardinalWall(f.angle)) {
        this.x += f.distance;
        this.gsp = 0;
        this.xsp = 0;
        this.ysp = 0;
        this.pushing = true;
      }
    } else if (this.gsp < 0) {
      const e = terrain.castSensor(this.x - PHYS.PUSH_RADIUS + stepXsp, pushY, SensorDir.LEFT, this.layer, true);
      this.debugSensors.push({
        x1: this.x,
        y1: pushY,
        x2: this.x - PHYS.PUSH_RADIUS,
        y2: pushY,
        color: '#ff4444',
      });
      if (e.found && e.distance < 0 && isCardinalWall(e.angle)) {
        this.x -= e.distance;
        this.gsp = 0;
        this.xsp = 0;
        this.ysp = 0;
        this.pushing = true;
      }
    }
  }

  /** Scarta un urto con una superficie che sta dalla parte opposta dell'eroe (vedi `wasFree` in `stepAirborne`). */
  private facingOnly(r: SensorResult, wasFree: boolean, facing: (r: SensorResult) => boolean): SensorResult {
    return r.found && r.distance < 0 && wasFree && !facing(r) ? { ...r, found: false } : r;
  }

  /**
   * Sensore «a scia» per il moto in aria: in un passo l'eroe si sposta fino a 16 px, e il sensore che guarda dalla
   * posizione nuova non vede una superficie già attraversata (un pavimento o un muro più sottile del passo, o una
   * faccia toccata a distanza 0 nel passo prima). Se il sensore normale non trova la superficie dentro, si guarda dalla
   * posizione di prima nella stessa direzione: una superficie fra le due posizioni, a distanza `d` dal punto di prima,
   * vale come se il sensore nuovo la trovasse a `d − moved` (dentro). `moved` è lo spostamento nel verso del sensore.
   */
  private sweptSensor(now: SensorResult, fromBefore: () => SensorResult, moved: number): SensorResult {
    if ((now.found && now.distance < 0) || moved <= 0) return now;
    const before = fromBefore();
    if (!before.found || before.distance < 0 || before.distance >= moved) return now;
    return { ...before, distance: before.distance - moved };
  }

  /**
   * L'altezza del centro nel momento in cui i piedi hanno toccato terra dall'alto in questo passo di volo, o `null` se
   * non è successo. Nella colonna di ogni piede la superficie dev'essere fra i piedi di prima e quelli di adesso; se il
   * pendio sale nel verso del moto (fino a 45°) può essere più in alto dei piedi di prima, di quanto sale nello spazio
   * percorso. Se anche un piede solo ha la superficie più in alto di così, o su un pendio più ripido, quello è un muro a
   * cui si arriva di lato: ci pensano i sensori dei muri dall'altezza di adesso.
   */
  private touchdownY(terrain: TerrainMap, preY: number): number | null {
    let first: number | null = null;
    for (const side of [-1, 1]) {
      const top = terrain.castSensor(this.x + side * this.widthRadius, preY + this.heightRadius, SensorDir.DOWN, this.layer, true);
      const angle = top.angle & 0xff;
      if (!top.found || top.isLrbOnly || preY + top.distance >= this.y) continue;
      if (angle > 32 && angle < 224) return null;
      const climb = Math.max(0, Math.tan(byteAngleToRad(angle)) * this.xsp);
      if (top.distance < -climb - 2) return null;
      if (first === null || top.distance < first) first = top.distance;
    }
    return first === null ? null : preY + first;
  }

  private snapToGround(terrain: TerrainMap): void {
    const w = this.widthRadius;
    const h = this.heightRadius;

    let resA: SensorResult;
    let resB: SensorResult;

    if (this.mode === CollisionMode.FLOOR) {
      resA = terrain.castSensor(this.x - w, this.y + h, SensorDir.DOWN, this.layer, false);
      resB = terrain.castSensor(this.x + w, this.y + h, SensorDir.DOWN, this.layer, false);
      this.debugSensors.push(
        { x1: this.x - w, y1: this.y, x2: this.x - w, y2: this.y + h, color: '#00ff66' },
        { x1: this.x + w, y1: this.y, x2: this.x + w, y2: this.y + h, color: '#00ccff' }
      );
    } else if (this.mode === CollisionMode.RIGHT_WALL) {
      resA = terrain.castSensor(this.x + h, this.y + w, SensorDir.RIGHT, this.layer, true);
      resB = terrain.castSensor(this.x + h, this.y - w, SensorDir.RIGHT, this.layer, true);
      this.debugSensors.push(
        { x1: this.x, y1: this.y + w, x2: this.x + h, y2: this.y + w, color: '#00ff66' },
        { x1: this.x, y1: this.y - w, x2: this.x + h, y2: this.y - w, color: '#00ccff' }
      );
    } else if (this.mode === CollisionMode.CEILING) {
      resA = terrain.castSensor(this.x + w, this.y - h, SensorDir.UP, this.layer, true);
      resB = terrain.castSensor(this.x - w, this.y - h, SensorDir.UP, this.layer, true);
      this.debugSensors.push(
        { x1: this.x + w, y1: this.y, x2: this.x + w, y2: this.y - h, color: '#00ff66' },
        { x1: this.x - w, y1: this.y, x2: this.x - w, y2: this.y - h, color: '#00ccff' }
      );
    } else {
      resA = terrain.castSensor(this.x - h, this.y - w, SensorDir.LEFT, this.layer, true);
      resB = terrain.castSensor(this.x - h, this.y + w, SensorDir.LEFT, this.layer, true);
      this.debugSensors.push(
        { x1: this.x, y1: this.y - w, x2: this.x - h, y2: this.y - w, color: '#00ff66' },
        { x1: this.x, y1: this.y + w, x2: this.x - h, y2: this.y + w, color: '#00ccff' }
      );
    }

    const win =
      resA.found && (!resB.found || resA.distance <= resB.distance)
        ? resA
        : resB.found
          ? resB
          : null;

    // SPG (Sonic 2 in poi): ci si aggancia al suolo se la distanza è fra −14 e min(|velocità| + 4, 14), dove la velocità
    // è quella lungo l'asse della modalità (orizzontale a pavimento e soffitto, verticale sulle pareti), parte intera come
    // nel byte alto del gioco. Oltre il massimo il suolo è troppo lontano e ci si stacca. Sotto −14 la SPG non aggancia e
    // lascia l'eroe a terra, perché i sensori di spinta lo fermano contro qualsiasi muro; qui i sensori di spinta fermano
    // solo sui muri cardinali (per non impuntarsi all'ingresso di loop e curve), quindi contro un pendio ripido preso a
    // terra ci si stacca e lo risolvono i sensori dell'aria.
    const modeVel = this.mode === CollisionMode.FLOOR || this.mode === CollisionMode.CEILING ? this.xsp : this.ysp;
    const maxSnap = Math.min(Math.abs(Math.floor(modeVel)) + 4, 14);
    if (!win || win.distance > maxSnap || win.distance < -14) {
      this.grounded = false;
      if (this.coyoteEnabled && this.mode === CollisionMode.FLOOR && !this.jumping && !this.hurt && !this.springing) {
        this.coyoteTimer = PHYS.COYOTE_FRAMES;
      }
      this.mode = CollisionMode.FLOOR;
      this.angle = 0;
      return;
    }

    if (this.mode === CollisionMode.FLOOR) {
      this.y += win.distance;
    } else if (this.mode === CollisionMode.RIGHT_WALL) {
      this.x += win.distance;
    } else if (this.mode === CollisionMode.CEILING) {
      this.y -= win.distance;
    } else {
      this.x -= win.distance;
    }

    // Le tile segnalate arrivano già cardinali dal sensore (SPG); lo scatto oltre 45° è un'opzione spenta
    // Eccezione: chi risale una parete e legge la cima piatta dietro il ciglio resta sulla parete finché non la supera. Con
    // l'angolo del pavimento tornerebbe a mezza parete, il passo dopo di nuovo su, e così via: fermo per sempre in corsa.
    const wall = this.mode === CollisionMode.RIGHT_WALL || this.mode === CollisionMode.LEFT_WALL;
    const lip = wall && this.ysp < 0 && angleToMode(win.angle) === CollisionMode.FLOOR;
    this.angle = (this.s3kAngleSnap || lip) && !win.flagged && angleDiff(win.angle, this.angle) >= 32 ? cardinalAngle(this.angle) : win.angle;
    this.mode = angleToMode(this.angle);
  }

  private stepAirborne(input: InputState, terrain: TerrainMap, prevX: number): void {
    const hasShoes = this.speedShoesTimer > 0;
    const waterMul = this.underwater ? 0.5 : 1.0;
    const airAcc = (this.isSuper ? PHYS.AIR_ACC_SUPER : hasShoes ? PHYS.AIR_ACC_SHOES : PHYS.AIR_ACC) * waterMul;
    const top = (this.isSuper ? PHYS.TOP_SUPER : hasShoes ? PHYS.TOP_SHOES : PHYS.TOP) * waterMul;

    // 1. Variable jump height cut
    const jmpRelease = this.underwater ? PHYS.UNDERWATER_JMP_RELEASE : PHYS.JMP_RELEASE;
    if (this.ysp >= 0) this.lifted = false;
    if (this.jumping && !this.lifted && !input.jumpHeld && this.ysp < jmpRelease) {
      this.ysp = jmpRelease;
    }

    // 1b. Coyote Time grace jump (4 frames after running off a ledge on foot!)
    if (
      this.coyoteTimer > 0 &&
      input.jumpPressed &&
      !this.hurt &&
      !this.jumping &&
      !this.flying &&
      !this.superFlying &&
      !this.gliding &&
      !this.climbing &&
      this.hasCeilingClearance(terrain)
    ) {
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.ysp = -this.jumpImpulse();
      this.jumping = true;
      this.rolling = true;
      this.shieldUsed = false;
      this.setRollingHitbox(true);
      this.events.push('jump');
      return;
    }

    // 2. Character-specific mid-air abilities!
    let abilityConsumedJump = false;
    if (this.isSuper && this.character === 'sonic' && !this.hurt) {
      if (this.superFlying) {
        if (input.jumpPressed) {
          abilityConsumedJump = true;
          if (input.down) {
            // Down + Jump exits Super Flight cleanly
            this.superFlying = false;
            this.superDashTimer = 0;
            this.ysp = Math.max(this.ysp, 0.5);
          } else if (this.superDashCooldown <= 0) {
            // Super Dash boost in held 8-way direction!
            let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
            let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
            if (dx === 0 && dy === 0) dx = this.facing;
            const len = Math.hypot(dx, dy) || 1;
            this.xsp = (dx / len) * PHYS.SUPER_DASH_SPEED;
            this.ysp = (dy / len) * PHYS.SUPER_DASH_SPEED;
            if (dx !== 0) this.facing = dx > 0 ? 1 : -1;
            this.superDashTimer = PHYS.SUPER_DASH_FRAMES;
            this.superDashCooldown = PHYS.SUPER_DASH_COOLDOWN;
            this.cameraLagTimer = 10;
            this.events.push('super_dash');
          }
        }
      } else if (input.jumpPressed && !input.down) {
        // SUPER SONIC FREE 8-WAY FLIGHT! (Press Jump in mid-air while Super; Down+Jump charges Drop Dash!)
        abilityConsumedJump = true;
        this.superFlying = true;
        this.jumping = false;
        this.rolling = false;
        this.springing = false;
        this.dropDashCharge = 0;
        this.dropDashReady = false;
        this.shieldUsed = true;
        this.setStandingHitbox(this.hasCeilingClearance(terrain));
        if (this.ysp > 0) this.ysp *= 0.25;
        this.superHoverTick = 0;
        this.events.push('super_fly');
      } else if (this.jumping && input.jumpPressed && input.down && this.dropDashEnabled && !this.shieldUsed) {
        // Holding Down + Jump mid-air while Super lets you charge a supersonic Drop Dash!
        abilityConsumedJump = true;
        this.shieldUsed = true;
        this.dropDashCharge = 1;
      }
    } else if (this.jumping && input.jumpPressed && !this.hurt) {
      if (this.character === 'tails' && !this.flying) {
        // TAILS HELICOPTER FLIGHT (1:1 Sonic 3 & Knuckles!)
        abilityConsumedJump = true;
        // La velocità verticale non cambia (SPG): per premere di nuovo il salto lo si è lasciato, quindi è già ≥ −4, tranne
        // in una corrente verso l'alto, dove ci pensa la gravità qui sotto
        this.flying = true;
        this.flyTimer = PHYS.TAILS_FLY_FRAMES; // 8 secondi
        this.flyTired = false;
        this.flyLift = false;
        this.flyLiftFrames = 0;
        this.flySfxTick = 0;
        this.jumping = false;
        this.rolling = false;
        this.setStandingHitbox(true);
        this.events.push('flight');
      } else if (this.character === 'knuckles' && !this.gliding && !this.glideFalling) {
        // KNUCKLES GLIDE (1:1 Sonic 3 & Knuckles!)
        abilityConsumedJump = true;
        this.gliding = true;
        this.glideSpeed = PHYS.GLIDE_START;
        this.glideAngle = this.facing === 1 ? 0 : 128;
        this.jumping = false;
        this.rolling = false;
        this.setStandingHitbox(false);
        this.ysp = Math.max(0, this.ysp);
        this.xsp = this.facing * this.glideSpeed;
      } else if (this.character === 'sonic' && !this.shieldUsed) {
        // SONIC INSTA-SHIELD / ELEMENTAL SHIELD ACTIONS!
        abilityConsumedJump = true;
        this.shieldUsed = true;
        if (this.shield === 'flame') {
          this.xsp = PHYS.FLAME_DASH_SPEED * this.facing;
          this.ysp = 0;
          this.flameDashTimer = 20;
          this.cameraLagTimer = 16;
          this.events.push('flame_dash');
        } else if (this.shield === 'bubble') {
          this.xsp = 0;
          this.ysp = PHYS.BUBBLE_DROP_SPEED;
          this.bubbleDropping = true;
          this.events.push('bubble_bounce');
        } else if (this.shield === 'lightning') {
          this.ysp = PHYS.LIGHTNING_JUMP_SPEED;
          this.jumping = false;
          this.events.push('lightning_jump');
        } else {
          this.instaShieldTimer = PHYS.INSTA_SHIELD_FRAMES;
          this.events.push('insta_shield');
          if (this.dropDashEnabled) {
            this.dropDashCharge = 1;
          }
        }
      }
    }

    // 2z. Pre-landing Jump Buffer (arm 5-frame buffer ONLY when falling and no mid-air ability consumed the press!)
    if (
      this.jumpBufferEnabled &&
      input.jumpPressed &&
      !abilityConsumedJump &&
      this.ysp > 0.5 &&
      !this.hurt &&
      !this.superFlying &&
      !this.flying &&
      !this.gliding &&
      !this.climbing &&
      !this.bubbleDropping
    ) {
      this.jumpBufferTimer = PHYS.JUMP_BUFFER_FRAMES;
    }

    // 2a-sup. Active Super Sonic 8-way flight steering
    if (this.superFlying) {
      this.superHoverTick++;
      if (this.superDashTimer === 0) {
        const acc = PHYS.SUPER_FLY_ACC;
        if (input.left && !input.right) {
          this.facing = -1;
          this.xsp = Math.max(-PHYS.SUPER_FLY_MAX_X, this.xsp - acc);
        } else if (input.right && !input.left) {
          this.facing = 1;
          this.xsp = Math.min(PHYS.SUPER_FLY_MAX_X, this.xsp + acc);
        } else {
          this.xsp *= PHYS.SUPER_FLY_DRAG;
          if (Math.abs(this.xsp) < 0.08) this.xsp = 0;
        }
        if (input.up && !input.down) {
          this.ysp = Math.max(-PHYS.SUPER_FLY_MAX_Y, this.ysp - acc);
        } else if (input.down && !input.up) {
          this.ysp = Math.min(PHYS.SUPER_FLY_MAX_Y, this.ysp + acc);
        } else {
          this.ysp *= 0.86;
          if (Math.abs(this.ysp) < 0.08) {
            this.ysp = Math.sin(this.superHoverTick * 0.1) * 0.12;
          }
        }
      }
    }

    // 2a. Sonic Mania Drop Dash mid-air charging (hold Jump after pressing Jump mid-air!)
    if (this.character === 'sonic' && this.dropDashEnabled && this.dropDashCharge > 0 && !this.hurt) {
      // Pronto 20 fotogrammi dopo la seconda pressione (SPG), tenendo il tasto
      if (input.jumpHeld && this.jumping) {
        if (!abilityConsumedJump && !this.dropDashReady && ++this.dropDashCharge > PHYS.DROP_DASH_CHARGE_FRAMES) {
          this.dropDashReady = true;
        }
      } else {
        this.dropDashCharge = 0;
        this.dropDashReady = false;
      }
    }

    // 2b. Active Tails Flight physics
    // Premendo il salto la gravità diventa −0,125 finché la salita non supera 1, al più per 30 fotogrammi; se la supera
    // già, o se sta già spingendo, non succede nulla. Stanco (dopo 480 fotogrammi) il tasto non conta più, e sott'acqua
    // chi porta qualcuno non spinge (Orbinaut Framework).
    if (this.flying) {
      if (this.flyTimer > 0) {
        this.flyTimer--;
        if (this.flyTimer <= 0) {
          this.flyTired = true;
        } else if (
          input.jumpPressed &&
          !abilityConsumedJump &&
          !this.flyLift &&
          this.ysp >= PHYS.TAILS_FLY_LIFT_UNTIL &&
          !(this.underwater && this.carryingPartner)
        ) {
          this.flyLift = true;
          this.flyLiftFrames = 0;
        }
      } else {
        this.flyTired = true;
      }
      if (this.flyTired) this.flyLift = false;
      this.flySfxTick++;
      if (this.flySfxTick >= 16) {
        this.flySfxTick = 0;
        this.events.push(this.flyTired ? 'flight_tired' : 'flight');
      }
    }

    // 2c. Active Knuckles Glide physics
    if (this.gliding) {
      if (!input.jumpHeld) {
        this.gliding = false;
        this.glideFalling = true;
        this.xsp *= 0.25;
      } else {
        // Virata (SPG): l'angolo della planata gira di 2 (byte) al fotogramma verso la direzione scelta, 64 passi per
        // un mezzo giro; la velocità orizzontale è velocità × cos(angolo), e durante la virata non si accelera
        if (input.left) this.facing = -1;
        else if (input.right) this.facing = 1;
        const target = this.facing === 1 ? 0 : 128;
        if (this.glideAngle !== target) {
          this.glideAngle += this.glideAngle < target ? PHYS.GLIDE_TURN_STEP : -PHYS.GLIDE_TURN_STEP;
        } else {
          this.glideSpeed = Math.min(PHYS.GLIDE_TOP, this.glideSpeed + PHYS.GLIDE_ACC);
        }
        this.xsp = this.glideSpeed * Math.cos(byteAngleToRad(this.glideAngle));
        // Stabilize vertical glide sink at +0.5 px/frame
        if (this.ysp < 0.5) this.ysp = Math.min(0.5, this.ysp + 0.125);
        else if (this.ysp > 0.5) this.ysp = Math.max(0.5, this.ysp - 0.125);
      }
    }

    // 3. Horizontal air control
    if (!this.hurt && !this.bubbleDropping && !this.gliding && !this.superFlying) {
      if (input.left) {
        this.facing = -1;
        if (this.xsp > -top) {
          this.xsp -= airAcc;
          if (this.xsp < -top) this.xsp = -top;
        }
      } else if (input.right) {
        this.facing = 1;
        if (this.xsp < top) {
          this.xsp += airAcc;
          if (this.xsp > top) this.xsp = top;
        }
      }
    }

    // 4. Air drag
    if (!this.flying && !this.gliding && !this.superFlying && this.ysp < 0 && this.ysp > -4 && Math.abs(this.xsp) >= 0.125) {
      this.xsp -= Math.trunc(this.xsp / 0.125) / 256;
    }

    // 5. Move
    const preX = this.x;
    const preY = this.y;
    this.x += this.xsp;
    this.y += this.ysp;
    if (this.superFlying && this.y < 24) {
      this.y = 24;
      if (this.ysp < 0) this.ysp = 0;
    }

    // 6. Gravity
    if (this.superFlying) {
      // Zero gravity during Super Sonic free flight!
    } else if (this.flying) {
      // Chi vola uscendo da una corrente sale più veloce di un salto: con la gravità leggera del volo andrebbe fuori schermo
      if (this.lifted && this.ysp < PHYS.JMP_RELEASE) this.ysp += PHYS.GRV;
      else this.ysp += this.flyLift ? PHYS.TAILS_FLY_LIFT : PHYS.TAILS_FLY_GRV;
      if (this.flyLift && (this.ysp < PHYS.TAILS_FLY_LIFT_UNTIL || ++this.flyLiftFrames >= PHYS.TAILS_FLY_LIFT_FRAMES)) {
        this.flyLift = false;
      }
      if (this.ysp > PHYS.MAX_SPEED) this.ysp = PHYS.MAX_SPEED;
    } else if (!this.gliding) {
      const grv = (this.underwater ? PHYS.UNDERWATER_GRV : this.hurt ? PHYS.HURT_GRV : PHYS.GRV) * this.gravityScale;
      this.ysp += grv;
      if (this.ysp > PHYS.MAX_SPEED) this.ysp = PHYS.MAX_SPEED;
    }

    // 7. Airborne collision resolution (SPG): i sensori dei muri guardano nella direzione del moto; muovendosi
    // soprattutto in verticale, anche da fermi, guardano tutti e due i lati. Il muro spinge fuori l'eroe e ne ferma la
    // velocità orizzontale. Le tile `lrb_only` sono aperte sopra: chi ci cade dentro dall'alto le attraversa senza
    // venire spinto di lato dai sensori muro, mentre resta bloccato dai muri solidi adiacenti e dagli urti laterali.
    const centerTx = Math.floor(this.x / TILE_SIZE);
    const centerTy = Math.floor(this.y / TILE_SIZE);
    // Si sta attraversando una tile `lrb_only` dall'alto se il centro è entrato nella massa di tile `lrb_only` dalla
    // faccia di sopra: dentro la massa ci si può poi spostare anche di lato. Chi ci arriva di lato, anche veloce, la trova
    // solida come un muro. Se all'inizio del volo si è già dentro, vale come prima: si attraversa.
    if (terrain.getTileDefAt(centerTx, centerTy, this.layer).kind !== 'lrb_only') {
      this.lrbDrop = false;
    } else if (terrain.getTileDefAt(Math.floor(preX / TILE_SIZE), Math.floor(preY / TILE_SIZE), this.layer).kind === 'lrb_only') {
      if (this.lrbDrop === null) this.lrbDrop = true;
    } else {
      this.lrbDrop = lrbEntryFromAbove(terrain, this.layer, preX, preY, this.x, this.y);
    }
    const droppingThroughLrb = this.lrbDrop === true;
    const mostlyVertical = Math.abs(this.ysp) >= Math.abs(this.xsp);
    // Un sensore finito nella roccia dalla parte opposta (nella salita sotto i piedi, o nella parete di fronte) la risale
    // fino all'altra faccia e spingerebbe l'eroe dentro. Una parete o un soffitto veri stanno dalla parte del sensore
    // rispetto al centro dell'eroe prima del passo, con un margine: lungo una parete inclinata (da 45° in su) la faccia si
    // sposta al più di quanto si è scesi o saliti. Se il centro era già nella roccia vale tutto, per poterne uscire.
    const wasFree = !terrain.isSolidPixel(preX, preY, this.layer);
    const [fellBy, wentBy] = [Math.abs(this.y - preY), Math.abs(this.x - preX)];
    const wallLeft = (): SensorResult => this.facingOnly(this.sweptSensor(
      terrain.castSensor(this.x - PHYS.PUSH_RADIUS, this.y, SensorDir.LEFT, this.layer, true, droppingThroughLrb),
      () => terrain.castSensor(preX - PHYS.PUSH_RADIUS, this.y, SensorDir.LEFT, this.layer, true, droppingThroughLrb),
      preX - this.x
    ), wasFree, (r) => r.surfaceCoord <= preX + fellBy);
    const wallRight = (): SensorResult => this.facingOnly(this.sweptSensor(
      terrain.castSensor(this.x + PHYS.PUSH_RADIUS, this.y, SensorDir.RIGHT, this.layer, true, droppingThroughLrb),
      () => terrain.castSensor(preX + PHYS.PUSH_RADIUS, this.y, SensorDir.RIGHT, this.layer, true, droppingThroughLrb),
      this.x - preX
    ), wasFree, (r) => r.surfaceCoord >= preX - fellBy);
    // Cadendo veloce, in un passo solo il centro può finire sotto la superficie (a palla è a 14 px dai piedi): i sensori
    // dei muri si trovano dentro il pavimento e fermerebbero l'eroe di colpo. Se in questo passo i piedi hanno toccato
    // terra dall'alto, i muri si guardano dall'altezza del contatto, dove l'eroe sta davvero.
    if (this.ysp > 0) {
      const inside = (r: SensorResult): boolean => r.found && r.distance < 0 && !r.isLrbOnly;
      if (((this.xsp < 0 || mostlyVertical) && inside(wallLeft())) || ((this.xsp > 0 || mostlyVertical) && inside(wallRight()))) {
        this.y = this.touchdownY(terrain, preY) ?? this.y;
      }
    }
    if (this.xsp < 0 || mostlyVertical) {
      const e = wallLeft();
      const validLrbHit = !e.isLrbOnly || prevX - PHYS.PUSH_RADIUS >= e.surfaceCoord - 1;
      if (e.found && e.distance < 0 && validLrbHit) {
        this.x -= e.distance;
        // Knuckles Wall Grab!
        if (this.gliding && this.xsp < 0 && (e.angle === 0 || e.angle === 192 || e.angle === 64)) {
          this.gliding = false;
          this.climbing = true;
          this.climbDir = -1;
          this.xsp = 0;
          this.ysp = 0;
          this.events.push('grab');
          return;
        }
        this.xsp = 0;
      }
    }
    if (this.xsp > 0 || mostlyVertical) {
      const f = wallRight();
      const validLrbHit = !f.isLrbOnly || prevX + PHYS.PUSH_RADIUS <= f.surfaceCoord + 1;
      if (f.found && f.distance < 0 && validLrbHit) {
        this.x += f.distance;
        // Knuckles Wall Grab!
        if (this.gliding && this.xsp > 0 && (f.angle === 0 || f.angle === 64 || f.angle === 192)) {
          this.gliding = false;
          this.climbing = true;
          this.climbDir = 1;
          this.xsp = 0;
          this.ysp = 0;
          this.events.push('grab');
          return;
        }
        this.xsp = 0;
      }
    }

    // Ceiling check
    if (this.ysp < 0) {
      const up = preY - this.y;
      const above = (r: SensorResult): boolean => r.surfaceCoord <= preY + wentBy;
      const c = this.facingOnly(this.sweptSensor(
        terrain.castSensor(this.x - this.widthRadius, this.y - this.heightRadius, SensorDir.UP, this.layer, true),
        () => terrain.castSensor(this.x - this.widthRadius, preY - this.heightRadius, SensorDir.UP, this.layer, true),
        up
      ), wasFree, above);
      const d = this.facingOnly(this.sweptSensor(
        terrain.castSensor(this.x + this.widthRadius, this.y - this.heightRadius, SensorDir.UP, this.layer, true),
        () => terrain.castSensor(this.x + this.widthRadius, preY - this.heightRadius, SensorDir.UP, this.layer, true),
        up
      ), wasFree, above);
      const winCeil = c.found && (!d.found || c.distance <= d.distance) ? c : d.found ? d : null;
      if (winCeil && winCeil.distance < 0) {
        this.y -= winCeil.distance;
        // Volando contro un soffitto la spinta verso l'alto si spegne, così Tails non ci resta incollato (SPG)
        this.flyLift = false;
        const a = winCeil.angle & 0xff;
        if (!this.hurt && !this.flying && !this.superFlying && ((a >= 64 && a <= 96) || (a >= 160 && a <= 192))) {
          this.grounded = true;
          this.jumping = false;
          this.springing = false;
          this.angle = a;
          this.mode = angleToMode(a);
          this.gsp = a < 128 ? -this.ysp : this.ysp;
          return;
        }
        this.ysp = 0;
      }
    }

    // Floor check
    if (this.ysp >= 0) {
      const down = this.y - preY;
      const a = this.sweptSensor(
        terrain.castSensor(this.x - this.widthRadius, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false),
        () => terrain.castSensor(this.x - this.widthRadius, preY + this.heightRadius, SensorDir.DOWN, this.layer, false),
        down
      );
      const b = this.sweptSensor(
        terrain.castSensor(this.x + this.widthRadius, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false),
        () => terrain.castSensor(this.x + this.widthRadius, preY + this.heightRadius, SensorDir.DOWN, this.layer, false),
        down
      );
      let winFloor = a.found && (!b.found || a.distance <= b.distance) ? a : b.found ? b : null;

      // Muovendosi soprattutto in basso si atterra solo se il pavimento è entro ysp + 8 px sopra i piedi (SPG; anche
      // sui pavimenti attraversabili); muovendosi soprattutto di lato, entro la portata del sensore (due tile). Se il
      // piede più in alto è più dentro di così (tocca un fianco, non un pavimento) conta l'altro piede: in una fessura
      // più stretta dell'eroe i due piedi sono nei fianchi e senza questo la si attraverserebbe.
      const lands = (f: SensorResult | null): f is SensorResult =>
        !!f && f.found && f.distance <= 0 && f.distance >= (f.isTopOnly || this.ysp >= Math.abs(this.xsp) ? -(this.ysp + 8) : -32);
      if (winFloor && !lands(winFloor)) {
        const other = winFloor === a ? b : a;
        if (lands(other)) winFloor = other;
      }
      // Volando basso contro una salita i piedi ci affondano, perché salendo il pavimento non si guarda, e poi sarebbero
      // troppo sotto per atterrare. Se un pendio fino a 45° passa fra i piedi e il centro, sotto un piede e anche nella
      // colonna di mezzo, l'eroe è affondato nel terreno e ci torna sopra. Accanto a uno spigolo in mezzo non c'è niente, e
      // lungo una parete più ripida si scivola
      if (winFloor && !lands(winFloor)) {
        const sunk = (f: SensorResult): boolean =>
          f.found && !f.isTopOnly && !f.isLrbOnly && f.distance < 0 && f.distance > -this.heightRadius && ((f.angle & 0xff) <= 32 || (f.angle & 0xff) >= 224);
        const inGround = sunk(terrain.castSensor(this.x, this.y + this.heightRadius, SensorDir.DOWN, this.layer, false));
        winFloor = inGround ? [a, b].filter(sunk).sort((f, g) => f.distance - g.distance)[0] ?? null : null;
      }
      if (winFloor) {
        this.y += winFloor.distance;

        if (this.bubbleDropping) {
          this.bubbleDropping = false;
          this.bubbleBounceTimer = 14;
          this.shieldUsed = false;
          this.ysp = PHYS.BUBBLE_BOUNCE_SPEED;
          this.jumping = true;
          this.events.push('bubble_bounce');
          return;
        }

        if (this.hurt) {
          this.hurt = false;
          this.invulnTimer = PHYS.HURT_INVULN_FRAMES;
          this.xsp = 0;
          this.gsp = 0;
          this.dropDashCharge = 0;
          this.dropDashReady = false;
        } else if (this.gliding) {
          this.gliding = false;
          this.glideSliding = true;
          this.gsp = this.xsp;
          this.events.push('slide');
        } else {
          // Fasce dell'atterraggio (SPG, in byte del motore): piana fino a 22,5° (16) e da 338,9° (241), di pendenza
          // fino a 45° compreso (32) e da 315° (224), ripida oltre. Muovendosi soprattutto di lato vale la piana.
          const ang = winFloor.angle & 0xff;
          if (ang <= 16 || ang >= 241 || Math.abs(this.xsp) > this.ysp) {
            this.gsp = this.xsp;
          } else if (ang <= 32 || ang >= 224) {
            this.gsp = this.ysp * 0.5 * (ang < 128 ? -1 : 1);
          } else {
            this.gsp = this.ysp * (ang < 128 ? -1 : 1);
          }
          // Dopo una planata lasciata si resta fermi (SPG)
          if (this.glideFalling) this.gsp = 0;
        }

        // Il drop dash parte dalla velocità a terra appena calcolata (SPG)
        if (this.dropDashReady) {
          this.ysp = 0;
          this.grounded = true;
          this.jumping = false;
          this.springing = false;
          this.flameDashTimer = 0;
          this.angle = winFloor.angle;
          this.mode = angleToMode(this.angle);
          this.triggerDropDashRelease();
          return;
        }

        this.ysp = 0;
        this.grounded = true;
        this.jumping = false;
        this.springing = false;
        this.flying = false;
        this.flyTired = false;
        this.superFlying = false;
        this.superDashTimer = 0;
        this.glideFalling = false;
        this.flameDashTimer = 0;
        this.angle = winFloor.angle;
        this.mode = angleToMode(this.angle);

        if (this.rolling) {
          this.rolling = false;
          this.setStandingHitbox(true);
        }
      }
    }
  }
}
