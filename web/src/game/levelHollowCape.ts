import { TILE_SIZE } from '../engine/constants';
import { type Curve, RockCanvas, flat, smoothCurve } from '../engine/rockCanvas';
import { TerrainMap } from '../engine/terrain';
import { campaignBadnikConfig } from './campaignBadniks';
import type { LevelData } from './levelEmeraldCoast';
import type { EnemyObj } from './objectTypes';
import { LevelObjects } from './objects';
import { kiteRouteConfig } from './zoneGimmicks';

/**
 * «Il capo scavato», primo luogo della nuova Emerald Coast (Milestone 7, «luoghi, non corridoi»; schizzo approvato dal
 * proprietario il 24/12/2026). Finché l'Act non è finito non entra nella campagna: si gioca dall'editor, menu
 * TEMPLATE → LIVELLI DI PROVA, e si vede sulla pagina della mappa.
 *
 * Prima si è disegnata la linea che percorre l'eroe, poi la roccia attorno (`RockCanvas`). L'azione del luogo è
 * lanciarsi. Una lunga discesa dà la velocità; in fondo, un varco divide le strade secondo come si arriva:
 * - chi ci arriva lanciato lo scavalca, risale la parete a forma d'onda e corre sul dorso del capo fino al trampolino sul mare;
 * - chi ci arriva al passo o di corsa normale cade nel varco e scivola nella grotta sotto l'onda, che si apre nella sala tonda, l'occhio.
 * Le strade si toccano due volte: nell'occhio, chi salta nel soffione (il getto d'aria che il mare spinge su per il
 * camino) sale fino al dorso, o si ferma sul balcone dello scudo o nella nicchia degli anelli; sul mare, dal trampolino
 * si può scendere sul faraglione e sul ponte. Dall'occhio si esce con l'aquilone o correndo sul ponte di tronchi.
 * Chi cade in mare è riportato a riva dalla risacca, sulla spiaggia dove le strade si ritrovano: segnapunti, qualche duna, cartello.
 */
const T = TILE_SIZE;
const W = 268;
const H = 104;
const SEA = 86;
/** L'onda: un quarto di cerchio tangente al fondo della conca (riga `foot`) nella colonna `x`. */
const WAVE = { x: 85, foot: 67.4, r: 14 };
const EYE = { x: 140, y: 69, r: 13 };

/** Misure del luogo, in tile, e posti che usano i test. */
export const HOLLOW_CAPE = {
  width: W,
  height: H,
  sea: SEA,
  start: { tx: 4, floor: 24 },
  /** Il varco fra il ciglio della discesa e la conca dell'onda. */
  gap: [66, 76] as readonly [number, number],
  wave: { ...WAVE, topX: WAVE.x + WAVE.r },
  /** L'acceleratore nella conca: chi arriva di qua dal varco, anche piano, sale sempre l'onda. */
  dashPad: 81,
  /** Il dorso del capo, dal ciglio dell'onda al trampolino. */
  crest: [99, 160] as readonly [number, number],
  /** Il camino del soffione: dal soffitto dell'occhio al dorso. */
  chimney: [134, 138] as readonly [number, number],
  eye: EYE,
  /** Il getto del soffione: colonna, riga in cima e in fondo. Sopra il pavimento resta lo spazio per chi corre. */
  jet: { x: 136, top: 46, bottom: 80, speed: 8 },
  balcony: [141.5, 150.5] as readonly [number, number],
  niche: [118, 132] as readonly [number, number],
  kite: { tx: 153.5, route: [[2, -6], [4, -6], [5, -6], [6, -1.5], [6, 1.5], [6, 5]] as readonly (readonly [number, number])[], speed: 8 },
  /** Il ponte di tronchi fra la grotta e lo scoglio basso: colonna, riga, tronchi. */
  bridge: { tx: 157, row: 79, logs: 19 },
  /** Il faraglione alto e lo scoglio basso in fondo al ponte. */
  stack: [162.5, 173.5] as readonly [number, number],
  reef: [176, 186] as readonly [number, number],
  /** La risacca, la corrente che riporta a riva chi cade in mare: colonne da–a e righe d'acqua, seguendo il fondale. */
  surf: [[157, 168, 8], [168, 177, 5], [177, 186, 2]] as readonly (readonly [number, number, number])[],
  /** Prima colonna all'asciutto della spiaggia. */
  shore: 189,
  checkpoint: 217,
  signpost: 258,
};

