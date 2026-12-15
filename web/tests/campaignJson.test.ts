/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { TILE } from '../src/engine/tiles';
import {
  CAMPAIGN_STAGE_IDS,
  formatCampaignLevelJSON,
  isCampaignStageId,
  validateCampaignSavePayload,
} from '../src/build/campaignDevSave';
import { placeCampaignBadniks } from '../src/game/campaignBadniks';
import {
  SonicLevelJSON,
  createBlankCustomLevel,
  deserializeLevel,
  serializeLevel,
} from '../src/game/levelSerializer';
import {
  ResizeReport,
  parseLevelSizeInput,
  resizeLevel,
  resizeLevelHeight,
  resizeLevelWidth,
} from '../src/game/levelShare';
import { LEVEL_LIMITS, sanitizeLevelJSON } from '../src/game/levelValidation';
import { RAW_STAGE_BUILDERS } from '../src/game/stageBuilders';
import { STAGES, buildStage, getStageJSON, updateStageJSON } from '../src/game/stages';

const LEVEL_FILES = import.meta.glob<SonicLevelJSON>('../src/game/levels/*.json', {
  eager: true,
  import: 'default',
});
const STAGES_SRC = import.meta.glob('../src/game/stages.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const LEVEL_JSON_DOC = import.meta.glob('../../docs/SONIC_LEVEL_JSON.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('Campagna in file JSON (Milestone 8, punto 8)', () => {
  it('esistono esattamente i 16 file JSON della campagna, ognuno valido e con copia difensiva', () => {
    const fileIds = Object.keys(LEVEL_FILES)
      .map((k) => /\/([a-z0-9]+)\.json$/.exec(k)?.[1])
      .filter((id): id is string => Boolean(id))
      .sort();
    expect(fileIds).toEqual([...CAMPAIGN_STAGE_IDS].sort());
    expect(STAGES.map((s) => s.id)).toEqual([...CAMPAIGN_STAGE_IDS]);

    for (const st of STAGES) {
      const json = getStageJSON(st.id);
      expect(sanitizeLevelJSON(json), st.id).toEqual(json);
      expect(json.zoneName).toBe(st.zone);
      expect(json.actNumber).toBe(st.act);
      expect(json.biome ?? 'emerald').toBe(st.biome);
      expect(json.boss?.name).toBe(st.boss);
      // Mutare la copia restituita non sporca la cache in memoria
      json.name = 'MUTATO';
      expect(getStageJSON(st.id).name).not.toBe('MUTATO');
    }
  });

  it('ogni Act caricato da JSON coincide con il livello di campagna originale (terreno, nemici con phase/cloakAlpha, oggetti, boss)', () => {
    for (const st of STAGES) {
      const expected = RAW_STAGE_BUILDERS[st.id]();
      placeCampaignBadniks(st.id, expected);
      const expectedJson = sanitizeLevelJSON(serializeLevel(expected))!;
      const loadedJson = getStageJSON(st.id);
      expect(loadedJson, st.id).toEqual(expectedJson);

      const fromJson = buildStage(st.id);
      expect(fromJson.terrain.width, st.id).toBe(expected.terrain.width);
      expect(fromJson.terrain.height, st.id).toBe(expected.terrain.height);
      expect(fromJson.objects.enemies.length, st.id).toBe(expected.objects.enemies.length);
      expect(fromJson.objects.pluginBadniks.length, st.id).toBe(expected.objects.pluginBadniks.length);
      expect(fromJson.objects.airBubblers, st.id).toEqual(expected.objects.airBubblers);
    }
  });

  it('stages.ts carica la campagna dai JSON senza importare i costruttori procedurali', () => {
    const src = Object.values(STAGES_SRC)[0];
    expect(src).toContain("import.meta.glob<SonicLevelJSON>('./levels/*.json'");
    for (const forbidden of [
      'levelEmeraldCoastAct1',
      'levelEmeraldCoastAct2',
      'levelHydroRuins',
      'levelVolcanoFoundry',
      'levelZones',
      'levelKit',
      'campaignBadniks',
      'stageBuilders',
    ]) {
      expect(src).not.toContain(forbidden);
    }
  });

  it('updateStageJSON aggiorna subito il livello caricato da buildStage (salvataggio live in sviluppo)', () => {
    const original = getStageJSON('act2');
    try {
      const modified: SonicLevelJSON = { ...original, name: 'EMERALD COAST ACT 2 EDIT' };
      updateStageJSON('act2', modified);
      expect(buildStage('act2').name).toBe('EMERALD COAST ACT 2 EDIT');
    } finally {
      updateStageJSON('act2', original);
    }
    expect(buildStage('act2').name).toBe(original.name);
  });

  it('SonicLevelJSON salva, valida e ripristina phase e cloakAlpha dei nemici', () => {
    const lvl = createBlankCustomLevel();
    lvl.objects.enemies.push(
      {
        x: 320,
        y: 380,
        startX: 320,
        startY: 380,
        vx: 0,
        vy: -6.2,
        patrolRange: 0,
        kind: 'chopper',
        alive: true,
        phase: 1.5,
      },
      {
        x: 480,
        y: 380,
        startX: 480,
        startY: 380,
        vx: 0,
        patrolRange: 0,
        kind: 'newtron',
        alive: true,
        phase: 0,
        cloakAlpha: 0.25,
      },
      {
        x: 640,
        y: 380,
        startX: 640,
        startY: 380,
        vx: -1,
        patrolRange: 48,
        kind: 'motobug',
        alive: true,
        phase: 0,
      }
    );

    const json = serializeLevel(lvl);
    // phase === 0 viene omessa; phase != 0 e cloakAlpha vengono salvate
    expect(json.enemies[0]).toMatchObject({ kind: 'chopper', phase: 1.5, vy: -6.2 });
    expect(json.enemies[1]).toMatchObject({ kind: 'newtron', cloakAlpha: 0.25 });
    expect('phase' in json.enemies[1]).toBe(false);
    expect('phase' in json.enemies[2]).toBe(false);
    expect('cloakAlpha' in json.enemies[2]).toBe(false);

    // sanitizeLevelJSON clampa cloakAlpha in [0, 1] e scarta valori non validi
    const dirty = JSON.parse(JSON.stringify(json)) as SonicLevelJSON;
    (dirty.enemies[0] as Record<string, unknown>).cloakAlpha = 3.5;
    (dirty.enemies[1] as Record<string, unknown>).phase = 'bad';
    const clean = sanitizeLevelJSON(dirty)!;
    expect(clean.enemies[0].cloakAlpha).toBe(1);
    expect('phase' in clean.enemies[1]).toBe(false);

    const rebuilt = deserializeLevel(json);
    expect(rebuilt.objects.enemies[0].phase).toBe(1.5);
    expect(rebuilt.objects.enemies[1].cloakAlpha).toBe(0.25);
    expect(rebuilt.objects.enemies[1].phase).toBe(0);
    expect(rebuilt.objects.enemies[2].cloakAlpha).toBeUndefined();

    // Verifica reale sugli Act di Emerald Coast caricati da JSON
    const act1 = buildStage('act1');
    expect(buildStage('act2').objects.enemies.some((e) => e.kind === 'chopper' && e.phase === 1 && e.vy === -6.8)).toBe(true);
    expect(act1.objects.enemies.some((e) => e.kind === 'newtron' && e.cloakAlpha === 0.25)).toBe(true);
  });

  it('larghezza e altezza libere: il pilota (886×64) si ridimensiona oltre 400 tile e in altezza senza troncamenti', () => {
    const act1 = buildStage('act1');
    expect(act1.terrain.width).toBe(886);
    expect(act1.terrain.height).toBe(64);

    // Prima resizeLevelWidth troncava a 400 tile; ora accetta fino a 2048×256
    const wider = resizeLevelWidth(act1, 1024);
    expect(wider.terrain.width).toBe(1024);
    expect(wider.terrain.height).toBe(64);
    expect(wider.objects.boss).not.toBeNull();

    const taller = resizeLevelHeight(act1, 96);
    expect(taller.terrain.width).toBe(886);
    expect(taller.terrain.height).toBe(96);

    const both = resizeLevel(act1, 1200, 120);
    expect(both.terrain.width).toBe(1200);
    expect(both.terrain.height).toBe(120);

    // Clamp ai limiti del formato
    const clampedHigh = resizeLevel(createBlankCustomLevel(), 9999, 9999);
    expect(clampedHigh.terrain.width).toBe(LEVEL_LIMITS.levelWidth[1]);
    expect(clampedHigh.terrain.height).toBe(LEVEL_LIMITS.levelHeight[1]);
    const clampedLow = resizeLevel(createBlankCustomLevel(), 10, 5);
    expect(clampedLow.terrain.width).toBe(LEVEL_LIMITS.levelWidth[0]);
    expect(clampedLow.terrain.height).toBe(LEVEL_LIMITS.levelHeight[0]);
  });

  it('restringere in altezza elimina gli oggetti rimasti sotto il nuovo bordo inferiore e adegua acqua/lava/spawn', () => {
    const lvl = createBlankCustomLevel(); // 200x44
    lvl.objects.rings.length = 0;
    lvl.objects.scenery.length = 0;
    lvl.objects.addRing(300, 10 * TILE_SIZE);
    lvl.objects.addRing(300, 35 * TILE_SIZE); // oltre 24 tile
    lvl.objects.scenery.push({ x: 320, y: 26 * TILE_SIZE, kind: 'palm' }); // oltre 24 tile
    lvl.waterLevelY = 38 * TILE_SIZE;
    lvl.objects.lavaLevelY = 40 * TILE_SIZE;
    lvl.spawnY = 36 * TILE_SIZE;

    const report: ResizeReport = { removed: 0, bossRemoved: false };
    const shorter = resizeLevelHeight(lvl, 24, report);
    expect(shorter.terrain.height).toBe(24);
    expect(shorter.objects.rings.length).toBe(1);
    expect(shorter.objects.scenery.length).toBe(0);
    expect(report.removed).toBe(2);
    expect(shorter.waterLevelY).toBeLessThan(24 * TILE_SIZE);
    expect(shorter.objects.lavaLevelY!).toBeLessThan(24 * TILE_SIZE);
    expect(shorter.spawnY).toBeLessThan(24 * TILE_SIZE);
  });

  it('parseLevelSizeInput interpreta W×H o solo W e scarta stringhe invalide', () => {
    expect(parseLevelSizeInput('886x64', 200, 44)).toEqual({ width: 886, height: 64 });
    expect(parseLevelSizeInput('600×80', 200, 44)).toEqual({ width: 600, height: 80 });
    expect(parseLevelSizeInput('500, 70', 200, 44)).toEqual({ width: 500, height: 70 });
    expect(parseLevelSizeInput('900', 200, 44)).toEqual({ width: 900, height: 44 });
    expect(parseLevelSizeInput('5000x999', 200, 44)).toEqual({
      width: LEVEL_LIMITS.levelWidth[1],
      height: LEVEL_LIMITS.levelHeight[1],
    });
    expect(parseLevelSizeInput('', 200, 44)).toBeNull();
    expect(parseLevelSizeInput('abc', 200, 44)).toBeNull();
    expect(parseLevelSizeInput('100x-5', 200, 44)).toBeNull();
    expect(parseLevelSizeInput('100x50x20', 200, 44)).toBeNull();
  });

  it('validazione salvataggio campagna in sviluppo: accetta i 16 id, blocca path traversal e payload invalidi', () => {
    const sample = getStageJSON('act1');
    const ok = validateCampaignSavePayload({ id: 'act1', level: sample });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.id).toBe('act1');
      expect(JSON.parse(ok.text)).toEqual(sample);
      expect(ok.text).toBe(formatCampaignLevelJSON(ok.level));
    }

    expect(isCampaignStageId('fortress2')).toBe(true);
    expect(isCampaignStageId('../package')).toBe(false);
    expect(validateCampaignSavePayload({ id: '../package', level: sample })).toMatchObject({ ok: false, status: 400 });
    expect(validateCampaignSavePayload({ id: 'custom', level: sample })).toMatchObject({ ok: false, status: 400 });
    expect(validateCampaignSavePayload({ id: 'act1', level: { version: 2 } })).toMatchObject({ ok: false, status: 400 });
    expect(validateCampaignSavePayload(null)).toMatchObject({ ok: false, status: 400 });
  });

  it('docs/SONIC_LEVEL_JSON.md riporta gli id dei tile coerenti con TILE in engine/tiles.ts', () => {
    const doc = Object.values(LEVEL_JSON_DOC)[0];
    expect(doc).toContain(`\`${TILE.EMPTY}\` = \`TILE.EMPTY\``);
    expect(doc).toContain(`\`${TILE.GRASS_FLAT}\` = \`TILE.GRASS_FLAT\``);
    expect(doc).toContain(`\`${TILE.DIRT_FULL}\` = \`TILE.DIRT_FULL\``);
    expect(doc).toContain(`\`${TILE.SLOPE_45_UP}..${TILE.SLOPE_45_DOWN}\` = \`TILE.SLOPE_45_UP\``);
    expect(doc).toContain(`\`${TILE.SLOPE_26_UP_A}..${TILE.SLOPE_26_DOWN_B}\` = \`TILE.SLOPE_26_UP_A/B\``);
    expect(doc).toContain(`\`${TILE.SLOPE_14_UP_1}..${TILE.SLOPE_14_DOWN_4}\` = \`TILE.SLOPE_14_UP_1..4\``);
    expect(doc).toContain(`\`${TILE.PLATFORM_GRASS}\` = \`TILE.PLATFORM_GRASS\``);
    expect(doc).toContain(`\`${TILE.BRIDGE_LOG}\` = \`TILE.BRIDGE_LOG\``);
    expect(doc).toContain(`\`${TILE.CHECKERED_WALL}\` = \`TILE.CHECKERED_WALL\``);
    expect(doc).toContain(`\`${TILE.DYNAMIC_START}..16383\``);
    expect(doc).toContain(`\`${LEVEL_LIMITS.levelWidth[0]}..${LEVEL_LIMITS.levelWidth[1]}\``);
    expect(doc).toContain(`\`${LEVEL_LIMITS.levelHeight[0]}..${LEVEL_LIMITS.levelHeight[1]}\``);
  });
});
