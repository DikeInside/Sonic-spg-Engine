#ifndef BIOMES_H
#define BIOMES_H

#ifndef HEADLESS_TEST
#include "raylib.h"

typedef enum {
    BIOME_INDUSTRIAL_LIGHT = 0,
    BIOME_GREEN_COAST      = 1,
    BIOME_NEON_METRO       = 2,
    BIOME_MARBLE_RUINS     = 3,
    BIOME_HYDRO_CAVERN     = 4,
    BIOME_CASINO_CARNIVAL  = 5,
    BIOME_SKY_SANCTUARY    = 6,
    BIOME_MAGMA_FOUNDRY    = 7,
    BIOME_CYBER_FORTRESS   = 8,
    BIOME_COUNT            = 9
} BiomeType;

#define BIOME_GREEN_HILL BIOME_GREEN_COAST

typedef struct {
    BiomeType type;
    const char *name;
    const char *hud_tag;
    Texture2D tileset;
    Texture2D background;
    Texture2D background_mid;
    Color sky_clear_color;

    // Colori tematici per la corona circolare del Gauntlet Loop 360°
    Color loop_track_color1;   // Segmento radiale 1 (scacchiera / metallo)
    Color loop_track_color2;   // Segmento radiale 2
    Color loop_inner_edge;     // Pista interna di aderenza (erba verde / ciano neon)
    Color loop_inner_glow;     // Bagliore interno (lime / ciano chiaro)
    Color loop_outer_edge;     // Bordo esterno (marrone scuro / viola neon)
    Color loop_underpass_bg;   // Sfondo del tunnel underpass
    Color loop_underpass_line; // Bordo del tunnel underpass
    Color trigger_a_color;     // Indicatore Trigger A (45° overpass)
    Color trigger_b_color;     // Indicatore Trigger B (315° exit)
} BiomeData;

typedef struct {
    BiomeData biomes[BIOME_COUNT];
    BiomeType current_biome;
} BiomeManager;

// Inizializza il BiomeManager e precarica in VRAM tutte le texture dei biomi all'avvio
void biome_manager_init(BiomeManager *bm);

// Commuta all'istante tra i biomi in tempo O(1) senza allocazioni o I/O a runtime
void biome_manager_toggle(BiomeManager *bm);

// Imposta direttamente il bioma corrispondente alla zona specificata
void biome_manager_set_zone(BiomeManager *bm, int zone_id);

// Restituisce i dati del bioma correntemente attivo
const BiomeData* biome_manager_get_current(const BiomeManager *bm);

// Scarica ordinatamente tutte le texture precaricate all'uscita dal gioco
void biome_manager_unload(BiomeManager *bm);

#endif // HEADLESS_TEST

#endif // BIOMES_H
