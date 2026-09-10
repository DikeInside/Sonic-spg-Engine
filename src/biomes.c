#ifndef HEADLESS_TEST

#include "biomes.h"
#include <stdio.h>

void biome_manager_init(BiomeManager *bm) {
    if (!bm) return;

    // 1. BIOME_GREEN_HILL
    BiomeData *gh = &bm->biomes[BIOME_GREEN_HILL];
    gh->type = BIOME_GREEN_HILL;
    gh->name = "Green Hill Zone";
    gh->hud_tag = "GREEN HILL";
    gh->tileset    = LoadTexture("assets/tiles/green_hill_tiles.png");
    gh->background = LoadTexture("assets/backgrounds/green_hill_bg.png");

    SetTextureFilter(gh->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(gh->background, TEXTURE_FILTER_BILINEAR);

    gh->loop_track_color1   = CLITERAL(Color){ 184, 104,  40, 255 }; // Scacchiera marrone chiaro
    gh->loop_track_color2   = CLITERAL(Color){ 144,  72,  24, 255 }; // Scacchiera marrone scuro
    gh->loop_inner_edge     = CLITERAL(Color){  56, 176,  48, 255 }; // Pista aderenza erba verde
    gh->loop_inner_glow     = LIME;                                  // Bagliore lime
    gh->loop_outer_edge     = CLITERAL(Color){ 120,  56,  16, 255 }; // Bordo esterno marrone
    gh->loop_underpass_bg   = Fade(BLACK, 0.70f);
    gh->loop_underpass_line = SKYBLUE;
    gh->trigger_a_color     = LIME;
    gh->trigger_b_color     = GOLD;

    // 2. BIOME_NEON_METRO
    BiomeData *nm = &bm->biomes[BIOME_NEON_METRO];
    nm->type = BIOME_NEON_METRO;
    nm->name = "Neon Metro (Cyber City)";
    nm->hud_tag = "NEON METRO";
    nm->tileset    = LoadTexture("assets/tiles/neon_tiles.png");
    nm->background = LoadTexture("assets/backgrounds/neon_bg.png");

    SetTextureFilter(nm->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(nm->background, TEXTURE_FILTER_BILINEAR);

    nm->loop_track_color1   = CLITERAL(Color){  24,  24,  44, 255 }; // Metallo cyber scuro 1
    nm->loop_track_color2   = CLITERAL(Color){  14,  14,  28, 255 }; // Metallo cyber scuro 2
    nm->loop_inner_edge     = CLITERAL(Color){   0, 240, 255, 255 }; // Pista aderenza ciano fluo
    nm->loop_inner_glow     = CLITERAL(Color){ 180, 255, 255, 255 }; // Bagliore ciano chiaro
    nm->loop_outer_edge     = CLITERAL(Color){ 210,  30, 240, 255 }; // Bordo esterno viola neon
    nm->loop_underpass_bg   = Fade(CLITERAL(Color){ 10, 5, 25, 255 }, 0.85f);
    nm->loop_underpass_line = CLITERAL(Color){ 0, 240, 255, 255 };
    nm->trigger_a_color     = CLITERAL(Color){   0, 255, 200, 255 }; // Ciano/turchese neon
    nm->trigger_b_color     = CLITERAL(Color){ 255,  50, 180, 255 }; // Fucsia/magenta neon

    bm->current_biome = BIOME_GREEN_HILL;
}

void biome_manager_toggle(BiomeManager *bm) {
    if (!bm) return;
    // Commutazione istantanea O(1) tra i due biomi già precaricati in VRAM
    bm->current_biome = (bm->current_biome == BIOME_GREEN_HILL) ? BIOME_NEON_METRO : BIOME_GREEN_HILL;
}

const BiomeData* biome_manager_get_current(const BiomeManager *bm) {
    if (!bm) return NULL;
    return &bm->biomes[bm->current_biome];
}

void biome_manager_unload(BiomeManager *bm) {
    if (!bm) return;
    for (int i = 0; i < BIOME_COUNT; i++) {
        UnloadTexture(bm->biomes[i].tileset);
        UnloadTexture(bm->biomes[i].background);
    }
}

#endif // HEADLESS_TEST
