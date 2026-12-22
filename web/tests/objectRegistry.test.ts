import { describe, expect, it } from 'vitest';
import {
  OBJECT_KINDS,
  OPTIONAL_OBJECT_LISTS,
  OBJECT_POSITION_FIELDS,
  dropObjectListsOutside,
  eraseObjectsAt,
  loadObjectLists,
  saveObjectLists,
  simpleObjectBounds,
} from '../src/game/objectRegistry';
import { LevelObjects } from '../src/game/objects';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { OBJECT_LISTS } from '../src/game/levelValidation';
import { STAGES, getStageJSON } from '../src/game/stages';

const KEYS = OBJECT_KINDS.map((k) => k.list);
/** Gli elenchi sempre scritti nel file (i facoltativi, vuoti, non si scrivono). */
const ALWAYS = KEYS.filter((k) => !OPTIONAL_OBJECT_LISTS.has(k));

describe('Registro unico degli oggetti (Milestone 8, punto 10)', () => {
  it('un elenco per voce, senza doppioni; la validazione usa gli stessi campi di posizione', () => {
    expect(new Set(KEYS).size).toBe(KEYS.length);
    expect(OBJECT_LISTS).toEqual(OBJECT_POSITION_FIELDS);
    expect(Object.keys(OBJECT_LISTS)).toEqual(KEYS);
  });

  it('ogni elenco del registro è un elenco di LevelObjects', () => {
    const objects = new LevelObjects() as unknown as Record<string, unknown>;
    for (const k of KEYS) expect(Array.isArray(objects[k]), k).toBe(true);
  });

  it('nel file gli elenchi stanno nell\'ordine del registro, fra i loop e il boss; i facoltativi vuoti mancano', () => {
    const level = createBlankCustomLevel();
    const keys = Object.keys(serializeLevel(level));
    const at = keys.indexOf('loops');
    expect(keys.slice(at + 1, at + 1 + ALWAYS.length)).toEqual(ALWAYS);
    expect(keys[at + 1 + ALWAYS.length]).toBe('boss');
    expect([...OPTIONAL_OBJECT_LISTS]).toEqual(['cameraZones', 'backWalls']);
    level.objects.addCameraZone(0, 0, 500, 300);
    level.objects.addBackWall(0, 0, 64, 64);
    const withZone = Object.keys(serializeLevel(level));
    expect(withZone.slice(at + 1, at + 1 + KEYS.length)).toEqual(KEYS);
  });

  it.each(STAGES.map((s) => s.id))('%s: caricare e risalvare gli oggetti dà lo stesso file', (id) => {
    const json = getStageJSON(id);
    const objects = new LevelObjects();
    loadObjectLists(objects, json);
    const saved = saveObjectLists(objects) as unknown as Record<string, unknown>;
    const original = json as unknown as Record<string, unknown>;
    for (const k of KEYS) expect(saved[k], `${id} ${k}`).toEqual(original[k] ?? (OPTIONAL_OBJECT_LISTS.has(k) ? undefined : []));
    // e tutto il livello resta uguale
    expect(serializeLevel(deserializeLevel(json))).toEqual(serializeLevel(deserializeLevel(serializeLevel(deserializeLevel(json)))));
  });

  it('gli anelli sparsi da un colpo non si salvano', () => {
    const objects = new LevelObjects();
    objects.addRing(100, 100);
    objects.scatterRings(300, 300, 3);
    expect(saveObjectLists(objects).rings).toEqual([{ x: 100, y: 100 }]);
  });

  it('la gomma prende solo ciò che sta vicino al clic', () => {
    const objects = new LevelObjects();
    objects.addRing(100, 100);
    objects.addRing(200, 100);
    objects.addBumper(100, 160);
    objects.addCollapsingLedge(400, 200, 64);
    objects.addGravityZone(600, 128, 0.5);
    expect(eraseObjectsAt(objects, 105, 104)).toBe(1);
    expect(objects.rings.map((r) => r.x)).toEqual([200]);
    expect(eraseObjectsAt(objects, 420, 210)).toBe(1);
    expect(objects.collapsingLedges).toHaveLength(0);
    expect(eraseObjectsAt(objects, 610, 5)).toBe(1);
    expect(objects.gravityZones).toHaveLength(0);
    expect(eraseObjectsAt(objects, 1000, 1000)).toBe(0);
    expect(objects.bumpers).toHaveLength(1);
  });

  it('restringendo la mappa si tolgono gli oggetti oltre il bordo, con i loro campi di posizione', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    level.objects.addRing(100, 100);
    level.objects.addRing(900, 100);
    level.objects.addRing(100, 900);
    level.objects.addSwingingPlatform(950, 100);
    level.objects.addGravityZone(950, 128, 0.5);
    const snap = serializeLevel(level);
    const before = KEYS.reduce((n, k) => n + ((snap as unknown as Record<string, unknown[]>)[k]?.length ?? 0), 0);
    const removed = dropObjectListsOutside(snap, 800, 800);
    expect(removed).toBe(4);
    expect(snap.rings).toEqual([{ x: 100, y: 100 }]);
    expect(snap.swingingPlatforms).toEqual([]);
    expect(snap.gravityZones).toEqual([]);
    const after = KEYS.reduce((n, k) => n + ((snap as unknown as Record<string, unknown[]>)[k]?.length ?? 0), 0);
    expect(before - after).toBe(4);
  });

  it('cornici semplici per trascinare: solo gli elenchi che ne hanno una', () => {
    const objects = new LevelObjects();
    objects.addRing(100, 100);
    objects.addBridge(0, 200, 4);
    expect(simpleObjectBounds(objects, 'rings', 0)).toEqual({ x: 90, y: 90, w: 20, h: 20 });
    expect(simpleObjectBounds(objects, 'rings', 5)).toBeNull();
    expect(simpleObjectBounds(objects, 'bridges', 0)).toBeNull();
    expect(simpleObjectBounds(objects, 'boss', 0)).toBeNull();
  });
});
