/**
 * Mappa intera di un Act della campagna o di un livello di prova (`map.html`, Milestone 7). Disegna tutto il livello
 * in un'immagine con il renderer del gioco: terreno, pareti di fondo, scenario, oggetti, acqua; senza cielo né eroe.
 * Sopra la mappa mette
 * la griglia delle schermate (424×240), i conti per schermata, il percorso del giocatore automatico colorato per
 * velocità e una striscia con le strade sovrapposte. Le misure sono in `game/actMetrics.ts`.
 *
 * Serve per guardare un Act tutto insieme e per confrontarlo, con gli stessi numeri, con i livelli di riferimento.
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from './engine/constants';
import {
  measureAct,
  measureRoute,
  ROUTE_FAST_SPEED,
  ROUTE_SLOW_SPEED,
  type ActMetrics,
  type RouteMetrics,
} from './game/actMetrics';
import { registerBuiltinPlugins } from './game/builtinPlugins';
import { DEMO_LEVELS } from './game/demoLevels';
import type { LevelData } from './game/levelEmeraldCoast';
import { STAGES, buildStage, type BuiltInStageId } from './game/stages';
import { createSpriteAtlas } from './gfx/pixelAtlas';
import { PixelRenderer } from './gfx/renderer';

/** Cielo neutro dietro il livello: il terreno di ogni Zona si legge bene sopra. */
const SKY = '#a9c6e0';
/** Altezza della striscia delle strade sovrapposte, in pixel della pagina. */
const LAYER_STRIP = 18;

/** Colore del percorso: blu quasi fermo, verde, giallo, rosso lanciato. */
function routeColor(speed: number): string {
  if (speed < ROUTE_SLOW_SPEED) return '#3b82f6';
  if (speed < 5) return '#22c55e';
  if (speed < ROUTE_FAST_SPEED) return '#eab308';
  return '#ef4444';
}

/** Colore della striscia: nero nessun pavimento (fossa), grigio una strada, giallo due, verde tre o più. */
function layerColor(floors: number): string {
  return ['#0b0b0b', '#64748b', '#eab308', '#22c55e'][Math.min(3, floors)];
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const actSel = $<HTMLSelectElement>('act');
const scaleSel = $<HTMLSelectElement>('scale');
const canvas = $<HTMLCanvasElement>('map');
const status = $<HTMLSpanElement>('status');
const toggles = { grid: $<HTMLInputElement>('grid'), counts: $<HTMLInputElement>('counts'), route: $<HTMLInputElement>('route'), layers: $<HTMLInputElement>('layers') };

registerBuiltinPlugins();
const atlas = createSpriteAtlas();
const renderer = new PixelRenderer(atlas);

let level: LevelData | null = null;
let metrics: ActMetrics | null = null;
let route: RouteMetrics | null = null;
let routeFor: string | null = null;
let routeJob = 0;

const pct = (n: number) => `${Math.round(n * 100)}%`;
const num = (n: number, d = 1) => n.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });

function drawWorld(ctx: CanvasRenderingContext2D, lv: LevelData, scale: number): void {
  const chunk = document.createElement('canvas');
  chunk.width = SCREEN_WIDTH;
  chunk.height = SCREEN_HEIGHT;
  const zc = chunk.getContext('2d')!;
  ctx.fillStyle = SKY;
  ctx.fillRect(0, 0, lv.terrain.pixelWidth * scale, lv.terrain.pixelHeight * scale);
  for (let py = 0; py < lv.terrain.pixelHeight; py += SCREEN_HEIGHT) {
    for (let px = 0; px < lv.terrain.pixelWidth; px += SCREEN_WIDTH) {
      zc.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
      renderer.renderWorldLayers(zc, lv, px, py, 0, 'sonic');
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(chunk, px * scale, py * scale, SCREEN_WIDTH * scale, SCREEN_HEIGHT * scale);
    }
  }
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.font = '10px "Courier New", monospace';
  const w = ctx.measureText(text).width + 6;
  ctx.fillStyle = 'rgba(6, 8, 18, 0.72)';
  ctx.fillRect(x, y, w, 13);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(text, x + 3, y + 10);
}

