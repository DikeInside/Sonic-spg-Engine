import { PHYS, SCREEN_HEIGHT, SCREEN_WIDTH } from './constants';
import { Player } from './player';
import { SeededRandom } from './rng';

/**
 * Exact Sonic 3 A.I.R. / Mania Camera Box
 * - 16px horizontal deadzone
 * - Extended Camera Look-Ahead (±44px lead when running fast / spindashing!)
 * - Smooth vertical ground tracking (6px/f slow, 16px/f fast) + ±32px air deadzone
 * - Look up (-88px) / Crouch (+72px) after 2s
 * - Spindash / Flame Dash lag + tactile screen-shake support
 */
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

  snapTo(player: Player, levelW: number, levelH: number): void {
    this.x = player.x - SCREEN_WIDTH / 2;
    this.y = player.y - SCREEN_HEIGHT * 0.44;
    this.lookOffset = 0;
    this.lookAhead = 0;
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

  update(player: Player, levelW: number, levelH: number): void {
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
        desiredX = Math.max(minCamX, Math.min(maxCamX, player.x - SCREEN_WIDTH / 2));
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
      return;
    }

    const lagIdx = Math.max(0, this.historyX.length - 1 - player.cameraLagTimer);
    const targetX = this.historyX[lagIdx] ?? player.x;
    const targetY = this.historyY[lagIdx] ?? player.y;

    // Extended Camera Look-Ahead (Sonic 3 A.I.R. / Sonic Mania signature polish!)
    const speed = player.grounded ? Math.abs(player.gsp) : Math.abs(player.xsp);
    let desiredAhead = 0;
    if (speed >= 5.2 || player.spindashing || player.flameDashTimer > 0 || player.superFlying) {
      desiredAhead = player.facing * (player.superFlying ? 36 : 44);
    }
    if (this.lookAhead < desiredAhead) {
      this.lookAhead = Math.min(desiredAhead, this.lookAhead + (desiredAhead !== 0 ? 1.8 : 1.5));
    } else if (this.lookAhead > desiredAhead) {
      this.lookAhead = Math.max(desiredAhead, this.lookAhead - (desiredAhead !== 0 ? 1.8 : 1.5));
    }

    // Horizontal camera box (16px wide deadzone shifted by lookAhead)
    const shiftedTargetX = targetX + this.lookAhead;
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
      desiredLook = -88;
    } else if (player.crouching && !player.spindashing && player.lookTimer >= PHYS.LOOK_DELAY_FRAMES) {
      desiredLook = 72;
    } else if (!player.grounded && !player.superFlying && player.ysp > 6.5) {
      desiredLook = 26;
    }
    if (this.lookOffset < desiredLook) {
      this.lookOffset = Math.min(desiredLook, this.lookOffset + 2);
    } else if (this.lookOffset > desiredLook) {
      this.lookOffset = Math.max(desiredLook, this.lookOffset - 2);
    }

    // Vertical camera tracking
    const focalY = this.y + SCREEN_HEIGHT * 0.44 - this.lookOffset;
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
