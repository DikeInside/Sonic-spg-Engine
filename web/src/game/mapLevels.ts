/**
 * I livelli che la mappa intera (`map.html`) sa mostrare: gli Act della campagna, i livelli di prova e quelli salvati
 * negli slot dell'editor su questo browser. Nessun DOM.
 */
import { DEMO_LEVELS } from './demoLevels';
import type { LevelData } from './levelEmeraldCoast';
import { type StorageLike, listLevelSlots, loadLevelSlot } from './levelSlots';
import { STAGES, buildStage } from './stages';

/** Davanti all'id di uno slot, perché non si confonda con quello di un Act. */
const SLOT_PREFIX = 'slot:';

export interface MapLevelGroup {
  /** Titolo del gruppo nel menu; vuoto per la campagna. */
  label: string;
  levels: Array<{ id: string; label: string }>;
}

export function slotMapId(slotId: string): string {
  return SLOT_PREFIX + slotId;
}

/** Le voci del menu, nell'ordine; il gruppo degli slot c'è solo se ce n'è almeno uno. */
export function mapLevelGroups(storage?: StorageLike | null): MapLevelGroup[] {
  const slots = listLevelSlots(storage).map((s) => ({ id: slotMapId(s.id), label: s.name || 'Senza nome' }));
  return [
    { label: '', levels: STAGES.map((s) => ({ id: s.id, label: `${s.zone} ${s.act}` })) },
    { label: 'Livelli di prova', levels: DEMO_LEVELS.map((d) => ({ id: d.id, label: d.label })) },
    ...(slots.length > 0 ? [{ label: 'I tuoi livelli (slot dell\'editor)', levels: slots }] : []),
  ];
}

/** Il livello di una voce, appena costruito; null se lo slot non c'è più o non si legge. */
export function buildMapLevel(id: string, storage?: StorageLike | null): LevelData | null {
  if (id.startsWith(SLOT_PREFIX)) return loadLevelSlot(id.slice(SLOT_PREFIX.length), storage);
  const demo = DEMO_LEVELS.find((d) => d.id === id);
  if (demo) return demo.build();
  const stage = STAGES.find((s) => s.id === id);
  return stage ? buildStage(stage.id) : null;
}
