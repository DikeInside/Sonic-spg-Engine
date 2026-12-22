import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  FORTRESS_WIDE,
  JUNGLE_ROOTS,
  MASONRY_STYLES,
  ZONE_BIOMES,
  ZONE_PALETTES,
  drawMasonryBlock,
  masonryPlan,
  panelPlan,
  registerZoneArt,
  zoneSpriteNames,
  type MasonryBiome,
  type MasonryBlock,
  type ZoneBiome,
} from '../src/gfx/zoneArt';
import { drawFoundryBrick, foundryPlan, registerFoundryArt, type FoundryBrick } from '../src/gfx/foundryArt';
import { drawNebula } from '../src/gfx/zoneBackdrop';

/** Canvas finto: capisce solo fillStyle e fillRect, che è tutto ciò che usa la pixel art delle Zone. 0 = mai disegnato. */
class FakeCanvas {
  width = 0;
  height = 0;
  px: Uint32Array = new Uint32Array(0);
  /** Ha usato colori semitrasparenti (rgba): le texture del terreno non devono. */
  translucent = false;
  getContext() {
    this.px = new Uint32Array(this.width * this.height);
    let fill = 0;
    const canvas = this;
    return {
      imageSmoothingEnabled: false,
      set fillStyle(v: string) {
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          fill = color(v);
        } else {
          canvas.translucent = true;
          const [r, g, b] = (v.match(/\d+/g) ?? ['0', '0', '0']).map(Number);
          fill = (0x80000000 | (r << 16) | (g << 8) | b) >>> 0;
        }
      },
      fillRect(x: number, y: number, w: number, h: number) {
        for (let yy = Math.max(0, y); yy < Math.min(canvas.height, y + h); yy++) {
          for (let xx = Math.max(0, x); xx < Math.min(canvas.width, x + w); xx++) canvas.px[yy * canvas.width + xx] = fill;
        }
      },
    };
  }
}

const color = (hex: string) => (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0;

const TEX: Record<string, FakeCanvas> = {};

beforeAll(() => {
  (globalThis as { document?: unknown }).document = { createElement: () => new FakeCanvas() };
  const keep = new Set(ZONE_BIOMES.map((b) => zoneSpriteNames(b).stone));
  // Gli sfondi usano anche rgba: qui servono solo le texture del terreno.
  registerZoneArt({
    registerCanvas: (name, canvas) => {
      if (keep.has(name)) TEX[name] = canvas as unknown as FakeCanvas;
    },
  });
  registerFoundryArt({
    registerCanvas: (name: string, canvas: unknown) => {
      if (name === 'foundry_stone_128') TEX[name] = canvas as FakeCanvas;
    },
  } as unknown as Parameters<typeof registerFoundryArt>[0]);
});

afterAll(() => {
  delete (globalThis as { document?: unknown }).document;
});

const stone = (b: ZoneBiome) => TEX[zoneSpriteNames(b).stone];
const MASONRY = Object.keys(MASONRY_STYLES) as MasonryBiome[];
const PANELS = ['neon', 'fortress'] as const;

/** Contenuto del riquadro `size`x`size` alla colonna cx e riga cy, come chiave confrontabile. */
function cell(c: FakeCanvas, cx: number, cy: number, size: number): string {
  const out: number[] = [];
  for (let y = cy * size; y < (cy + 1) * size; y++) for (let x = cx * size; x < (cx + 1) * size; x++) out.push(c.px[y * c.width + x]);
  return out.join(',');
}

/** Distanza fra due colonne sulla texture che si ripete ogni 128 px. */
const wrapDist = (a: number, b: number) => {
  const d = (((a - b) % 128) + 128) % 128;
  return Math.min(d, 128 - d);
};

/** Quanti px orizzontali hanno in comune due blocchi, sulla texture che si ripete. */
const overlap = (a: MasonryBlock, b: MasonryBlock) =>
  Math.max(...[-128, 0, 128].map((o) => Math.min(a.x + a.w, b.x + o + b.w) - Math.max(a.x, b.x + o)));

const rowsOf = (plan: MasonryBlock[]) => [0, 32, 64, 96].map((y) => plan.filter((b) => b.y === y).sort((a, b) => a.x - b.x));

/** Un blocco disegnato da solo, su un canvas largo 256 (nessuna copia che rientra). */
function lone(b: MasonryBiome, blk: MasonryBlock): FakeCanvas {
  const c = new FakeCanvas();
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext();
  drawMasonryBlock(ctx as unknown as CanvasRenderingContext2D, b, blk);
  return c;
}

describe('Terreno delle Zone 4-8', () => {
  it('è una texture 128x128 a colori pieni', () => {
    for (const b of ZONE_BIOMES) {
      const c = stone(b);
      expect(c, b).toBeDefined();
      expect([c.width, c.height], b).toEqual([128, 128]);
      expect(c.translucent, b).toBe(false);
    }
  });

  it('non è carta da parati: dei 64 riquadri da 16 px almeno 24 sono diversi', () => {
    // Prima erano 12-16: la stessa manciata di blocchi ripetuta a griglia.
    for (const b of ZONE_BIOMES) {
      const keys = new Set<string>();
      for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) keys.add(cell(stone(b), cx, cy, 16));
      expect(keys.size, b).toBeGreaterThanOrEqual(24);
    }
  });

  it('usa al massimo 15 colori, come una riga di palette del Mega Drive', () => {
    for (const b of ZONE_BIOMES) expect(new Set(stone(b).px).size, b).toBeLessThanOrEqual(15);
  });

  it('è uguale a ogni avvio', () => {
    const first = Object.fromEntries(ZONE_BIOMES.map((b) => [b, Array.from(stone(b).px)]));
    registerZoneArt({
      registerCanvas: (name, canvas) => {
        const b = ZONE_BIOMES.find((z) => zoneSpriteNames(z).stone === name);
        if (b) expect(Array.from((canvas as unknown as FakeCanvas).px), b).toEqual(first[b]);
      },
    });
  });
});

