import { CAMERA_FOCAL_Y, CAMERA_LOOK_DOWN, CAMERA_LOOK_UP, PHYS, SCREEN_HEIGHT, SCREEN_WIDTH } from './constants';
import { Player } from './player';
import { SeededRandom } from './rng';

/**
 * Exact Sonic 3 A.I.R. / Mania Camera Box
 * - 16px horizontal deadzone
 * - Extended Camera Look-Ahead (±44px lead when running fast / spindashing!)
 * - Smooth vertical ground tracking (6px/f slow, 16px/f fast) + ±32px air deadzone
 * - Look up (CAMERA_LOOK_UP) / Crouch (CAMERA_LOOK_DOWN) after 2s, 2 px/frame
 * - Confini per zona: un rettangolo del livello che contiene l'eroe limita l'inquadratura (i bordi si spostano piano)
 * - Spindash / Flame Dash lag + tactile screen-shake support
 * - Secondo giocatore: l'inquadratura si sposta verso Tails, metà della distanza e non oltre CAMERA_PARTNER_X/Y, finché
 *   ci stanno tutti e due. Se l'eroe corre e Tails resta indietro torna sull'eroe, che deve vedere davanti a sé
 */
/** Di quanto al massimo la camera lascia l'eroe per tenere nell'inquadratura il secondo giocatore. */
export const CAMERA_PARTNER_X = 64;
export const CAMERA_PARTNER_Y = 40;
/** Più lontano di così non ci starebbero tutti e due: la camera resta sull'eroe. */
export const CAMERA_PARTNER_REACH_X = 272;
export const CAMERA_PARTNER_REACH_Y = 150;
/** Velocità dell'eroe da cui la camera guarda solo avanti (la stessa dello sguardo in corsa). */
const LOOK_AHEAD_SPEED = 5.2;

/** Confine della camera per una zona del livello, in pixel del mondo. */
export interface CameraZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Pixel per frame con cui i bordi della camera vanno verso quelli della zona nuova. */
export const CAMERA_BOUND_SPEED = 8;

/** I bordi che valgono per un eroe in (px, py): quelli della prima zona che lo contiene, o il livello intero. */
export function cameraBoundsFor(
  zones: readonly CameraZone[],
  px: number,
  py: number,
  levelW: number,
  levelH: number
): { left: number; right: number; top: number; bottom: number } {
  for (const z of zones) {
    if (px >= z.x && px < z.x + z.w && py >= z.y && py < z.y + z.h) {
      const left = Math.max(0, z.x);
      const top = Math.max(0, z.y);
      return {
        left,
        right: Math.max(left + SCREEN_WIDTH, Math.min(levelW, z.x + z.w)),
        top,
        bottom: Math.max(top + SCREEN_HEIGHT, Math.min(levelH, z.y + z.h)),
      };
    }
  }
  return { left: 0, right: levelW, top: 0, bottom: levelH };
}

export class Camera {
  x = 0;
  y = 0;
  lookOffset = 0;
  lookAhead = 0;
  shakeTimer = 0;
  shakeX = 0;
  shakeY = 0;
  /** Falso con l'opzione «riduci lampi e scossoni»: lo schermo non trema mai. */
  shakeEnabled = true;
  arenaLocked = false;
  lockMinX = 0;
  lockMaxX: number | null = null;
  lockTargetY: number | null = null;
  /** Numeri casuali con seme del tremolio dello schermo. */
  readonly random = new SeededRandom(2);
  /** Confini per zona del livello in gioco (li imposta `snapTo`). */
  zones: readonly CameraZone[] = [];
  /** Bordi attuali della camera: vanno verso quelli della zona dell'eroe a `CAMERA_BOUND_SPEED` per frame. */
  boundLeft = 0;
  boundRight = Infinity;
  boundTop = 0;
  boundBottom = Infinity;

  /** Spostamento attuale verso il secondo giocatore. */
  partnerX = 0;
  partnerY = 0;

  private historyX: number[] = [];
  private historyY: number[] = [];