/** Il terreno del luogo, prima di diventare tile: serve anche per posare gli oggetti sul pavimento. */
function drawRock(): { rock: RockCanvas; caves: [number, number, Curve, Curve][] } {
  const P = HOLLOW_CAPE;
  const rock = new RockCanvas(W, H);
  const caves: [number, number, Curve, Curve][] = [];
  const cave = (x0: number, x1: number, top: Curve, bottom: Curve) => {
    rock.carve(x0, x1, top, bottom);
    caves.push([x0, x1, top, bottom]);
  };

  // La discesa. Il ciglio finisce in piano: chi stacca verso l'alto perderebbe in volo la velocità che serve per l'onda
  rock.fill(0, P.gap[0], smoothCurve([[0, 24], [12, 24], [20, 26], [32, 38], [44, 53], [52, 61.6], [59, 64.2], [63, 64.4], [66, 64.4]]));
  // La conca, l'onda e il dorso del capo
  rock.fill(P.gap[1], WAVE.x, flat(WAVE.foot));
  rock.fill(WAVE.x, P.crest[0], (x) => WAVE.foot - WAVE.r + Math.sqrt(Math.max(0, WAVE.r ** 2 - (x - WAVE.x) ** 2)));
  // Dopo la cima il pendio è dritto: chi scavalca il camino ricade subito sulla stessa linea e tiene la velocità
  rock.fill(...P.crest, smoothCurve([
    [99, 52.4], [101, 49.8], [104, 47.4], [108, 45.9], [112, 44.7], [119, 42.6], [126, 40.6],
    [131, 41.8], [134, 43.5], [138, 45.9], [143, 48.9], [147, 51.2], [150, 52.6], [153, 53], [160, 50.7],
  ]));
  // Sotto il trampolino la scogliera rientra verso il mare
  rock.carve(155, 160, smoothCurve([[155, 63], [157, 59], [159, 56], [160, 55]]), flat(H));

  // Lo scivolo e la grotta: un pavimento solo, dal varco alla bocca sul mare
  const floor = smoothCurve([
    [66, 69], [68, 73], [71.5, 76.6], [76, 79.2], [81, 80.2], [90, 79.2], [102, 76], [110, 76.8], [120, 80],
    [130, 82.6], [140, 83.2], [145, 82.4], [150, 80.4], [154, 79.3], [157, 79],
  ]);
  rock.fill(...P.gap, floor);
  rock.fill(155, 157, floor);
  caves.push([...P.gap, flat(67), floor]);
  cave(P.gap[1], 131, (x) => floor(x) - 6.6, floor);
  // L'occhio, il camino, la bocca sul mare e la nicchia
  const arch: Curve = (x) => EYE.y - Math.sqrt(Math.max(0, EYE.r ** 2 - (x - EYE.x) ** 2));
  cave(EYE.x - EYE.r, EYE.x + EYE.r, arch, floor);
  cave(146, 157, smoothCurve([[146, 61], [152, 63.6], [157, 63]]), floor);
  rock.carve(...P.chimney, flat(0), flat(60));
  caves.push([...P.chimney, flat(47), flat(60)]);
  cave(P.niche[0], P.niche[1], smoothCurve([[118, 63], [119.5, 60.6], [123, 59.6], [132, 60]]), flat(64.5));
  // Il davanzale della nicchia sporge nell'occhio: ci si arriva uscendo a sinistra dal soffione
  rock.fill(127, P.niche[1], flat(64.5), smoothCurve([[127, 68], [130, 66.6], [P.niche[1], 65.7]]));
  // Il balcone dentro l'occhio
  const [b0, b1] = P.balcony;
  rock.fill(b0, b1, smoothCurve([[b0, 67.6], [b0 + 2, 66.3], [b0 + 4.5, 66], [b1 - 2, 66.3], [b1, 67.6]]), smoothCurve([[b0, 68], [b0 + 4.5, 70], [b1, 68]]));

  // Il mare: fondale, spiaggia e dune in una curva sola, così da ogni punto si risale
  rock.fill(157, W, smoothCurve([[157, 94.5], [166, 94], [174, 91.6], [182, 88.2], [188, 86], [196, 84.2], [206, 82], [216, 80.2], [224, 78.8], [232, 79.8], [240, 78], [W, 78]]));
  // Il faraglione alto (con la cima a fungo) e lo scoglio basso; i gambi sono pareti di fondo: ci si passa davanti
  // Il bordo è un gradino netto, alto più di una tile: se fosse tondo, chi corre girerebbe attorno al sasso
  const cap = ([x0, x1]: readonly [number, number], top: number, thick: number) => {
    const c = (x0 + x1) / 2;
    const w = (x1 - x0) / 2;
    rock.fill(
      x0,
      x1,
      smoothCurve([[x0, top + 1.4], [c - w * 0.7, top + 0.5], [c, top], [c + w * 0.7, top + 0.5], [x1, top + 1.4]]),
      smoothCurve([[x0, top + 2.8], [c - w * 0.4, top + thick * 0.8], [c, top + thick], [c + w * 0.4, top + thick * 0.8], [x1, top + 2.8]])
    );
  };
  cap(P.stack, 63, 8);
  const [r0, r1] = P.reef;
  rock.fill(r0, r1, smoothCurve([[r0, 79], [r0 + 2, 78.7], [181, 78.2], [r1 - 1.5, 78.8], [r1, 79.6]]), smoothCurve([[r0, 80.4], [r0 + 2.5, 83.4], [181, 84.6], [r1 - 2, 83], [r1, 81]]));
  return { rock, caves };
}

