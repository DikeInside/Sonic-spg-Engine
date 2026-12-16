import { CharacterId, Player } from './player';

export type SonicAnimName = string;

interface AnimSpec {
  frames: number;
  loopStart: number;
  baseDuration: number;
}

const BASE_SPECS: Record<string, AnimSpec> = {
  idle: { frames: 1, loopStart: 0, baseDuration: 60 },
  wait: { frames: 12, loopStart: 4, baseDuration: 8 },
  look_up: { frames: 2, loopStart: 1, baseDuration: 6 },
  duck: { frames: 2, loopStart: 1, baseDuration: 6 },
  push: { frames: 4, loopStart: 0, baseDuration: 12 },
  balance: { frames: 4, loopStart: 0, baseDuration: 8 },
  balance_panic: { frames: 4, loopStart: 0, baseDuration: 5 },
  walk: { frames: 8, loopStart: 0, baseDuration: 8 },
  run: { frames: 4, loopStart: 0, baseDuration: 4 },
  dash: { frames: 4, loopStart: 0, baseDuration: 2 },
  skid: { frames: 4, loopStart: 2, baseDuration: 4 },
  spin: { frames: 8, loopStart: 0, baseDuration: 3 },
  spin_dash: { frames: 10, loopStart: 0, baseDuration: 2 },
  bounce: { frames: 1, loopStart: 0, baseDuration: 10 },
  hurt: { frames: 2, loopStart: 0, baseDuration: 8 },
  death: { frames: 1, loopStart: 0, baseDuration: 60 },
  drown: { frames: 1, loopStart: 0, baseDuration: 60 },
  breathe: { frames: 1, loopStart: 0, baseDuration: 30 },
  act_clear: { frames: 4, loopStart: 2, baseDuration: 8 },
  // Tails Flight & Co-op Carry
  fly: { frames: 1, loopStart: 0, baseDuration: 8 },
  fly_tired: { frames: 2, loopStart: 0, baseDuration: 8 },
  fly_carry: { frames: 2, loopStart: 0, baseDuration: 8 },
  fly_carry_tired: { frames: 2, loopStart: 0, baseDuration: 8 },
  grab: { frames: 2, loopStart: 0, baseDuration: 12 },
  // Knuckles Glide & Climb
  glide: { frames: 3, loopStart: 0, baseDuration: 6 },
  glide_fall: { frames: 2, loopStart: 1, baseDuration: 6 },
  slide: { frames: 2, loopStart: 1, baseDuration: 6 },
  climb: { frames: 6, loopStart: 0, baseDuration: 6 },
  climb_ledge: { frames: 3, loopStart: 2, baseDuration: 5 },
  // Sonic Mania Drop Dash & Super Sonic Transform / Flight
  dropdash: { frames: 16, loopStart: 0, baseDuration: 1 },
  transform: { frames: 13, loopStart: 10, baseDuration: 3 },
  super_fly: { frames: 2, loopStart: 0, baseDuration: 2 },
};

const SUPER_SPEC_OVERRIDES: Partial<Record<string, AnimSpec>> = {
  idle: { frames: 4, loopStart: 0, baseDuration: 6 },
  wait: { frames: 4, loopStart: 0, baseDuration: 6 },
  balance: { frames: 8, loopStart: 0, baseDuration: 6 },
  balance_panic: { frames: 8, loopStart: 0, baseDuration: 4 },
  run: { frames: 2, loopStart: 0, baseDuration: 3 },
  dash: { frames: 2, loopStart: 0, baseDuration: 2 },
};

/**
 * Multi-character 1:1 Sonic 3 & Knuckles Animation State Machine (Sonic, Super Sonic, Tails, Knuckles!)
 */
export class SonicAnimator {
  currentKey = 'idle';
  currentChar: CharacterId = 'sonic';
  frame = 0;
  timer = 0;

  reset(): void {
    this.currentKey = 'idle';
    this.frame = 0;
    this.timer = 0;
  }

  private resolveSprite(char: CharacterId, key: string, isSuper = false): string {
    if (char === 'sonic' && isSuper) {
      if (key === 'idle' || key === 'wait') return 'spr_sonic_idle_super';
      if (key === 'walk') return 'spr_sonic_walk_super';
      if (key === 'run' || key === 'dash' || key === 'super_fly') return 'spr_sonic_dash_super';
      if (key === 'duck') return 'spr_sonic_duck_super';
      if (key === 'push') return 'spr_sonic_push_super';
      if (key === 'balance' || key === 'balance_panic') return 'spr_sonic_balance_super';
    }
    if (char === 'knuckles' && key === 'dash') return 'spr_knuckles_run';
    if (char === 'tails' && key === 'drown') return 'spr_tails_death';
    if (char !== 'sonic' && key === 'grab') return `spr_${char}_bounce`;
    if (char !== 'sonic' && key === 'balance_panic') return `spr_${char}_balance`;
    if (char !== 'sonic' && key === 'dropdash') return `spr_${char}_spin`;
    return `spr_${char}_${key}`;
  }