function drawOverlays(ctx: CanvasRenderingContext2D, lv: LevelData, m: ActMetrics, scale: number): void {
  const W = lv.terrain.pixelWidth * scale;
  const H = lv.terrain.pixelHeight * scale;
  if (toggles.grid.checked) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= lv.terrain.pixelWidth; x += SCREEN_WIDTH) {
      ctx.moveTo(Math.round(x * scale) + 0.5, 0);
      ctx.lineTo(Math.round(x * scale) + 0.5, H);
    }
    for (let y = 0; y <= lv.terrain.pixelHeight; y += SCREEN_HEIGHT) {
      ctx.moveTo(0, Math.round(y * scale) + 0.5);
      ctx.lineTo(W, Math.round(y * scale) + 0.5);
    }
    ctx.stroke();
  }
  if (toggles.grid.checked || toggles.counts.checked) {
    m.screens.forEach((s, i) => {
      const x = Math.round(s.x * scale) + 2;
      if (toggles.grid.checked) label(ctx, `S${i + 1} · tx ${Math.floor(s.x / TILE_SIZE)}`, x, 2);
      if (toggles.counts.checked) {
        label(ctx, `A ${s.rings}  N ${s.enemies}`, x, 17);
        label(ctx, `M ${s.monitors}  G ${s.gimmicks + s.springs}`, x, 32);
        label(ctx, `strade ${s.maxFloors} · h ${s.spanTiles}`, x, 47);
      }
    });
  }
  if (toggles.route.checked && route && routeFor === actSel.value) {
    ctx.lineWidth = Math.max(2, 3 * scale);
    ctx.lineCap = 'round';
    const pts = route.samples;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (Math.abs(b.x - a.x) > 200 || Math.abs(b.y - a.y) > 200) continue;
      ctx.strokeStyle = routeColor(b.speed);
      ctx.beginPath();
      ctx.moveTo(a.x * scale, a.y * scale);
      ctx.lineTo(b.x * scale, b.y * scale);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff2050';
    ctx.font = `bold ${Math.max(12, 20 * scale)}px sans-serif`;
    for (const d of route.deathsAt) ctx.fillText('✕', d.x * scale - 5, d.y * scale + 5);
  }
  if (toggles.layers.checked) {
    const colW = TILE_SIZE * scale;
    m.floors.forEach((col, tx) => {
      ctx.fillStyle = layerColor(col.length);
      ctx.fillRect(tx * colW, H, Math.ceil(colW), LAYER_STRIP);
    });
  }
}

function showMetrics(m: ActMetrics): void {
  const c = m.counts;
  const p = m.perScreen;
  const g = m.ringGroups;
  const rows = [
    `<div><b>Dimensioni</b> ${m.widthTiles}×${m.heightTiles} tile · ${num(m.screensWide)} schermate di larghezza</div>`,
    `<div><b>Altezza usata</b> dal pavimento più alto (riga ${m.floorTop}) al più basso (riga ${m.floorBottom}): ${num(m.heightScreens)} schermate</div>`,
    `<div><b>Strade sovrapposte</b> (quota della lunghezza) nessuna ${pct(m.layerShare[0])} · una ${pct(m.layerShare[1])} · due ${pct(m.layerShare[2])} · tre o più ${pct(m.layerShare[3])}</div>`,
    `<div><b>Altezza per schermata</b> media ${num(m.screenSpanMean)} tile · massima ${m.screenSpanMax}</div>`,
    `<div><b>Per schermata</b> anelli ${num(p.rings)} · nemici ${num(p.enemies, 2)} · monitor ${num(p.monitors, 2)} · molle ${num(p.springs, 2)} · gimmick ${num(p.gimmicks, 2)}</div>`,
    `<div><b>Anelli</b> ${c.rings} in ${g.count} gruppi (in media ${num(g.meanSize)}, il più grande ${g.largest}, isolati ${g.singles})</div>`,
    `<div><b>Totali</b> nemici ${c.enemies} · monitor ${c.monitors} · molle ${c.springs} · segnapunti ${c.checkpoints} · punte ${c.spikes} · gimmick ${c.gimmicks}</div>`,
  ];
  if (route && routeFor === actSel.value) {
    const r = route;
    rows.push(
      `<div><b>Percorso di Sonic</b> (giocatore automatico) ${r.reached ? 'arriva al boss' : 'non arriva al boss'} in ${num(r.seconds)} s · velocità media ${num(r.meanSpeed)} px/f · lanciato ${pct(r.fastShare)} · quasi fermo ${pct(r.slowShare)} · morti ${r.deaths} · salti avanti ${r.warps} · quota da ${Math.round(r.topY / TILE_SIZE)} a ${Math.round(r.bottomY / TILE_SIZE)} (righe)</div>`
    );
  }
  $('metrics').innerHTML = rows.join('');
}

