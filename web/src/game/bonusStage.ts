import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { CharacterId, InputState, ShieldType } from '../engine/player';
import { SpriteAtlas } from '../gfx/pixelAtlas';

export type BonusStageEvent =
  | 'ring'
  | 'bumper'
  | 'spring'
  | 'explosion'
  | 'shield_flame'
  | 'shield_bubble'
  | 'shield_lightning'
  | 'bonus_clear';

export interface BonusStageResult {
  ringsEarned: number;
  shieldWon: ShieldType | null;
}

interface PinballBumper {
  x: number;
  y: number;
  hitTimer: number;
}

interface BonusRing {
  x: number;
  y: number;
  collected: boolean;
}

interface BonusCapsule {
  x: number;
  y: number;
  kind: 'flame' | 'bubble' | 'lightning';
  broken: boolean;
}

interface FloorPad {
  x: number; // left X
  w: number;
  hp: number; // 2 -> intact, 1 -> cracked, 0 -> broken
  bounceTimer: number;
}

interface BonusSpark {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  sprite: string;
  startFrame?: number;
  fixedFrame?: number;
}

const WALL_LEFT = 24;
const WALL_RIGHT = SCREEN_WIDTH - 24;
const CEIL_TOP = 22;
const FLOOR_Y = 220;

const CARD_FRAME: Record<'flame' | 'bubble' | 'lightning', number> = {
  bubble: 5,
  flame: 6,
  lightning: 7,
};

/**
 * Authentic 16-bit Starpost Pinball Bonus Stage (424x240)!
 * - Accessible by jumping into the Star Ring above an activated Starpost with 25+ Rings
 * - Scrolls official Orbinaut `spr_bg_bonus_1` backdrop
 * - 8 radial `spr_bumper` bumpers, angled side spring walls, 24 Rings, 3 Elemental Shield Capsules
 * - Crumbling bouncy floor pads + 25s timer -> returns cleanly to the main Act Starpost!
 */
export class BonusStage {
  character: CharacterId = 'sonic';
  tick = 0;
  timerFrames = 25 * 60; // 25 seconds
  ringsEarned = 0;
  shieldWon: ShieldType | null = null;
  done = false;
  clearing = false;
  clearTimer = 0;
  result: BonusStageResult | null = null;

  // Pinball hero physics state
  px = SCREEN_WIDTH / 2;
  py = 192;
  vx = 0;
  vy = -7.2;
  facing: 1 | -1 = 1;
  spinAngle = 0;

  bumpers: PinballBumper[] = [];
  rings: BonusRing[] = [];
  capsules: BonusCapsule[] = [];
  floorPads: FloorPad[] = [];
  sparks: BonusSpark[] = [];
  events: BonusStageEvent[] = [];

  start(character: CharacterId): void {
    this.character = character;
    this.tick = 0;
    this.timerFrames = 25 * 60;
    this.ringsEarned = 0;
    this.shieldWon = null;
    this.done = false;
    this.clearing = false;
    this.clearTimer = 0;
    this.result = null;
    this.events.length = 0;
    this.sparks.length = 0;

    this.px = SCREEN_WIDTH / 2;
    this.py = 194;
    this.vx = 0.6;
    this.vy = -7.6;
    this.facing = 1;
    this.spinAngle = 0;

    // 8 symmetrical Casino-Night / Glowing-Spheres inspired Pinball Bumpers
    this.bumpers = [
      { x: 140, y: 74, hitTimer: 0 },
      { x: 284, y: 74, hitTimer: 0 },
      { x: 212, y: 98, hitTimer: 0 },
      { x: 102, y: 128, hitTimer: 0 },
      { x: 322, y: 128, hitTimer: 0 },
      { x: 158, y: 160, hitTimer: 0 },
      { x: 266, y: 160, hitTimer: 0 },
      { x: 212, y: 184, hitTimer: 0 },
    ];

    // 3 Elemental Shield Prize Capsules at the top pockets
    this.capsules = [
      { x: 74, y: 58, kind: 'flame', broken: false },
      { x: 212, y: 48, kind: 'bubble', broken: false },
      { x: 350, y: 58, kind: 'lightning', broken: false },
    ];

    // 24 Spinning Rings arranged around bumper pockets & crown arcs
    this.rings = [];
    const addRing = (x: number, y: number) => this.rings.push({ x, y, collected: false });
    // Upper arcs (8)
    for (let i = 0; i < 4; i++) {
      addRing(96 + i * 22, 46 + (i === 1 || i === 2 ? -6 : 2));
      addRing(262 + i * 22, 46 + (i === 1 || i === 2 ? -6 : 2));
    }
    // Mid vertical side lanes (8)
    for (let i = 0; i < 4; i++) {
      addRing(56, 94 + i * 24);
      addRing(368, 94 + i * 24);
    }
    // Inner diamond pockets (8)
    addRing(176, 84);
    addRing(248, 84);
    addRing(142, 122);
    addRing(282, 122);
    addRing(184, 134);
    addRing(240, 134);
    addRing(116, 174);
    addRing(308, 174);

    // 5 Crumbling Bouncy Floor Pads (leaving slight pinball seams)
    this.floorPads = [
      { x: 34, w: 66, hp: 2, bounceTimer: 0 },
      { x: 106, w: 66, hp: 2, bounceTimer: 0 },
      { x: 179, w: 66, hp: 2, bounceTimer: 0 },
      { x: 252, w: 66, hp: 2, bounceTimer: 0 },
      { x: 324, w: 66, hp: 2, bounceTimer: 0 },
    ];
  }

