import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { CharacterId, InputState } from '../engine/player';
import { SpriteAtlas } from '../gfx/pixelAtlas';

export type SpecialEntityKind = 'ring' | 'blue_sphere' | 'bomb' | 'bumper' | 'boost';

interface TrackEntity {
  z: number;      // depth 0..1.6 (1.0 = horizon visible, 0 = player)
  lane: number;   // -1.0 .. +1.0
  yOff: number;   // aerial height offset in px (0 = ground, -26 = jump-height ring!)
  kind: SpecialEntityKind;
  hit: boolean;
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
  finishTimer = 0;
  won = false;
  runAnimPhase = 0;
  entities: TrackEntity[] = [];
  popups: FloatingPopup[] = [];
  events: SpecialStageEvent[] = [];

  private waveIndex = 0;
  private spawnCooldown = 28;

  start(character: CharacterId, emeraldIndex: number): void {
    this.active = true;
    this.character = character;
    this.emeraldIndex = emeraldIndex % 7;
    this.playerLane = 0;
    this.playerLaneVel = 0;
    this.playerJumpY = 0;
    this.playerJumpVy = 0;
    this.rings = 0;
    this.targetRings = 35;
    this.timeFrames = 38 * 60;
    this.scroll = 0;
    this.machLevel = 1;
    this.boostTimer = 0;
    this.hurtFlash = 0;
    this.finishTimer = 0;
    this.won = false;
    this.runAnimPhase = 0;
    this.entities = [];
    this.popups = [];
    this.events = [];
    this.waveIndex = 0;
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

    // Escalate Mach Tier cleanly based on progress (Mach 1 -> 2 -> 3)
    this.machLevel = this.rings >= 24 ? 3 : this.rings >= 12 ? 2 : 1;
    const baseZSpeed = this.machLevel === 3 ? 0.0175 : this.machLevel === 2 ? 0.0145 : 0.0118;
    const zSpeed = this.boostTimer > 0 ? baseZSpeed * 1.45 : baseZSpeed;

    this.scroll += zSpeed * 2.1;
    this.runAnimPhase += this.boostTimer > 0 ? 0.34 : 0.22 + (this.machLevel - 1) * 0.04;
    if (this.boostTimer > 0) this.boostTimer--;
    if (this.hurtFlash > 0) this.hurtFlash--;

    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].y -= 0.7;
      this.popups[i].life--;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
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

