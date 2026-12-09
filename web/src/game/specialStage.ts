import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { CharacterId, InputState } from '../engine/player';
import { SpriteAtlas } from '../gfx/pixelAtlas';
import { accessibility, blinkOn, strobeOn } from './accessibility';

export type SpecialEntityKind = 'ring' | 'blue_sphere' | 'bomb' | 'bumper' | 'boost';

interface TrackEntity {
  z: number;      // depth 0..1.6 (1.0 = horizon visible, 0 = player)
  lane: number;   // -1.0 .. +1.0
  yOff: number;   // aerial height offset in px (0 = ground, -26 = jump-height ring!)
  kind: SpecialEntityKind;
  hit: boolean;
}

interface SpecialSpark {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  sprite: 'spr_sparkle' | 'spr_explosion';
}

const EMERALD_THEMES: ReadonlyArray<{ dark: string; darkM2: string; darkM3: string; railA: string; railB: string }> = [
  { dark: '#2078f0', darkM2: '#1868e8', darkM3: '#5820e0', railA: '#ffd820', railB: '#ff3878' }, // 0 Emerald Green
  { dark: '#188868', darkM2: '#107858', darkM3: '#1098a8', railA: '#ffe840', railB: '#38f098' }, // 1 Solar Yellow
  { dark: '#8020b8', darkM2: '#a020c8', darkM3: '#d02090', railA: '#ff68e8', railB: '#48f0ff' }, // 2 Magenta Pink
  { dark: '#1840c8', darkM2: '#2060f0', darkM3: '#38a0ff', railA: '#60f0ff', railB: '#ffd820' }, // 3 Cobalt Blue
  { dark: '#b82030', darkM2: '#d02820', darkM3: '#e85818', railA: '#ffd820', railB: '#ff5040' }, // 4 Crimson Red
  { dark: '#107898', darkM2: '#1898b0', darkM3: '#20b8d8', railA: '#68ffff', railB: '#ff88d8' }, // 5 Ice Cyan
  { dark: '#5048a8', darkM2: '#7060d0', darkM3: '#a878f8', railA: '#ffffff', railB: '#ffd820' }, // 6 Master Gold-White
];

function drawRasterDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  ctx.fillStyle = color;
  const ri = Math.round(r);
  for (let dy = -ri; dy <= ri; dy++) {
    const hw = Math.round(Math.sqrt(Math.max(0, ri * ri - dy * dy)));
    ctx.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
  }
}
interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface SpecialStageResult {
  won: boolean;
  ringsCollected: number;
}

export type SpecialStageEvent =
  | 'ring'
  | 'jump'
  | 'hurt_spikes'
  | 'spring'
  | 'bumper'
  | 'dash_pad'
  | 'emerald_win'
  | 'fail';

/**
 * Playable 16-bit Sonic 3 / Sonic Mania Special Stage ("EMERALD RUSH")!
 * - Uses authentic 16-bit rear back-view sprites (`spr_sonic_back`, `spr_tails_back`, `spr_knuckles_back`)
 * - Smooth curving pseudo-3D checkered highway over official `spr_bg_special_1` cosmic backdrop
 * - Balanced, escalating 3-Mach speed progression across 8 choreographed obstacle waves:
 *   Rings (ground & aerial jump arcs), Blue Bonus Spheres (+3), Spiked Bomb Walls (jump over!),
 *   Pinball Bumpers (`spr_bumper`), and Turbo Boost Panels (`spr_dash_pad`)!
 * - Collect 35 Rings within 38 seconds to claim a Chaos Emerald!
 */
export class SpecialStage {
  active = false;
  character: CharacterId = 'sonic';
  emeraldIndex = 0;
  playerLane = 0; // -1..+1
  playerLaneVel = 0;
  playerJumpY = 0;
  playerJumpVy = 0;
  rings = 0;
  targetRings = 35;
  timeFrames = 38 * 60;
  scroll = 0;
  machLevel: 1 | 2 | 3 = 1;
  boostTimer = 0;
  hurtFlash = 0;
  shakeTimer = 0;
  jumpBuffer = 0;
  finishTimer = 0;
  won = false;
  runAnimPhase = 0;
  entities: TrackEntity[] = [];
  popups: FloatingPopup[] = [];
  sparks: SpecialSpark[] = [];
  events: SpecialStageEvent[] = [];

