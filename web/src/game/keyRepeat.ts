/**
 * Ripetizione del tasto tenuto premuto nei menu (Milestone 8, punto 14): scatta alla pressione, poi, se il tasto resta
 * giù, dopo `delay` fotogrammi una volta ogni `interval`. Il gioco usa ancora le pressioni semplici; i menu usano questa.
 */
export const MENU_REPEAT_DELAY = 20;
export const MENU_REPEAT_INTERVAL = 6;

export class KeyRepeat {
  private heldFrames = 0;

  constructor(
    readonly delay = MENU_REPEAT_DELAY,
    readonly interval = MENU_REPEAT_INTERVAL
  ) {}

  /** Un fotogramma: true quando il menu deve fare un passo. */
  step(held: boolean): boolean {
    if (!held) {
      this.heldFrames = 0;
      return false;
    }
    this.heldFrames++;
    if (this.heldFrames === 1) return true;
    const past = this.heldFrames - 1 - this.delay;
    return past >= 0 && past % this.interval === 0;
  }

  reset(): void {
    this.heldFrames = 0;
  }
}
