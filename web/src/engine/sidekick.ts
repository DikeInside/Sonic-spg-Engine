import { SonicAnimator } from './animator';
import { PHYS, SensorDir, TILE_SIZE } from './constants';
import { InputState, Player, lrbEntryFromAbove } from './player';

/** Tails non riprende chi è saltato via per 18 fotogrammi, chi è atterrato o è stato lasciato per 60 (Orbinaut Framework). */
const CARRY_COOLDOWN_JUMP = 18;
const CARRY_COOLDOWN_DROP = 60;
/** Sonic sta 31 px sotto il centro di Tails (le mani dei due disegni); nell'originale 28. */
const CARRY_OFFSET_Y = 31;
import { SensorResult, TerrainMap } from './terrain';

const INPUT_DELAY_FRAMES = 16;
const NO_COMMANDS: InputState = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };

/** Il secondo giocatore tiene Tails finché usa i suoi comandi (secondo gamepad o tasti di Tails): dopo 10 secondi senza comandi lo riprende il computer. */
export const P2_IDLE_FRAMES = 600;
/** Guidato dal secondo giocatore e fuori dall'inquadratura per 5 secondi, Tails torna in volo accanto all'eroe. */
export const P2_OFFSCREEN_FRAMES = 300;
/** Guidato dal secondo giocatore e battuto (schiacciato, annegato): cade per un secondo e mezzo, poi torna in volo. */
export const P2_DOWN_FRAMES = 90;
/** Tornato accanto all'eroe, il secondo giocatore è protetto per due secondi. */
export const P2_RETURN_INVULN_FRAMES = 120;

/**
 * Authentic Sonic 2 / Sonic 3 AI Tails Sidekick + Co-op Flight Carry!
 * - Replays Sonic's inputs with a 16-frame delay
 * - Automatically nudges toward Sonic's X position when idle
 * - Respawns flying down from above in Helicopter Flight whenever separated (> 235px)
 * - Co-op Carry: hold UP + Jump while airborne (or jump under flying Tails) to grab Tails' feet
 *   and steer him in 8-second Helicopter Flight to reach high routes & Giant Rings!
 *   Mentre porta, Tails vola con la sua fisica di volo (SPG e Orbinaut Framework): spinta di 30 fotogrammi a pressione,
 *   gravità 0,03125, accelerazione e velocità massima dell'aria, stanco dopo 480 fotogrammi; lo guida chi è portato.
 * - Never loses Sonic's rings; guidato dal computer niente lo ferisce
 * - Secondo giocatore: qualunque suo comando (secondo gamepad o tasti di Tails) gli dà Tails, come nei Sonic classici,
 *   finché non lo lascia fermo per 10 secondi; allora torna il computer. Lo guida senza ritardo e senza aiuti; il computer lo riporta in volo
 *   accanto all'eroe solo se è fuori dall'inquadratura da 5 secondi o è caduto in una fossa. Se porta l'eroe, guida lui il
 *   volo; l'eroe si lascia con Giù + Salto. Su + Salto dell'eroe non lo chiama (è un aiuto per chi gioca da solo).
 *   Gli oggetti lo toccano come l'eroe: può essere colpito (sbalzato via, poi protetto) e annegare, ma non perde mai gli
 *   anelli dell'eroe né una vita: battuto, torna in volo.
 */
export class TailsSidekick {
  readonly player: Player;
  readonly animator = new SonicAnimator();
  currentAnim: { sprite: string; frame: number } = { sprite: 'spr_tails_idle', frame: 0 };

  carryingLeader = false;
  private carryCooldown = 0;
  private inputQueue: InputState[] = [];
  private stuckTimer = 0;
  /** Sonic portato è entrato dall'alto in un blocco lrb_only: i lati del blocco non lo fermano finché ne è dentro. */
  private leaderLrbDrop = false;
  /** Fotogrammi che restano al secondo giocatore prima che Tails torni al computer. */
  private p2Timer = 0;
  /** Fotogrammi di fila che Tails, guidato dal secondo giocatore, passa fuori dall'inquadratura. */
  private p2OffscreenTimer = 0;
  /** Da quanti fotogrammi il Tails del secondo giocatore è battuto e cade. */
  private p2DownTimer = 0;

