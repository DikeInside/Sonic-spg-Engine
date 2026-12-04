import { InputState } from '../engine/player';

export interface FullInputState extends InputState {
  leftPressed: boolean;
  rightPressed: boolean;
  upPressed: boolean;
  downPressed: boolean;
  startPressed: boolean;
  pausePressed: boolean;
}

export class InputManager {
  private keys = new Set<string>();
  private prevJump = false;
  private prevLeft = false;
  private prevRight = false;
  private prevUp = false;
  private prevDown = false;
  private prevStart = false;
  private prevPause = false;
  gamepadConnected = false;

  onToggleDebug?: () => void;
  onToggleEditor?: () => void;
  onRespawn?: () => void;
  onToggleMute?: () => void;
  onAnyKey?: () => void;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'F1') {
        e.preventDefault();
        this.onToggleDebug?.();
        return;
      }
      if (e.code === 'F2') {
        e.preventDefault();
        this.onToggleEditor?.();
        return;
      }
      if (e.code === 'KeyR') {
        this.onRespawn?.();
        return;
      }
      if (e.code === 'KeyM') {
        this.onToggleMute?.();
        return;
      }
      this.keys.add(e.code);
      this.onAnyKey?.();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
    });
  }

  poll(): FullInputState {
    let left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    let right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    let up = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    let down = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    let jumpHeld =
      this.keys.has('Space') ||
      this.keys.has('KeyZ') ||
      this.keys.has('KeyX') ||
      this.keys.has('KeyK') ||
      this.keys.has('KeyJ');
    let startHeld = this.keys.has('Enter') || jumpHeld;
    let pauseHeld = this.keys.has('Escape') || this.keys.has('KeyP');

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let activePad = false;
    for (const pad of pads) {
      if (!pad) continue;
      activePad = true;
      const axX = pad.axes[0] ?? 0;
      const axY = pad.axes[1] ?? 0;
      if (axX < -0.35 || pad.buttons[14]?.pressed) left = true;
      if (axX > 0.35 || pad.buttons[15]?.pressed) right = true;
      if (axY < -0.35 || pad.buttons[12]?.pressed) up = true;
      if (axY > 0.35 || pad.buttons[13]?.pressed) down = true;
      if (
        pad.buttons[0]?.pressed ||
        pad.buttons[1]?.pressed ||
        pad.buttons[2]?.pressed ||
        pad.buttons[3]?.pressed
      ) {
        jumpHeld = true;
        startHeld = true;
        this.onAnyKey?.();
      }
      if (pad.buttons[9]?.pressed) {
        startHeld = true;
        pauseHeld = true;
        this.onAnyKey?.();
      }
    }
    this.gamepadConnected = activePad;

    const jumpPressed = jumpHeld && !this.prevJump;
    const leftPressed = left && !this.prevLeft;
    const rightPressed = right && !this.prevRight;
    const upPressed = up && !this.prevUp;
    const downPressed = down && !this.prevDown;
    const startPressed = startHeld && !this.prevStart;
    const pausePressed = pauseHeld && !this.prevPause;

    this.prevJump = jumpHeld;
    this.prevLeft = left;
    this.prevRight = right;
    this.prevUp = up;
    this.prevDown = down;
    this.prevStart = startHeld;
    this.prevPause = pauseHeld;

    return {
      left,
      right,
      up,
      down,
      jumpHeld,
      jumpPressed,
      leftPressed,
      rightPressed,
      upPressed,
      downPressed,
      startPressed,
      pausePressed,
    };
  }
}
