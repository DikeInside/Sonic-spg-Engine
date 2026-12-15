import { PHYS, SensorDir } from '../engine/constants';
import { getBadnikPlugin, getGimmickPlugin, registerBadnikPlugin, registerGimmickPlugin } from './plugins';
import type { BadnikPlugin, GimmickPlugin } from './plugins';
import { ZONE_BADNIK_PLUGINS } from './zoneBadniks';
import { STOCK_GIMMICK_PLUGINS } from './stockGimmicks';
import { ZONE_GIMMICK_PLUGINS } from './zoneGimmicks';

/**
 * Plugin di esempio inclusi nel gioco, scritti solo con la Plugin API pubblica: servono da modello
 * per i nemici e i gimmick nuovi. Si registrano all'avvio (`registerBuiltinPlugins` in `main.ts`)
 * e compaiono nelle schede NEMICI e GIMMICK dell'editor.
 */

const HOPBOT_RADIUS = 12;
const HOPBOT_GRAVITY = 0.25;

/**
 * Hopbot: robottino a cupola su una molla. Aspetta, si gira verso l'eroe e salta verso di lui
 * restando nella sua zona di pattuglia; se finisce in un burrone sparisce.
 */
export const hopbotPlugin: BadnikPlugin = {
  kind: 'hopbot',
  label: 'Hopbot',
  description: 'Robot a molla che salta verso l\'eroe (plugin di esempio)',
  hitboxRadius: HOPBOT_RADIUS,
  placement: 'ground',
  config: [
    { key: 'hop', label: 'Altezza salto', default: 48, min: 16, max: 112, step: 8 },
    { key: 'patrol', label: 'Pattuglia px', default: 64, min: 0, max: 192, step: 8 },
    { key: 'wait', label: 'Pausa (frame)', default: 50, min: 20, max: 140, step: 5 },
  ],
  create: (x, y, config) => ({
    x,
    y,
    vx: 0,
    vy: 0,
    alive: true,
    data: {
      startX: x,
      startY: y,
      hop: Number(config?.hop ?? 48),
      patrol: Number(config?.patrol ?? 64),
      wait: Number(config?.wait ?? 50),
      timer: 30,
      airborne: false,
      facing: -1,
      squash: 0,
    },
  }),
  step: (e, ctx) => {
    const d = e.data as {
      startX: number;
      startY: number;
      hop: number;
      patrol: number;
      wait: number;
      timer: number;
      airborne: boolean;
      facing: number;
      squash: number;
    };
    if (d.squash > 0) d.squash--;

    if (!d.airborne) {
      const dx = ctx.player.x - e.x;
      if (Math.abs(dx) < 220 && !ctx.player.dead) d.facing = dx >= 0 ? 1 : -1;
      if (--d.timer > 0) return;
      // Salto: la spinta verticale arriva esattamente all'altezza scelta.
      e.vy = -Math.sqrt(2 * HOPBOT_GRAVITY * d.hop);
      const target = e.x + d.facing * 48;
      const inRange = Math.abs(target - d.startX) <= d.patrol;
      e.vx = inRange ? d.facing * 1.1 : 0;
      d.airborne = true;
      return;
    }

    e.vy += HOPBOT_GRAVITY;
    e.x += e.vx;
    e.y += e.vy;
    if (Math.abs(e.x - d.startX) > d.patrol) {
      e.x = d.startX + Math.sign(e.x - d.startX) * d.patrol;
      e.vx = 0;
    }
    if (e.vy > 0) {
      const floor = ctx.terrain.castSensor(e.x, e.y + HOPBOT_RADIUS, SensorDir.DOWN, 0, false);
      if (floor.found && floor.distance <= 0) {
        e.y += floor.distance;
        e.vx = 0;
        e.vy = 0;
        d.airborne = false;
        d.timer = d.wait;
        d.squash = 8;
      }
    }
    if (e.y > d.startY + 480) e.alive = false; // caduto nel vuoto
  },
  draw: (ctx, e, sx, sy, tick) => {
    const d = e.data as { airborne: boolean; facing: number; squash: number };
    const squash = d.squash > 0 ? 3 : 0;
    const stretch = d.airborne && e.vy < 0 ? 3 : 0;

    // Molla sotto la cupola
    const springTop = sy + 2 - squash;
    const springBottom = sy + HOPBOT_RADIUS + stretch;
    ctx.strokeStyle = '#c9ced8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const turns = 4;
    for (let i = 0; i <= turns * 2; i++) {
      const t = i / (turns * 2);
      const px = sx + (i % 2 === 0 ? -5 : 5);
      const py = springTop + (springBottom - springTop) * t;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(sx - 7, springBottom - 1, 14, 3);

    // Cupola d'acciaio con fascia scura
    const domeY = springTop - 1;
    ctx.fillStyle = '#0b1640';
    ctx.beginPath();
    ctx.arc(sx, domeY, 11, Math.PI, 0);
    ctx.lineTo(sx + 11, domeY + 3);
    ctx.lineTo(sx - 11, domeY + 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9aa4b8';
    ctx.beginPath();
    ctx.arc(sx, domeY, 10, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d7dde8';
    ctx.fillRect(sx - 6, domeY - 8, 4, 3);
    ctx.fillStyle = '#5b6478';
    ctx.fillRect(sx - 10, domeY - 1, 20, 3);

    // Visiera con l'occhio rivolto all'eroe
    ctx.fillStyle = '#0b1640';
    ctx.fillRect(sx - 7, domeY - 6, 14, 5);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(sx - 2 + d.facing * 3, domeY - 5, 4, 3);

    // Antenna con luce che lampeggia
    ctx.fillStyle = '#5b6478';
    ctx.fillRect(sx - 1, domeY - 15, 2, 5);
    ctx.fillStyle = Math.floor(tick / 12) % 2 === 0 ? '#ef4444' : '#7f1d1d';
    ctx.fillRect(sx - 2, domeY - 17, 4, 3);
  },
};

/**
 * Ventola: soffia una corrente verso l'alto. Chi ci entra in volo viene spinto su, chi ci cade
 * dentro rallenta: serve per raggiungere piattaforme alte.
 */
export const updraftFanPlugin: GimmickPlugin = {
  kind: 'updraft_fan',
  label: 'Ventola',
  description: 'Corrente d\'aria verso l\'alto: salta dentro per salire (plugin di esempio)',
  placement: 'ground',
  size: 16,
  config: [
    { key: 'height', label: 'Altezza px', default: 112, min: 48, max: 256, step: 8 },
    { key: 'power', label: 'Spinta %', default: 35, min: 10, max: 80, step: 5 },
  ],
  create: (x, y, config) => ({
    x,
    y,
    data: { height: Number(config?.height ?? 112), power: Number(config?.power ?? 35) },
  }),
  step: (g, ctx) => {
    const p = ctx.player;
    const height = Number(g.data.height);
    const baseY = g.y + 8;
    if (p.dead || p.grounded) return;
    if (Math.abs(p.x - g.x) > 18 || p.y > baseY || p.y < baseY - height) return;
    const lift = Number(g.data.power) / 100;
    p.ysp = Math.max(-4.5, p.ysp - lift - PHYS.GRV); // compensa la gravità e poi spinge
  },
  draw: (ctx, g, sx, sy, tick) => {
    const height = Number(g.data.height);
    const baseY = sy + 8;

    // Corrente d'aria: trattini che salgono
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#bae6fd';
    for (let i = 0; i < 8; i++) {
      const travel = (tick * 2 + i * 37) % height;
      const lane = ((i * 7) % 5) - 2;
      ctx.fillRect(sx + lane * 5 - 1, baseY - travel - 6, 2, 6);
    }
    ctx.globalAlpha = 1;

    // Base e griglia
    ctx.fillStyle = '#0b1640';
    ctx.fillRect(sx - 16, baseY - 2, 32, 10);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(sx - 15, baseY - 1, 30, 8);
    ctx.fillStyle = '#334155';
    ctx.fillRect(sx - 13, baseY - 1, 26, 3);

    // Pale che girano viste di taglio
    const phase = Math.floor(tick / 2) % 4;
    ctx.fillStyle = '#e2e8f0';
    const w = [12, 8, 2, 8][phase];
    ctx.fillRect(sx - w, baseY - 1, w * 2, 2);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(sx - 2, baseY + 3, 4, 3);
  },
};

/** Registra i plugin di esempio, senza sostituire un plugin con lo stesso nome già registrato. */
export function registerBuiltinPlugins(): void {
  if (!getBadnikPlugin(hopbotPlugin.kind)) registerBadnikPlugin(hopbotPlugin);
  // Gli otto nemici di zona (uno per bioma): schede NEMICI dell'editor.
  for (const p of ZONE_BADNIK_PLUGINS) if (!getBadnikPlugin(p.kind)) registerBadnikPlugin(p);
  if (!getGimmickPlugin(updraftFanPlugin.kind)) registerGimmickPlugin(updraftFanPlugin);
  // I quattro gimmick di zona: scheda GIMMICK dell'editor.
  for (const p of ZONE_GIMMICK_PLUGINS) if (!getGimmickPlugin(p.kind)) registerGimmickPlugin(p);
  // I sette gimmick di serie (molla, piattaforma e tubo su un percorso, cavatappi, interruttore, porta, corrente).
  for (const p of STOCK_GIMMICK_PLUGINS) if (!getGimmickPlugin(p.kind)) registerGimmickPlugin(p);
}