    // Responsive Jump (clears bomb walls & snags aerial Blue Spheres & Rings!)
    if (input.jumpPressed && this.playerJumpY === 0) {
      this.playerJumpVy = -6.2;
      this.events.push('jump');
    }
    if (this.playerJumpY < 0 || this.playerJumpVy < 0) {
      this.playerJumpY += this.playerJumpVy;
      this.playerJumpVy += 0.26;
      if (this.playerJumpY >= 0) {
        this.playerJumpY = 0;
        this.playerJumpVy = 0;
      }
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
      if (!ent.hit && ent.z <= 0.13 && ent.z >= 0.01) {
        const laneDist = Math.abs(ent.lane - this.playerLane);
        const heightDist = Math.abs(this.playerJumpY - ent.yOff);

        if (ent.kind === 'ring' && laneDist < 0.30 && heightDist < 28) {
          ent.hit = true;
          this.rings++;
          this.events.push('ring');
        } else if (ent.kind === 'blue_sphere' && laneDist < 0.32 && heightDist < 28) {
          ent.hit = true;
          this.rings += 3;
          this.addPopup('+3', '#48e8ff', ent.lane);
          this.events.push('ring');
        } else if (ent.kind === 'boost' && laneDist < 0.32 && this.playerJumpY > -10) {
          ent.hit = true;
          this.boostTimer = 55;
          this.rings += 2;
          this.addPopup('BOOST +2', '#ffd820', ent.lane);
          this.events.push('dash_pad');
        } else if (ent.kind === 'bumper' && laneDist < 0.27 && this.playerJumpY > -18) {
          ent.hit = true;
          const pushDir = this.playerLane < ent.lane ? -1 : 1;
          this.playerLaneVel = pushDir * 0.095;
          this.addPopup('BOING!', '#ff88f8', ent.lane);
          this.events.push('bumper');
        } else if (
          ent.kind === 'bomb' &&
          laneDist < 0.22 &&
          this.playerJumpY > -15 &&
          this.hurtFlash === 0 &&
          this.boostTimer === 0
        ) {
          ent.hit = true;
          this.rings = Math.max(0, this.rings - 5);
          this.hurtFlash = 38;
          this.addPopup('-5', '#ff4050', ent.lane);
          this.events.push('hurt_spikes');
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
    if (Math.floor(tick / 6) % 2 === 0) {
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

      // Glowing golden-cyan side guard rails
      const zBand = Math.floor(1 / (t0 + 0.085) + this.scroll * 5.2);
      const railCol = zBand % 2 === 0 ? '#ffd820' : '#ff3878';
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

      // 4-lane checkerboard across the curving track (color shifts slightly per Mach Tier!)
      const darkCell = this.machLevel === 3 ? '#5820e0' : this.machLevel === 2 ? '#1868e8' : '#2078f0';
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

    // 3. Depth-sorted Entities (Rings, Blue Spheres, Bumpers, Boost Pads, Spiked Bombs!)
    const sorted = [...this.entities].sort((a, b) => b.z - a.z);
    for (const ent of sorted) {
      if (ent.hit || ent.z > 1.02 || ent.z < 0) continue;
      const p = Math.max(0, 1 - ent.z); // 0 = horizon, 1 = player
      const persp = p * p;
      const groundSy = Math.floor(horizonY + persp * (SCREEN_HEIGHT - horizonY - 22));
      const roadW = 34 + persp * 324;
      const roadCx = cx + this.getCurveX(ent.z);
      const sx = Math.floor(roadCx + ent.lane * (roadW * 0.42));
      const scale = 0.32 + persp * 0.92;
      const sy = Math.floor(groundSy + ent.yOff * scale);

      // Subtle ground shadow under aerial rings/spheres so height is instantly readable!
      if (ent.yOff < 0) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(sx, groundSy, 7 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);
      if (ent.kind === 'ring') {
        atlas.draw(ctx, 'spr_ring', Math.floor(tick / 5) % 4, 0, -8);
      } else if (ent.kind === 'blue_sphere') {
        // Gleaming 3D Sonic 3 Blue Sphere (+3 Rings)!
        ctx.fillStyle = '#041038';
        ctx.beginPath();
        ctx.arc(0, -10, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1858f0';
        ctx.beginPath();
        ctx.arc(0, -10, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#50b0ff';
        ctx.beginPath();
        ctx.arc(-2, -12, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-5, -16, 3, 3);
      } else if (ent.kind === 'bumper') {
        atlas.draw(ctx, 'spr_bumper', Math.floor(tick / 6) % 4, 0, -14);
      } else if (ent.kind === 'boost') {
        // Glowing golden-cyan forward chevron pad on the track!
        ctx.fillStyle = '#101838';
        ctx.fillRect(-16, -5, 32, 8);
        ctx.fillStyle = Math.floor(tick / 3) % 2 === 0 ? '#ffd820' : '#48f0ff';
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
        // Classic Sonic 3 Red Spiked Sphere Bomb!
        ctx.fillStyle = '#280408';
        ctx.beginPath();
        ctx.arc(0, -10, 11, 0, Math.PI * 2);
        ctx.fill();
        // Metallic spikes
        ctx.fillStyle = '#d8e4f0';
        ctx.fillRect(-13, -11, 4, 3);
        ctx.fillRect(9, -11, 4, 3);
        ctx.fillRect(-1, -23, 3, 4);
        ctx.fillStyle = '#e81828';
        ctx.beginPath();
        ctx.arc(0, -10, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff6868';
        ctx.beginPath();
        ctx.arc(-2, -12, 4.5, 0, Math.PI * 2);
        ctx.fill();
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
      ctx.strokeStyle = tick % 2 === 0 ? '#50f0ff' : '#ffd820';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - 22, py - 12);
      ctx.lineTo(px - 30, py + 4);
      ctx.moveTo(px + 22, py - 12);
      ctx.lineTo(px + 30, py + 4);
      ctx.stroke();
    }

    if (this.hurtFlash === 0 || Math.floor(tick / 2) % 2 === 0) {
      if (this.playerJumpY < -1) {
        atlas.draw(ctx, `spr_${this.character}_spin`, Math.floor(tick / 2), px, py - 16);
      } else {
        const backSpr = `spr_${this.character}_back`;
        atlas.draw(ctx, backSpr, Math.floor(this.runAnimPhase) % 4, px, py);
      }
    }

    // Floating score/boost popups
    ctx.textAlign = 'center';
    ctx.font = 'bold 10px "Courier New", monospace';
    for (const pop of this.popups) {
      ctx.fillStyle = '#000000';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.textAlign = 'left';

    // 5. Crisp 16-bit Special Stage HUD (Rings + Progress Bar + Mach Tier + Time)
    ctx.fillStyle = 'rgba(8, 12, 36, 0.88)';
    ctx.fillRect(8, 8, 146, 30);
    ctx.strokeStyle = '#ffd820';
    ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, 146, 30);
    ctx.font = 'bold 9px "Courier New", monospace';
    ctx.fillStyle = '#ffd820';
    ctx.fillText(`RINGS ${this.rings} / ${this.targetRings}`, 14, 19);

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
    ctx.fillRect(cx - 34, 8, 68, 18);
    ctx.strokeStyle = this.boostTimer > 0 ? '#50f0ff' : this.machLevel === 3 ? '#ff68d0' : '#38bdf8';
    ctx.strokeRect(cx - 34, 8, 68, 18);
    ctx.textAlign = 'center';
    ctx.fillStyle = this.boostTimer > 0 ? '#50f0ff' : '#ffe868';
    ctx.fillText(this.boostTimer > 0 ? 'TURBO!' : `MACH ${this.machLevel}`, cx, 20);

    // Countdown clock (top-right)
    const secs = Math.max(0, Math.ceil(this.timeFrames / 60));
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(8, 12, 36, 0.88)';
    ctx.fillRect(SCREEN_WIDTH - 96, 8, 88, 22);
    ctx.strokeStyle = secs <= 8 ? '#ff4048' : '#38bdf8';
    ctx.strokeRect(SCREEN_WIDTH - 96, 8, 88, 22);
    ctx.fillStyle = secs <= 8 ? '#ff5860' : '#ffffff';
    ctx.fillText(`TIME ${secs}s`, SCREEN_WIDTH - 86, 22);

    ctx.fillStyle = 'rgba(6, 10, 28, 0.78)';
    ctx.fillRect(0, SCREEN_HEIGHT - 12, SCREEN_WIDTH, 12);
    ctx.textAlign = 'center';
    ctx.font = 'bold 8px "Courier New", monospace';
    ctx.fillStyle = '#e8f6ff';
    ctx.fillText('◄ ► STERZA  •  SPAZIO SALTA BOMBE  •  SFERE BLU = +3 RING', cx, SCREEN_HEIGHT - 3);

    if (this.finishTimer > 0) {
      ctx.fillStyle = 'rgba(6, 12, 36, 0.88)';
      ctx.fillRect(cx - 130, 82, 260, 64);
      ctx.strokeStyle = this.won ? '#ffd820' : '#ff4858';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 130, 82, 260, 64);
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.fillStyle = this.won ? '#ffd820' : '#ff6878';
      ctx.fillText(this.won ? 'CHAOS EMERALD GOT!' : 'SPECIAL STAGE OVER', cx, 108);
      ctx.font = 'bold 9px "Courier New", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.won ? '+50 RINGS & +2000 PTS' : 'RITENTA NEL PROSSIMO LIVELLO!', cx, 130);
    }
    ctx.textAlign = 'left';
  }
}