export function buildHollowCape(): LevelData {
  const P = HOLLOW_CAPE;
  const { rock, caves } = drawRock();
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();
  rock.stampTo(terrain);

  // Pareti di fondo delle grotte: strisce di colonne con la stessa altezza, un tile dentro la roccia sopra e sotto
  const wall = (x0: number, y0: number, w: number, h: number) => objects.addBackWall(x0 * T, y0 * T, w * T, h * T);
  for (const [x0, x1, top, bottom] of caves) {
    let run: { x: number; a: number; b: number; w: number } | null = null;
    const close = () => run && wall(run.x, run.a, run.w, run.b - run.a);
    for (let tx = Math.floor(x0); tx < Math.ceil(x1); tx++) {
      // Tutta la colonna, da un lato all'altro: sotto un soffitto in pendenza non deve restare uno spiraglio di cielo
      const ends = [Math.max(x0, tx), Math.min(x1, tx + 1) - 0.01];
      const a = Math.floor(Math.min(...ends.map(top)));
      const b = Math.ceil(Math.max(...ends.map(bottom))) + 1;
      if (run && run.a === a && run.b === b) run.w++;
      else {
        close();
        run = { x: tx, a, b, w: 1 };
      }
    }
    close();
  }
  wall(166, 68, 4, 28);
  wall(179, 82, 4, 12);

  /** Il pavimento alla colonna `x`, sotto la riga `from`, in pixel. */
  const floor = (x: number, from = 0) => rock.floorPx(x, from);
  const enemy = (kind: EnemyObj['kind'], tx: number, y: number, vx = 0, patrolRange = 0, extra: Partial<EnemyObj> = {}) =>
    objects.enemies.push({ x: tx * T, y, startX: tx * T, startY: y, vx, patrolRange, kind, alive: true, phase: 0, ...extra });
  const rings = (xs: readonly number[], from = 0, lift = 22) => {
    for (const x of xs) objects.addRing(x * T, floor(x, from) - lift);
  };
  const prop = (x: number, kind: 'palm' | 'sunflower_ghz' | 'purple_flower', from = 0) => objects.scenery.push({ x: x * T, y: floor(x, from) + 1, kind });

  // In cima: la vista sulla discesa, tre anelli e un Motobug che si vede da fermi
  prop(2, 'palm');
  prop(8, 'sunflower_ghz');
  rings([7, 8.5, 10]);
  enemy('motobug', 14, floor(14) - 14, -0.9, 24);
  rings([34, 36, 38, 40]);
  // Il varco: gli anelli seguono il volo di chi arriva lanciato
  for (let i = 0; i < 5; i++) objects.addRing((67 + 2.1 * i) * T, (63 + 0.12 * i * i) * T);
  objects.dashPads.push({ x: P.dashPad * T, y: floor(P.dashPad, 60), dir: 1, cooldown: 0 });
  // Sopra il ciglio dell'onda, per chi non tiene subito a destra
  for (let i = 0; i < 3; i++) objects.addRing(98 * T, (48 - 2 * i) * T);

  // Il dorso: qui la velocità è il premio, e niente sta sulla linea di corsa. La Coconuts in cima alla palma tira a chi
  // si ferma; chi corre è già passato
  prop(106, 'purple_flower');
  prop(112, 'palm');
  enemy('coconuts', 112, floor(112) - 92, 0, 18, { vy: 0.75 });
  rings([115, 116.5, 118]);
  prop(130, 'sunflower_ghz');
  rings([143, 144.5, 146]);
  for (let i = 0; i < 5; i++) objects.addRing((162 + 3 * i) * T, (49.4 - 1.9 * i + 0.42 * i * i) * T);

  // La grotta: il Crabmeat sul dosso, un Motobug nella discesa verso l'occhio. Niente Newtron: a chi corre, o arriva in
  // volo dal soffione, sparerebbe in faccia
  rings([82, 84, 86], 72);
  enemy('crabmeat', 101, floor(101, 71) - 15, -0.65, 32);
  rings([108, 110, 112], 72);
  enemy('motobug', 117, floor(117, 75) - 14, -0.9, 32);

  // L'occhio: il soffione, con gli anelli che lo segnano fino al camino; a destra il balcone, a sinistra la nicchia
  const jet = P.jet;
  objects.addPluginGimmick('water-current', jet.x * T, ((jet.top + jet.bottom) / 2) * T, { width: 4, height: jet.bottom - jet.top, dir: 90, speed: jet.speed });
  for (let i = 0; i < 5; i++) objects.addRing(jet.x * T, (77 - 4 * i) * T);
  objects.monitors.push({ x: 147 * T, y: floor(147, 63), kind: 'bubble', broken: false });
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) objects.addRing((119.8 + 1.5 * i) * T, floor(121, 61) - 16 - 22 * row + (row === 2 ? 4 : 0));

  // La bocca sul mare: l'aquilone, o il ponte con il pesce che ci salta attraverso
  objects.addPluginGimmick('sea-kite', P.kite.tx * T, floor(P.kite.tx, 70) - 16, kiteRouteConfig(P.kite.route, P.kite.speed));
  objects.addBridge(P.bridge.tx * T, P.bridge.row * T, P.bridge.logs);
  for (let i = 0; i < 4; i++) objects.addRing((160 + 1.5 * i) * T, P.bridge.row * T - 22);
  enemy('chopper', 173, SEA * T + 24, 0, 0, { vy: -7 });
  prop(168, 'palm');
  rings([170, 171.5]);
  prop(179, 'purple_flower', 74);
  enemy('crabmeat', 182, floor(182, 74) - 15, -0.65, 20);

  // In mare: la risacca porta a riva, e all'eroe basta non opporsi
  for (const [s0, s1, deep] of P.surf) {
    objects.addPluginGimmick('water-current', ((s0 + s1) / 2) * T, (SEA + deep / 2) * T, { width: s1 - s0, height: deep, dir: 0, speed: 5 });
  }

  // La spiaggia, dove le strade si ritrovano: qui si atterra, quindi niente nemici fino al segnapunti
  rings([204, 206, 208]);
  prop(211, 'palm');
  objects.checkpoints.push({ x: P.checkpoint * T, y: floor(P.checkpoint), activated: false });
  const skimmer = { x: 230 * T, y: floor(230) - 104 };
  objects.addPluginBadnik('skimmer', skimmer.x, skimmer.y, campaignBadnikConfig({ kind: 'skimmer', ...skimmer, tier: 'intro', config: { patrol: 64 } }));
  rings([234, 236, 238]);
  enemy('motobug', 245, floor(245) - 14, -0.9, 32);
  prop(248, 'palm');
  prop(252, 'sunflower_ghz');
  objects.signpost = { x: P.signpost * T, y: floor(P.signpost), groundY: floor(P.signpost), triggered: false, spinTimer: 0, hidden: false };

  return {
    name: 'EMERALD COAST · IL CAPO SCAVATO',
    zoneName: 'EMERALD COAST',
    actNumber: 1,
    theme: 'morning',
    waterLevelY: SEA * T,
    terrain,
    objects,
    loops: [],
    spawnX: P.start.tx * T,
    spawnY: P.start.floor * T - 22,
  };
}