  private waveIndex = 0;
  private spawnCooldown = 28;

  start(character: CharacterId, emeraldIndex: number): void {
    this.active = true;
    this.character = character;
    this.emeraldIndex = ((emeraldIndex % 7) + 7) % 7;
    this.playerLane = 0;
    this.playerLaneVel = 0;
    this.playerJumpY = 0;
    this.playerJumpVy = 0;
    this.rings = 0;
    this.targetRings = 35 + this.emeraldIndex * 3;
    this.timeFrames = (38 + this.emeraldIndex * 2) * 60;
    this.scroll = 0;
    this.machLevel = 1;
    this.boostTimer = 0;
    this.hurtFlash = 0;
    this.shakeTimer = 0;
    this.jumpBuffer = 0;
    this.finishTimer = 0;
    this.won = false;
    this.runAnimPhase = 0;
    this.entities = [];
    this.popups = [];
    this.sparks = [];
    this.events = [];
    this.waveIndex = this.emeraldIndex * 2;
    this.spawnCooldown = 22;
  }

  /** Curvature offset of the track at depth p (0 = player, 1 = horizon) */
  private getCurveX(z: number): number {
    const curveStrength = Math.sin(this.scroll * 0.42) * 42;
    return curveStrength * z * z;
  }

  private spawnWave(waveNum: number): void {
    const pattern = waveNum % 8;
    const mirror = Math.floor(waveNum / 8) % 2 === 1 ? -1 : 1;

    switch (pattern) {
      case 0: {
        // Wave 0: Smooth curving 5-ring slalom + side red bomb
        for (let i = 0; i < 5; i++) {
          const lane = (-0.65 + i * 0.32) * mirror;
          this.entities.push({ z: 1.02 + i * 0.085, lane, yOff: 0, kind: 'ring', hit: false });
        }
        this.entities.push({ z: 1.18, lane: 0.62 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.spawnCooldown = 72;
        break;
      }
      case 1: {
        // Wave 1: Full-width Spiked Bomb Wall -> JUMP OVER to grab aerial ring arc + Blue Sphere!
        for (const bl of [-0.72, -0.24, 0.24, 0.72]) {
          this.entities.push({ z: 1.12, lane: bl, yOff: 0, kind: 'bomb', hit: false });
        }
        this.entities.push({ z: 1.04, lane: 0, yOff: -16, kind: 'ring', hit: false });
        this.entities.push({ z: 1.12, lane: 0, yOff: -28, kind: 'blue_sphere', hit: false });
        this.entities.push({ z: 1.20, lane: 0, yOff: -16, kind: 'ring', hit: false });
        this.spawnCooldown = 78;
        break;
      }
      case 2: {
        // Wave 2: Pinball Bumper Gauntlet protecting a center Blue Sphere (+3) & Ring line!
        this.entities.push({ z: 1.06, lane: -0.58 * mirror, yOff: 0, kind: 'bumper', hit: false });
        this.entities.push({ z: 1.06, lane: 0.58 * mirror, yOff: 0, kind: 'bumper', hit: false });
        this.entities.push({ z: 1.24, lane: -0.35 * mirror, yOff: 0, kind: 'bumper', hit: false });
        this.entities.push({ z: 1.24, lane: 0.35 * mirror, yOff: 0, kind: 'bumper', hit: false });
        this.entities.push({ z: 1.06, lane: 0, yOff: 0, kind: 'ring', hit: false });
        this.entities.push({ z: 1.15, lane: 0, yOff: 0, kind: 'blue_sphere', hit: false });
        this.entities.push({ z: 1.24, lane: 0, yOff: 0, kind: 'ring', hit: false });
        this.spawnCooldown = 78;
        break;
      }
      case 3: {
        // Wave 3: Rapid Zig-Zag around alternating spiked bomb clusters
        this.entities.push({ z: 1.04, lane: -0.55 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.entities.push({ z: 1.04, lane: -0.15 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.entities.push({ z: 1.04, lane: 0.58 * mirror, yOff: 0, kind: 'ring', hit: false });
        this.entities.push({ z: 1.12, lane: 0.58 * mirror, yOff: 0, kind: 'ring', hit: false });

        this.entities.push({ z: 1.28, lane: 0.55 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.entities.push({ z: 1.28, lane: 0.15 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.entities.push({ z: 1.28, lane: -0.58 * mirror, yOff: 0, kind: 'ring', hit: false });
        this.entities.push({ z: 1.36, lane: -0.58 * mirror, yOff: 0, kind: 'ring', hit: false });
        this.spawnCooldown = 84;
        break;
      }
      case 4: {
        // Wave 4: Turbo Boost Lane! Hit the Boost Pad for +2 Rings & high-speed golden stream
        const boostLane = 0.48 * mirror;
        this.entities.push({ z: 1.02, lane: boostLane, yOff: 0, kind: 'boost', hit: false });
        for (let i = 1; i <= 4; i++) {
          this.entities.push({ z: 1.02 + i * 0.08, lane: boostLane, yOff: 0, kind: 'ring', hit: false });
        }
        this.entities.push({ z: 1.16, lane: -0.25 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.entities.push({ z: 1.32, lane: -0.62 * mirror, yOff: 0, kind: 'bumper', hit: false });
        this.spawnCooldown = 78;
        break;
      }
      case 5: {
        // Wave 5: Double Jump Hurdles! Two spaced low bomb lines with aerial rewards
        for (const bl of [-0.65, 0, 0.65]) {
          this.entities.push({ z: 1.05, lane: bl, yOff: 0, kind: 'bomb', hit: false });
        }
        this.entities.push({ z: 1.05, lane: -0.35 * mirror, yOff: -26, kind: 'ring', hit: false });
        this.entities.push({ z: 1.12, lane: -0.35 * mirror, yOff: -16, kind: 'ring', hit: false });

        for (const bl of [-0.48, 0.04, 0.56]) {
          this.entities.push({ z: 1.32, lane: bl, yOff: 0, kind: 'bomb', hit: false });
        }
        this.entities.push({ z: 1.32, lane: 0.32 * mirror, yOff: -28, kind: 'blue_sphere', hit: false });
        this.spawnCooldown = 86;
        break;
      }
      case 6: {
        // Wave 6: Pinball Chaos — Twin Blue Spheres flanked by bumpers & bombs!
        this.entities.push({ z: 1.04, lane: 0, yOff: 0, kind: 'bumper', hit: false });
        this.entities.push({ z: 1.10, lane: -0.64 * mirror, yOff: 0, kind: 'blue_sphere', hit: false });
        this.entities.push({ z: 1.10, lane: 0.64 * mirror, yOff: 0, kind: 'ring', hit: false });
        this.entities.push({ z: 1.24, lane: -0.64 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.entities.push({ z: 1.24, lane: 0.64 * mirror, yOff: 0, kind: 'blue_sphere', hit: false });
        this.entities.push({ z: 1.34, lane: 0, yOff: 0, kind: 'bumper', hit: false });
        this.spawnCooldown = 82;
        break;
      }
      default: {
        // Wave 7: Emerald Rush S-Curve Finale!
        for (let i = 0; i < 6; i++) {
          const lane = Math.sin(i * 0.9) * 0.68 * mirror;
          this.entities.push({
            z: 1.02 + i * 0.075,
            lane,
            yOff: 0,
            kind: i === 5 ? 'blue_sphere' : 'ring',
            hit: false,
          });
        }
        this.entities.push({ z: 1.16, lane: -0.65 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.entities.push({ z: 1.34, lane: 0.65 * mirror, yOff: 0, kind: 'bomb', hit: false });
        this.spawnCooldown = 84;
        break;
      }
    }
  }

  private addPopup(text: string, color: string, lane: number): void {
    const cx = Math.floor(SCREEN_WIDTH / 2);
    this.popups.push({
      x: Math.floor(cx + lane * 124),
      y: SCREEN_HEIGHT - 64,
      text,
      color,
      life: 36,
    });
  }

  step(input: InputState): SpecialStageResult | null {
    this.events.length = 0;
    if (!this.active) return null;

    // Escalate Mach Tier cleanly based on progress (Mach 1 -> 2 -> 3 scaled to targetRings!)
    const m3 = Math.floor(this.targetRings * 0.68);
    const m2 = Math.floor(this.targetRings * 0.34);
    this.machLevel = this.rings >= m3 ? 3 : this.rings >= m2 ? 2 : 1;
    const baseZSpeed = this.machLevel === 3 ? 0.0175 : this.machLevel === 2 ? 0.0145 : 0.0118;
    const zSpeed = this.boostTimer > 0 ? baseZSpeed * 1.45 : baseZSpeed;

    this.scroll += zSpeed * 2.1;
    this.runAnimPhase += this.boostTimer > 0 ? 0.34 : 0.22 + (this.machLevel - 1) * 0.04;
    if (this.boostTimer > 0) this.boostTimer--;
    if (this.hurtFlash > 0) this.hurtFlash--;
    if (this.shakeTimer > 0) this.shakeTimer--;
    if (this.jumpBuffer > 0) this.jumpBuffer--;

    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].y -= 0.7;
      this.popups[i].life--;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      this.sparks[i].life--;
      if (this.sparks[i].life <= 0) this.sparks.splice(i, 1);
    }

    if (this.finishTimer > 0) {
      this.finishTimer--;
      if (this.finishTimer <= 0) {
        this.active = false;
        return { won: this.won, ringsCollected: this.rings };
      }
      return null;
    }

    // Smooth responsive steering + subtle bumper knockback inertia
    const steerAcc = 0.011;
    if (input.left) this.playerLaneVel = Math.max(-0.056, this.playerLaneVel - steerAcc);
    else if (input.right) this.playerLaneVel = Math.min(0.056, this.playerLaneVel + steerAcc);
    else this.playerLaneVel *= 0.80;

    this.playerLane += this.playerLaneVel;
    if (this.playerLane < -0.96) {
      this.playerLane = -0.96;
      this.playerLaneVel = 0;
    } else if (this.playerLane > 0.96) {
      this.playerLane = 0.96;
      this.playerLaneVel = 0;
    }

    // Responsive Jump with 6-frame Jump Buffer (fires on the exact frame of touchdown!)
    if (input.jumpPressed) {
      this.jumpBuffer = 6;
    }
    if (this.playerJumpY < 0 || this.playerJumpVy < 0) {
      this.playerJumpY += this.playerJumpVy;
      this.playerJumpVy += 0.26;
      if (this.playerJumpY >= 0) {
        this.playerJumpY = 0;
        this.playerJumpVy = 0;
      }
    }
    if (this.jumpBuffer > 0 && this.playerJumpY === 0) {
      this.playerJumpVy = -6.2;
      this.jumpBuffer = 0;
      this.events.push('jump');
    }

    // Spawn choreographed waves
    this.spawnCooldown--;
    if (this.spawnCooldown <= 0) {
      this.spawnWave(this.waveIndex++);
    }

    // Advance entities from horizon toward player
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const ent = this.entities[i];
      ent.z -= zSpeed;
      if (ent.z < -0.12) {
        this.entities.splice(i, 1);
        continue;
      }
      // Aligned Z-window (0.00..0.095) matches visual player ground plane cleanly!
      if (!ent.hit && ent.z <= 0.095 && ent.z >= 0.0) {
        const laneDist = Math.abs(ent.lane - this.playerLane);
        const heightDist = Math.abs(this.playerJumpY - ent.yOff);
        const sparkX = Math.floor(SCREEN_WIDTH / 2 + ent.lane * 128);
        const sparkY = Math.floor(SCREEN_HEIGHT - 22 + ent.yOff);

        if (ent.kind === 'ring' && laneDist < 0.30 && heightDist < 28) {
          ent.hit = true;
          this.rings++;
          this.sparks.push({ x: sparkX, y: sparkY, life: 14, maxLife: 14, sprite: 'spr_sparkle' });
          this.events.push('ring');
        } else if (ent.kind === 'blue_sphere' && laneDist < 0.32 && heightDist < 28) {
          ent.hit = true;
          this.rings += 3;
          this.sparks.push({ x: sparkX, y: sparkY, life: 16, maxLife: 16, sprite: 'spr_sparkle' });
          this.addPopup('+3', '#48e8ff', ent.lane);
          this.events.push('ring');
        } else if (ent.kind === 'boost' && laneDist < 0.32 && this.playerJumpY > -10) {
          ent.hit = true;
          this.boostTimer = 55;
          this.shakeTimer = 6;
          this.rings += 2;
          this.addPopup('BOOST +2', '#ffd820', ent.lane);
          this.events.push('dash_pad');
        } else if (ent.kind === 'bumper' && laneDist < 0.27 && this.playerJumpY > -18) {
          ent.hit = true;
          const pushDir = this.playerLane < ent.lane ? -1 : 1;
          this.playerLaneVel = pushDir * 0.095;
          this.addPopup('BOING!', '#ff88f8', ent.lane);
          this.events.push('bumper');
        } else if (ent.kind === 'bomb' && laneDist < 0.22 && this.playerJumpY > -15) {
          if (this.boostTimer > 0) {
            // Turbo Boost smashes straight through bombs with explosion + bonus ring!
            ent.hit = true;
            this.rings++;
            this.shakeTimer = 6;
            this.sparks.push({ x: sparkX, y: sparkY, life: 22, maxLife: 22, sprite: 'spr_explosion' });
            this.addPopup('SMASH +1', '#ffd820', ent.lane);
            this.events.push('bumper');
          } else if (this.hurtFlash === 0) {
            ent.hit = true;
            this.rings = Math.max(0, this.rings - 5);
            this.hurtFlash = 38;
            this.shakeTimer = 12;
            this.sparks.push({ x: sparkX, y: sparkY, life: 22, maxLife: 22, sprite: 'spr_explosion' });
            this.addPopup('-5', '#ff4050', ent.lane);
            this.events.push('hurt_spikes');
          }
        }

        if (this.rings >= this.targetRings && this.finishTimer === 0) {
          this.won = true;
          this.finishTimer = 115;
          this.events.push('emerald_win');
          return null;
        }
      }
    }

    this.timeFrames--;
    if (this.timeFrames <= 0) {
      this.won = false;
      this.finishTimer = 85;
      this.events.push('fail');
    }

    return null;
  }

  render(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, tick: number): void {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.floor(SCREEN_WIDTH / 2);
    const horizonY = 88;
    const horizonShift = Math.floor(this.getCurveX(1.0) * 0.5);
    const theme = EMERALD_THEMES[this.emeraldIndex % EMERALD_THEMES.length];
    const shakeX = this.shakeTimer > 0 && !accessibility.reduceFlashes ? Math.round(Math.sin(tick * 2.1) * Math.min(3, this.shakeTimer * 0.35)) : 0;
    const shakeY = this.shakeTimer > 0 && !accessibility.reduceFlashes ? Math.round(Math.cos(tick * 2.7) * Math.min(2, this.shakeTimer * 0.25)) : 0;
    ctx.save();
    if (shakeX !== 0 || shakeY !== 0) ctx.translate(shakeX, shakeY);

    // 1. Official 16-bit Special Stage Horizon Backdrop (`spr_bg_special_1`, clouds + golden dome aligned to horizonY!)
    const bgSpr = atlas.get('spr_bg_special_1');
    if (bgSpr) {
      const srcY = Math.max(0, 144 - horizonY);
      const off = (((Math.floor(tick * 0.35 - horizonShift * 1.4) % bgSpr.width) + bgSpr.width) % bgSpr.width);
      for (let x = -off; x < SCREEN_WIDTH; x += bgSpr.width) {
        ctx.drawImage(bgSpr.img, 0, srcY, bgSpr.width, horizonY, x, 0, bgSpr.width, horizonY);
      }
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#080428');
      sky.addColorStop(0.6, '#281068');
      sky.addColorStop(1, '#681898');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, SCREEN_WIDTH, horizonY);
    }

    // Floating target Chaos Emerald gleaming right above the curving horizon!
    const emX = cx + horizonShift;
    const emY = horizonY - 24 + Math.round(Math.sin(tick * 0.1) * 4);
    atlas.draw(ctx, 'spr_gui_emerald', this.emeraldIndex, emX, emY);
    if (blinkOn(tick, 12, 6)) {
      atlas.draw(ctx, 'spr_sparkle', Math.floor(tick / 4) % 4, emX + 10, emY - 8);
    }

    // 2. Curving Pseudo-3D Blue-Spheres / Half-Pipe Checkered Highway!
    const bands = 22;
    for (let b = 0; b < bands; b++) {
      const t0 = b / bands;
      const t1 = (b + 1) / bands;
      const z0 = 1 - t0;
      const z1 = 1 - t1;
      const y0 = horizonY + Math.floor(t0 * t0 * (SCREEN_HEIGHT - horizonY));
      const y1 = horizonY + Math.floor(t1 * t1 * (SCREEN_HEIGHT - horizonY)) + 1;
      const w0 = 34 + t0 * t0 * 348;
      const w1 = 34 + t1 * t1 * 348;
      const cx0 = cx + this.getCurveX(z0);
      const cx1 = cx + this.getCurveX(z1);

      // Deep cosmic nebula void flanking the highway
      ctx.fillStyle = b % 2 === 0 ? '#0c062a' : '#140a3c';
      ctx.fillRect(0, y0, SCREEN_WIDTH, y1 - y0);

      // Glowing emerald-themed side guard rails
      const zBand = Math.floor(1 / (t0 + 0.085) + this.scroll * 5.2);
      const railCol = zBand % 2 === 0 ? theme.railA : theme.railB;
      ctx.fillStyle = railCol;
      ctx.beginPath();
      ctx.moveTo(cx0 - w0 * 0.54, y0);
      ctx.lineTo(cx0 - w0 * 0.5, y0);
      ctx.lineTo(cx1 - w1 * 0.5, y1);
      ctx.lineTo(cx1 - w1 * 0.54, y1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx0 + w0 * 0.5, y0);
      ctx.lineTo(cx0 + w0 * 0.54, y0);
      ctx.lineTo(cx1 + w1 * 0.54, y1);
      ctx.lineTo(cx1 + w1 * 0.5, y1);
      ctx.closePath();
      ctx.fill();

      // 4-lane checkerboard across the curving track (unique color palette per Chaos Emerald + Mach Tier!)
      const darkCell = this.machLevel === 3 ? theme.darkM3 : this.machLevel === 2 ? theme.darkM2 : theme.dark;
      const lightCell = this.boostTimer > 0 ? '#fff4b8' : '#f4ece4';
      const cols = 4;
      for (let c = 0; c < cols; c++) {
        const u0 = c / cols - 0.5;
        const u1 = (c + 1) / cols - 0.5;
        const checker = (zBand + c) % 2 === 0;
        ctx.fillStyle = checker ? darkCell : lightCell;
        ctx.beginPath();
        ctx.moveTo(cx0 + u0 * w0, y0);
        ctx.lineTo(cx0 + u1 * w0, y0);
        ctx.lineTo(cx1 + u1 * w1, y1);
        ctx.lineTo(cx1 + u0 * w1, y1);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3. Depth-sorted Entities (aligned cleanly to player's SCREEN_HEIGHT - 14 ground plane!)
    const sorted = [...this.entities].sort((a, b) => b.z - a.z);
    for (const ent of sorted) {
      if (ent.hit || ent.z > 1.02 || ent.z < 0) continue;
      const p = Math.max(0, 1 - ent.z); // 0 = horizon, 1 = player
      const persp = p * p;
      const groundSy = Math.floor(horizonY + persp * (SCREEN_HEIGHT - horizonY - 14));
      const roadW = 34 + persp * 324;
      const roadCx = cx + this.getCurveX(ent.z);
      const sx = Math.floor(roadCx + ent.lane * (roadW * 0.42));
      const scale = 0.32 + persp * 0.92;
      const sy = Math.floor(groundSy + ent.yOff * scale);

      // Subtle ground shadow under aerial rings/spheres so height is instantly readable!
      if (ent.yOff < 0) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(Math.round(sx - 6 * scale), Math.round(groundSy - 1), Math.round(12 * scale), Math.max(2, Math.round(3 * scale)));
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);
      if (ent.kind === 'ring') {
        atlas.draw(ctx, 'spr_ring', Math.floor(tick / 5) % 4, 0, -8);
      } else if (ent.kind === 'blue_sphere') {
        // Crisp 16-bit raster Sonic 3 Blue Sphere (+3 Rings)!
        drawRasterDisc(ctx, 0, -10, 11, '#041038');
        drawRasterDisc(ctx, 0, -10, 9, '#1858f0');
        drawRasterDisc(ctx, -2, -12, 5, '#50b0ff');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-5, -16, 3, 3);
      } else if (ent.kind === 'bumper') {
        atlas.draw(ctx, 'spr_bumper', Math.floor(tick / 6) % 4, 0, -14);
      } else if (ent.kind === 'boost') {
        // Glowing golden-cyan forward chevron pad on the track!
        ctx.fillStyle = '#101838';
        ctx.fillRect(-16, -5, 32, 8);
        ctx.fillStyle = blinkOn(tick, 6, 3) ? '#ffd820' : '#48f0ff';
        ctx.beginPath();
        ctx.moveTo(-11, 1);
        ctx.lineTo(0, -5);
        ctx.lineTo(11, 1);
        ctx.lineTo(6, 1);
        ctx.lineTo(0, -2);
        ctx.lineTo(-6, 1);
        ctx.closePath();
        ctx.fill();
      } else {
        // Crisp 16-bit raster Sonic 3 Red Spiked Sphere Bomb!
        ctx.fillStyle = '#180408';
        ctx.fillRect(-14, -12, 5, 5);
        ctx.fillRect(9, -12, 5, 5);
        ctx.fillRect(-2, -24, 5, 5);
        ctx.fillStyle = '#d8e4f0';
        ctx.fillRect(-13, -11, 4, 3);
        ctx.fillRect(9, -11, 4, 3);
        ctx.fillRect(-1, -23, 3, 4);
        drawRasterDisc(ctx, 0, -10, 11, '#280408');
        drawRasterDisc(ctx, 0, -10, 9, '#e81828');
        drawRasterDisc(ctx, -2, -12, 4, '#ff6868');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-5, -15, 3, 3);
      }
      ctx.restore();
    }

    // 4. Authentic 16-bit Rear Back-View Hero running into the distance (or Spin-ball when jumping)!
    const px = Math.floor(cx + this.playerLane * 128);
    const groundY = SCREEN_HEIGHT - 14;
    const py = Math.floor(groundY + this.playerJumpY);

    // Dynamic perspective ground shadow (shrinks when jumping!)
    const shadowScale = Math.max(0.45, 1 + this.playerJumpY / 75);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(px, groundY - 2, 13 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boost speed-lines around hero!
    if (this.boostTimer > 0) {
      ctx.strokeStyle = strobeOn(tick, 1) ? '#50f0ff' : '#ffd820';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - 22, py - 12);
      ctx.lineTo(px - 30, py + 4);
      ctx.moveTo(px + 22, py - 12);
      ctx.lineTo(px + 30, py + 4);
      ctx.stroke();
    }

    if (this.hurtFlash === 0 || strobeOn(tick)) {
      if (this.playerJumpY < -1) {
        atlas.draw(ctx, `spr_${this.character}_spin`, Math.floor(tick / 2), px, py - 16);
      } else {
        const backSpr = `spr_${this.character}_back`;
        atlas.draw(ctx, backSpr, Math.floor(this.runAnimPhase) % 4, px, py);
      }
    }

    // Sparkle & Bomb Smash explosion VFX!
    for (const sp of this.sparks) {
      const maxF = atlas.get(sp.sprite)?.frameCount ?? 4;
      const frame = Math.min(maxF - 1, Math.floor(((sp.maxLife - sp.life) / sp.maxLife) * maxF));
      atlas.draw(ctx, sp.sprite, frame, sp.x, sp.y);
    }

    // Floating 16-bit score/boost popups
    for (const pop of this.popups) {
      atlas.drawSmallText(ctx, pop.text, pop.x, pop.y, pop.color, 'center');
    }

    ctx.restore(); // End screen-shake transform so HUD stays rock-steady!

    // 5. Crisp 16-bit Special Stage HUD (Rings + Progress Bar + Mach Tier + Time)
    ctx.fillStyle = 'rgba(8, 12, 36, 0.88)';
    ctx.fillRect(8, 8, 146, 30);
    ctx.strokeStyle = '#ffd820';
    ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, 146, 30);
    atlas.drawSmallText(ctx, `RINGS ${this.rings}/${this.targetRings}`, 14, 12, '#ffd820', 'left');

    // Emerald progress bar
    const prog = Math.min(1, this.rings / this.targetRings);
    ctx.fillStyle = '#1c2850';
    ctx.fillRect(14, 24, 134, 8);
    ctx.fillStyle = prog >= 1 ? '#58ff88' : '#38d0ff';
    ctx.fillRect(14, 24, Math.floor(134 * prog), 8);
    ctx.strokeStyle = '#6898e8';
    ctx.strokeRect(14, 24, 134, 8);

    // Mach speed badge (top-center)
    ctx.fillStyle = 'rgba(8, 12, 36, 0.86)';
    ctx.fillRect(cx - 38, 8, 76, 18);
    ctx.strokeStyle = this.boostTimer > 0 ? '#50f0ff' : this.machLevel === 3 ? '#ff68d0' : '#38bdf8';
    ctx.strokeRect(cx - 38, 8, 76, 18);
    atlas.drawSmallText(
      ctx,
      this.boostTimer > 0 ? 'TURBO!' : `MACH ${this.machLevel}`,
      cx,
      13,
      this.boostTimer > 0 ? '#50f0ff' : '#ffe868',
      'center'
    );

    // Countdown clock (top-right)
    const secs = Math.max(0, Math.ceil(this.timeFrames / 60));
    ctx.fillStyle = 'rgba(8, 12, 36, 0.88)';
    ctx.fillRect(SCREEN_WIDTH - 96, 8, 88, 22);
    ctx.strokeStyle = secs <= 8 ? '#ff4048' : '#38bdf8';
    ctx.strokeRect(SCREEN_WIDTH - 96, 8, 88, 22);
    atlas.drawSmallText(ctx, `TIME ${secs}S`, SCREEN_WIDTH - 52, 15, secs <= 8 ? '#ff5860' : '#ffffff', 'center');

    ctx.fillStyle = 'rgba(6, 10, 28, 0.78)';
    ctx.fillRect(0, SCREEN_HEIGHT - 13, SCREEN_WIDTH, 13);
    atlas.drawSmallText(ctx, 'STERZA * SALTA BOMBE * SFERE BLU +3 * BOOST SMASH', cx, SCREEN_HEIGHT - 10, '#e8f6ff', 'center');

    if (this.finishTimer > 0) {
      ctx.fillStyle = 'rgba(6, 12, 36, 0.90)';
      ctx.fillRect(cx - 138, 76, 276, 78);
      ctx.strokeStyle = this.won ? '#ffd820' : '#ff4858';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 138, 76, 276, 78);
      if (this.won) {
        // Descending Chaos Emerald with orbiting sparkles!
        const dropT = Math.min(1, (115 - this.finishTimer) / 24);
        const descY = Math.round(54 + dropT * 42);
        atlas.draw(ctx, 'spr_gui_emerald', this.emeraldIndex, cx, descY);
        for (let k = 0; k < 4; k++) {
          const a = tick * 0.16 + (k * Math.PI) / 2;
          atlas.draw(ctx, 'spr_sparkle', (Math.floor(tick / 4) + k) % 4, Math.round(cx + Math.cos(a) * 20), Math.round(descY + Math.sin(a) * 10));
        }
      }
      atlas.drawSmallText(
        ctx,
        this.won ? 'CHAOS EMERALD GOT!' : 'SPECIAL STAGE OVER',
        cx,
        this.won ? 114 : 98,
        this.won ? '#ffd820' : '#ff6878',
        'center'
      );
      atlas.drawSmallText(
        ctx,
        this.won ? '+50 RINGS & +2000 PTS' : 'TRY AGAIN NEXT ACT!',
        cx,
        this.won ? 132 : 122,
        '#ffffff',
        'center'
      );
    }
  }
}
