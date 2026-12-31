import { TILE_SIZE as T } from '../engine/constants';
import { flat, RockCanvas, steps, straightRoad } from '../engine/rockCanvas';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import type { LevelData } from './levelEmeraldCoast';
import { LevelObjects } from './objects';
import { kiteRouteConfig } from './zoneGimmicks';

/**
 * Baia degli Aquiloni. Il bivio è in volo: il salto stacca dalla maniglia e conserva la spinta.
 * Gli anelli a rombo indicano dove staccarsi, quelli in fila accompagnano il volo fino all'approdo.
 * Coordinate in tile. Il template torna ogni volta nuovo, anche dopo averlo provato nell'editor.
 */
export function buildKiteBay(): LevelData {
  const width = 576, height = 64;
  const rock = new RockCanvas(width, height);
  const terrain = new TerrainMap(width, height);
  const objects = new LevelObjects();

  // La caletta delle reti. La banchina s'interrompe subito dopo il primo palo.
  // Sotto i tetti si può correre lungo il molo o scendere fra i piloni, a pelo d'acqua.
  rock.fill(0, 47, straightRoad([[0, 35], [17, 35], [29, 39], [47, 39]]));
  rock.fill(47, 128, straightRoad([[47, 51], [66, 51], [73, 54], [83, 54], [90, 51], [110, 51], [119, 47], [128, 47]]));
  rock.fill(78, 115, straightRoad([[78, 36], [95, 36], [107, 40], [115, 40]]),
    steps([[78, 39], [82, 43], [108, 45], [112, 43]]));
  rock.fill(128, 181, straightRoad([[128, 47], [138, 43], [146, 40], [181, 40]]));
  rock.fill(98, 119, flat(25), steps([[98, 28], [102, 31], [113, 29]]));

  // L'arsenale. Rincorsa sul tetto del capannone per agganciare il secondo aquilone.
  // Il giro dal basso si vede fra i due pennoni. Sotto le assi c'è una scala di recupero.
  rock.fill(181, 231, straightRoad([[181, 40], [190, 40], [204, 47], [231, 47]]));
  rock.fill(231, 250, steps([[231, 55], [241, 53], [246, 50]]));
  rock.fill(250, 292, straightRoad([[250, 47], [262, 47], [278, 41], [292, 41]]));
  rock.fill(232, 252, flat(25), steps([[232, 28], [236, 32], [247, 29]]));
  rock.fill(261, 275, flat(22), flat(26));

  // Le due vele. La rotta si abbassa al centro della baia. Saltando prima della picchiata
  // si può invece prendere la seconda maniglia in quota e attraversare la cascata dall'alto.
  rock.fill(292, 324, flat(41));
  rock.fill(324, 410, straightRoad([[324, 50], [341, 50], [353, 54], [374, 54], [386, 49], [410, 49]]));
  rock.fill(370, 397, straightRoad([[370, 39], [380, 39], [390, 35], [397, 35]]),
    steps([[370, 42], [374, 44], [386, 42], [393, 39]]));
  rock.fill(410, 440, straightRoad([[410, 45], [417, 45], [427, 41], [440, 41]]));
  rock.fill(405, 417, flat(21), flat(25));

  // Il salto del tramonto. La freccia porta sul belvedere, chi passa sotto può
  // guadagnarlo da sinistra con due salti o prendere la rincorsa per il giro finale.
  rock.fill(440, 474, flat(37));
  rock.fill(474, width, straightRoad([[474, 41], [545, 41], [556, 45], [width, 45]]));
  rock.fill(475, 489, flat(31), steps([[475, 34], [479, 36], [485, 34]]));
  rock.stampTo(terrain);

  const loops = [
    { centerTx: 216, bottomFloorTy: 47, radiusTiles: 7 },
    { centerTx: 533, bottomFloorTy: 41, radiusTiles: 7 },
  ];
  for (const l of loops) terrain.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);

  // Tetti e traversi sottili: si sale da sotto. I sostegni sono sullo sfondo.
  const roof = (left: number, right: number, y: number) => {
    for (let x = left; x < right; x++) terrain.setTile(x, y, TILE.PLATFORM_GRASS, 'solid');
    for (const x of [left + 1, right - 2]) objects.addBackWall(x * T, y * T, T, rock.floorPx(x, y) - y * T);
  };
  roof(66, 83, 25);
  roof(83, 93, 21);
  roof(175, 193, 36);
  roof(350, 368, 21);
  roof(421, 430, 26);
  roof(466, 474, 34);
  objects.addBridge(115 * T, 40 * T, 13);
  objects.addBridge(252 * T, 25 * T, 9);
  objects.addCollapsingLedge(240.5 * T, 47 * T, 19 * T, 'planks');
  objects.addCollapsingLedge(403.5 * T, 35 * T, 13 * T, 'planks');

  const kite = (x: number, floor: number, legs: [number, number][], speed: number) =>
    objects.addPluginGimmick('sea-kite', x * T, (floor - 1) * T, kiteRouteConfig(legs, speed));
  kite(44, 39, [[12, -9], [13, -1], [14, 4], [6, 0]], 6);
  kite(189, 36, [[12, -12], [15, -5], [12, -1], [9, 4]], 7);
  kite(321, 41, [[11, -9], [10, -7], [8, 0], [15, 11], [10, 0]], 7);
  kite(364, 21, [[10, -8], [12, -2], [12, 5], [10, 1]], 8);
  objects.addPluginGimmick('boost-hoop', 455 * T, 37 * T - 22, { angle: 45, speed: 12, size: 16, sweep: 0 });
  for (const [x, y] of [[205, 47], [521, 41]]) objects.dashPads.push({ x: x * T, y: y * T, dir: 1, cooldown: 0 });
  for (const [x, y] of [[157, 40], [302, 41], [434, 41]]) objects.checkpoints.push({ x: x * T, y: y * T, activated: false });
  for (const [x, y, kind] of [[88, 21, 'shoes'], [266, 22, 'lightning'], [411, 21, 'invincibility']] as const)
    objects.monitors.push({ x: x * T, y: y * T, kind, broken: false });
  for (const [x, y] of [[67, 45], [167, 34], [284, 35], [337, 44], [446, 31]])
    objects.addPluginBadnik('skimmer', x * T, y * T, { patrol: 48, dive: 80, speed: 90 });

  const row = (x: number, floor: number, n: number) => objects.addRingLine(x * T, floor * T - 22, n, 2 * T, 0);
  for (const [x, floor, n] of [
    [9, 35, 4], [32, 39, 4], [55, 51, 5], [72, 25, 4], [103, 25, 4], [84, 36, 4], [91, 51, 3],
    [118, 40, 4], [149, 40, 3], [178, 36, 4], [223, 47, 4], [238, 25, 5], [234, 55, 3], [256, 47, 3],
    [293, 41, 3], [311, 41, 3], [353, 21, 4], [357, 54, 6], [375, 39, 3], [392, 49, 5], [421, 26, 4],
    [448, 37, 3], [478, 31, 4], [501, 41, 4], [513, 41, 3], [542, 41, 2], [557, 45, 3],
  ]) row(x, floor, n);
  for (const [x, y] of [[59, 29], [345, 24]]) {
    for (const [dx, dy] of [[0, -2], [2, 0], [0, 2], [-2, 0]]) objects.addRing((x + dx) * T, (y + dy) * T);
  }
  for (const [x, y] of [
    [49, 34], [52, 32], [65, 28], [75, 29.5], [79, 30.5], [82, 31.5],
    [195, 29], [198, 26], [204, 22], [210, 20], [216, 18], [222, 17.5], [228, 17],
    [328, 34], [333, 30], [337, 27], [355, 27.5], [360, 31], [365, 35],
    [369, 16], [374, 12], [380, 11], [386, 10], [392, 12.5], [398, 15],
    [458, 33], [461, 30.5], [464, 28.5], [467, 27], [470, 26],
  ]) objects.addRing(x * T, y * T);

  // Vele di fondo alle partenze e agli approdi. Le maniglie in primo piano restano libere.
  for (const [x, y] of [[8, 35], [39, 39], [69, 25], [94, 36], [111, 40], [183, 36], [235, 25],
    [255, 47], [315, 41], [355, 21], [389, 49], [425, 26], [467, 34], [508, 41], [561, 45]])
    objects.scenery.push({ x: x * T, y: y * T, kind: 'harbor_sail' });
  for (const [x, y] of [[3, 35], [80, 36], [150, 40], [174, 40], [248, 25], [278, 41],
    [309, 41], [340, 50], [393, 35], [416, 45], [488, 31], [570, 45]])
    objects.scenery.push({ x: x * T, y: y * T + 1, kind: 'palm' });
  for (const [x, y] of [[49, 41], [119, 41], [235, 48], [329, 43], [401, 36]])
    objects.scenery.push({ x: x * T, y: y * T, kind: 'waterfall' });
  for (const [x, y] of [[15, 35], [63, 51], [101, 25], [130, 46], [180, 36], [228, 47], [253, 47],
    [291, 41], [319, 41], [371, 54], [395, 35], [431, 41], [460, 37], [481, 31], [559, 45]])
    objects.scenery.push({ x: x * T, y: y * T + 1, kind: 'purple_flower' });
  objects.signpost = { x: 565 * T, y: 45 * T, groundY: 45 * T, triggered: false, spinTimer: 0, hidden: false };

  return {
    name: 'BAIA DEGLI AQUILONI', zoneName: 'BAIA DEGLI AQUILONI', actNumber: 1,
    biome: 'emerald', theme: 'sunset', waterLevelY: 54 * T, terrain, objects, loops,
    spawnX: 5 * T, spawnY: 35 * T - 22,
  };
}