  private finishStage(): void {
    if (this.clearing) return;
    this.clearing = true;
    this.clearTimer = 64;
    this.events.push('bonus_clear');
  }

  step(input: InputState): void {
    this.events.length = 0;
    this.tick++;

    // Update particles even during clear banner
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.y += s.vy;
      s.life--;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }

    if (this.clearing) {
      this.clearTimer--;
      if (this.clearTimer <= 0) {
        this.done = true;
        this.result = {
          ringsEarned: this.ringsEarned,
          shieldWon: this.shieldWon,
        };
      }
      return;
    }

    if (this.timerFrames > 0) {
      this.timerFrames--;
    }
    if (this.timerFrames <= 0) {
      this.finishStage();
      return;
    }

    // Responsive pinball air steering + jump nudge
    const accel = 0.24;
    if (input.left) {
      this.vx = Math.max(-5.8, this.vx - accel);
      this.facing = -1;
    } else if (input.right) {
      this.vx = Math.min(5.8, this.vx + accel);
      this.facing = 1;
    } else {
      this.vx *= 0.992;
    }

    // Gravity & light spin-boost nudge on Jump press near bottom
    this.vy = Math.min(7.5, this.vy + 0.165);
    if (input.jumpPressed && this.vy > 1.0 && this.py > 140) {
      this.vy -= 2.4;
    }

    this.px += this.vx;
    this.py += this.vy;
    this.spinAngle += 0.32 * this.facing;

    // Side spring walls (angled pinball kickers!)
    if (this.px < WALL_LEFT + 12) {
      this.px = WALL_LEFT + 12;
      this.vx = Math.max(4.4, Math.abs(this.vx) * 1.08);
      this.vy = Math.min(this.vy, -3.2);
      this.events.push('spring');
    } else if (this.px > WALL_RIGHT - 12) {
      this.px = WALL_RIGHT - 12;
      this.vx = -Math.max(4.4, Math.abs(this.vx) * 1.08);
      this.vy = Math.min(this.vy, -3.2);
      this.events.push('spring');
    }

    // Ceiling bounce
    if (this.py < CEIL_TOP + 12) {
      this.py = CEIL_TOP + 12;
      this.vy = Math.abs(this.vy) * 0.72 + 1.0;
      this.events.push('bumper');
    }