  lockArena(minX: number, maxX: number, targetY?: number): void {
    this.arenaLocked = true;
    this.lockMinX = minX;
    this.lockMaxX = maxX;
    this.lockTargetY = targetY ?? null;
  }

  unlockArena(): void {
    this.arenaLocked = false;
    this.lockMinX = 0;
    this.lockMaxX = null;
    this.lockTargetY = null;
  }

  triggerShake(frames = 10): void {
    if (!this.shakeEnabled) return;
    this.shakeTimer = Math.max(this.shakeTimer, frames);
  }

  snapTo(player: Player, levelW: number, levelH: number, zones?: readonly CameraZone[]): void {
    if (zones) this.zones = zones;
    const b = cameraBoundsFor(this.zones, player.x, player.y, levelW, levelH);
    this.boundLeft = b.left;
    this.boundRight = b.right;
    this.boundTop = b.top;
    this.boundBottom = b.bottom;
    this.x = player.x - SCREEN_WIDTH / 2;
    this.y = player.y - CAMERA_FOCAL_Y;
    this.lookOffset = 0;
    this.lookAhead = 0;
    this.partnerX = 0;
    this.partnerY = 0;
    this.shakeTimer = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.arenaLocked = false;
    this.lockMinX = 0;
    this.lockMaxX = null;
    this.lockTargetY = null;
    this.historyX = [];
    this.historyY = [];
    this.clamp(levelW, levelH);
  }

  /**
   * Confini per zona. Un bordo che si allarga (si esce dalla zona) scatta subito: la camera ha già il suo limite
   * di velocità e non salta. Un bordo che si stringe parte dal bordo dell'inquadratura e si avvicina di
   * `CAMERA_BOUND_SPEED` px per frame, così la camera rientra nella zona senza scatti.
   */
  private updateBounds(player: Player, levelW: number, levelH: number): void {
    const b = cameraBoundsFor(this.zones, player.x, player.y, levelW, levelH);
    const narrowUp = (cur: number, target: number, view: number) => {
      if (!Number.isFinite(cur) || target <= cur) return target;
      return Math.min(target, Math.max(cur, Math.min(target, view)) + CAMERA_BOUND_SPEED);
    };
    const narrowDown = (cur: number, target: number, view: number) => {
      if (!Number.isFinite(cur) || target >= cur) return target;
      return Math.max(target, Math.min(cur, Math.max(target, view)) - CAMERA_BOUND_SPEED);
    };
    this.boundLeft = narrowUp(this.boundLeft, b.left, this.x);
    this.boundTop = narrowUp(this.boundTop, b.top, this.y);
    this.boundRight = narrowDown(this.boundRight, b.right, this.x + SCREEN_WIDTH);
    this.boundBottom = narrowDown(this.boundBottom, b.bottom, this.y + SCREEN_HEIGHT);
  }

  /** Porta `partnerX/Y` verso lo spostamento che vale adesso, piano: la camera non salta mai. */
  private followPartner(player: Player, partner: Player | undefined): void {
    let wantX = 0;
    let wantY = 0;
    if (partner) {
      const dx = partner.x - player.x;
      const dy = partner.y - player.y;
      if (Math.abs(dx) <= CAMERA_PARTNER_REACH_X && Math.abs(dy) <= CAMERA_PARTNER_REACH_Y) {
        wantX = Math.max(-CAMERA_PARTNER_X, Math.min(CAMERA_PARTNER_X, dx / 2));
        wantY = Math.max(-CAMERA_PARTNER_Y, Math.min(CAMERA_PARTNER_Y, dy / 2));
        // Più l'eroe corre, meno conta chi gli resta indietro
        const speed = player.grounded ? player.gsp : player.xsp;
        if (Math.sign(dx) !== Math.sign(speed)) wantX *= 1 - Math.min(1, Math.abs(speed) / LOOK_AHEAD_SPEED);
        // Chi guarda in alto o in basso ha già la sua inquadratura
        if (player.lookTimer >= PHYS.LOOK_DELAY_FRAMES) wantY = 0;
      }
    }
    this.partnerX += Math.max(-1.5, Math.min(1.5, wantX - this.partnerX));
    this.partnerY += Math.max(-1, Math.min(1, wantY - this.partnerY));
  }