describe('Murature (ghiaccio, giungla, deserto)', () => {
  it('ogni fila copre i 128 px senza buchi né sovrapposizioni, con blocchi di larghezze diverse', () => {
    for (const b of MASONRY) {
      for (const row of rowsOf(masonryPlan(b))) {
        expect(row.reduce((s, k) => s + k.w, 0), b).toBe(128);
        // Ordinati per x, ogni blocco finisce dove comincia il successivo (l'ultimo rientra sul primo)
        row.forEach((k, i) => expect((k.x + k.w) % 128, `${b} y${k.y}`).toBe(row[(i + 1) % row.length].x));
        expect(new Set(row.map((k) => k.w)).size, `${b} y${row[0].y}`).toBeGreaterThan(1);
      }
    }
  });

  it('i giunti verticali di due file vicine non si allineano, anche fra l\'ultima fila e la prima', () => {
    for (const b of MASONRY) {
      const rows = rowsOf(masonryPlan(b));
      rows.forEach((row, i) => {
        const next = rows[(i + 1) % 4];
        for (const a of row) for (const n of next) expect(wrapDist(a.x, n.x), `${b} giunti a x${a.x} e x${n.x}`).toBeGreaterThanOrEqual(8);
      });
    }
  });

  it('due file a 64 px di distanza non sono copie: stesso tipo al massimo su metà delle colonne, anche spostandole di 8 px', () => {
    // Misura scritta qui, non presa dal modulo: colonna per colonna, il tipo del blocco che la copre.
    const kindAt = (row: MasonryBlock[], x: number) => row.find((k) => (((x - k.x) % 128) + 128) % 128 < k.w)!.kind;
    for (const b of MASONRY) {
      const rows = rowsOf(masonryPlan(b));
      for (const [i, j] of [[0, 2], [1, 3]]) {
        for (const shift of [-8, 0, 8]) {
          let same = 0;
          for (let x = 0; x < 128; x++) if (kindAt(rows[i], x) === kindAt(rows[j], x + shift)) same++;
          expect(same, `${b} file ${i} e ${j}, spostamento ${shift}`).toBeLessThanOrEqual(64);
        }
      }
    }
  });

  // Tipi con un motivo al centro, scritti qui: giungla rilievo, spirale e rosone; deserto cartiglio; ghiaccio cristallo
  const MEDALLIONS: Record<string, number[]> = { jungle: [1, 2, 4], desert: [1], ice: [2] };
  const stackedMedallions = (b: string, plan: MasonryBlock[]) => {
    const rows = rowsOf(plan);
    const found: string[] = [];
    for (const [i, j] of [[0, 2], [1, 3]]) {
      for (const a of rows[i].filter((k) => MEDALLIONS[b].includes(k.kind))) {
        for (const c of rows[j].filter((k) => MEDALLIONS[b].includes(k.kind))) {
          if (wrapDist(a.x + a.w / 2, c.x + c.w / 2) <= 12) found.push(`x${a.x + a.w / 2} (fila ${i}) e x${c.x + c.w / 2} (fila ${j})`);
        }
      }
    }
    return found;
  };

  it('due file più in là i medaglioni (spirali, rilievi, rosoni, cartigli) non si incolonnano', () => {
    for (const b of MASONRY) expect(stackedMedallions(b, masonryPlan(b)), b).toEqual([]);
  });

  it('le regole del piano valgono anche con altri semi, non solo per caso su quello del gioco', () => {
    const kindAt = (row: MasonryBlock[], x: number) => row.find((k) => (((x - k.x) % 128) + 128) % 128 < k.w)!.kind;
    for (const b of MASONRY) {
      for (let s = 1; s <= 8; s++) {
        const plan = masonryPlan(b, s * 104729);
        const rows = rowsOf(plan);
        const where = `${b} seme ${s * 104729}`;
        expect(stackedMedallions(b, plan), where).toEqual([]);
        expect(new Set(plan.map((k) => k.kind)).size, where).toBe(MASONRY_STYLES[b].kinds);
        for (const [i, j] of [[0, 2], [1, 3]]) {
          for (const shift of [-8, 0, 8]) {
            let same = 0;
            for (let x = 0; x < 128; x++) if (kindAt(rows[i], x) === kindAt(rows[j], x + shift)) same++;
            expect(same, `${where} file ${i} e ${j}`).toBeLessThanOrEqual(64);
          }
        }
        rows.forEach((row, i) => {
          const next = rows[(i + 1) % 4];
          row.forEach((k, j) => {
            expect(k.kind, `${where} x${k.x} y${k.y} col vicino a destra`).not.toBe(row[(j + 1) % row.length].kind);
            for (const n of next) {
              expect(wrapDist(k.x, n.x), `${where} giunti a x${k.x} e x${n.x}`).toBeGreaterThanOrEqual(8);
              if (overlap(k, n) >= 8) expect(k.kind, `${where} x${k.x} y${k.y} col blocco sotto`).not.toBe(n.kind);
            }
          });
        });
        // Geroglifici a turno: nessuno si ripete prima che siano comparsi tutti
        if (b === 'desert') {
          const glyphs = plan.filter((k) => k.kind === 1).map((k) => k.variant);
          const count = [0, 1, 2, 3].map((g) => glyphs.filter((v) => v === g).length);
          if (glyphs.length >= 4) expect(Math.min(...count), where).toBeGreaterThan(0);
          expect(Math.max(...count), where).toBeLessThanOrEqual(Math.ceil(glyphs.length / 4));
        }
      }
    }
  });

  it('nessuna catena di giunti a 8 px o meno attraversa le 4 file (sarebbe una crepa verticale)', () => {
    for (const b of MASONRY) {
      const joints = rowsOf(masonryPlan(b)).map((row) => row.map((k) => k.x));
      // Da ogni giunto si scende di fila in fila, passando solo per giunti a 8 px o meno dal precedente
      const reach = (row: number, x: number, depth: number): number => {
        if (depth === 4) return depth;
        const next = joints[(row + 1) % 4].filter((n) => wrapDist(n, x) <= 8);
        return Math.max(depth, ...next.map((n) => reach((row + 1) % 4, n, depth + 1)));
      };
      joints.forEach((row, i) => {
        for (const x of row) expect(reach(i, x, 1), `${b}: catena dal giunto x${x} della fila ${i}`).toBeLessThan(4);
      });
    }
  });

  it('due file a 64 px di distanza non si ripetono neanche spostate: al massimo il 60% delle colonne a qualunque spostamento', () => {
    const kindAt = (row: MasonryBlock[], x: number) => row.find((k) => (((x - k.x) % 128) + 128) % 128 < k.w)!.kind;
    for (const b of MASONRY) {
      const rows = rowsOf(masonryPlan(b));
      for (const [i, j] of [[0, 2], [1, 3]]) {
        for (let shift = 0; shift < 128; shift += 8) {
          let same = 0;
          for (let x = 0; x < 128; x++) if (kindAt(rows[i], x) === kindAt(rows[j], x + shift)) same++;
          expect(same, `${b} file ${i} e ${j}, spostamento ${shift}`).toBeLessThanOrEqual(Math.floor(128 * 0.6));
        }
      }
    }
  });

  it('il cristallo del ghiaccio è disegnato al centro del blocco, dove lo misura la regola dei medaglioni', () => {
    const accent = color(ZONE_PALETTES.ice.accent);
    for (const w of new Set(MASONRY_STYLES.ice.widths)) {
      if (!MASONRY_STYLES.ice.fits(2, 0, w)) continue;
      for (let seed = 1; seed <= 10; seed++) {
        const c = lone('ice', { x: 0, y: 32, w, h: 32, kind: 2, seed: seed * 7919, variant: 0 });
        let min = Infinity;
        let max = -Infinity;
        for (let y = 32; y < 64; y++) for (let x = 0; x < w; x++) if (c.px[y * c.width + x] === accent) [min, max] = [Math.min(min, x), Math.max(max, x)];
        expect(Math.abs((min + max + 1) / 2 - w / 2), `largo ${w} seme ${seed * 7919}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('nelle file vicine al massimo un medaglione sta sopra un altro', () => {
    for (const b of MASONRY) {
      const rows = rowsOf(masonryPlan(b));
      const stacked: string[] = [];
      rows.forEach((row, i) => {
        for (const a of row.filter((k) => MEDALLIONS[b].includes(k.kind))) {
          for (const c of rows[(i + 1) % 4].filter((k) => MEDALLIONS[b].includes(k.kind))) {
            if (wrapDist(a.x + a.w / 2, c.x + c.w / 2) <= 12) stacked.push(`x${a.x + a.w / 2} fila ${i}`);
          }
        }
      });
      expect(stacked.length, `${b}: ${stacked.join(', ')}`).toBeLessThanOrEqual(1);
    }
  });

  it('nel deserto i cartigli mostrano tutti e quattro i geroglifici, a turno', () => {
    const glyphs = masonryPlan('desert').filter((k) => k.kind === 1).map((k) => k.variant);
    expect(glyphs.length).toBeGreaterThanOrEqual(4);
    expect(new Set(glyphs).size).toBe(4);
    const count = [0, 1, 2, 3].map((g) => glyphs.filter((v) => v === g).length);
    expect(Math.max(...count) - Math.min(...count)).toBeLessThanOrEqual(1);
  });

  it('un blocco non è dello stesso tipo del vicino di lato, sopra o sotto, neanche oltre il bordo', () => {
    for (const b of MASONRY) {
      const rows = rowsOf(masonryPlan(b));
      rows.forEach((row, i) => {
        row.forEach((k, j) => {
          const right = row[(j + 1) % row.length];
          expect(k.kind, `${b} x${k.x} y${k.y} col vicino a destra`).not.toBe(right.kind);
          for (const n of rows[(i + 1) % 4]) {
            if (overlap(k, n) >= 8) expect(k.kind, `${b} x${k.x} y${k.y} col blocco sotto a x${n.x}`).not.toBe(n.kind);
          }
        });
      });
    }
  });

  it('usa tutti i tipi di blocco del bioma', () => {
    for (const b of MASONRY) expect(new Set(masonryPlan(b).map((k) => k.kind)).size, b).toBe(MASONRY_STYLES[b].kinds);
  });

  it('ogni tipo di blocco, a ogni larghezza e con 30 semi, disegna solo dentro il suo rettangolo senza schiarire il bordo in ombra', () => {
    // Non solo i blocchi del piano di oggi: un difetto che i semi attuali non mostrano comparirebbe al primo ritocco.
    for (const b of MASONRY) {
      const style = MASONRY_STYLES[b];
      const P = ZONE_PALETTES[b];
      const dark = new Set([0, color(P.mortar), color(P.blockDeep), color(P.blockLo)]);
      let tried = 0;
      for (let kind = 0; kind < style.kinds; kind++) {
        for (const w of new Set(style.widths)) {
          // Una colonna in cui il tipo sta (nella giungla i motivi evitano le radici)
          const col = Array.from({ length: 16 }, (_, i) => i * 8).find((x) => style.fits(kind, x, w));
          if (col === undefined) continue;
          for (let seed = 1; seed <= 30; seed++) {
            const blk: MasonryBlock = { x: col, y: 32, w, h: 32, kind, seed: seed * 7919, variant: seed % 4 };
            const c = lone(b, blk);
            const at = (x: number, y: number) => c.px[y * c.width + x];
            const where = `${b} tipo ${kind} largo ${w} seme ${blk.seed}`;
            const faults: string[] = [];
            // La colonna x e la riga y sono la malta: il blocco parte da x+1, y+1
            for (let y = 0; y < 128; y++) {
              for (let x = 0; x < 256; x++) {
                const inside = x > blk.x && x < blk.x + blk.w && y > blk.y && y < blk.y + blk.h;
                if (!inside && at(x, y) !== 0) faults.push(`pixel fuori a ${x},${y}`);
              }
            }
            // Le due linee del bordo in ombra, lontano dagli spigoli (che si possono scheggiare).
            // Sulla linea interna di destra, a metà altezza, i blocchi a due lastre hanno la luce della lastra di sotto
            // e, a volte, la faccia chiara del suo spigolo scheggiato (fino a 4 righe più giù).
            for (let y = blk.y + 7; y < blk.y + blk.h - 6; y++) {
              const slabJoint = y >= blk.y + 15 && y <= blk.y + 21;
              for (const x of slabJoint ? [blk.x + blk.w - 1] : [blk.x + blk.w - 1, blk.x + blk.w - 2]) {
                if (!dark.has(at(x, y))) faults.push(`bordo destro schiarito a ${x},${y}`);
              }
            }
            for (let x = blk.x + 7; x < blk.x + blk.w - 6; x++) {
              for (const y of [blk.y + blk.h - 1, blk.y + blk.h - 2]) if (!dark.has(at(x, y))) faults.push(`bordo basso schiarito a ${x},${y}`);
            }
            expect(faults.slice(0, 3), where).toEqual([]);
            tried++;
          }
        }
      }
      expect(tried, b).toBeGreaterThanOrEqual(style.kinds * 30);
    }
  });

  it('la texture è fatta dei suoi blocchi: chi passa il bordo destro rientra a sinistra identico', () => {
    for (const b of MASONRY) {
      const tex = stone(b);
      // Nella giungla le radici passano sopra i blocchi: lì non si confronta
      const underRoot = (x: number, y: number) =>
        b === 'jungle' && (y === 32 || y === 33 || y === 96 || y === 97 || JUNGLE_ROOTS.some(([rx, , amp]) => wrapDist(x, rx) <= amp + 3));
      let crossing = 0;
      for (const blk of masonryPlan(b)) {
        if (blk.x + blk.w > 128) crossing++;
        const c = lone(b, blk);
        const faults: string[] = [];
        for (let y = blk.y; y < blk.y + blk.h; y++) {
          for (let x = blk.x; x < blk.x + blk.w; x++) {
            const p = c.px[y * c.width + x];
            if (p === 0 || underRoot(x % 128, y)) continue;
            if (tex.px[y * 128 + (x % 128)] !== p) faults.push(`pixel ${x % 128},${y}`);
          }
        }
        expect(faults.slice(0, 3), `${b} blocco x${blk.x} y${blk.y}`).toEqual([]);
      }
      // Il controllo serve davvero: in ogni bioma qualche blocco attraversa il bordo
      expect(crossing, b).toBeGreaterThan(0);
    }
  });
});

describe('Pannelli (neon, fortezza)', () => {
  /** La griglia 4x4 delle celle: indice della cella che occupa ogni posto (la piastra lunga ne occupa due). */
  function grid(b: (typeof PANELS)[number]) {
    const cells = panelPlan(b);
    const at: number[][] = [0, 1, 2, 3].map(() => [-1, -1, -1, -1]);
    cells.forEach((c, i) => {
      for (let k = 0; k < c.span; k++) {
        expect(at[c.row][c.col + k], `${b} posto ${c.row},${c.col + k} occupato due volte`).toBe(-1);
        at[c.row][c.col + k] = i;
      }
    });
    return { cells, at };
  }

  it('coprono la griglia 4x4 e due moduli uguali non si toccano, neanche oltre il bordo', () => {
    for (const b of PANELS) {
      const { cells, at } = grid(b);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const here = at[row][col];
          expect(here, `${b} posto ${row},${col} vuoto`).toBeGreaterThanOrEqual(0);
          for (const [r2, c2] of [[row, (col + 1) % 4], [(row + 1) % 4, col]]) {
            const there = at[r2][c2];
            if (there !== here) expect(cells[here].kind, `${b} ${row},${col} con ${r2},${c2}`).not.toBe(cells[there].kind);
          }
        }
      }
    }
  });

  it('nel neon ogni fila e ogni colonna da 32 px ha un diamante luminoso, così non restano fasce spente', () => {
    const tex = stone('neon');
    const cores = new Set([color('#ffc4ec'), color('#d0ffff')]);
    for (let band = 0; band < 4; band++) {
      let inRow = false;
      let inCol = false;
      for (let a = band * 32; a < band * 32 + 32; a++) {
        for (let k = 0; k < 128; k++) {
          if (cores.has(tex.px[a * 128 + k])) inRow = true;
          if (cores.has(tex.px[k * 128 + a])) inCol = true;
        }
      }
      expect(inRow, `fila ${band}`).toBe(true);
      expect(inCol, `colonna ${band}`).toBe(true);
    }
  });

  it('nella fortezza c\'è almeno una piastra lunga e ci sono tutti i 7 moduli', () => {
    const kinds = new Set(panelPlan('fortress').map((c) => c.kind));
    expect(kinds.has(FORTRESS_WIDE)).toBe(true);
    expect([...kinds].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('nella fortezza due piastre lunghe non stanno in file vicine, neanche oltre il bordo (farebbero una scaletta)', () => {
    const rows = new Set(panelPlan('fortress').filter((c) => c.kind === FORTRESS_WIDE).map((c) => c.row));
    for (const row of rows) expect(rows.has((row + 1) % 4), `piastre lunghe nelle file ${row} e ${(row + 1) % 4}`).toBe(false);
  });

  it('nel neon nessun tipo di modulo sta tutto su una diagonale della ripetizione (si vedrebbero strisce oblique)', () => {
    // Diamanti magenta e ciano contano come un tipo solo, e così condotti e barre di LED
    const family = (kind: number) => (kind <= 1 ? 0 : kind <= 3 ? 1 : kind);
    const cells = panelPlan('neon');
    for (const fam of new Set(cells.map((c) => family(c.kind)))) {
      const at = cells.filter((c) => family(c.kind) === fam);
      const down = new Set(at.map((c) => (c.col - c.row + 4) % 4));
      const up = new Set(at.map((c) => (c.col + c.row) % 4));
      expect(down.size > 1 && up.size > 1, `tipo ${fam} in ${at.map((c) => `${c.row},${c.col}`).join(' ')}`).toBe(true);
    }
  });
});

describe('Terreno della Zona 3 (Volcano Foundry)', () => {
  const tex = () => TEX['foundry_stone_128'];
  const plan = foundryPlan();
  const loneBrick = (b: FoundryBrick) => {
    const c = new FakeCanvas();
    c.width = 256;
    c.height = 128;
    drawFoundryBrick(c.getContext() as unknown as CanvasRenderingContext2D, b);
    return c;
  };
  const magma = new Set(['#7a1004', '#c02808', '#f05010', '#ff8c18', '#ffc838', '#fff0a0'].map(color));

  it('usa al massimo 15 colori ed è uguale a ogni avvio', () => {
    expect(new Set(tex().px).size).toBeLessThanOrEqual(15);
    expect(JSON.stringify(foundryPlan())).toBe(JSON.stringify(plan));
  });

  it('le piastre d\'acciaio non si toccano: né di lato né sopra o sotto, neanche oltre i bordi', () => {
    const plates = plan.bricks.filter((b) => b.plate);
    expect(plates.length).toBeGreaterThan(0);
    for (const a of plates) {
      for (const b of plates) {
        if (a === b) continue;
        const dy = wrapDist(a.y, b.y);
        const side = dy === 0 && wrapDist(a.x, b.x) <= 32;
        const stacked = dy === 16 && wrapDist(a.x, b.x) < 32;
        expect(side || stacked, `piastre a ${a.x},${a.y} e ${b.x},${b.y}`).toBe(false);
      }
    }
  });

  it('ogni crepa di magma resta dentro il suo mattone, lontana dalla cornice', () => {
    let cracks = 0;
    for (const b of plan.bricks.filter((k) => k.crack)) {
      cracks++;
      const withCrack = loneBrick(b);
      const plain = loneBrick({ ...b, crack: null });
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 256; x++) {
          if (withCrack.px[y * 256 + x] === plain.px[y * 256 + x]) continue;
          const inside = x >= b.x + 3 && x <= b.x + 28 && y >= b.y + 3 && y <= b.y + 12;
          expect(inside, `crepa del mattone ${b.x},${b.y} a ${x},${y}`).toBe(true);
        }
      }
    }
    expect(cracks).toBeGreaterThan(4);
  });

  it('le crepe non sono tutte uguali: lunghezze diverse e il punto giallo solo su alcune', () => {
    const cracks = plan.bricks.flatMap((b) => (b.crack ? [b.crack] : []));
    expect(new Set(cracks.map((c) => c.len)).size).toBeGreaterThan(2);
    const hot = cracks.filter((c) => c.hot).length;
    expect(hot).toBeGreaterThan(0);
    expect(hot).toBeLessThan(cracks.length / 2);
  });

  it('il bagliore delle venature non finisce sulle piastre d\'acciaio', () => {
    for (const b of plan.bricks.filter((k) => k.plate)) {
      const c = loneBrick(b);
      for (let y = b.y + 1; y < b.y + 16; y++) {
        for (let x = b.x + 1; x < b.x + 32; x++) {
          const p = tex().px[y * 128 + (x % 128)];
          expect(magma.has(p), `magma sulla piastra ${b.x},${b.y} a ${x % 128},${y}`).toBe(false);
          expect(p, `piastra ${b.x},${b.y} a ${x % 128},${y}`).toBe(c.px[y * 256 + x]);
        }
      }
    }
  });
});

describe('Nebulosa della Zona 8', () => {
  it('è una nube sfrangiata, non un rettangolo', () => {
    const rects: [number, number, number, number][] = [];
    const ctx = { fillStyle: '', fillRect: (x: number, y: number, w: number, h: number) => rects.push([x, y, w, h]) };
    drawNebula(ctx as unknown as CanvasRenderingContext2D, 200, 40);
    // Solo righe alte 1 px...
    expect(rects.every(([, , , h]) => h === 1)).toBe(true);
    // ...di larghezze molto diverse, e i bordi a scacchiera
    const widths = new Set(rects.filter(([, , w]) => w > 1).map(([, , w]) => w));
    expect(widths.size).toBeGreaterThan(10);
    expect(rects.filter(([, , w]) => w === 1).length).toBeGreaterThan(40);
    // Inclinata: il centro delle righe alte sta più a destra di quello delle righe basse
    const center = (y: number) => {
      const row = rects.filter(([, ry, w]) => ry === y && w > 1);
      return row.reduce((s, [x, , w]) => s + x + w / 2, 0) / row.length;
    };
    expect(center(30)).toBeGreaterThan(center(50));
  });
});
