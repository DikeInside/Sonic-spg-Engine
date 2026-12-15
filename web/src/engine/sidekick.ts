import { SonicAnimator } from './animator';
import { PHYS, SensorDir } from './constants';
import { InputState, Player } from './player';
import { TerrainMap } from './terrain';

const INPUT_DELAY_FRAMES = 16;

/**
 * Authentic Sonic 2 / Sonic 3 AI Tails Sidekick + Co-op Flight Carry!
 * - Replays Sonic's inputs with a 16-frame delay
 * - Automatically nudges toward Sonic's X position when idle
 * - Respawns flying down from above in Helicopter Flight whenever separated (> 235px)
 * - Co-op Carry: hold UP + Jump while airborne (or jump under flying Tails) to grab Tails' feet
 *   and steer him in 8-second Helicopter Flight to reach high routes & Giant Rings!
 * - Never loses Sonic's rings or takes fatal damage
 */
export class TailsSidekick {
  readonly player: Player;
  readonly animator = new SonicAnimator();
  currentAnim: { sprite: string; frame: number } = { sprite: 'spr_tails_idle', frame: 0 };

  carryingLeader = false;
  private carryCooldown = 0;
  private inputQueue: InputState[] = [];
  private rescueFlying = false;
  private stuckTimer = 0;

  constructor(startX: number, startY: number) {
    this.player = new Player(startX - 24, startY, 'tails');
    this.player.dropDashEnabled = false;
  }

  reset(leaderX: number, leaderY: number): void {
    this.player.reset(leaderX - 24, leaderY, true);
    this.player.character = 'tails';
    this.animator.reset();
    this.inputQueue.length = 0;
    this.rescueFlying = false;
    this.carryingLeader = false;
    this.carryCooldown = 0;
    this.stuckTimer = 0;
    this.player.rescueRequested = false;
  }

