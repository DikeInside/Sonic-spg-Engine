#ifndef HEADLESS_TEST

#include "biomes.h"
#include <stdio.h>
#include <string.h>

void biome_manager_init(BiomeManager *bm) {
    if (!bm) return;
    memset(bm, 0, sizeof(BiomeManager));

    // 0. BIOME_INDUSTRIAL_LIGHT (Zone 1: Stark Lab UV & Holograms)
    BiomeData *il = &bm->biomes[BIOME_INDUSTRIAL_LIGHT];
    il->type = BIOME_INDUSTRIAL_LIGHT;
    il->name = "Industrial Light Zone";
    il->hud_tag = "INDUSTRIAL LIGHT";
    il->tileset        = LoadTexture("assets/tiles/industrial_light_tiles.png");
    il->background     = LoadTexture("assets/backgrounds/industrial_light_bg.png");
    il->background_mid = LoadTexture("assets/backgrounds/industrial_light_bg_mid.png");
    SetTextureFilter(il->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(il->background, TEXTURE_FILTER_BILINEAR);
    SetTextureFilter(il->background_mid, TEXTURE_FILTER_POINT);
    il->sky_clear_color     = CLITERAL(Color){  11,  16,  33, 255 };
    il->loop_track_color1   = CLITERAL(Color){  24,  30,  46, 255 };
    il->loop_track_color2   = CLITERAL(Color){  16,  20,  34, 255 };
    il->loop_inner_edge     = CLITERAL(Color){   0, 232, 255, 255 };
    il->loop_inner_glow     = CLITERAL(Color){ 195, 252, 255, 255 };
    il->loop_outer_edge     = CLITERAL(Color){ 157,  78, 221, 255 };
    il->loop_underpass_bg   = Fade(CLITERAL(Color){  11, 16, 33, 255 }, 0.85f);
    il->loop_underpass_line = CLITERAL(Color){   0, 232, 255, 255 };
    il->trigger_a_color     = CLITERAL(Color){   0, 232, 255, 255 };
    il->trigger_b_color     = CLITERAL(Color){ 170,  85, 255, 255 };

    // 1. BIOME_GREEN_COAST
    BiomeData *gh = &bm->biomes[BIOME_GREEN_COAST];
    gh->type = BIOME_GREEN_COAST;
    gh->name = "Green Coast Zone";
    gh->hud_tag = "GREEN COAST";
    gh->tileset    = LoadTexture("assets/tiles/green_hill_tiles.png");
    gh->background = LoadTexture("assets/backgrounds/green_hill_bg.png");
    SetTextureFilter(gh->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(gh->background, TEXTURE_FILTER_BILINEAR);
    gh->loop_track_color1   = CLITERAL(Color){ 184, 104,  40, 255 };
    gh->loop_track_color2   = CLITERAL(Color){ 144,  72,  24, 255 };
    gh->loop_inner_edge     = CLITERAL(Color){  56, 176,  48, 255 };
    gh->loop_inner_glow     = LIME;
    gh->loop_outer_edge     = CLITERAL(Color){ 120,  56,  16, 255 };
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
    nm->loop_track_color1   = CLITERAL(Color){  24,  24,  44, 255 };
    nm->loop_track_color2   = CLITERAL(Color){  14,  14,  28, 255 };
    nm->loop_inner_edge     = CLITERAL(Color){   0, 240, 255, 255 };
    nm->loop_inner_glow     = CLITERAL(Color){ 180, 255, 255, 255 };
    nm->loop_outer_edge     = CLITERAL(Color){ 210,  30, 240, 255 };
    nm->loop_underpass_bg   = Fade(CLITERAL(Color){ 10, 5, 25, 255 }, 0.85f);
    nm->loop_underpass_line = CLITERAL(Color){ 0, 240, 255, 255 };
    nm->trigger_a_color     = CLITERAL(Color){   0, 255, 200, 255 };
    nm->trigger_b_color     = CLITERAL(Color){ 255,  50, 180, 255 };

    // 3. BIOME_MARBLE_RUINS
    BiomeData *mr = &bm->biomes[BIOME_MARBLE_RUINS];
    mr->type = BIOME_MARBLE_RUINS;
    mr->name = "Marble Ruins Zone";
    mr->hud_tag = "MARBLE RUINS";
    mr->tileset    = LoadTexture("assets/tiles/marble_ruins_tiles.png");
    mr->background = LoadTexture("assets/backgrounds/marble_ruins_bg.png");
    SetTextureFilter(mr->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(mr->background, TEXTURE_FILTER_BILINEAR);
    mr->loop_track_color1   = CLITERAL(Color){  95,  60, 125, 255 };
    mr->loop_track_color2   = CLITERAL(Color){  70,  40,  95, 255 };
    mr->loop_inner_edge     = CLITERAL(Color){ 220, 160, 245, 255 };
    mr->loop_inner_glow     = CLITERAL(Color){ 240, 200,  60, 255 };
    mr->loop_outer_edge     = CLITERAL(Color){  45,  25,  65, 255 };
    mr->loop_underpass_bg   = Fade(CLITERAL(Color){ 25, 15, 35, 255 }, 0.85f);
    mr->loop_underpass_line = GOLD;
    mr->trigger_a_color     = CLITERAL(Color){ 220, 160, 245, 255 };
    mr->trigger_b_color     = GOLD;

    // 4. BIOME_HYDRO_CAVERN
    BiomeData *hc = &bm->biomes[BIOME_HYDRO_CAVERN];
    hc->type = BIOME_HYDRO_CAVERN;
    hc->name = "Hydro Cavern Zone";
    hc->hud_tag = "HYDRO CAVERN";
    hc->tileset    = LoadTexture("assets/tiles/hydro_cavern_tiles.png");
    hc->background = LoadTexture("assets/backgrounds/hydro_cavern_bg.png");
    SetTextureFilter(hc->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(hc->background, TEXTURE_FILTER_BILINEAR);
    hc->loop_track_color1   = CLITERAL(Color){  16,  50,  85, 255 };
    hc->loop_track_color2   = CLITERAL(Color){  10,  35,  60, 255 };
    hc->loop_inner_edge     = CLITERAL(Color){   0, 220, 200, 255 };
    hc->loop_inner_glow     = CLITERAL(Color){ 140, 255, 245, 255 };
    hc->loop_outer_edge     = CLITERAL(Color){   6,  20,  40, 255 };
    hc->loop_underpass_bg   = Fade(CLITERAL(Color){ 5, 20, 45, 255 }, 0.85f);
    hc->loop_underpass_line = CLITERAL(Color){ 0, 220, 200, 255 };
    hc->trigger_a_color     = CLITERAL(Color){ 0, 240, 220, 255 };
    hc->trigger_b_color     = SKYBLUE;

    // 5. BIOME_CASINO_CARNIVAL
    BiomeData *cc = &bm->biomes[BIOME_CASINO_CARNIVAL];
    cc->type = BIOME_CASINO_CARNIVAL;
    cc->name = "Casino Carnival Zone";
    cc->hud_tag = "CASINO CARNIVAL";
    cc->tileset    = LoadTexture("assets/tiles/casino_carnival_tiles.png");
    cc->background = LoadTexture("assets/backgrounds/casino_carnival_bg.png");
    SetTextureFilter(cc->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(cc->background, TEXTURE_FILTER_BILINEAR);
    cc->loop_track_color1   = CLITERAL(Color){ 180,  20,  40, 255 };
    cc->loop_track_color2   = CLITERAL(Color){ 130,  10,  25, 255 };
    cc->loop_inner_edge     = CLITERAL(Color){ 255, 215,   0, 255 };
    cc->loop_inner_glow     = CLITERAL(Color){ 255, 245, 160, 255 };
    cc->loop_outer_edge     = CLITERAL(Color){  80,   5,  15, 255 };
    cc->loop_underpass_bg   = Fade(CLITERAL(Color){ 30, 5, 15, 255 }, 0.85f);
    cc->loop_underpass_line = GOLD;
    cc->trigger_a_color     = GOLD;
    cc->trigger_b_color     = CLITERAL(Color){ 255,  40, 100, 255 };

    // 6. BIOME_SKY_SANCTUARY
    BiomeData *ss = &bm->biomes[BIOME_SKY_SANCTUARY];
    ss->type = BIOME_SKY_SANCTUARY;
    ss->name = "Sky Sanctuary Zone";
    ss->hud_tag = "SKY SANCTUARY";
    ss->tileset    = LoadTexture("assets/tiles/sky_sanctuary_tiles.png");
    ss->background = LoadTexture("assets/backgrounds/sky_sanctuary_bg.png");
    SetTextureFilter(ss->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(ss->background, TEXTURE_FILTER_BILINEAR);
    ss->loop_track_color1   = CLITERAL(Color){ 195, 175, 130, 255 };
    ss->loop_track_color2   = CLITERAL(Color){ 160, 140,  95, 255 };
    ss->loop_inner_edge     = CLITERAL(Color){ 240, 240, 250, 255 };
    ss->loop_inner_glow     = CLITERAL(Color){ 255, 255, 255, 255 };
    ss->loop_outer_edge     = CLITERAL(Color){ 110,  95,  60, 255 };
    ss->loop_underpass_bg   = Fade(CLITERAL(Color){ 50, 80, 120, 255 }, 0.85f);
    ss->loop_underpass_line = WHITE;
    ss->trigger_a_color     = WHITE;
    ss->trigger_b_color     = GOLD;

    // 7. BIOME_MAGMA_FOUNDRY
    BiomeData *mf = &bm->biomes[BIOME_MAGMA_FOUNDRY];
    mf->type = BIOME_MAGMA_FOUNDRY;
    mf->name = "Magma Foundry Zone";
    mf->hud_tag = "MAGMA FOUNDRY";
    mf->tileset    = LoadTexture("assets/tiles/magma_foundry_tiles.png");
    mf->background = LoadTexture("assets/backgrounds/magma_foundry_bg.png");
    SetTextureFilter(mf->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(mf->background, TEXTURE_FILTER_BILINEAR);
    mf->loop_track_color1   = CLITERAL(Color){  65,  55,  55, 255 };
    mf->loop_track_color2   = CLITERAL(Color){  45,  38,  38, 255 };
    mf->loop_inner_edge     = CLITERAL(Color){ 255,  90,  20, 255 };
    mf->loop_inner_glow     = CLITERAL(Color){ 255, 170,  60, 255 };
    mf->loop_outer_edge     = CLITERAL(Color){  28,  22,  22, 255 };
    mf->loop_underpass_bg   = Fade(CLITERAL(Color){ 30, 10, 10, 255 }, 0.85f);
    mf->loop_underpass_line = ORANGE;
    mf->trigger_a_color     = ORANGE;
    mf->trigger_b_color     = RED;

    // 8. BIOME_CYBER_FORTRESS
    BiomeData *cf = &bm->biomes[BIOME_CYBER_FORTRESS];
    cf->type = BIOME_CYBER_FORTRESS;
    cf->name = "Cyber Fortress Zone";
    cf->hud_tag = "CYBER FORTRESS";
    cf->tileset    = LoadTexture("assets/tiles/cyber_fortress_tiles.png");
    cf->background = LoadTexture("assets/backgrounds/cyber_fortress_bg.png");
    SetTextureFilter(cf->tileset, TEXTURE_FILTER_POINT);
    SetTextureFilter(cf->background, TEXTURE_FILTER_BILINEAR);
    cf->loop_track_color1   = CLITERAL(Color){  40,  48,  60, 255 };
    cf->loop_track_color2   = CLITERAL(Color){  25,  30,  40, 255 };
    cf->loop_inner_edge     = CLITERAL(Color){ 255,  40,  60, 255 };
    cf->loop_inner_glow     = CLITERAL(Color){ 255, 130, 140, 255 };
    cf->loop_outer_edge     = CLITERAL(Color){  15,  18,  25, 255 };
    cf->loop_underpass_bg   = Fade(CLITERAL(Color){ 10, 12, 20, 255 }, 0.85f);
    cf->loop_underpass_line = RED;
    cf->trigger_a_color     = RED;
    cf->trigger_b_color     = CLITERAL(Color){ 0, 240, 255, 255 };

    bm->current_biome = BIOME_INDUSTRIAL_LIGHT;
}

void biome_manager_toggle(BiomeManager *bm) {
    if (!bm) return;
    bm->current_biome = (BiomeType)((bm->current_biome + 1) % BIOME_COUNT);
}

void biome_manager_set_zone(BiomeManager *bm, int zone_id) {
    if (!bm) return;
    if (zone_id >= 0 && zone_id < BIOME_COUNT) {
        bm->current_biome = (BiomeType)zone_id;
    }
}

const BiomeData* biome_manager_get_current(const BiomeManager *bm) {
    if (!bm) return NULL;
    return &bm->biomes[bm->current_biome];
}

void biome_manager_unload(BiomeManager *bm) {
    if (!bm) return;
    for (int i = 0; i < BIOME_COUNT; i++) {
        if (IsTextureReady(bm->biomes[i].tileset)) UnloadTexture(bm->biomes[i].tileset);
        if (IsTextureReady(bm->biomes[i].background)) UnloadTexture(bm->biomes[i].background);
        if (IsTextureReady(bm->biomes[i].background_mid)) UnloadTexture(bm->biomes[i].background_mid);
    }
}

#endif // HEADLESS_TEST