  private getSpec(player: Player, key: string): AnimSpec {
    if (player.character === 'sonic' && player.isSuper) {
      const ov = SUPER_SPEC_OVERRIDES[key];
      if (ov) return ov;
    }
    return BASE_SPECS[key] ?? BASE_SPECS.idle;
  }

  update(player: Player, actClear: boolean): { sprite: string; frame: number } {
    const targetKey = this.pickKey(player, actClear);

    if (targetKey !== this.currentKey || player.character !== this.currentChar) {
      const isLoco = (k: string) => k === 'walk' || k === 'run' || k === 'dash';
      if (isLoco(targetKey) && isLoco(this.currentKey) && player.character === this.currentChar) {
        this.frame = this.frame % this.getSpec(player, targetKey).frames;
      } else {
        this.frame = 0;
      }
      this.currentKey = targetKey;
      this.currentChar = player.character;
      this.timer = 0;
    }

    const spec = this.getSpec(player, this.currentKey);
    const duration = this.getFrameDuration(player, this.currentKey, spec);

    if (this.currentKey === 'climb' && !player.climbMoving) {
      return { sprite: this.resolveSprite(player.character, this.currentKey, player.isSuper), frame: this.frame };
    }

    this.timer++;
    if (this.timer >= duration) {
      this.timer = 0;
      this.frame++;
      if (this.frame >= spec.frames) {
        this.frame = spec.loopStart;
      }
    }

    return { sprite: this.resolveSprite(player.character, this.currentKey, player.isSuper), frame: this.frame };
  }

  private pickKey(player: Player, actClear: boolean): string {
    if (player.dead) return player.drowned ? 'drown' : 'death';
    if (player.superTransformTimer > 0) return 'transform';
    if (player.hurt) return 'hurt';
    if (player.breatheTimer > 0) return 'breathe';
    if (player.superFlying) return 'super_fly';
    if (player.climbLedgeTimer > 0) return 'climb_ledge';
    if (player.climbing) return 'climb';
    if (player.flying) {
      if (player.carryingPartner) {
        return player.flyTired ? 'fly_carry_tired' : 'fly_carry';
      }
      return player.flyTired ? 'fly_tired' : 'fly';
    }
    if (player.gliding) return 'glide';
    if (player.glideFalling) return 'glide_fall';
    if (player.glideSliding) return 'slide';

    if (actClear && player.grounded && Math.abs(player.gsp) < 0.2) {
      return 'act_clear';
    }
    if (player.spindashing) return 'spin_dash';
    if (player.peelOutCharging) return player.peelOutCharge >= 16 ? 'dash' : 'run';
    if (player.carriedByTails || player.vineHold || player.objectHang) return 'grab';
    if (player.dropDashReady && !player.grounded) return 'dropdash';
    if (player.rolling || player.jumping) return 'spin';
    if (player.springing && player.ysp < 0) return 'bounce';

    if (!player.grounded) {
      const airSpd = Math.abs(player.xsp);
      if (airSpd >= 10) return 'dash';
      if (airSpd >= 6) return 'run';
      return 'walk';
    }

    if (player.skidding) return 'skid';
    if (player.crouching) return 'duck';
    if (player.lookingUp) return 'look_up';
    if (player.pushing) return 'push';
    if (player.balancing === 2) return 'balance_panic';
    if (player.balancing === 1) return 'balance';

    const absGsp = Math.abs(player.gsp);
    if (absGsp >= 0.05) {
      if (absGsp >= 10.0) return 'dash';
      if (absGsp >= 6.0) return 'run';
      return 'walk';
    }

    if (player.idleTimer >= 180) return 'wait';
    return 'idle';
  }

  private getFrameDuration(player: Player, key: string, spec: AnimSpec): number {
    const absSpd = player.grounded ? Math.abs(player.gsp) : Math.abs(player.xsp);
    if (key === 'walk' || key === 'run' || key === 'dash') {
      return Math.max(1, Math.floor(8 - absSpd)) + 1;
    }
    if (key === 'spin') {
      return Math.max(1, Math.floor(4 - absSpd * 0.4)) + 1;
    }
    if (key === 'spin_dash') {
      return Math.max(1, 3 - Math.floor(player.spindashRev / 4));
    }
    return spec.baseDuration;
  }
}
