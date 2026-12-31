import { afterEach, describe, expect, it } from 'vitest';
import { accessibility } from '../src/game/accessibility';
import { BIOME_IDS } from '../src/game/biome';
import { zonePropsFor } from '../src/game/editor';
import { applyEditorTool } from '../src/game/editorTools';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { CAMPAIGN_SCENERY, TIDE_SCENERY, type CampaignSceneryKind } from '../src/game/objectTypes';
import { drawZoneScenery, isZoneScenery } from '../src/gfx/zoneObjectsArt';

const kinds = [...Object.values(CAMPAIGN_SCENERY).flat(), ...TIDE_SCENERY];

function draw(kind: CampaignSceneryKind, tick: number) {
  const rects: [number, number, number, number, string][] = [];
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      rects.push([x, y, w, h, this.fillStyle]);
    },
  };
  drawZoneScenery(ctx as unknown as CanvasRenderingContext2D, kind, 0, 0, tick);
  return rects;
}

afterEach(() => { accessibility.reduceFlashes = false; });

describe('Decori della campagna', () => {
  it('i decori hanno nomi distinti e compaiono nel pennello del proprio bioma', () => {
    expect(new Set(kinds).size).toBe(18);
    for (const biome of BIOME_IDS) {
      for (const kind of CAMPAIGN_SCENERY[biome]) {
        expect(isZoneScenery(kind)).toBe(true);
        expect(zonePropsFor(biome)).toContain(kind);
      }
    }
  });

  it('la grotta completa la palette della costa senza spostare la vela o cambiare gli altri biomi', () => {
    expect(zonePropsFor('emerald').slice(-3)).toEqual(['harbor_sail', 'tide_shell', 'tide_coral']);
    for (const kind of TIDE_SCENERY) {
      expect(isZoneScenery(kind)).toBe(true);
      for (const biome of BIOME_IDS) {
        expect(zonePropsFor(biome).includes(kind)).toBe(biome === 'emerald');
      }
    }
  });

  it('la posa e il salvataggio conservano tipi e coordinate senza cambiare il terreno', () => {
    const level = createBlankCustomLevel();
    const before = serializeLevel(level);
    kinds.forEach((zoneProp, i) => applyEditorTool('zone_prop', level, i * 6 + 2, 25, { zoneProp, monitorKind: 'ring' }));
    const saved = sanitizeLevelJSON(serializeLevel(level));
    expect(saved).not.toBeNull();
    const restored = serializeLevel(deserializeLevel(saved!));
    expect(restored.scenery.slice(before.scenery.length)).toEqual(kinds.map((kind, i) => ({
      kind, x: (i * 6 + 2) * 16 + 8, y: 26 * 16,
    })));
    expect(restored.solidRuns).toEqual(before.solidRuns);
  });

  it.each([...BIOME_IDS, 'grotta'] as const)('%s mantiene il punto di posa e i limiti di ogni fotogramma', (biome) => {
    const pair = biome === 'grotta' ? TIDE_SCENERY : CAMPAIGN_SCENERY[biome];
    pair.forEach((kind, i) => {
      const half = biome === 'grotta' ? (i === 0 ? 36 : 20) : (i === 0 ? 40 : 24);
      const height = i === 1 ? 48 : biome === 'grotta' ? 72 : 112;
      const frames = Array.from({ length: 8 }, (_, f) => draw(kind, 8 * f));
      for (const rects of frames) {
        expect(rects.some(([, y, , h]) => y + h === 0), kind).toBe(true);
        const invalid = rects.filter(([x, y, w, h]) =>
          ![x, y, w, h].every(Number.isInteger) || x < -half || x + w > half || y < -height || y + h > 0 || w < 1 || h < 1);
        expect(invalid, kind).toEqual([]);
      }
      expect(frames.some((r) => JSON.stringify(r) !== JSON.stringify(frames[0])), kind).toBe(true);
      expect(draw(kind, 64)).toEqual(frames[0]);
      accessibility.reduceFlashes = true;
      expect(draw(kind, 24)).toEqual(frames[0]);
      accessibility.reduceFlashes = false;
    });
  });
});
