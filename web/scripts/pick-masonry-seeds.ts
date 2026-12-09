/**
 * Sceglie il seme del piano di muratura di ogni bioma (MASONRY_SEEDS in src/gfx/zoneArt.ts).
 *
 * Il generatore rispetta da solo le regole di base; questo script prova molti semi e tiene quelli che rispettano
 * anche le regole troppo costose da cercare a ogni avvio:
 * - nessuna catena di giunti a 8 px o meno che attraversa le 4 file (si leggerebbe come una crepa verticale);
 * - file a due di distanza uguali al massimo sul 60% delle colonne, a qualunque spostamento multiplo di 8 px.
 * Fra i semi validi preferisce quelli con meno medaglioni uno sopra l'altro nelle file vicine (nella giungla, con tre
 * tipi di medaglione su cinque, non si arriva a zero), poi con meno giunti a meno di 16 px, poi le file meno simili,
 * poi il seme più basso: l'ordine è lo stesso su ogni macchina. Il tempo del piano si stampa solo come informazione,
 * per scegliere a mano fra semi equivalenti quello che costa meno all'avvio.
 *
 * Uso, dalla cartella web: npx vite-node scripts/pick-masonry-seeds.ts -- [quanti semi, 600 se non indicato]
 * Il controllo dei tipi è in tsconfig.scripts.json (lo lancia npm run build).
 */
import { MASONRY_SEEDS, MASONRY_STYLES, masonryPlan, type MasonryBiome, type MasonryBlock } from '../src/gfx/zoneArt';

// Gira con vite-node: del processo serve solo argv (il progetto non dipende dai tipi di Node)
declare const process: { argv: string[] };

const wrapDist = (a: number, b: number) => {
  const d = (((a - b) % 128) + 128) % 128;
  return Math.min(d, 128 - d);
};
const kindAt = (row: MasonryBlock[], x: number) => {
  const xx = ((x % 128) + 128) % 128;
  return row.find((k) => (xx - k.x + 128) % 128 < k.w)?.kind ?? -1;
};
const similarity = (a: MasonryBlock[], b: MasonryBlock[], shifts: number[]) => {
  let best = 0;
  for (const s of shifts) {
    let same = 0;
    for (let x = 0; x < 128; x++) if (kindAt(a, x) === kindAt(b, x + s)) same++;
    best = Math.max(best, same / 128);
  }
  return best;
};
const ALL_SHIFTS = Array.from({ length: 16 }, (_, i) => i * 8);

interface Quality {
  ok: boolean;
  seams: number;
  narrow: number;
  joints: number;
  nearSim: number;
  anySim: number;
  adjacent: number;
}