  /** Tails è guidato dal secondo giocatore. */
  get playerTwo(): boolean {
    return this.p2Timer > 0;
  }

  constructor(startX: number, startY: number) {
    this.player = new Player(startX - 24, startY, 'tails');
    this.player.dropDashEnabled = false;
  }

  reset(leaderX: number, leaderY: number): void {
    this.player.reset(leaderX - 24, leaderY, true);
    this.player.character = 'tails';
    this.animator.reset();
    this.inputQueue.length = 0;
    this.player.returning = false;
    this.carryingLeader = false;
    this.carryCooldown = 0;
    this.stuckTimer = 0;
    this.player.rescueRequested = false;
    this.p2Timer = 0;
    this.p2OffscreenTimer = 0;
    this.p2DownTimer = 0;
    this.player.secondPlayer = false;
  }

  /** Comincia il volo che lo riporta dall'eroe; con `fromTop` riparte sopra di lui, in cima allo schermo. */
  private startReturn(leader: Player, fromTop: boolean): void {
    const t = this.player;
    // Un oggetto che lo tiene (un tubo, un aquilone, una liana) lo lascia andare
    if (t.objectControl) t.releaseFromObject(0, 0, false);
    t.vineHold = null;
    t.returning = true;
    this.stuckTimer = 0;
    this.p2OffscreenTimer = 0;
    t.rescueRequested = false;
    if (fromTop) {
      t.x = leader.x - leader.facing * 56;
      t.y = Math.max(24, leader.y - 135);
    }
    t.dead = false;
    t.drowned = false;
    t.hurt = false;
    t.breatheTimer = 0;
    t.grounded = false;
    t.standingOnObject = false;
    t.rolling = false;
    t.jumping = false;
    t.flying = true;
    t.flyTimer = 600;
    t.flyLift = false;
    t.flyLiftFrames = 0;
    t.flyTired = false;
  }

  /** Sopra Sonic c'è posto per Tails che arriva a prenderlo (Su + Salto): né la testa di Sonic né Tails nel pieno. */
  private roomAbove(leader: Player, terrain: TerrainMap): boolean {
    const tailsTop = leader.y - CARRY_OFFSET_Y - PHYS.TAILS_STAND_HEIGHT_RADIUS;
    for (const y of [leader.y - leader.heightRadius, leader.y - CARRY_OFFSET_Y, tailsTop]) {
      const r = terrain.castSensor(leader.x, y, SensorDir.DOWN, leader.layer, true, true);
      if (r.found && r.distance < 0) return false;
    }
    return true;
  }

