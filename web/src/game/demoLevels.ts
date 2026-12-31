import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { buildCoastBlocks } from './levelCoastBlocks';
import { buildCoastPilot } from './levelCoastPilot';
import { buildHollowCape } from './levelHollowCape';
import { buildKiteBay } from './levelKiteBay';
import type { LevelData } from './levelEmeraldCoast';
import { LevelObjects } from './objects';
import { kiteRouteConfig } from './zoneGimmicks';

/**
 * Livelli di prova: si caricano dall'editor (menu TEMPLATE) e non toccano la campagna.
 *
 * «Officina dei plugin» (Plugin Workshop) mette in fila gli otto nemici e i cinque gimmick dei plugin di zona.
 * Ogni sezione insegna una cosa sola, prima in un punto sicuro e poi con una piccola variante
 * (la regola dei grandi level designer: presenta, sviluppa, combina, chiudi):
 *  1. Gabbiadrone su un prato piatto: impari che picchia solo dopo l'avviso.
 *  2. Pistone: un gradino troppo alto per un salto; la colonna di anelli indica la via.
 *  3. Altopiano della Sentinella: le sfere ad arco si schivano restando in movimento.
 *     L'altopiano finisce 30 tile prima della conca: chi scende, anche con uno spindash a piena
 *     carica, atterra sul lungo gradino e vede la conca prima di arrivarci. Chi salta dal bordo
 *     lanciato urta l'arco di roccia sopra il gradino e ricade davanti: sotto l'arco si passa a piedi.
 *  4. Valle del Rotolascorie: si attraversa quando è grigio, oppure con un salto lungo dal bordo.
 *     Il Rotolascorie pattuglia la metà sinistra: la parete destra è un approdo sicuro.
 *  5. Amaca: per salire sul pilastro servono due rimbalzi di fila (gli anelli fanno da scala).
 *  6. Galleria: Stalattibot e Ragnobot sotto un soffitto basso; passa quando risalgono.
 *     La montagna sopra la galleria è piena fino in cima: dal pilastro si scende davanti all'ingresso.
 *  7. Zattera ormeggiata a filo della riva sopra il fosso. Chi arriva troppo veloce e la supera
 *     cade in una vasca bassa e lunga, senza spine, e risale con un salto: anche a tutta velocità
 *     dal ponte si atterra lì. Le spine (con una molla per uscirne) stanno in fondo al fosso,
 *     dopo un bordino. Squalo sulla riva opposta.
 *  8. Anello turbo: gli anelli disegnano la traiettoria fino alla terrazza; lo Strobodrone sta in fondo,
 *     lontano dal punto d'atterraggio. La Gravimina fa la guardia al cartello.
 *  9. Aquilone: oltre la Gravimina, chi corre prende la maniglia e vola sopra il prato fino davanti al cartello.
 */

const W = 300;
const H = 44;
const FLOOR = 26;
/** Altopiano della Sentinella: 8 tile sopra il prato, più di quanto si salti (circa 7). */
const PLATEAU = 18;
/** Ultima colonna dell'altopiano: da qui alla conca c'è più strada di quanta ne faccia un salto a velocità 12. */
const PLATEAU_END = 60;
/** Cima del pilastro dell'amaca (13 tile sopra il prato): il secondo rimbalzo ci arriva con margine. */
const PILLAR = 13;
/** Arco di roccia sopra il gradino: scende dal cielo fino a 3 tile dal prato (sotto si passa a piedi). */
const ARCH_X0 = 78;
const ARCH_X1 = 83;
const ARCH_BOTTOM = 22;
/** Conca del Rotolascorie: dopo un gradino lungo 29 tile, larga 7. */
const TROUGH_X0 = 90;
const TROUGH_X1 = 96;

export interface DemoLevelInfo {
  id: string;
  label: string;
  build: () => LevelData;
}