function quality(b: MasonryBiome, plan: MasonryBlock[]): Quality {
  const style = MASONRY_STYLES[b];
  const rows = [0, 32, 64, 96].map((y) => plan.filter((k) => k.y === y).sort((p, q) => p.x - q.x));
  const xs = rows.map((r) => r.map((k) => k.x));
  let ok = rows.every((r) => r.length > 0);
  // Giunti: almeno 8 px fra file vicine; quanti sotto i 16; quanti aprono una catena lungo le 4 file
  let narrow = 0;
  let joints = 0;
  let seams = 0;
  const chain = (row: number, x: number, depth: number): number => {
    if (depth >= 4) return depth;
    let best = depth;
    for (const nx of xs[(row + 1) % 4]) if (wrapDist(nx, x) <= 8) best = Math.max(best, chain((row + 1) % 4, nx, depth + 1));
    return best;
  };
  for (let i = 0; i < 4; i++) {
    for (const x of xs[i]) {
      joints++;
      const d = Math.min(...xs[(i + 1) % 4].map((o) => wrapDist(x, o)));
      if (d < 8) ok = false;
      if (d < 16) narrow++;
      if (chain(i, x, 1) >= 4) seams++;
    }
  }
  // Tipi uguali a contatto, di lato o sopra e sotto
  for (let i = 0; i < 4; i++) {
    const row = rows[i];
    for (let j = 0; j < row.length; j++) {
      if (row.length > 1 && row[j].kind === row[(j + 1) % row.length].kind) ok = false;
      for (const o of rows[(i + 1) % 4]) {
        const overlap = Math.max(...[-128, 0, 128].map((s) => Math.min(row[j].x + row[j].w, o.x + s + o.w) - Math.max(row[j].x, o.x + s)));
        if (overlap >= 8 && o.kind === row[j].kind) ok = false;
      }
    }
  }
  // Somiglianza fra file a due di distanza
  const pairs: [number, number][] = [[0, 2], [1, 3]];
  const nearSim = Math.max(...pairs.map(([i, j]) => similarity(rows[i], rows[j], [-8, 0, 8])));
  const anySim = Math.max(...pairs.map(([i, j]) => similarity(rows[i], rows[j], ALL_SHIFTS)));
  if (nearSim > 0.4 || anySim > 0.6) ok = false;
  // Medaglioni: mai incolonnati a due file di distanza, e quanti uno sopra l'altro in file vicine
  const med = (k: MasonryBlock) => style.medallions.includes(k.kind);
  const centre = (k: MasonryBlock) => k.x + k.w / 2;
  let adjacent = 0;
  for (let i = 0; i < 4; i++) {
    for (const a of rows[i].filter(med)) {
      if (i < 2) for (const c of rows[i + 2].filter(med)) if (wrapDist(centre(a), centre(c)) <= 12) ok = false;
      for (const c of rows[(i + 1) % 4].filter(med)) if (wrapDist(centre(a), centre(c)) <= 12) adjacent++;
    }
  }
  // Tutti i tipi, e tutte le varianti a turno
  if (new Set(plan.map((k) => k.kind)).size !== style.kinds) ok = false;
  for (let kind = 0; kind < style.kinds; kind++) {
    const n = style.variants(kind);
    if (n <= 1) continue;
    const count = Array.from({ length: n }, (_, v) => plan.filter((k) => k.kind === kind && k.variant === v).length);
    if (Math.min(...count) === 0 || Math.max(...count) - Math.min(...count) > 1) ok = false;
  }
  ok = ok && seams === 0;
  return { ok, seams, narrow, joints, nearSim, anySim, adjacent };
}

const tries = Number(process.argv[2] ?? 600);
for (const b of ['ice', 'jungle', 'desert'] as const) {
  const found: { seed: number; ms: number; q: Quality }[] = [];
  for (let seed = 1; seed <= tries; seed++) {
    const t0 = performance.now();
    const plan = masonryPlan(b, seed);
    const ms = performance.now() - t0;
    const q = quality(b, plan);
    if (q.ok) found.push({ seed, ms, q });
  }
  found.sort(
    (p, q) => p.q.adjacent - q.q.adjacent || p.q.narrow / p.q.joints - q.q.narrow / q.q.joints || p.q.anySim - q.q.anySim || p.seed - q.seed,
  );
  const now = quality(b, masonryPlan(b));
  console.log(
    `${b}: ${found.length} semi validi su ${tries}; seme attuale ${MASONRY_SEEDS[b]} ${now.ok ? 'valido' : 'NON valido'}` +
      ` (cuciture ${now.seams}, giunti <16 ${now.narrow}/${now.joints}, somiglianza ${now.anySim.toFixed(2)})`,
  );
  for (const f of found.slice(0, 5)) {
    console.log(
      `  seme ${f.seed}: medaglioni in file vicine ${f.q.adjacent}, giunti <16 ${f.q.narrow}/${f.q.joints}, somiglianza ±8 ${f.q.nearSim.toFixed(2)},` +
        ` a qualunque spostamento ${f.q.anySim.toFixed(2)}, ${f.ms.toFixed(0)} ms`,
    );
  }
}