  /**
   * Sonic portato contro il terreno, dopo che Tails si è mosso e lo ha portato con sé da (prevX, prevY). Prima i piedi,
   * con i due sensori del pavimento: se sono entrati in un pavimento al più di |ysp| + 8 px (come l'atterraggio in aria),
   * o lo hanno attraversato nel passo, Sonic ci si posa; salendo le piattaforme attraversabili non contano. Poi i lati,
   * alla testa, al centro e ai piedi: se uno è entrato in un muro, o lo ha attraversato nel passo (un muro più sottile del
   * passo starebbe fra i due sensori), Sonic si ferma fuori. Nei blocchi lrb_only in cui è entrato dall'alto i lati non
   * contano, come per chi cade da solo. Restituisce true se ha toccato il terreno: allora Tails lo lascia.
   */
  private carriedLeaderBlocked(leader: Player, terrain: TerrainMap, prevX: number, prevY: number): boolean {
    const hr = leader.heightRadius;
    const movedX = leader.x - prevX;
    const movedY = leader.y - prevY;
    let floorY: number | null = null;
    let floorAngle = 0;
    const takeFloor = (surface: number, angle: number) => {
      if (floorY === null || surface < floorY) {
        floorY = surface;
        floorAngle = angle;
      }
    };
    for (const side of [-1, 1]) {
      const ox = side * leader.widthRadius;
      const r = terrain.castSensor(leader.x + ox, leader.y + hr, SensorDir.DOWN, leader.layer, leader.ysp < 0, true);
      if (r.found && r.distance <= 0 && r.distance >= -(Math.abs(leader.ysp) + 8)) takeFloor(leader.y + hr + r.distance, r.angle);
      if (movedY > 0) {
        const sw = terrain.castSensor(prevX + ox, prevY + hr, SensorDir.DOWN, leader.layer, false, true);
        if (sw.found && sw.distance >= 0 && sw.distance < movedY) takeFloor(prevY + hr + sw.distance, sw.angle);
      }
    }
    if (floorY !== null) {
      leader.y = floorY - hr;
      leader.grounded = true;
      leader.ysp = 0;
      leader.angle = floorAngle;
      return true;
    }

    const probes: Array<{ x: number; y: number; px: number; py: number; side: -1 | 1 }> = [];
    for (const dy of [-hr + 4, 0, hr - 4]) {
      for (const side of [-1, 1] as const) {
        const ox = side * PHYS.PUSH_RADIUS;
        probes.push({ x: leader.x + ox, y: leader.y + dy, px: prevX + ox, py: prevY + dy, side });
      }
    }
    const lrbAt = (x: number, y: number) =>
      terrain.getTileDefAt(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE), leader.layer).kind === 'lrb_only';
    if (!probes.some((p) => lrbAt(p.x, p.y))) this.leaderLrbDrop = false;
    else if (!this.leaderLrbDrop) {
      this.leaderLrbDrop = probes.some(
        (p) => lrbAt(p.x, p.y) && !lrbAt(p.px, p.py) && lrbEntryFromAbove(terrain, leader.layer, p.px, p.py, p.x, p.y)
      );
    }
    for (const p of probes) {
      const dir = p.side > 0 ? SensorDir.RIGHT : SensorDir.LEFT;
      const wall = terrain.castSensor(p.x, p.y, dir, leader.layer, true, this.leaderLrbDrop);
      if (wall.found && wall.distance < 0) {
        leader.x += p.side * wall.distance;
        leader.xsp = 0;
        return true;
      }
      if (Math.sign(movedX) === p.side) {
        const sw = terrain.castSensor(p.px, p.py, dir, leader.layer, true, this.leaderLrbDrop);
        if (sw.found && sw.distance >= 0 && sw.distance < Math.abs(movedX)) {
          leader.x = prevX + p.side * sw.distance;
          leader.xsp = 0;
          return true;
        }
      }
    }
    return false;
  }

  /** Tails lascia Sonic senza farlo saltare (atterrato, contro un muro, Tails a terra) e non lo riprende per 60 fotogrammi. */
  private dropLeader(leader: Player): void {
    leader.releaseFromTailsCarry(false);
    this.carryingLeader = false;
    this.player.carryingPartner = false;
    this.player.flying = false;
    this.carryCooldown = CARRY_COOLDOWN_DROP;
  }

  step(
    leader: Player,
    leaderInput: InputState,
    terrain: TerrainMap,
    actClear: boolean,
    /** Comandi del secondo giocatore, se c'è. */
    p2Input?: InputState,
    /** Tails è fuori dall'inquadratura: lo dice chi ha la camera (`StageSim`). */
    outOfView = false
  ): void {
    this.player.events.length = 0;
    if (this.carryCooldown > 0) this.carryCooldown--;

    // Qualunque suo comando dà Tails al secondo giocatore per 10 secondi
    const p2Any = !!p2Input && (p2Input.left || p2Input.right || p2Input.up || p2Input.down || p2Input.jumpHeld);
    if (p2Any) this.p2Timer = P2_IDLE_FRAMES;
    else if (this.p2Timer > 0 && !this.player.dead) this.p2Timer--;
    const p2 = this.p2Timer > 0;
    const p2In = p2 && p2Input ? p2Input : NO_COMMANDS;
    this.player.secondPlayer = p2;
    if (!p2) {
      // Guidato dal computer niente lo ferisce e non muore mai
      this.player.dead = false;
      this.player.hurt = false;
      // Alla liana si tiene solo chi ha un giocatore: ripreso dal computer, cade e segue l'eroe
      this.player.vineHold = null;
    }
    // Colpito mentre porta l'eroe: lo lascia
    if (this.carryingLeader && (this.player.hurt || this.player.dead)) this.dropLeader(leader);
    if (this.player.dead) {
      // Battuto: cade fuori dallo schermo, poi torna in volo. Non costa vite né anelli
      this.player.returning = false;
      this.player.step(NO_COMMANDS, terrain);
      if (++this.p2DownTimer >= P2_DOWN_FRAMES) this.startReturn(leader, true);
      this.currentAnim = this.animator.update(this.player, actClear);
      return;
    }
    this.p2DownTimer = 0;

    // Release carry if Sonic got hurt, died, or act cleared
    if (
      this.carryingLeader &&
      (leader.dead || leader.hurt || !leader.carriedByTails || leader.objectControl || this.player.objectControl || actClear)
    ) {
      this.carryingLeader = false;
      this.player.carryingPartner = false;
      leader.carriedByTails = false;
      this.player.flying = false;
      this.carryCooldown = CARRY_COOLDOWN_DROP;
    }

    // Trigger Sonic 3 Co-op Flight Carry:
    // La pressione che lo fa prendere non è anche una spinta del volo
    let grabbedNow = false;
    // 1) Classic single-player assist: press UP + Jump while Sonic is airborne!
    // 2) Or jump right into flying Tails' feet!
    if (
      !this.carryingLeader &&
      this.carryCooldown === 0 &&
      !leader.dead &&
      !leader.hurt &&
      !leader.grounded &&
      // Un oggetto (un tubo) lo guida: Tails non lo prende.
      !leader.objectControl &&
      !this.player.objectControl &&
      // Appeso a una liana nemmeno: ci si tiene già.
      !leader.vineHold &&
      !actClear
    ) {
      // Presa come in S3K (Orbinaut Framework): Tails in volo prende chi gli arriva sotto i piedi, fra 32 e 48 px sotto il
      // suo centro e a meno di 16 px di lato, anche saltandogli incontro
      const dx = leader.x - this.player.x;
      const dy = leader.y - this.player.y;
      // Su + Salto (non Giù, che lo lascerebbe subito), e solo se sopra Sonic c'è posto per Tails
      const assistGrab = !p2 && leaderInput.up && !leaderInput.down && leaderInput.jumpPressed && this.roomAbove(leader, terrain);
      // Super Sonic flies on his own: CPU Tails (who mimics the double jump) must not snatch him mid-air
      // Durante il richiamo del compagno un incrocio in aria non equivale a una presa.
      const touchFlyingGrab =
        (p2 || !this.player.returning) &&
        this.player.flying &&
        !this.player.grounded &&
        Math.abs(dx) < 16 &&
        dy >= 32 &&
        dy < 48 &&
        !leader.isSuper &&
        leader.superTransformTimer === 0;
      if (assistGrab || touchFlyingGrab) {
        grabbedNow = true;
        if (assistGrab && !touchFlyingGrab) {
          // Aiuto del gioco a un giocatore (non c'è in S3K): Tails arriva sopra Sonic e comincia un volo nuovo. Tiene la
          // velocità orizzontale di Sonic; quella verticale la ferma se cade e la porta al più a −1 se sale (la salita
          // della spinta del volo), perché con la gravità del volo un salto appena cominciato lo porterebbe molto in alto
          this.player.x = leader.x;
          this.player.y = Math.max(24, leader.y - CARRY_OFFSET_Y);
          this.player.xsp = leader.xsp;
          this.player.ysp = Math.min(0, Math.max(PHYS.TAILS_FLY_LIFT_UNTIL, leader.ysp));
          this.player.flyTimer = PHYS.TAILS_FLY_FRAMES;
          this.player.flyTired = false;
          this.player.flyLift = false;
        } else {
          // Tails in volo tiene il suo tempo, al più gli 8 secondi del volo (il volo di soccorso ne dà di più)
          this.player.flyTimer = Math.min(this.player.flyTimer, PHYS.TAILS_FLY_FRAMES);
        }
        this.carryingLeader = true;
        this.player.carryingPartner = true;
        this.player.returning = false;
        leader.attachToTailsCarry();
        this.player.grounded = false;
        this.player.standingOnObject = false;
        this.player.rolling = false;
        this.player.jumping = false;
        this.player.flying = true;
        this.player.flyLift = false;
        this.player.flyLiftFrames = 0;
        this.player.layer = leader.layer;
        this.player.facing = leader.facing;
        this.leaderLrbDrop = false;
      }
    }

    // Active Tails Co-op Carry flight control!
    if (this.carryingLeader) {
      this.player.carryingPartner = true;
      // Let Sonic drop off intentionally with DOWN + Jump
      if (leaderInput.down && leaderInput.jumpPressed) {
        this.carryingLeader = false;
        this.player.carryingPartner = false;
        this.player.flying = false;
        this.carryCooldown = CARRY_COOLDOWN_JUMP;
        leader.releaseFromTailsCarry(true, leaderInput.right ? 1 : leaderInput.left ? -1 : 0);
        this.currentAnim = this.animator.update(this.player, actClear);
        return;
      }

      // Tails vola con la fisica del suo volo; lo guida chi è portato (con il secondo giocatore, lui): destra e sinistra,
      // e il salto per la spinta
      const pilot = p2 ? p2In : leaderInput;
      this.player.step(
        {
          left: pilot.left,
          right: pilot.right,
          up: false,
          down: false,
          jumpPressed: pilot.jumpPressed && !grabbedNow,
          jumpHeld: pilot.jumpHeld,
        },
        terrain
      );
      // Il suono della presa dopo il passo di Tails, che svuota gli eventi
      if (grabbedNow) this.player.events.push('flight');
      // Non oltre la cima del livello (come prima): lì non c'è soffitto che lo fermi
      if (this.player.y < 24) {
        this.player.y = 24;
        if (this.player.ysp < 0) this.player.ysp = 0;
        this.player.flyLift = false;
      }
      if (this.player.grounded || !this.player.flying) {
        // Tails tocca terra (o il volo finisce): lascia Sonic dov'è
        this.dropLeader(leader);
        this.currentAnim = this.animator.update(this.player, actClear);
        return;
      }

      // Lock Sonic's hands directly into Tails' hands (aligned to spr_tails_fly_carry + spr_sonic_grab origins!)
      const prevX = leader.x;
      const prevY = leader.y;
      leader.x = this.player.x;
      leader.y = this.player.y + CARRY_OFFSET_Y;
      leader.xsp = this.player.xsp;
      leader.ysp = this.player.ysp;
      leader.gsp = this.player.xsp;
      leader.facing = this.player.facing;
      leader.layer = this.player.layer;

      // Sonic contro il terreno: si posa su un pavimento o esce da un muro, e Tails lo lascia
      if (this.carriedLeaderBlocked(leader, terrain, prevX, prevY)) {
        this.dropLeader(leader);
      }

      this.currentAnim = this.animator.update(this.player, actClear);
      return;
    }

    this.inputQueue.push({ ...leaderInput });
    const delayed: InputState =
      this.inputQueue.length > INPUT_DELAY_FRAMES
        ? this.inputQueue.shift()!
        : { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };

    const dx = leader.x - this.player.x;
    const dy = leader.y - this.player.y;
    const dist = Math.hypot(dx, dy);

    // Il secondo giocatore va dove vuole: si conta solo quanto resta fuori dall'inquadratura (non mentre un oggetto,
    // come l'aquilone, lo porta)
    if (p2 && !this.player.objectControl && outOfView) {
      this.p2OffscreenTimer++;
    } else {
      this.p2OffscreenTimer = 0;
    }
    if (p2) this.stuckTimer = 0;
    const lost = p2 ? this.p2OffscreenTimer >= P2_OFFSCREEN_FRAMES : dist > 235 || this.stuckTimer > 110;

    // If far away or fallen into a pit, engage Sonic 2/3 Helicopter Rescue Flight!
    const inPit = this.player.y > terrain.pixelHeight - 8;
    if (!this.player.returning && (lost || inPit || this.player.rescueRequested)) this.startReturn(leader, inPit || dist > 340);

    if (this.player.returning) {
      // Smoothly home in above Sonic's shoulder, then drop cleanly beside him!
      const targetX = leader.x - leader.facing * 26;
      const targetY = leader.y - 18;
      const tdx = targetX - this.player.x;
      const tdy = targetY - this.player.y;
      this.player.facing = tdx >= 0 ? 1 : -1;
      // Su rampe e aquiloni il bersaglio si allontana anche di 12 px per passo.
      // Solo il compagno automatico segue anche quel moto, senza superare la spalla.
      const approach = Math.max(-5.5, Math.min(5.5, tdx * 0.1));
      const drift = !p2 && leader.xsp * tdx > 0 ? leader.xsp : 0;
      const moveX = Math.sign(tdx) * Math.min(Math.abs(tdx), Math.abs(approach + drift));
      this.player.x += moveX;
      this.player.y += Math.max(-4.5, Math.min(4.5, tdy * 0.1));
      this.player.xsp = p2 ? tdx * 0.1 : moveX;
      this.player.ysp = tdy * 0.1;
      this.player.flying = true;
      this.player.flyTired = false;
      this.player.layer = leader.layer;

      if (Math.hypot(tdx, tdy) < 22) {
        this.player.returning = false;
        this.player.flying = false;
        this.player.xsp = leader.xsp * 0.5;
        this.player.ysp = 0;
        if (p2) this.player.invulnTimer = P2_RETURN_INVULN_FRAMES;
      }
      this.currentAnim = this.animator.update(this.player, actClear);
      return;
    }

    // Il secondo giocatore lo guida così com'è, senza ritardo e senza aiuti
    if (p2) {
      this.player.step(p2In, terrain);
      this.currentAnim = this.animator.update(this.player, actClear);
      return;
    }

    // Blend delayed input with gentle catch-up steering toward Sonic's shoulder
    const targetX = leader.x - leader.facing * 28;
    const errX = targetX - this.player.x;
    const aiInput: InputState = { ...delayed };

    if (!leaderInput.left && !leaderInput.right && !leaderInput.down) {
      if (errX > 18) {
        aiInput.right = true;
        aiInput.left = false;
      } else if (errX < -18) {
        aiInput.left = true;
        aiInput.right = false;
      }
    }

    // Auto-jump if pushing against a ledge while Sonic is ahead/higher
    if (this.player.pushing && this.player.grounded) {
      aiInput.jumpPressed = true;
      aiInput.jumpHeld = true;
      this.stuckTimer += 4;
    } else if (dist > 140 && Math.abs(this.player.gsp) < 0.2 && Math.abs(this.player.xsp) < 0.2) {
      this.stuckTimer++;
    } else {
      this.stuckTimer = Math.max(0, this.stuckTimer - 2);
    }

    this.player.step(aiInput, terrain);
    this.currentAnim = this.animator.update(this.player, actClear);
  }
}