    // Pinball Bumpers collision
    for (const bp of this.bumpers) {
      if (bp.hitTimer > 0) bp.hitTimer--;
      const dx = this.px - bp.x;
      const dy = this.py - bp.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 26 && bp.hitTimer <= 10) {
        const ang = dist > 0.01 ? Math.atan2(dy, dx) : -Math.PI / 2;
        this.vx = Math.cos(ang) * 6.4;
        this.vy = Math.sin(ang) * 6.4;
        if (Math.abs(this.vy) < 1.8) this.vy = -4.2;
        this.px = bp.x + Math.cos(ang) * 27;
        this.py = bp.y + Math.sin(ang) * 27;
        bp.hitTimer = 16;
        this.sparks.push({
          x: bp.x + Math.cos(ang) * 14,
          y: bp.y + Math.sin(ang) * 14,
          vy: 0,
          life: 16,
          maxLife: 16,
          sprite: 'spr_sparkle',
        });
        this.events.push('bumper');
      }
    }

    // Rings pickup
    let remainingRings = 0;
    for (const r of this.rings) {
      if (r.collected) continue;
      if (Math.hypot(this.px - r.x, this.py - r.y) < 20) {
        r.collected = true;
        this.ringsEarned++;
        this.sparks.push({
          x: r.x,
          y: r.y,
          vy: 0,
          life: 16,
          maxLife: 16,
          sprite: 'spr_sparkle',
        });
        this.events.push('ring');
      } else {
        remainingRings++;
      }
    }

    // Elemental Shield Prize Capsules
    let remainingCapsules = 0;
    for (const c of this.capsules) {
      if (c.broken) continue;
      if (Math.hypot(this.px - c.x, this.py - c.y) < 24) {
        c.broken = true;
        this.shieldWon = c.kind;
        this.vy = Math.max(2.6, Math.abs(this.vy) * 0.65);
        this.sparks.push({
          x: c.x,
          y: c.y,
          vy: 0,
          life: 27,
          maxLife: 27,
          sprite: 'spr_explosion',
        });
        this.sparks.push({
          x: c.x,
          y: c.y - 6,
          vy: -0.7,
          life: 44,
          maxLife: 44,
          sprite: 'spr_item_card',
          fixedFrame: CARD_FRAME[c.kind],
        });
        this.events.push('explosion');
        if (c.kind === 'flame') this.events.push('shield_flame');
        else if (c.kind === 'bubble') this.events.push('shield_bubble');
        else this.events.push('shield_lightning');
      } else {
        remainingCapsules++;
      }
    }

    // Crumbling Bouncy Floor Pads
    for (const pad of this.floorPads) {
      if (pad.bounceTimer > 0) pad.bounceTimer--;
      if (pad.hp <= 0) continue;
      if (
        this.vy > 0 &&
        this.px >= pad.x - 4 &&
        this.px <= pad.x + pad.w + 4 &&
        this.py + 12 >= FLOOR_Y - 2 &&
        this.py + 12 <= FLOOR_Y + 14
      ) {
        this.py = FLOOR_Y - 12;
        this.vy = -7.6;
        pad.bounceTimer = 14;
        pad.hp--;
        this.events.push('spring');
        if (pad.hp === 0) {
          this.sparks.push({
            x: pad.x + pad.w / 2,
            y: FLOOR_Y,
            vy: 0,
            life: 32,
            maxLife: 32,
            sprite: 'spr_explosion_dust',
            startFrame: 3,
          });
        }
      }
    }

    // Exit when clearing all collectibles OR falling through broken floor exit
    if ((remainingRings === 0 && remainingCapsules === 0) || this.py > SCREEN_HEIGHT + 16) {
      this.finishStage();
    }
  }

  render(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas): void {
    // 1. Scrolling authentic Orbinaut Bonus Stage tiled backdrop
    const bgSpr = atlas.get('spr_bg_bonus_1');
    if (bgSpr) {
      const scrollX = (this.tick * 0.45) % bgSpr.width;
      const scrollY = (this.tick * 0.35) % bgSpr.height;
      for (let x = -bgSpr.width + (scrollX % bgSpr.width); x < SCREEN_WIDTH + bgSpr.width; x += bgSpr.width) {
        for (let y = -bgSpr.height + (scrollY % bgSpr.height); y < SCREEN_HEIGHT + bgSpr.height; y += bgSpr.height) {
          ctx.drawImage(bgSpr.img, Math.floor(x), Math.floor(y));
        }
      }
    } else {
      ctx.fillStyle = '#101438';
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    }

    // Subtle dark chamber vignette for crisp gameplay readability
    ctx.fillStyle = 'rgba(6, 10, 28, 0.34)';
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

    // 2. Pinball Chamber Metallic Walls & Spring Rails
    ctx.fillStyle = '#182448';
    ctx.fillRect(0, 0, WALL_LEFT, SCREEN_HEIGHT);
    ctx.fillRect(WALL_RIGHT, 0, SCREEN_WIDTH - WALL_RIGHT, SCREEN_HEIGHT);
    ctx.fillRect(0, 0, SCREEN_WIDTH, CEIL_TOP);

    // Glowing gold/cyan pinball trim
    const pulse = 0.65 + Math.sin(this.tick * 0.14) * 0.35;
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(WALL_LEFT - 3, CEIL_TOP, 3, SCREEN_HEIGHT - CEIL_TOP);
    ctx.fillRect(WALL_RIGHT, CEIL_TOP, 3, SCREEN_HEIGHT - CEIL_TOP);
    ctx.fillRect(WALL_LEFT - 3, CEIL_TOP - 3, WALL_RIGHT - WALL_LEFT + 6, 3);
    ctx.fillStyle = `rgba(56, 232, 255, ${pulse.toFixed(2)})`;
    ctx.fillRect(WALL_LEFT - 1, CEIL_TOP + 2, 1, SCREEN_HEIGHT - CEIL_TOP);
    ctx.fillRect(WALL_RIGHT, CEIL_TOP + 2, 1, SCREEN_HEIGHT - CEIL_TOP);

    // 3. Crumbling Bouncy Floor Pads
    for (const pad of this.floorPads) {
      if (pad.hp <= 0) continue;
      const dip = pad.bounceTimer > 6 ? 3 : 0;
      const py = FLOOR_Y + dip;
      ctx.fillStyle = pad.hp === 2 ? '#20a8e8' : '#e87820';
      ctx.fillRect(pad.x, py, pad.w, 10);
      ctx.fillStyle = pad.hp === 2 ? '#a0f0ff' : '#ffd860';
      ctx.fillRect(pad.x + 2, py + 1, pad.w - 4, 3);
      ctx.strokeStyle = '#081020';
      ctx.lineWidth = 1;
      ctx.strokeRect(pad.x + 0.5, py + 0.5, pad.w - 1, 9);
      if (pad.hp === 1) {
        // Visible crack zigzag
        ctx.strokeStyle = '#381008';
        ctx.beginPath();
        ctx.moveTo(pad.x + pad.w * 0.45, py);
        ctx.lineTo(pad.x + pad.w * 0.52, py + 5);
        ctx.lineTo(pad.x + pad.w * 0.46, py + 10);
        ctx.stroke();
      }
    }

    // 4. Elemental Shield Prize Capsules
    for (const c of this.capsules) {
      if (c.broken) {
        atlas.draw(ctx, 'spr_item_box_destroyed', 0, c.x, c.y);
      } else {
        const bob = Math.sin(this.tick * 0.1 + c.x * 0.03) * 2;
        atlas.draw(ctx, 'spr_item_box', Math.floor(this.tick / 8) % 2, c.x, c.y + bob);
        atlas.draw(ctx, 'spr_item_card', CARD_FRAME[c.kind], c.x, c.y - 4 + bob);
      }
    }

    // 5. Spinning Rings
    const ringFrame = Math.floor(this.tick / 6) % 4;
    for (const r of this.rings) {
      if (r.collected) continue;
      atlas.draw(ctx, 'spr_ring', ringFrame, r.x, r.y);
    }

    // 6. Pinball Bumpers
    for (const bp of this.bumpers) {
      const frame = bp.hitTimer > 0 ? Math.min(3, 1 + Math.floor((16 - bp.hitTimer) / 4)) : 0;
      atlas.draw(ctx, 'spr_bumper', frame, bp.x, bp.y);
    }

    // 7. Rolling Pinball Hero
    const spinSprite =
      this.character === 'tails'
        ? 'spr_tails_spin'
        : this.character === 'knuckles'
          ? 'spr_knuckles_spin'
          : 'spr_sonic_spin';
    const spinFrame = Math.floor(this.tick / 2) % 8;
    atlas.draw(ctx, spinSprite, spinFrame, Math.round(this.px), Math.round(this.py), this.facing);

    // 8. Sparks, Explosions & Floating Shield Cards (scaled to each sprite's full frameCount!)
    for (const s of this.sparks) {
      let frame: number;
      if (s.fixedFrame !== undefined) {
        frame = s.fixedFrame;
      } else {
        const startF = s.startFrame ?? 0;
        const maxF = Math.max(startF + 1, atlas.get(s.sprite)?.frameCount ?? 4);
        const span = maxF - startF;
        const progress = (s.maxLife - s.life) / Math.max(1, s.maxLife);
        frame = Math.min(maxF - 1, startF + Math.floor(progress * span));
      }
      atlas.draw(ctx, s.sprite, frame, Math.round(s.x), Math.round(s.y));
    }

    // 9. Compact Arcade Header HUD (inside top wall bar)
    const secs = Math.ceil(this.timerFrames / 60);
    ctx.font = 'bold 9px "Courier New", monospace';
    ctx.fillStyle = '#ffd820';
    ctx.fillText('BONUS STAGE', 30, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`RINGS ${this.ringsEarned}`, 148, 14);
    ctx.fillStyle = secs <= 5 ? '#ff4858' : '#38e8ff';
    ctx.fillText(`TIME ${secs}s`, 250, 14);
    if (this.shieldWon) {
      ctx.fillStyle = '#40ff90';
      ctx.fillText(`SHIELD:${this.shieldWon.toUpperCase()}`, 322, 14);
    }

    // 10. Bonus Clear Result Overlay
    if (this.clearing) {
      ctx.fillStyle = 'rgba(4, 10, 28, 0.78)';
      ctx.fillRect(86, 82, 252, 74);
      ctx.strokeStyle = '#ffd820';
      ctx.lineWidth = 2;
      ctx.strokeRect(86, 82, 252, 74);
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px "Courier New", monospace';
      ctx.fillStyle = '#ffd820';
      ctx.fillText('PINBALL BONUS CLEAR!', SCREEN_WIDTH / 2, 106);
      ctx.font = 'bold 10px "Courier New", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`RINGS +${this.ringsEarned}`, SCREEN_WIDTH / 2, 126);
      ctx.fillStyle = '#38e8ff';
      ctx.fillText(
        this.shieldWon ? `PRIZE: ${this.shieldWon.toUpperCase()} SHIELD!` : 'RETURNING TO STARPOST...',
        SCREEN_WIDTH / 2,
        144
      );
      ctx.textAlign = 'left';
    }
  }
}