  /** L'attore è del tutto fuori dall'inquadratura. */
  outOfView(a: Player): boolean {
    return (
      a.x < this.x - a.widthRadius ||
      a.x > this.x + SCREEN_WIDTH + a.widthRadius ||
      a.y < this.y - a.heightRadius ||
      a.y > this.y + SCREEN_HEIGHT + a.heightRadius
    );
  }

  /** `partner`: Tails quando lo guida il secondo giocatore; la camera cerca di tenerli dentro tutti e due. */
  update(player: Player, levelW: number, levelH: number, partner?: Player): void {
    this.followPartner(player, partner);
    this.updateBounds(player, levelW, levelH);
    this.historyX.push(player.x);
    this.historyY.push(player.y);
    if (this.historyX.length > 32) {
      this.historyX.shift();
      this.historyY.shift();
    }

    // Authentic Mega Drive Boss Arena Lock: smoothly glide camera onto the exact locked boss viewport
    // and hold completely steady (no lookAhead / no scrolling outside the arena walls!)
    if (this.arenaLocked && this.lockMaxX !== null) {
      this.lookAhead *= 0.8;
      if (Math.abs(this.lookAhead) < 0.2) this.lookAhead = 0;
      this.lookOffset = 0;

      const minCamX = Math.max(0, Math.min(levelW - SCREEN_WIDTH, this.lockMinX));
      const maxCamX = Math.max(minCamX, Math.min(levelW - SCREEN_WIDTH, this.lockMaxX - SCREEN_WIDTH));

      let desiredX = minCamX;
      if (maxCamX > minCamX) {
        desiredX = Math.max(minCamX, Math.min(maxCamX, player.x + this.partnerX - SCREEN_WIDTH / 2));
      }
      const dx = desiredX - this.x;
      if (Math.abs(dx) <= 4) this.x = desiredX;
      else this.x += Math.sign(dx) * 4;

      if (this.lockTargetY !== null) {
        const clampedY = Math.max(0, Math.min(levelH - SCREEN_HEIGHT, this.lockTargetY));
        const dy = clampedY - this.y;
        if (Math.abs(dy) <= 3) this.y = clampedY;
        else this.y += Math.sign(dy) * 3;
      }

      if (this.shakeTimer > 0) {
        this.shakeTimer--;
        const mag = Math.min(4, Math.ceil(this.shakeTimer / 3));
        this.shakeX = (this.random.next() - 0.5) * mag * 2;
        this.shakeY = (this.random.next() - 0.5) * mag * 2;
      } else {
        this.shakeX = 0;
        this.shakeY = 0;
      }
      // Nell'arena i confini comprendono sempre l'inquadratura: allo sblocco la camera non salta.
      this.boundLeft = Math.min(this.boundLeft, this.x);
      this.boundTop = Math.min(this.boundTop, this.y);
      this.boundRight = Math.max(this.boundRight, this.x + SCREEN_WIDTH);
      this.boundBottom = Math.max(this.boundBottom, this.y + SCREEN_HEIGHT);
      return;
    }

    const lagIdx = Math.max(0, this.historyX.length - 1 - player.cameraLagTimer);
    const targetX = this.historyX[lagIdx] ?? player.x;
    const targetY = this.historyY[lagIdx] ?? player.y;

    // Extended Camera Look-Ahead (Sonic 3 A.I.R. / Sonic Mania signature polish!)
    const speed = player.grounded ? Math.abs(player.gsp) : Math.abs(player.xsp);
    let desiredAhead = 0;
    if (speed >= LOOK_AHEAD_SPEED || player.spindashing || player.flameDashTimer > 0 || player.superFlying) {
      desiredAhead = player.facing * (player.superFlying ? 36 : 44);
    }
    if (this.lookAhead < desiredAhead) {
      this.lookAhead = Math.min(desiredAhead, this.lookAhead + (desiredAhead !== 0 ? 1.8 : 1.5));
    } else if (this.lookAhead > desiredAhead) {
      this.lookAhead = Math.max(desiredAhead, this.lookAhead - (desiredAhead !== 0 ? 1.8 : 1.5));
    }

    // Horizontal camera box (16px wide deadzone shifted by lookAhead)
    const shiftedTargetX = targetX + this.lookAhead + this.partnerX;
    const leftBound = this.x + SCREEN_WIDTH / 2 - 16;
    const rightBound = this.x + SCREEN_WIDTH / 2;
    if (shiftedTargetX < leftBound) {
      this.x += Math.max(-16, shiftedTargetX - leftBound);
    } else if (shiftedTargetX > rightBound) {
      this.x += Math.min(16, shiftedTargetX - rightBound);
    }

    // Look Up / Crouch vertical offset (+ subtle downward lookahead when plunging fast!)
    let desiredLook = 0;
    if (player.lookingUp && player.lookTimer >= PHYS.LOOK_DELAY_FRAMES) {
      desiredLook = -CAMERA_LOOK_UP;
    } else if (player.crouching && !player.spindashing && player.lookTimer >= PHYS.LOOK_DELAY_FRAMES) {
      desiredLook = CAMERA_LOOK_DOWN;
    } else if (!player.grounded && !player.superFlying && player.ysp > 6.5) {
      desiredLook = 26;
    }
    if (this.lookOffset < desiredLook) {
      this.lookOffset = Math.min(desiredLook, this.lookOffset + 2);
    } else if (this.lookOffset > desiredLook) {
      this.lookOffset = Math.max(desiredLook, this.lookOffset - 2);
    }

    // Vertical camera tracking
    const focalY = this.y + CAMERA_FOCAL_Y - this.lookOffset - this.partnerY;
    if (player.grounded) {
      const diff = targetY - focalY;
      const maxScroll = Math.abs(player.gsp) >= 8 ? 16 : 6;
      if (Math.abs(diff) <= maxScroll) {
        this.y += diff;
      } else {
        this.y += Math.sign(diff) * maxScroll;
      }
    } else {
      const topDead = focalY - 32;
      const botDead = focalY + 32;
      if (targetY < topDead) {
        this.y += Math.max(-16, targetY - topDead);
      } else if (targetY > botDead) {
        this.y += Math.min(16, targetY - botDead);
      }
    }

    // Screen shake decay
    if (this.shakeTimer > 0) {
      this.shakeTimer--;
      const mag = Math.min(4, Math.ceil(this.shakeTimer / 3));
      this.shakeX = (this.random.next() - 0.5) * mag * 2;
      this.shakeY = (this.random.next() - 0.5) * mag * 2;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    this.clamp(levelW, levelH);
  }

  private clamp(levelW: number, levelH: number): void {
    // Prima i confini della zona (l'arena del boss, se c'è, conta di più ed è sotto)
    if (!this.arenaLocked) {
      const maxBX = Math.max(this.boundLeft, this.boundRight - SCREEN_WIDTH);
      const maxBY = Math.max(this.boundTop, this.boundBottom - SCREEN_HEIGHT);
      if (this.x < this.boundLeft) this.x = this.boundLeft;
      if (this.x > maxBX) this.x = maxBX;
      if (this.y < this.boundTop) this.y = this.boundTop;
      if (this.y > maxBY) this.y = maxBY;
    }
    const minX = this.lockMinX;
    const maxX =
      this.lockMaxX !== null
        ? Math.max(minX, this.lockMaxX - SCREEN_WIDTH)
        : Math.max(0, levelW - SCREEN_WIDTH);
    if (this.x < minX) this.x = Math.min(minX, this.x + 6);
    if (this.x > maxX) this.x = Math.max(maxX, this.x - 6);
    if (this.x < 0) this.x = 0;
    if (this.x > levelW - SCREEN_WIDTH) this.x = Math.max(0, levelW - SCREEN_WIDTH);
    if (this.y < 0) this.y = 0;
    if (this.y > levelH - SCREEN_HEIGHT) this.y = Math.max(0, levelH - SCREEN_HEIGHT);
  }
}