  step(
    leader: Player,
    leaderInput: InputState,
    terrain: TerrainMap,
    actClear: boolean
  ): void {
    // Keep Tails invulnerable & never dead
    this.player.dead = false;
    this.player.hurt = false;
    this.player.events.length = 0;
    if (this.carryCooldown > 0) this.carryCooldown--;

    // Release carry if Sonic got hurt, died, or act cleared
    if (this.carryingLeader && (leader.dead || leader.hurt || !leader.carriedByTails || leader.objectControl || actClear)) {
      this.carryingLeader = false;
      this.player.carryingPartner = false;
      leader.carriedByTails = false;
      this.player.flying = false;
      this.carryCooldown = 45;
    }

    // Trigger Sonic 3 Co-op Flight Carry:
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
      !actClear
    ) {
      const distToFeet = Math.hypot(leader.x - this.player.x, leader.y - (this.player.y + 28));
      const assistGrab = leaderInput.up && leaderInput.jumpPressed;
      // Super Sonic flies on his own: CPU Tails (who mimics the double jump) must not snatch him mid-air
      const touchFlyingGrab =
        this.player.flying && distToFeet < 28 && leader.ysp >= -0.5 && !leader.isSuper && leader.superTransformTimer === 0;
      if (assistGrab || touchFlyingGrab) {
        if (Math.hypot(leader.x - this.player.x, leader.y - this.player.y) > 48) {
          this.player.x = leader.x;
          this.player.y = Math.max(24, leader.y - 31);
        }
        this.carryingLeader = true;
        this.player.carryingPartner = true;
        this.rescueFlying = false;
        leader.attachToTailsCarry();
        this.player.grounded = false;
        this.player.standingOnObject = false;
        this.player.rolling = false;
        this.player.jumping = false;
        this.player.flying = true;
        this.player.flyTimer = 480;
        this.player.flyTired = false;
        this.player.layer = leader.layer;
        this.player.facing = leader.facing;
        this.player.xsp = Math.max(-2.6, Math.min(2.6, leader.xsp * 0.65));
        this.player.ysp = -1.6;
        this.player.events.push('flight');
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
        this.carryCooldown = 45;
        leader.releaseFromTailsCarry(true);
        this.currentAnim = this.animator.update(this.player, actClear);
        return;
      }

      // Steer Tails horizontally
      if (leaderInput.left) {
        this.player.xsp = Math.max(-2.8, this.player.xsp - 0.14);
        this.player.facing = -1;
      } else if (leaderInput.right) {
        this.player.xsp = Math.min(2.8, this.player.xsp + 0.14);
        this.player.facing = 1;
      } else {
        this.player.xsp *= 0.94;
        if (Math.abs(this.player.xsp) < 0.05) this.player.xsp = 0;
      }

      // Helicopter lift stamina & vertical thrust
      if (this.player.flyTimer > 0) {
        this.player.flyTimer--;
      } else {
        this.player.flyTired = true;
      }
      if (!this.player.flyTired && leaderInput.jumpPressed) {
        this.player.ysp = Math.max(-2.5, this.player.ysp - 1.5);
        this.player.events.push('flight');
      }
      const grav = this.player.flyTired ? 0.085 : 0.045;
      const maxFall = this.player.flyTired ? 2.6 : 1.35;
      this.player.ysp = Math.min(maxFall, this.player.ysp + grav);

      // Periodic helicopter rotor SFX
      this.player.flySfxTick++;
      if (this.player.flySfxTick % 14 === 0) {
        this.player.events.push(this.player.flyTired ? 'flight_tired' : 'flight');
      }

      // Move Tails with basic ceiling & wall collision
      this.player.x = Math.max(16, Math.min(terrain.pixelWidth - 16, this.player.x + this.player.xsp));
      const wallDir = this.player.xsp >= 0 ? SensorDir.RIGHT : SensorDir.LEFT;
      if (Math.abs(this.player.xsp) > 0.05) {
        const wallProbe = terrain.castSensor(
          this.player.x + Math.sign(this.player.xsp) * PHYS.PUSH_RADIUS,
          this.player.y + 10,
          wallDir,
          this.player.layer,
          true
        );
        if (wallProbe.found && wallProbe.distance < 0) {
          this.player.x += Math.sign(this.player.xsp) * wallProbe.distance;
          this.player.xsp = 0;
        }
      }

      this.player.y = Math.max(24, this.player.y + this.player.ysp);
      if (this.player.ysp < 0) {
        const ceilProbe = terrain.castSensor(
          this.player.x,
          this.player.y - this.player.heightRadius,
          SensorDir.UP,
          this.player.layer,
          true
        );
        if (ceilProbe.found && ceilProbe.distance < 0) {
          this.player.y -= ceilProbe.distance;
          this.player.ysp = 0;
        }
      }

      // Lock Sonic's hands directly into Tails' hands (aligned to spr_tails_fly_carry + spr_sonic_grab origins!)
      leader.x = this.player.x;
      leader.y = this.player.y + 31;
      leader.xsp = this.player.xsp;
      leader.ysp = this.player.ysp;
      leader.gsp = this.player.xsp;
      leader.facing = this.player.facing;
      leader.layer = this.player.layer;

      // Land Sonic cleanly when descending onto floor!
      if (this.player.ysp > 0) {
        const floorProbe = terrain.castSensor(
          leader.x,
          leader.y + leader.heightRadius,
          SensorDir.DOWN,
          leader.layer,
          false
        );
        if (floorProbe.found && floorProbe.distance <= 0) {
          leader.y += floorProbe.distance;
          leader.grounded = true;
          leader.ysp = 0;
          leader.angle = floorProbe.angle;
          leader.releaseFromTailsCarry(false);
          this.carryingLeader = false;
          this.player.carryingPartner = false;
          this.player.flying = false;
          this.carryCooldown = 30;
        }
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

    // If far away or fallen into a pit, engage Sonic 2/3 Helicopter Rescue Flight!
    if (
      !this.rescueFlying &&
      (dist > 235 || this.player.y > terrain.pixelHeight - 8 || this.stuckTimer > 110 || this.player.rescueRequested)
    ) {
      this.rescueFlying = true;
      this.stuckTimer = 0;
      this.player.rescueRequested = false;
      if (dist > 340 || this.player.y > terrain.pixelHeight - 8) {
        this.player.x = leader.x - leader.facing * 56;
        this.player.y = Math.max(24, leader.y - 135);
      }
      this.player.grounded = false;
      this.player.standingOnObject = false;
      this.player.rolling = false;
      this.player.jumping = false;
      this.player.flying = true;
      this.player.flyTimer = 600;
      this.player.flyTired = false;
    }

    if (this.rescueFlying) {
      // Smoothly home in above Sonic's shoulder, then drop cleanly beside him!
      const targetX = leader.x - leader.facing * 26;
      const targetY = leader.y - 18;
      const tdx = targetX - this.player.x;
      const tdy = targetY - this.player.y;
      this.player.facing = tdx >= 0 ? 1 : -1;
      this.player.x += Math.max(-5.5, Math.min(5.5, tdx * 0.1));
      this.player.y += Math.max(-4.5, Math.min(4.5, tdy * 0.1));
      this.player.xsp = tdx * 0.1;
      this.player.ysp = tdy * 0.1;
      this.player.flying = true;
      this.player.flyTired = false;
      this.player.layer = leader.layer;

      if (Math.hypot(tdx, tdy) < 22) {
        this.rescueFlying = false;
        this.player.flying = false;
        this.player.xsp = leader.xsp * 0.5;
        this.player.ysp = 0;
      }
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
