/**
 * Numeri pseudocasuali con seme (algoritmo mulberry32): con lo stesso seme la sequenza è sempre la stessa, così una
 * partita si può rifare identica (regola del determinismo in AGENTS.md). Nel motore e negli oggetti si usa questo al
 * posto di `Math.random`.
 */
export class SeededRandom {
  private state: number;

  constructor(seed = 1) {
    this.state = seed >>> 0;
  }

  /** Riparte dal seme dato: da qui la sequenza è quella di `new SeededRandom(seed)`. */
  reseed(seed: number): void {
    this.state = seed >>> 0;
  }

  /** Un numero in [0, 1), come `Math.random()`. */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