export function buildPluginWorkshop(): LevelData {
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();
  const px = (tx: number) => tx * TILE_SIZE + TILE_SIZE / 2;
  const py = (ty: number) => ty * TILE_SIZE;

  /** Colonna di terreno: erba sulla riga `top`, terra fino in fondo. */
  const column = (tx: number, top: number) => {
    terrain.setTile(tx, top, TILE.GRASS_FLAT, 'solid');
    for (let ty = top + 1; ty < H; ty++) terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  };
  const ground = (tx0: number, tx1: number, top: number) => {
    for (let tx = tx0; tx <= tx1; tx++) column(tx, top);
  };
  const block = (tx0: number, tx1: number, ty0: number, ty1: number) => {
    for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  };
  const rings = (tx: number, ty: number, count: number, dxTiles = 1.5, dyTiles = 0) =>
    objects.addRingLine(px(tx), py(ty), count, dxTiles * TILE_SIZE, dyTiles * TILE_SIZE);

  // 1. Prato del Gabbiadrone (tx 0–33)
  ground(0, 33, FLOOR);
  objects.scenery.push({ x: px(2), y: py(FLOOR), kind: 'palm' });
  rings(8, FLOOR - 2, 5);
  objects.addPluginBadnik('skimmer', px(22), py(19) + 8, { patrol: 96, dive: 80, speed: 100 });
  objects.monitors.push({ x: px(30), y: py(FLOOR), kind: 'ring', broken: false });

  // 2. Pistone davanti al gradino alto 8 tile (tx 34–38) — 3. Altopiano (tx 39–60)
  ground(34, 38, FLOOR);
  ground(39, PLATEAU_END, PLATEAU);
  // La botola è a filo del prato e sale di 128 px: in cima è a filo con l'altopiano.
  objects.addPluginGimmick('steam-piston', px(37) + 2, py(FLOOR) - 16, { rise: (FLOOR - PLATEAU) * TILE_SIZE, speed: 100, wait: 60 });
  for (const ty of [23, 21, 19]) objects.addRingLine(px(37) + 2, py(ty), 1);
  rings(44, PLATEAU - 2, 4);
  objects.addPluginBadnik('glyph-sentry', px(55), py(PLATEAU) - 11, { range: 160, every: 100, mode: 1 });
  // Scudo elettrico: para una sfera della Sentinella e attira gli anelli della conca.
  objects.monitors.push({ x: px(48), y: py(PLATEAU), kind: 'lightning', broken: false });
  objects.scenery.push({ x: px(59), y: py(PLATEAU), kind: 'sunflower_ghz' });

  // 4. Valle del Rotolascorie (tx 61–100): gradino lungo 29 tile, poi conca profonda 4 e larga 7.
  // Chi scende dall'altopiano, a qualunque velocità, atterra sul gradino e vede la conca davanti a sé.
  ground(PLATEAU_END + 1, TROUGH_X0 - 1, FLOOR);
  // Un salto dal bordo dell'altopiano a tutta velocità passerebbe sopra la conca, alla cieca:
  // l'arco di roccia lo ferma e lo fa ricadere sul gradino. Sotto restano 48 px: si passa a piedi
  // e rotolando; fra l'arco e la conca restano 6 tile liberi per prendere la rincorsa e saltare; il segnapunti è a 2 tile dalla roccia.
  block(ARCH_X0, ARCH_X1, 0, ARCH_BOTTOM);
  // Anelli sul gradino: un respiro dopo la Sentinella e una scia che porta verso la conca.
  rings(72, FLOOR - 2, 6);
  objects.scenery.push({ x: px(65), y: py(FLOOR), kind: 'palm' });
  objects.scenery.push({ x: px(69), y: py(FLOOR), kind: 'purple_flower' });
  objects.scenery.push({ x: px(76), y: py(FLOOR), kind: 'purple_flower' });
  ground(TROUGH_X0, TROUGH_X1, FLOOR + 4);
  ground(TROUGH_X1 + 1, 100, FLOOR);
  objects.checkpoints.push({ x: px(86), y: py(FLOOR), activated: false });
  // Pattuglia nella metà sinistra (x da TROUGH_X0*16+4 a +60): la parete destra resta un approdo sicuro.
  const rollerHome = TROUGH_X0 * TILE_SIZE + 32;
  objects.addPluginBadnik('slag-roller', rollerHome, py(FLOOR + 4) - 9, { speed: 100, cycle: 240, patrol: 56 });
  rings(TROUGH_X0 + 0.5, FLOOR - 3, 5, 1.5, 0);

  // 5. Amaca e pilastro alto 13 tile (tx 101–130)
  ground(101, 115, FLOOR);
  ground(116, 126, PILLAR);
  ground(127, 130, FLOOR);
  objects.addPluginGimmick('vine-hammock', px(110), py(FLOOR) - 16, { power: 100, levels: 3, width: 40 });
  for (const ty of [20, 17.5, 15, 12, 9.5]) objects.addRingLine(px(110), py(ty), 1);
  rings(118, PILLAR - 2, 5);
  // Lontano dal bordo: si prende senza saltare verso la galleria.
  objects.monitors.push({ x: px(119), y: py(PILLAR), kind: 'bubble', broken: false });

  // 6. Galleria dal soffitto basso (tx 131–160): corridoio alto 6 tile sotto una montagna piena
  // fino in cima (nessun tetto su cui atterrare dal pilastro).
  ground(131, 160, FLOOR);
  block(134, 153, 0, 19);
  objects.addPluginBadnik('icicle-drop', px(138), py(20) + 8, { width: 64, regrow: 180, shards: 1 });
  objects.addPluginBadnik('icicle-drop', px(143), py(20) + 8, { width: 64, regrow: 180, shards: 1 });
  objects.addPluginBadnik('thread-spider', px(149), py(20) + 14, { length: 64, speed: 100, pause: 40 });
  rings(136, FLOOR - 2, 10, 1.5);
  objects.checkpoints.push({ x: px(158), y: py(FLOOR), activated: false });

  // 7. Fosso con la zattera (tx 161–200): vasca bassa senza spine (167–177), bordino alto un tile
  // (178: ferma chi ci scivola dentro; lo scafo ci passa sopra), poi la buca delle spine (179–186).
  ground(161, 166, FLOOR);
  ground(167, 177, FLOOR + 2);
  ground(178, 178, FLOOR + 1);
  ground(179, 186, FLOOR + 6);
  ground(187, 200, FLOOR);
  const pitX = 179 * TILE_SIZE;
  // Le spine non spingono mai l'eroe dentro il bordino: chi cade colpito si posa sulle punte.
  for (const dx of [12, 44, 76]) objects.spikes.push({ x: pitX + dx, y: py(FLOOR + 6) });
  objects.springs.push({ x: pitX + 104, y: py(FLOOR + 6), dir: 'up', color: 'yellow', animTimer: 0 });
  // Ormeggiata sopra il fosso, col ponte a filo della riva; si ferma contro la riva opposta.
  const skiffHome = 167 * TILE_SIZE + 24;
  objects.addPluginGimmick('sand-skiff', skiffHome, py(FLOOR) + 4, { distance: 187 * TILE_SIZE - 24 - skiffHome, speed: 100, dir: 0 });
  // Anelli all'altezza di chi sta sulla zattera: segnano il tragitto.
  rings(170, 24, 8, 2);
  objects.addPluginBadnik('dune-lurker', px(195), py(FLOOR) - 12, { sniff: 160, leap: 64, patrol: 128 });

  // 8. Anello turbo, terrazza dello Strobodrone (tx 217–244) e Gravimina (tx 245–260)
  ground(201, W - 1, FLOOR);
  // Freccia fissa (Giro 0): il primo incontro con l'anello è senza tempi da azzeccare.
  objects.addPluginGimmick('boost-hoop', px(205), py(FLOOR) - 24, { angle: 45, sweep: 0, speed: 12, size: 14 });
  // Il lancio a 45° passa sopra il bordo della terrazza e atterra verso tx 231.
  block(217, 244, PLATEAU, 20);
  for (let tx = 217; tx <= 244; tx++) terrain.setTile(tx, PLATEAU, TILE.GRASS_FLAT, 'solid');
  // Anelli lungo la traiettoria del lancio (centro dell'eroe).
  for (const [rx, ry] of [[207.1, 22.4], [209.2, 20.6], [211.4, 19], [213.5, 17.6], [215.6, 16.5], [217.6, 15.5], [219.4, 14.8]]) {
    objects.addRingLine(rx * TILE_SIZE + TILE_SIZE / 2, ry * TILE_SIZE, 1);
  }
  objects.addPluginBadnik('strobe-drone', px(240), py(PLATEAU) - 20, { patrol: 48, reload: 105, laser: 4 });
  objects.monitors.push({ x: px(243), y: py(PLATEAU), kind: 'ring', broken: false });
  objects.addPluginBadnik('grav-mine', px(253), py(22) + 8, { accel: 100, leash: 96, cycle: 150 });
  rings(248, FLOOR - 2, 4);

  // 9. Aquilone (tx 264), oltre la portata della Gravimina: sale, passa sul prato e lascia l'eroe poco sopra l'erba
  objects.addPluginGimmick('sea-kite', px(264), py(FLOOR) - 16, kiteRouteConfig([[4, -3], [6, 0], [4, 2]]));
  rings(270, FLOOR - 5, 4);

  objects.signpost = { x: px(W - 12), y: py(FLOOR), groundY: py(FLOOR), triggered: false, spinTimer: 0, hidden: false };

  return {
    name: 'PLUGIN WORKSHOP ACT 1',
    zoneName: 'PLUGIN WORKSHOP',
    actNumber: 1,
    biome: 'emerald',
    theme: 'morning',
    terrain,
    objects,
    loops: [],
    spawnX: 64,
    spawnY: py(FLOOR) - 22,
  };
}

/** Livelli di prova offerti dal menu TEMPLATE dell'editor. */
export const DEMO_LEVELS: readonly DemoLevelInfo[] = [
  { id: 'demo:coast-blocks', label: 'EMERALD COAST A BLOCCHI (PROVA)', build: buildCoastBlocks },
  { id: 'demo:kite-bay', label: 'BAIA DEGLI AQUILONI (PROVA)', build: buildKiteBay },
  { id: 'demo:hollow-cape', label: 'IL CAPO SCAVATO (PROVA)', build: buildHollowCape },
  { id: 'demo:plugin-workshop', label: 'OFFICINA DEI PLUGIN (PROVA)', build: buildPluginWorkshop },
  { id: 'demo:coast-pilot', label: 'PILOTA EMERALD COAST, PEZZO 1 (PROVA)', build: buildCoastPilot },
];