function showLegend(): void {
  const sw = (color: string, text: string) => `<span><i style="background:${color}"></i>${text}</span>`;
  $('legend').innerHTML = [
    'Percorso:',
    sw(routeColor(0), `quasi fermo (< ${ROUTE_SLOW_SPEED})`),
    sw(routeColor(3), '< 5 px/f'),
    sw(routeColor(6), `< ${ROUTE_FAST_SPEED}`),
    sw(routeColor(ROUTE_FAST_SPEED), `lanciato (≥ ${ROUTE_FAST_SPEED})`),
    '· Strade:',
    sw(layerColor(0), 'fossa'),
    sw(layerColor(1), 'una'),
    sw(layerColor(2), 'due'),
    sw(layerColor(3), 'tre o più'),
    '· Conti: A anelli, N nemici, M monitor, G gimmick e molle, h altezza usata (tile)',
  ].join(' ');
}

function redraw(): void {
  if (!level || !metrics) return;
  const scale = Number(scaleSel.value);
  canvas.width = Math.ceil(level.terrain.pixelWidth * scale);
  canvas.height = Math.ceil(level.terrain.pixelHeight * scale) + (toggles.layers.checked ? LAYER_STRIP : 0);
  const ctx = canvas.getContext('2d')!;
  drawWorld(ctx, level, scale);
  drawOverlays(ctx, level, metrics, scale);
  showMetrics(metrics);
}

/** Un Act della campagna o un livello di prova dell'editor (come il nuovo pilota, rifatto un pezzo alla volta). */
function buildAny(id: string): LevelData {
  const demo = DEMO_LEVELS.find((d) => d.id === id);
  return demo ? demo.build() : buildStage(id as BuiltInStageId);
}

function loadAct(id: string): void {
  level = buildAny(id);
  metrics = measureAct(level);
  const url = new URL(location.href);
  url.searchParams.set('act', id);
  history.replaceState(null, '', url);
  redraw();
  if (routeFor === id) return;
  route = null;
  const job = ++routeJob;
  status.textContent = 'calcolo il percorso…';
  // Il giro del giocatore automatico dura qualche secondo: prima si mostra la mappa.
  setTimeout(() => {
    if (job !== routeJob) return;
    route = measureRoute(buildAny(id));
    routeFor = id;
    status.textContent = '';
    redraw();
  }, 30);
}

for (const s of STAGES) {
  const o = document.createElement('option');
  o.value = s.id;
  o.textContent = `${s.zone} ${s.act}`;
  actSel.appendChild(o);
}
const demos = document.createElement('optgroup');
demos.label = 'Livelli di prova';
for (const d of DEMO_LEVELS) {
  const o = document.createElement('option');
  o.value = d.id;
  o.textContent = d.label;
  demos.appendChild(o);
}
actSel.appendChild(demos);
const wanted = new URL(location.href).searchParams.get('act');
if (wanted && [...actSel.options].some((o) => o.value === wanted)) actSel.value = wanted;

actSel.addEventListener('change', () => loadAct(actSel.value));
scaleSel.addEventListener('change', redraw);
for (const t of Object.values(toggles)) t.addEventListener('change', redraw);
$('png').addEventListener('click', () => {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mappa-${actSel.value}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
});
showLegend();

// Gli sprite (anelli, monitor, nemici) arrivano dall'atlante: si aspetta che sia pronto, al più 5 secondi.
status.textContent = 'carico gli sprite…';
const started = performance.now();
const waitAtlas = () => {
  if (atlas.ready || performance.now() - started > 5000) {
    status.textContent = '';
    loadAct(actSel.value);
  } else setTimeout(waitAtlas, 50);
};
waitAtlas();
