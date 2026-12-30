import { InputState } from '../engine/player';
import {
  BINDABLE_ACTIONS,
  BindableAction,
  DEFAULT_BINDINGS,
  DEFAULT_PLAYER2_KEYS,
  KeyBindings,
  Player2Action,
  Player2Keys,
  cloneBindings,
  clonePlayer2Keys,
  heroBindingsBeside,
} from './accessibility';
import { KeyRepeat } from './keyRepeat';

export interface FullInputState extends InputState {
  leftPressed: boolean;
  rightPressed: boolean;
  upPressed: boolean;
  downPressed: boolean;
  startPressed: boolean;
  pausePressed: boolean;
  /** Tornare indietro nei menu: Esc, il tasto della pausa o B del gamepad (Start conferma). */
  backPressed: boolean;
  tabPressed: boolean;
  /** `L` key or the gamepad Select/Back button: open the Level Select. */
  levelSelectPressed: boolean;
  /**
   * Frecce per i menu (Milestone 8, punto 14): vere alla pressione e poi, se il tasto resta giù, ogni tanto
   * (vedi `KeyRepeat`). Il gioco usa le pressioni semplici.
   */
  leftRepeat: boolean;
  rightRepeat: boolean;
  upRepeat: boolean;
  downRepeat: boolean;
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
  private prevBack = false;
  private prevTab = false;
  private prevLevelSelect = false;
  /** Salto del secondo giocatore nel fotogramma prima (vedi `pollPlayer2`). */
  private prevJump2 = false;
  /** Ripetizione delle frecce tenute premute, per i menu: un passo a ogni `poll`, cioè a ogni fotogramma. */
  private repeat = { left: new KeyRepeat(), right: new KeyRepeat(), up: new KeyRepeat(), down: new KeyRepeat() };
  private touchState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    pause: false,
  };
  gamepadConnected = false;
  /** C'è un secondo gamepad: guida Tails quando lo si usa (vedi `pollPlayer2`). */
  secondGamepadConnected = false;
  /** Tasti per azione (rimappabili dalle Opzioni). Invio ed Esc restano fissi per i menu. */
  private bindings: KeyBindings = cloneBindings(DEFAULT_BINDINGS);
  private boundCodes = new Set<string>();
  /** Tasti di Tails e quelli che restano all'eroe quando la tastiera è divisa in due. */
  private player2Keys: Player2Keys = clonePlayer2Keys(DEFAULT_PLAYER2_KEYS);
  private heroBeside: KeyBindings = cloneBindings(DEFAULT_BINDINGS);
  /**
   * Si sta giocando in due: con la tastiera in due accesa i tasti di Tails non sono dell'eroe. Lo dice il gioco a ogni
   * passo (`main.ts`); nei menu e in pausa è falso, così ogni tasto serve a scegliere.
   */
  playingDuo = false;
  /** Tasti che Tails teneva giù quando la tastiera è tornata tutta all'eroe: finché non si alzano non scelgono nel menu. */
  private heldByTails = new Set<string>();
  private wasShared = false;
  /** Se impostato, il prossimo tasto premuto va qui (schermata TASTI) e non al gioco. */
  private captureNext?: (code: string) => void;
  /** Tasti appena catturati: finché restano premuti (ripetizione automatica) non vanno al gioco. */
  private heldSinceCapture = new Set<string>();

  onToggleDebug?: () => void;
  onToggleEditor?: () => void;
  onRespawn?: () => void;
  onToggleMute?: () => void;
  /** Tasto F o pulsante touch: deve partire dentro il gesto, quindi viene chiamato subito. */
  onToggleFullscreen?: () => void;
  onAnyKey?: () => void;

  constructor() {
    this.setBindings(this.bindings);
    window.addEventListener('keydown', (e) => {
      // Typing in an Editor Inspector field must not pause, mute, respawn or move the game.
      const tgt = e.target as HTMLElement | null;
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT' || tgt.isContentEditable)) {
        return;
      }
      if (this.captureNext) {
        e.preventDefault();
        // Tenere premuto il tasto che ha aperto l'attesa non conta come scelta.
        if (e.repeat) return;
        const cb = this.captureNext;
        this.captureNext = undefined;
        this.keys.clear();
        this.heldSinceCapture.add(e.code);
        cb(e.code);
        return;
      }
      if (this.heldSinceCapture.has(e.code)) {
        // Il tasto appena scelto è ancora giù: le ripetizioni non devono riaprire l'attesa o uscire.
        e.preventDefault();
        return;
      }
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Tab'].includes(e.code) || (plain && this.boundCodes.has(e.code))) {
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
        // Tenere premuto R non deve ripetere il respawn a raffica.
        if (!e.repeat) this.onRespawn?.();
        return;
      }
      if (e.code === 'KeyM') {
        this.onToggleMute?.();
        return;
      }
      if (e.code === 'KeyF' && !e.repeat) {
        this.onToggleFullscreen?.();
        return;
      }
      this.keys.add(e.code);
      this.onAnyKey?.();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.heldSinceCapture.delete(e.code);
      this.heldByTails.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.heldSinceCapture.clear();
      this.heldByTails.clear();
      this.clearTouchState();
    });

    this.bindTouchControls();
  }

  /** Tasti attuali per azione (copia). */
  getBindings(): KeyBindings {
    return cloneBindings(this.bindings);
  }

  setBindings(b: KeyBindings): void {
    this.bindings = cloneBindings(b);
    this.updateKeySets();
  }

  setPlayer2Keys(p2: Readonly<Player2Keys>): void {
    this.player2Keys = clonePlayer2Keys(p2);
    this.updateKeySets();
  }

  private updateKeySets(): void {
    this.heroBeside = heroBindingsBeside(this.bindings, this.player2Keys);
    this.boundCodes = new Set(BINDABLE_ACTIONS.flatMap((a) => this.bindings[a]));
    if (this.player2Keys.enabled) for (const c of Object.values(this.player2Keys.keys)) this.boundCodes.add(c);
  }

  /** La tastiera è divisa fra l'eroe e Tails in questo momento. */
  get keyboardShared(): boolean {
    return this.playingDuo && this.player2Keys.enabled;
  }

  /** Il prossimo tasto premuto (non ripetuto) chiama `cb` invece di muovere il gioco. */
  captureNextKey(cb: (code: string) => void): void {
    this.captureNext = cb;
  }

  cancelCapture(): void {
    this.captureNext = undefined;
  }

  get capturing(): boolean {
    return this.captureNext !== undefined;
  }

  private held(action: BindableAction): boolean {
    return (this.keyboardShared ? this.heroBeside : this.bindings)[action].some((code) => this.keys.has(code) && !this.heldByTails.has(code));
  }

  /** Quando si apre la pausa (o la partita finisce) i tasti ancora giù di Tails non passano al menu. */
  private trackShared(): void {
    const shared = this.keyboardShared;
    if (shared) this.heldByTails.clear();
    else if (this.wasShared) for (const c of Object.values(this.player2Keys.keys)) if (this.keys.has(c)) this.heldByTails.add(c);
    this.wasShared = shared;
  }

  private held2(action: Player2Action): boolean {
    return this.keyboardShared && this.keys.has(this.player2Keys.keys[action]);
  }

  /** Croce sullo schermo, senza i tasti: nell'editor sposta la vista (la tastiera la legge l'editor da sé). */
  get touchPad(): Readonly<{ left: boolean; right: boolean; up: boolean; down: boolean }> {
    return this.touchState;
  }

  private clearTouchState(): void {
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.up = false;
    this.touchState.down = false;
    this.touchState.jump = false;
    this.touchState.pause = false;
  }

  private bindTouchControls(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    window.addEventListener(
      'touchstart',
      () => {
        document.body.classList.add('touch-active');
        this.onAnyKey?.();
      },
      { passive: true, once: true }
    );

    const root = document.getElementById('touch-controls');
    if (!root) return;

    const dpadEl = root.querySelector<HTMLElement>('[data-touch="dpad"]');
    const jumpEl = root.querySelector<HTMLElement>('[data-touch="jump"]');
    const pauseEl = root.querySelector<HTMLElement>('[data-touch="pause"]');
    const fullscreenEl = root.querySelector<HTMLElement>('[data-fullscreen]');
    const within = (el: HTMLElement | null, node: EventTarget | null): boolean =>
      Boolean(el && node instanceof Node && el.contains(node));

    // Un dito che parte sulla croce continua a guidarla anche se scivola oltre il bordo.
    const dpadTouchIds = new Set<number>();

    const updateDpadFromPoint = (clientX: number, clientY: number) => {
      if (!dpadEl) return;
      const r = dpadEl.getBoundingClientRect();
      const nx = (clientX - (r.left + r.width / 2)) / (r.width / 2);
      const ny = (clientY - (r.top + r.height / 2)) / (r.height / 2);
      this.touchState.left = nx < -0.28;
      this.touchState.right = nx > 0.28;
      this.touchState.up = ny < -0.35;
      this.touchState.down = ny > 0.35;
    };

    const syncTouches = (touches: TouchList) => {
      this.clearTouchState();
      let fullscreenHeld = false;
      for (let i = 0; i < touches.length; i++) {
        const t = touches[i];
        if (dpadTouchIds.has(t.identifier)) {
          updateDpadFromPoint(t.clientX, t.clientY);
          continue;
        }
        const target = document.elementFromPoint(t.clientX, t.clientY);
        if (within(dpadEl, target)) {
          updateDpadFromPoint(t.clientX, t.clientY);
        } else if (within(jumpEl, target)) {
          this.touchState.jump = true;
        } else if (within(pauseEl, target)) {
          this.touchState.pause = true;
        } else if (within(fullscreenEl, target)) {
          fullscreenHeld = true;
        }
      }
      dpadEl?.classList.toggle(
        'pressed',
        this.touchState.left || this.touchState.right || this.touchState.up || this.touchState.down
      );
      jumpEl?.classList.toggle('pressed', this.touchState.jump);
      pauseEl?.classList.toggle('pressed', this.touchState.pause);
      fullscreenEl?.classList.toggle('pressed', fullscreenHeld);
    };

    const releaseTouches = (changed: TouchList) => {
      for (let i = 0; i < changed.length; i++) dpadTouchIds.delete(changed[i].identifier);
    };

    root.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        this.onAnyKey?.();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (within(dpadEl, document.elementFromPoint(t.clientX, t.clientY))) {
            dpadTouchIds.add(t.identifier);
          }
        }
        syncTouches(e.touches);
      },
      { passive: false }
    );
    root.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        syncTouches(e.touches);
      },
      { passive: false }
    );
    root.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        // Il preventDefault sopprime il click: lo schermo intero parte qui, dentro il tocco.
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (
            within(fullscreenEl, t.target) &&
            within(fullscreenEl, document.elementFromPoint(t.clientX, t.clientY))
          ) {
            this.onToggleFullscreen?.();
            break;
          }
        }
        releaseTouches(e.changedTouches);
        syncTouches(e.touches);
      },
      { passive: false }
    );
    root.addEventListener(
      'touchcancel',
      (e) => {
        e.preventDefault();
        releaseTouches(e.changedTouches);
        syncTouches(e.touches);
      },
      { passive: false }
    );
  }

  poll(): FullInputState {
    this.trackShared();
    let left = this.held('left') || this.touchState.left;
    let right = this.held('right') || this.touchState.right;
    let up = this.held('up') || this.touchState.up;
    let down = this.held('down') || this.touchState.down;
    let jumpHeld = this.held('jump') || this.touchState.jump;
    let startHeld = this.keys.has('Enter') || this.keys.has('NumpadEnter') || jumpHeld;
    let pauseHeld = this.keys.has('Escape') || this.held('pause') || this.touchState.pause;
    const tabHeld = this.keys.has('Tab') || this.keys.has('KeyT');
    let levelSelectHeld = this.keys.has('KeyL');
    // Nei menu: Esc, il tasto della pausa o B del gamepad. Start del gamepad conferma, non torna indietro
    let backHeld = pauseHeld;

    // Senza `navigator` (Node 20, nei test della CI) non ci sono gamepad
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    let activePad = false;
    // Il primo gamepad collegato è dell'eroe; il secondo guida Tails (`pollPlayer2`)
    for (const pad of pads) {
      if (!pad) continue;
      if (activePad) break;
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
        if (pad.buttons[1]?.pressed) backHeld = true;
        this.onAnyKey?.();
      }
      if (pad.buttons[8]?.pressed) {
        levelSelectHeld = true;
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
    const backPressed = backHeld && !this.prevBack;
    const tabPressed = tabHeld && !this.prevTab;
    const levelSelectPressed = levelSelectHeld && !this.prevLevelSelect;
    const leftRepeat = this.repeat.left.step(left);
    const rightRepeat = this.repeat.right.step(right);
    const upRepeat = this.repeat.up.step(up);
    const downRepeat = this.repeat.down.step(down);

    this.prevJump = jumpHeld;
    this.prevLeft = left;
    this.prevRight = right;
    this.prevUp = up;
    this.prevDown = down;
    this.prevStart = startHeld;
    this.prevPause = pauseHeld;
    this.prevBack = backHeld;
    this.prevTab = tabHeld;
    this.prevLevelSelect = levelSelectHeld;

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
      backPressed,
      tabPressed,
      levelSelectPressed,
      leftRepeat,
      rightRepeat,
      upRepeat,
      downRepeat,
    };
  }

  /**
   * Comandi del secondo giocatore: il secondo gamepad collegato (il primo è dell'eroe), con croce o levetta e i quattro
   * pulsanti del salto come per l'eroe, e i tasti di Tails se la tastiera è divisa in due. Va chiamato una volta per
   * fotogramma di gioco, come `poll`: la pressione del salto si conta rispetto alla chiamata prima.
   */
  pollPlayer2(): InputState {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    let seen = 0;
    let pad: Gamepad | null = null;
    for (const p of pads) {
      if (!p) continue;
      seen++;
      if (seen === 2) {
        pad = p;
        break;
      }
    }
    this.secondGamepadConnected = pad !== null;
    const axX = pad?.axes[0] ?? 0;
    const axY = pad?.axes[1] ?? 0;
    const button = (b: number) => pad?.buttons[b]?.pressed === true;
    const jumpHeld = [0, 1, 2, 3].some(button) || this.held2('jump');
    const out: InputState = {
      left: axX < -0.35 || button(14) || this.held2('left'),
      right: axX > 0.35 || button(15) || this.held2('right'),
      up: axY < -0.35 || button(12) || this.held2('up'),
      down: axY > 0.35 || button(13) || this.held2('down'),
      jumpHeld,
      jumpPressed: jumpHeld && !this.prevJump2,
    };
    this.prevJump2 = jumpHeld;
    return out;
  }
}
