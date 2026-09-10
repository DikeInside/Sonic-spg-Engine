#include "level.h"
#include "audio_manager.h"
#include "sonic_math.h"
#include "physics_constants.h"
#include <stdio.h>
#include <math.h>

const char* level_get_zone_name(int zone_id) {
    switch (zone_id) {
        case ZONE_1_GREEN_COAST:     return "Green Coast Zone";
        case ZONE_2_NEON_METRO:      return "Neon Metro Zone";
        case ZONE_3_MARBLE_RUINS:    return "Marble Ruins Zone";
        case ZONE_4_HYDRO_CAVERN:    return "Hydro Cavern Zone";
        case ZONE_5_CASINO_CARNIVAL: return "Casino Carnival Zone";
        case ZONE_6_SKY_SANCTUARY:   return "Sky Sanctuary Zone";
        case ZONE_7_MAGMA_FOUNDRY:   return "Magma Foundry Zone";
        case ZONE_8_CYBER_FORTRESS:  return "Cyber Fortress Zone";
        default:                     return "Unknown Zone";
    }
}

static void add_ring(Level *lvl, float x, float y) {
    if (lvl->ring_count >= MAX_LEVEL_RINGS) return;
    Ring *r = &lvl->collectible_rings[lvl->ring_count++];
    r->x = x;
    r->y = y;
    r->collected = false;
    r->anim_timer = (float)(lvl->ring_count % 4) * 0.02f;
    r->anim_frame = lvl->ring_count % 4;
}

static void add_bumper(Level *lvl, float x, float y, float radius) {
    if (lvl->bumper_count >= MAX_BUMPERS) return;
    Bumper *b = &lvl->bumpers[lvl->bumper_count++];
    b->x = x;
    b->y = y;
    b->radius = radius;
    b->hit_timer = 0.0f;
}

void level_init(Level *lvl, int zone_id) {
    if (!lvl) return;
    if (zone_id < 0 || zone_id >= ZONE_COUNT) zone_id = 0;

    lvl->id = (ZoneId)zone_id;
    lvl->name = level_get_zone_name(zone_id);
    lvl->ring_count = 0;
    lvl->rings = 0;
    lvl->rings_collected = 0;
    lvl->bumper_count = 0;
    lvl->score = 0;
    lvl->level_time = 0.0f;
    lvl->completed = false;
    lvl->finish_timer = 0.0f;

    terrain_clear(&lvl->terrain);

    // ========================================================================
    // ZONE 1: GREEN COAST ZONE (3600 px)
    // ========================================================================
    if (zone_id == ZONE_1_GREEN_COAST) {
        lvl->start_x = 100.0f;
        lvl->start_y = 381.0f - PLAYER_HALF_HEIGHT;
        lvl->length = 3600.0f;
        lvl->terrain.default_floor_y = 428.0f;

        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 381.0f, -1, 0);
        terrain_add_segment(&lvl->terrain, -500.0f, 381.0f, 700.0f, 381.0f, 0);

        float slope_down_end_x = 700.0f + (169.0f / 0.577350269f); // ~992.72f
        terrain_add_segment(&lvl->terrain, 700.0f, 381.0f, slope_down_end_x, 550.0f, 0);
        terrain_add_segment(&lvl->terrain, slope_down_end_x, 550.0f, 1150.0f, 550.0f, 0);

        float slope_up_end_x = 1150.0f + (122.0f / 0.577350269f); // ~1361.31f
        terrain_add_segment(&lvl->terrain, 1150.0f, 550.0f, slope_up_end_x, 428.0f, 0);

        float loop_cx = 2000.0f;
        float loop_cy = 300.0f;
        float loop_r  = 128.0f;
        float underpass_start = loop_cx - loop_r - 50.0f;
        float underpass_end   = loop_cx + loop_r + 50.0f;

        terrain_add_segment(&lvl->terrain, slope_up_end_x, 428.0f, underpass_start, 428.0f, 0);
        terrain_set_loop(&lvl->terrain, loop_cx, loop_cy, loop_r);
        terrain_add_segment(&lvl->terrain, underpass_start, 428.0f, underpass_end, 428.0f, 0);
        terrain_add_segment(&lvl->terrain, underpass_end, 428.0f, 2500.0f, 428.0f, 0);

        terrain_add_segment(&lvl->terrain, 2500.0f, 428.0f, 3200.0f, 428.0f, 0);
        terrain_add_wall(&lvl->terrain, 3000.0f, 340.0f, 428.0f, 0, 0);

        terrain_add_segment(&lvl->terrain, 3200.0f, 428.0f, 3800.0f, 428.0f, 0);
        terrain_add_wall(&lvl->terrain, 3750.0f, 100.0f, 428.0f, 1, 0);

        lvl->goal_post.x = 3450.0f;
        lvl->goal_post.y = 428.0f;

        // Rings
        for (int i = 0; i < 8; i++) add_ring(lvl, 180.0f + (float)i * 50.0f, 356.0f);
        for (int i = 1; i <= 5; i++) {
            float t = (float)i / 6.0f;
            add_ring(lvl, 700.0f + (slope_down_end_x - 700.0f) * t, 381.0f + (550.0f - 381.0f) * t - 25.0f);
        }
        for (int i = 0; i < 4; i++) add_ring(lvl, 1020.0f + (float)i * 40.0f, 525.0f);
        float r_ring = loop_r - 24.0f;
        float angs[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
        for (int i = 0; i < 6; i++) {
            add_ring(lvl, loop_cx + r_ring * sonic_sin(angs[i]), loop_cy + r_ring * sonic_cos(angs[i]));
        }
        for (int i = 0; i < 6; i++) add_ring(lvl, 2600.0f + (float)i * 60.0f, 403.0f);
        for (int i = 0; i < 5; i++) add_ring(lvl, 3200.0f + (float)i * 45.0f, 403.0f);
    }

    // ========================================================================
    // ZONE 2: NEON METRO ZONE (3800 px)
    // ========================================================================
    else if (zone_id == ZONE_2_NEON_METRO) {
        lvl->start_x = 100.0f;
        lvl->start_y = 420.0f - PLAYER_HALF_HEIGHT;
        lvl->length = 3800.0f;
        lvl->terrain.default_floor_y = 420.0f;

        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 420.0f, -1, 0);
        terrain_add_segment(&lvl->terrain, -500.0f, 420.0f, 800.0f, 420.0f, 0);

        // Highway overpass ramp up
        terrain_add_segment(&lvl->terrain, 800.0f, 420.0f, 1200.0f, 340.0f, 0);
        terrain_add_segment(&lvl->terrain, 1200.0f, 340.0f, 1500.0f, 340.0f, 0);
        terrain_add_segment(&lvl->terrain, 1500.0f, 340.0f, 1800.0f, 420.0f, 0);

        float loop_cx = 2200.0f;
        float loop_cy = 292.0f;
        float loop_r  = 128.0f;
        float underpass_start = loop_cx - loop_r - 40.0f;
        float underpass_end   = loop_cx + loop_r + 40.0f;

        terrain_add_segment(&lvl->terrain, 1800.0f, 420.0f, underpass_start, 420.0f, 0);
        terrain_set_loop(&lvl->terrain, loop_cx, loop_cy, loop_r);
        terrain_add_segment(&lvl->terrain, underpass_start, 420.0f, underpass_end, 420.0f, 0);
        terrain_add_segment(&lvl->terrain, underpass_end, 420.0f, 4000.0f, 420.0f, 0);
        terrain_add_wall(&lvl->terrain, 3950.0f, 100.0f, 420.0f, 1, 0);

        lvl->goal_post.x = 3650.0f;
        lvl->goal_post.y = 420.0f;

        // Rings
        for (int i = 0; i < 8; i++) add_ring(lvl, 200.0f + (float)i * 60.0f, 395.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 1220.0f + (float)i * 45.0f, 315.0f);
        float r_ring = loop_r - 24.0f;
        float angs[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
        for (int i = 0; i < 6; i++) {
            add_ring(lvl, loop_cx + r_ring * sonic_sin(angs[i]), loop_cy + r_ring * sonic_cos(angs[i]));
        }
        for (int i = 0; i < 8; i++) add_ring(lvl, 2600.0f + (float)i * 50.0f, 395.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 3300.0f + (float)i * 45.0f, 395.0f);
    }

    // ========================================================================
    // ZONE 3: MARBLE RUINS ZONE (3600 px)
    // ========================================================================
    else if (zone_id == ZONE_3_MARBLE_RUINS) {
        lvl->start_x = 100.0f;
        lvl->start_y = 400.0f - PLAYER_HALF_HEIGHT;
        lvl->length = 3600.0f;
        lvl->terrain.default_floor_y = 400.0f;

        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 400.0f, -1, 0);
        terrain_add_segment(&lvl->terrain, -500.0f, 400.0f, 650.0f, 400.0f, 0);

        // Chasm with Chopper 1
        terrain_add_segment(&lvl->terrain, 650.0f, 400.0f, 850.0f, 460.0f, 0);
        terrain_add_segment(&lvl->terrain, 850.0f, 460.0f, 1200.0f, 460.0f, 0);
        terrain_add_segment(&lvl->terrain, 1200.0f, 460.0f, 1400.0f, 360.0f, 0);

        // Temple upper colonnade
        terrain_add_segment(&lvl->terrain, 1400.0f, 360.0f, 1900.0f, 360.0f, 0);
        terrain_add_segment(&lvl->terrain, 1900.0f, 360.0f, 2100.0f, 430.0f, 0);

        // Crypt lower floor
        terrain_add_segment(&lvl->terrain, 2100.0f, 430.0f, 2700.0f, 430.0f, 0);
        terrain_add_segment(&lvl->terrain, 2700.0f, 430.0f, 2900.0f, 380.0f, 0);
        terrain_add_segment(&lvl->terrain, 2900.0f, 380.0f, 3800.0f, 380.0f, 0);
        terrain_add_wall(&lvl->terrain, 3750.0f, 100.0f, 380.0f, 1, 0);

        lvl->goal_post.x = 3450.0f;
        lvl->goal_post.y = 380.0f;

        // Rings
        for (int i = 0; i < 8; i++) add_ring(lvl, 200.0f + (float)i * 50.0f, 375.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 900.0f + (float)i * 45.0f, 435.0f);
        for (int i = 0; i < 8; i++) add_ring(lvl, 1450.0f + (float)i * 50.0f, 335.0f);
        for (int i = 0; i < 8; i++) add_ring(lvl, 2200.0f + (float)i * 50.0f, 405.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 3100.0f + (float)i * 50.0f, 355.0f);
    }

    // ========================================================================
    // ZONE 4: HYDRO CAVERN ZONE (3800 px)
    // ========================================================================
    else if (zone_id == ZONE_4_HYDRO_CAVERN) {
        lvl->start_x = 100.0f;
        lvl->start_y = 420.0f - PLAYER_HALF_HEIGHT;
        lvl->length = 3800.0f;
        lvl->terrain.default_floor_y = 420.0f;

        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 420.0f, -1, 0);
        terrain_add_segment(&lvl->terrain, -500.0f, 420.0f, 600.0f, 420.0f, 0);

        // Water basin slope
        terrain_add_segment(&lvl->terrain, 600.0f, 420.0f, 900.0f, 490.0f, 0);
        terrain_add_segment(&lvl->terrain, 900.0f, 490.0f, 1300.0f, 490.0f, 0);
        terrain_add_segment(&lvl->terrain, 1300.0f, 490.0f, 1600.0f, 420.0f, 0);

        // Cavern Loop 360°
        float loop_cx = 2200.0f;
        float loop_cy = 300.0f;
        float loop_r  = 128.0f;
        float underpass_start = loop_cx - loop_r - 40.0f;
        float underpass_end   = loop_cx + loop_r + 40.0f;

        terrain_add_segment(&lvl->terrain, 1600.0f, 420.0f, underpass_start, 420.0f, 0);
        terrain_set_loop(&lvl->terrain, loop_cx, loop_cy, loop_r);
        terrain_add_segment(&lvl->terrain, underpass_start, 420.0f, underpass_end, 420.0f, 0);
        terrain_add_segment(&lvl->terrain, underpass_end, 420.0f, 2700.0f, 420.0f, 0);

        // Subterranean reservoir
        terrain_add_segment(&lvl->terrain, 2700.0f, 420.0f, 3000.0f, 470.0f, 0);
        terrain_add_segment(&lvl->terrain, 3000.0f, 470.0f, 3400.0f, 470.0f, 0);
        terrain_add_segment(&lvl->terrain, 3400.0f, 470.0f, 3600.0f, 410.0f, 0);
        terrain_add_segment(&lvl->terrain, 3600.0f, 410.0f, 4000.0f, 410.0f, 0);
        terrain_add_wall(&lvl->terrain, 3950.0f, 100.0f, 410.0f, 1, 0);

        lvl->goal_post.x = 3650.0f;
        lvl->goal_post.y = 410.0f;

        // Rings
        for (int i = 0; i < 8; i++) add_ring(lvl, 180.0f + (float)i * 45.0f, 395.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 950.0f + (float)i * 50.0f, 465.0f);
        float r_ring = loop_r - 24.0f;
        float angs[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
        for (int i = 0; i < 6; i++) {
            add_ring(lvl, loop_cx + r_ring * sonic_sin(angs[i]), loop_cy + r_ring * sonic_cos(angs[i]));
        }
        for (int i = 0; i < 8; i++) add_ring(lvl, 3050.0f + (float)i * 40.0f, 445.0f);
    }

    // ========================================================================
    // ZONE 5: CASINO CARNIVAL ZONE (4000 px) - Bumpers & Springs
    // ========================================================================
    else if (zone_id == ZONE_5_CASINO_CARNIVAL) {
        lvl->start_x = 100.0f;
        lvl->start_y = 410.0f - PLAYER_HALF_HEIGHT;
        lvl->length = 4000.0f;
        lvl->terrain.default_floor_y = 410.0f;

        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 410.0f, -1, 0);
        terrain_add_segment(&lvl->terrain, -500.0f, 410.0f, 750.0f, 410.0f, 0);

        // Pinball slope up & table
        terrain_add_segment(&lvl->terrain, 750.0f, 410.0f, 1100.0f, 330.0f, 0);
        terrain_add_segment(&lvl->terrain, 1100.0f, 330.0f, 1700.0f, 330.0f, 0);
        terrain_add_segment(&lvl->terrain, 1700.0f, 330.0f, 2000.0f, 410.0f, 0);

        // Second pinball arena
        terrain_add_segment(&lvl->terrain, 2000.0f, 410.0f, 2400.0f, 410.0f, 0);
        terrain_add_segment(&lvl->terrain, 2400.0f, 410.0f, 2750.0f, 320.0f, 0);
        terrain_add_segment(&lvl->terrain, 2750.0f, 320.0f, 3300.0f, 320.0f, 0);
        terrain_add_segment(&lvl->terrain, 3300.0f, 320.0f, 3550.0f, 410.0f, 0);
        terrain_add_segment(&lvl->terrain, 3550.0f, 410.0f, 4200.0f, 410.0f, 0);
        terrain_add_wall(&lvl->terrain, 4150.0f, 100.0f, 410.0f, 1, 0);

        lvl->goal_post.x = 3850.0f;
        lvl->goal_post.y = 410.0f;

        // BUMPERS in Pinball Arenas
        add_bumper(lvl, 1300.0f, 280.0f, 18.0f);
        add_bumper(lvl, 1420.0f, 240.0f, 18.0f);
        add_bumper(lvl, 1540.0f, 280.0f, 18.0f);
        add_bumper(lvl, 2200.0f, 360.0f, 18.0f);
        add_bumper(lvl, 2900.0f, 260.0f, 20.0f);
        add_bumper(lvl, 3050.0f, 230.0f, 20.0f);
        add_bumper(lvl, 3200.0f, 260.0f, 20.0f);

        // Rings
        for (int i = 0; i < 8; i++) add_ring(lvl, 200.0f + (float)i * 50.0f, 385.0f);
        for (int i = 0; i < 8; i++) add_ring(lvl, 1250.0f + (float)i * 45.0f, 290.0f);
        for (int i = 0; i < 8; i++) add_ring(lvl, 2850.0f + (float)i * 50.0f, 280.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 3600.0f + (float)i * 40.0f, 385.0f);
    }

    // ========================================================================
    // ZONE 6: SKY SANCTUARY ZONE (4000 px) - Floating Cloud Platforms
    // ========================================================================
    else if (zone_id == ZONE_6_SKY_SANCTUARY) {
        lvl->start_x = 100.0f;
        lvl->start_y = 360.0f - PLAYER_HALF_HEIGHT;
        lvl->length = 4000.0f;
        lvl->terrain.default_floor_y = 360.0f;

        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 360.0f, -1, 0);
        terrain_add_segment(&lvl->terrain, -500.0f, 360.0f, 650.0f, 360.0f, 0);

        // Cloud staircase up
        terrain_add_segment(&lvl->terrain, 650.0f, 360.0f, 1000.0f, 280.0f, 0);
        terrain_add_segment(&lvl->terrain, 1000.0f, 280.0f, 1400.0f, 280.0f, 0);
        terrain_add_segment(&lvl->terrain, 1400.0f, 280.0f, 1700.0f, 360.0f, 0);

        // Sky loop in open air
        float loop_cx = 2100.0f;
        float loop_cy = 232.0f;
        float loop_r  = 128.0f;
        float underpass_start = loop_cx - loop_r - 40.0f;
        float underpass_end   = loop_cx + loop_r + 40.0f;

        terrain_add_segment(&lvl->terrain, 1700.0f, 360.0f, underpass_start, 360.0f, 0);
        terrain_set_loop(&lvl->terrain, loop_cx, loop_cy, loop_r);
        terrain_add_segment(&lvl->terrain, underpass_start, 360.0f, underpass_end, 360.0f, 0);
        terrain_add_segment(&lvl->terrain, underpass_end, 360.0f, 2700.0f, 360.0f, 0);

        terrain_add_segment(&lvl->terrain, 2700.0f, 360.0f, 3100.0f, 300.0f, 0);
        terrain_add_segment(&lvl->terrain, 3100.0f, 300.0f, 3600.0f, 300.0f, 0);
        terrain_add_segment(&lvl->terrain, 3600.0f, 300.0f, 3800.0f, 360.0f, 0);
        terrain_add_segment(&lvl->terrain, 3800.0f, 360.0f, 4200.0f, 360.0f, 0);
        terrain_add_wall(&lvl->terrain, 4150.0f, 100.0f, 360.0f, 1, 0);

        lvl->goal_post.x = 3850.0f;
        lvl->goal_post.y = 360.0f;

        // Rings
        for (int i = 0; i < 8; i++) add_ring(lvl, 200.0f + (float)i * 50.0f, 335.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 1050.0f + (float)i * 45.0f, 255.0f);
        float r_ring = loop_r - 24.0f;
        float angs[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
        for (int i = 0; i < 6; i++) {
            add_ring(lvl, loop_cx + r_ring * sonic_sin(angs[i]), loop_cy + r_ring * sonic_cos(angs[i]));
        }
        for (int i = 0; i < 8; i++) add_ring(lvl, 3150.0f + (float)i * 50.0f, 275.0f);
    }

    // ========================================================================
    // ZONE 7: MAGMA FOUNDRY ZONE (3800 px) - Lava Pits & Choppers
    // ========================================================================
    else if (zone_id == ZONE_7_MAGMA_FOUNDRY) {
        lvl->start_x = 100.0f;
        lvl->start_y = 410.0f - PLAYER_HALF_HEIGHT;
        lvl->length = 3800.0f;
        lvl->terrain.default_floor_y = 410.0f;

        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 410.0f, -1, 0);
        terrain_add_segment(&lvl->terrain, -500.0f, 410.0f, 650.0f, 410.0f, 0);

        // Lava pit 1
        terrain_add_segment(&lvl->terrain, 650.0f, 410.0f, 850.0f, 470.0f, 0);
        terrain_add_segment(&lvl->terrain, 850.0f, 470.0f, 1250.0f, 470.0f, 0);
        terrain_add_segment(&lvl->terrain, 1250.0f, 470.0f, 1450.0f, 390.0f, 0);

        // Upper catwalk
        terrain_add_segment(&lvl->terrain, 1450.0f, 390.0f, 2000.0f, 390.0f, 0);

        // Lava pit 2
        terrain_add_segment(&lvl->terrain, 2000.0f, 390.0f, 2250.0f, 470.0f, 0);
        terrain_add_segment(&lvl->terrain, 2250.0f, 470.0f, 2650.0f, 470.0f, 0);
        terrain_add_segment(&lvl->terrain, 2650.0f, 470.0f, 2850.0f, 400.0f, 0);

        terrain_add_segment(&lvl->terrain, 2850.0f, 400.0f, 4000.0f, 400.0f, 0);
        terrain_add_wall(&lvl->terrain, 3950.0f, 100.0f, 400.0f, 1, 0);

        lvl->goal_post.x = 3650.0f;
        lvl->goal_post.y = 400.0f;

        // Rings
        for (int i = 0; i < 8; i++) add_ring(lvl, 180.0f + (float)i * 50.0f, 385.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 900.0f + (float)i * 45.0f, 445.0f);
        for (int i = 0; i < 8; i++) add_ring(lvl, 1500.0f + (float)i * 50.0f, 365.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 2300.0f + (float)i * 45.0f, 445.0f);
        for (int i = 0; i < 8; i++) add_ring(lvl, 3000.0f + (float)i * 50.0f, 375.0f);
    }

    // ========================================================================
    // ZONE 8: CYBER FORTRESS ZONE (4200 px) - Max Badnik Density
    // ========================================================================
    else {
        lvl->start_x = 100.0f;
        lvl->start_y = 410.0f - PLAYER_HALF_HEIGHT;
        lvl->length = 4200.0f;
        lvl->terrain.default_floor_y = 410.0f;

        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 410.0f, -1, 0);
        terrain_add_segment(&lvl->terrain, -500.0f, 410.0f, 700.0f, 410.0f, 0);

        // Cyber fortress ramps
        terrain_add_segment(&lvl->terrain, 700.0f, 410.0f, 1050.0f, 320.0f, 0);
        terrain_add_segment(&lvl->terrain, 1050.0f, 320.0f, 1500.0f, 320.0f, 0);
        terrain_add_wall(&lvl->terrain, 1400.0f, 250.0f, 320.0f, 0, 0); // Barrier
        terrain_add_segment(&lvl->terrain, 1500.0f, 320.0f, 1800.0f, 410.0f, 0);

        // Anti-grav Cyber Loop 360°
        float loop_cx = 2400.0f;
        float loop_cy = 274.0f;
        float loop_r  = 136.0f;
        float underpass_start = loop_cx - loop_r - 40.0f;
        float underpass_end   = loop_cx + loop_r + 40.0f;

        terrain_add_segment(&lvl->terrain, 1800.0f, 410.0f, underpass_start, 410.0f, 0);
        terrain_set_loop(&lvl->terrain, loop_cx, loop_cy, loop_r);
        terrain_add_segment(&lvl->terrain, underpass_start, 410.0f, underpass_end, 410.0f, 0);
        terrain_add_segment(&lvl->terrain, underpass_end, 410.0f, 3200.0f, 410.0f, 0);

        terrain_add_segment(&lvl->terrain, 3200.0f, 410.0f, 3500.0f, 330.0f, 0);
        terrain_add_segment(&lvl->terrain, 3500.0f, 330.0f, 4400.0f, 330.0f, 0);
        terrain_add_wall(&lvl->terrain, 4350.0f, 100.0f, 330.0f, 1, 0);

        lvl->goal_post.x = 4050.0f;
        lvl->goal_post.y = 330.0f;

        // Rings
        for (int i = 0; i < 8; i++) add_ring(lvl, 180.0f + (float)i * 50.0f, 385.0f);
        for (int i = 0; i < 6; i++) add_ring(lvl, 1100.0f + (float)i * 45.0f, 295.0f);
        float r_ring = loop_r - 24.0f;
        float angs[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
        for (int i = 0; i < 6; i++) {
            add_ring(lvl, loop_cx + r_ring * sonic_sin(angs[i]), loop_cy + r_ring * sonic_cos(angs[i]));
        }
        for (int i = 0; i < 8; i++) add_ring(lvl, 2700.0f + (float)i * 50.0f, 385.0f);
        for (int i = 0; i < 8; i++) add_ring(lvl, 3550.0f + (float)i * 45.0f, 305.0f);
    }

    // Inizializzazione Badniks ed effetti per la zona
    enemies_init_for_zone(&lvl->enemies, zone_id);

    // Goal Post comune
    lvl->goal_post.triggered = false;
    lvl->goal_post.spin_timer = 0.0f;
    lvl->goal_post.angle = 0.0f;
    lvl->goal_post.show_sonic = false;
}

void level_update_rings(Level *lvl, Player *player) {
    if (!lvl || !player) return;

    for (int i = 0; i < lvl->ring_count; i++) {
        Ring *r = &lvl->collectible_rings[i];
        if (r->collected) continue;

        r->anim_timer += 1.0f / 60.0f;
        if (r->anim_timer >= 0.08f) {
            r->anim_timer = 0.0f;
            r->anim_frame = (r->anim_frame + 1) % 4;
        }

        float dx = player->x - r->x;
        float dy = player->y - r->y;
        float dist_sq = dx * dx + dy * dy;

        if (dist_sq < (16.0f * 16.0f)) {
            r->collected = true;
            lvl->rings++;
            lvl->rings_collected++;
            lvl->score += 100;
            audio_manager_play_sfx(SFX_RING);
        }
    }
}

void level_update_bumpers(Level *lvl, Player *player, float dt) {
    if (!lvl || !player) return;

    for (int i = 0; i < lvl->bumper_count; i++) {
        Bumper *b = &lvl->bumpers[i];
        if (b->hit_timer > 0.0f) {
            b->hit_timer -= dt;
            if (b->hit_timer < 0.0f) b->hit_timer = 0.0f;
        }

        float dx = player->x - b->x;
        float dy = player->y - b->y;
        float dist = sqrtf(dx * dx + dy * dy);
        float min_dist = b->radius + player_get_half_width(player);

        if (dist < min_dist) {
            if (dist < 0.001f) {
                dx = 0.0f;
                dy = -1.0f;
                dist = 1.0f;
            }
            float nx = dx / dist;
            float ny = dy / dist;

            // Bounce Sonic at high speed
            float bounce_speed = 11.0f;
            player->vx = nx * bounce_speed;
            player->vy = ny * bounce_speed;
            player->ground_speed = player->vx;
            player->grounded = false;

            b->hit_timer = 0.25f;
            lvl->score += 10;
            audio_manager_play_sfx(SFX_BUMPER);
        }
    }
}

void level_update_goal_post(Level *lvl, const Player *player, float dt) {
    if (!lvl) return;
    GoalPost *gp = &lvl->goal_post;

    if (!gp->triggered) {
        if (player && player->x >= gp->x) {
            gp->triggered = true;
            gp->spin_timer = 3.5f;
            gp->angle = 0.0f;
            gp->show_sonic = false;
            lvl->completed = true;
            lvl->finish_timer = 0.0f;
        }
    } else {
        lvl->finish_timer += dt;
        if (gp->spin_timer > 0.0f) {
            gp->spin_timer -= dt;
            float speed = 1080.0f * (gp->spin_timer / 3.5f + 0.3f);
            gp->angle += speed * dt;

            if (gp->spin_timer <= 0.0f) {
                gp->spin_timer = 0.0f;
                gp->angle = 0.0f;
                gp->show_sonic = true;
            }
        }
    }
}

void level_update(Level *lvl, Player *player, float dt) {
    if (!lvl) return;
    if (!lvl->completed) {
        lvl->level_time += dt;
    }
    level_update_rings(lvl, player);
    level_update_bumpers(lvl, player, dt);
    enemies_update(&lvl->enemies, player, lvl, dt);
    level_update_goal_post(lvl, player, dt);
}

#ifndef HEADLESS_TEST

void level_draw_rings(const Level *lvl) {
    if (!lvl) return;

    Color gold_outer = CLITERAL(Color){ 190, 120, 0, 255 };
    Color gold_main  = CLITERAL(Color){ 255, 215, 0, 255 };
    Color gold_shine = CLITERAL(Color){ 255, 255, 220, 255 };

    for (int i = 0; i < lvl->ring_count; i++) {
        const Ring *r = &lvl->collectible_rings[i];
        if (r->collected) continue;

        float rx = r->x;
        float ry = r->y;

        switch (r->anim_frame) {
            case 0:
                DrawRing((Vector2){ rx, ry }, 3.5f, 7.5f, 0.0f, 360.0f, 20, gold_main);
                DrawRingLines((Vector2){ rx, ry }, 3.5f, 7.5f, 0.0f, 360.0f, 20, gold_outer);
                DrawCircle((int)(rx - 2.5f), (int)(ry - 2.5f), 1.8f, gold_shine);
                break;
            case 1:
                DrawEllipse((int)rx, (int)ry, 5.0f, 7.5f, gold_main);
                DrawEllipseLines((int)rx, (int)ry, 5.0f, 7.5f, gold_outer);
                DrawEllipse((int)rx, (int)ry, 1.8f, 4.0f, CLITERAL(Color){ 0, 0, 0, 0 });
                DrawCircle((int)(rx - 1.5f), (int)(ry - 2.5f), 1.4f, gold_shine);
                break;
            case 2:
                DrawRectangle((int)(rx - 1.5f), (int)(ry - 7.5f), 3, 15, gold_main);
                DrawRectangleLines((int)(rx - 1.5f), (int)(ry - 7.5f), 3, 15, gold_outer);
                DrawLine((int)rx, (int)(ry - 4.0f), (int)rx, (int)(ry - 1.0f), gold_shine);
                break;
            case 3:
                DrawEllipse((int)rx, (int)ry, 5.0f, 7.5f, gold_main);
                DrawEllipseLines((int)rx, (int)ry, 5.0f, 7.5f, gold_outer);
                DrawEllipse((int)rx, (int)ry, 1.8f, 4.0f, CLITERAL(Color){ 0, 0, 0, 0 });
                DrawCircle((int)(rx + 1.5f), (int)(ry - 2.5f), 1.4f, gold_shine);
                break;
        }
    }
}

void level_draw_bumpers(const Level *lvl) {
    if (!lvl) return;
    for (int i = 0; i < lvl->bumper_count; i++) {
        const Bumper *b = &lvl->bumpers[i];
        bool flash = (b->hit_timer > 0.0f);
        float r = b->radius + (flash ? 3.0f : 0.0f);

        Color outer = flash ? WHITE : CLITERAL(Color){ 255, 20, 140, 255 };
        Color mid   = flash ? YELLOW : CLITERAL(Color){ 220, 0, 100, 255 };
        Color inner = flash ? ORANGE : CLITERAL(Color){ 255, 240, 240, 255 };

        DrawCircle((int)b->x, (int)b->y, r, outer);
        DrawCircle((int)b->x, (int)b->y, r * 0.8f, mid);
        DrawCircle((int)b->x, (int)b->y, r * 0.5f, inner);
        DrawCircleLines((int)b->x, (int)b->y, r, GOLD);

        // Center star / symbol
        DrawCircle((int)b->x, (int)b->y, 3.0f, flash ? WHITE : RED);
    }
}

void level_draw_goal_post(const Level *lvl) {
    if (!lvl) return;
    const GoalPost *gp = &lvl->goal_post;

    float px = gp->x;
    float py = gp->y;

    float pole_h = 64.0f;
    float pole_w = 6.0f;
    Rectangle pole_rect = { px - pole_w * 0.5f, py - pole_h, pole_w, pole_h };
    DrawRectangleRec(pole_rect, CLITERAL(Color){ 180, 180, 190, 255 });
    DrawRectangleLinesEx(pole_rect, 1.0f, CLITERAL(Color){ 80, 80, 90, 255 });

    DrawRectangle((int)(px - 10), (int)(py - 6), 20, 6, CLITERAL(Color){ 100, 100, 110, 255 });
    DrawRectangleLines((int)(px - 10), (int)(py - 6), 20, 6, BLACK);

    DrawCircle((int)px, (int)(py - pole_h - 2.0f), 5.0f, GOLD);
    DrawCircleLines((int)px, (int)(py - pole_h - 2.0f), 5.0f, BLACK);

    float sign_cy = py - 40.0f;
    float sign_h  = 38.0f;
    float full_w  = 38.0f;

    float scale_x = cosf(gp->angle * DEG2RAD);
    float draw_w  = full_w * fabsf(scale_x);
    if (draw_w < 2.0f) draw_w = 2.0f;

    Rectangle sign_rect = { px - draw_w * 0.5f, sign_cy - sign_h * 0.5f, draw_w, sign_h };

    bool is_front = (scale_x >= 0.0f);
    bool show_sonic_face = (gp->show_sonic) ? true : is_front;

    if (show_sonic_face) {
        DrawRectangleRec(sign_rect, CLITERAL(Color){ 0, 60, 210, 255 });
        DrawRectangleLinesEx(sign_rect, 2.0f, GOLD);

        if (draw_w > 14.0f) {
            float s_sc = draw_w / full_w;
            DrawCircle((int)px, (int)(sign_cy - 2.0f), 9.0f * s_sc, CLITERAL(Color){ 248, 184, 136, 255 });
            DrawCircle((int)(px - 4.0f * s_sc), (int)(sign_cy - 4.0f), 4.0f * s_sc, WHITE);
            DrawCircle((int)(px + 4.0f * s_sc), (int)(sign_cy - 4.0f), 4.0f * s_sc, WHITE);
            DrawCircle((int)(px - 2.0f * s_sc), (int)(sign_cy - 4.0f), 1.8f * s_sc, BLACK);
            DrawCircle((int)(px + 2.0f * s_sc), (int)(sign_cy - 4.0f), 1.8f * s_sc, BLACK);
        }
    } else {
        DrawRectangleRec(sign_rect, CLITERAL(Color){ 180, 20, 20, 255 });
        DrawRectangleLinesEx(sign_rect, 2.0f, GOLD);

        if (draw_w > 14.0f) {
            float s_sc = draw_w / full_w;
            DrawCircle((int)px, (int)(sign_cy - 4.0f), 8.0f * s_sc, CLITERAL(Color){ 248, 184, 136, 255 });
            DrawRectangle((int)(px - 8.0f * s_sc), (int)sign_cy, (int)(16.0f * s_sc), 4, CLITERAL(Color){ 180, 110, 40, 255 });
            DrawCircle((int)(px - 4.0f * s_sc), (int)(sign_cy - 5.0f), 3.0f * s_sc, CLITERAL(Color){ 40, 80, 200, 255 });
            DrawCircle((int)(px + 4.0f * s_sc), (int)(sign_cy - 5.0f), 3.0f * s_sc, CLITERAL(Color){ 40, 80, 200, 255 });
        }
    }
}

void level_draw_hud(const Level *lvl, int fps, bool show_debug_panel, const Player *player, const BiomeData *biome) {
    if (!lvl) return;

    int hud_x = 24;
    int hud_y = 20;

    DrawRectangle(hud_x - 8, hud_y - 6, 175, 78, Fade(BLACK, 0.70f));
    DrawRectangleLines(hud_x - 8, hud_y - 6, 175, 78, CLITERAL(Color){ 60, 60, 90, 200 });

    DrawText("SCORE", hud_x, hud_y, 16, YELLOW);
    char buf[64];
    snprintf(buf, sizeof(buf), "%d", lvl->score);
    DrawText(buf, hud_x + 68, hud_y, 16, WHITE);

    int total_sec = (int)lvl->level_time;
    int minutes = total_sec / 60;
    int seconds = total_sec % 60;
    DrawText("TIME", hud_x, hud_y + 24, 16, YELLOW);
    snprintf(buf, sizeof(buf), "%d:%02d", minutes, seconds);
    DrawText(buf, hud_x + 68, hud_y + 24, 16, WHITE);

    bool ring_flash = (lvl->rings == 0) && (((int)(GetTime() * 4.0)) & 1);
    Color ring_label_color = ring_flash ? RED : YELLOW;
    DrawText("RINGS", hud_x, hud_y + 48, 16, ring_label_color);
    snprintf(buf, sizeof(buf), "%d", lvl->rings);
    DrawText(buf, hud_x + 68, hud_y + 48, 16, WHITE);

    int tag_w = 200;
    int tag_x = 960 - tag_w - 20;
    DrawRectangle(tag_x, 14, tag_w, 28, Fade(BLACK, 0.70f));
    DrawRectangleLines(tag_x, 14, tag_w, 28, GOLD);
    DrawText(lvl->name, tag_x + 10, 20, 14, YELLOW);

    if (show_debug_panel && player) {
        int dbg_x = 960 - 240;
        int dbg_y = 52;
        DrawRectangle(dbg_x, dbg_y, 225, 230, Fade(BLACK, 0.82f));
        DrawRectangleLines(dbg_x, dbg_y, 225, 230, GOLD);

        DrawText("--- TELEMETRY DEBUG ---", dbg_x + 12, dbg_y + 8, 12, YELLOW);
        snprintf(buf, sizeof(buf), "FPS: %d", fps);
        DrawText(buf, dbg_x + 12, dbg_y + 26, 12, GREEN);
        snprintf(buf, sizeof(buf), "X: %.2f  Y: %.2f", player->x, player->y);
        DrawText(buf, dbg_x + 12, dbg_y + 44, 12, WHITE);
        snprintf(buf, sizeof(buf), "Vx: %+.2f  Vy: %+.2f", player->vx, player->vy);
        DrawText(buf, dbg_x + 12, dbg_y + 62, 12, WHITE);
        snprintf(buf, sizeof(buf), "Gsp: %+.2f px/frame", player->ground_speed);
        DrawText(buf, dbg_x + 12, dbg_y + 80, 12, (fabsf(player->ground_speed) >= 6.0f) ? YELLOW : WHITE);
        snprintf(buf, sizeof(buf), "Angle: %.1f deg", player->angle);
        DrawText(buf, dbg_x + 12, dbg_y + 98, 12, WHITE);
        snprintf(buf, sizeof(buf), "Grounded: %s", player->grounded ? "YES" : "AIR");
        DrawText(buf, dbg_x + 12, dbg_y + 116, 12, player->grounded ? GREEN : RED);
        snprintf(buf, sizeof(buf), "Rolling: %s", player->rolling ? "YES" : "NO");
        DrawText(buf, dbg_x + 12, dbg_y + 134, 12, player->rolling ? ORANGE : WHITE);
        snprintf(buf, sizeof(buf), "SpinDash: %s (%.1f)", player->spindash ? "REV" : "NO", player->spindash_charge);
        DrawText(buf, dbg_x + 12, dbg_y + 152, 12, player->spindash ? RED : WHITE);
        snprintf(buf, sizeof(buf), "Invuln: %.2fs", player->invuln_timer);
        DrawText(buf, dbg_x + 12, dbg_y + 170, 12, player->invuln_timer > 0.0f ? SKYBLUE : WHITE);
        snprintf(buf, sizeof(buf), "Enemies: %d active", lvl->enemies.enemy_count);
        DrawText(buf, dbg_x + 12, dbg_y + 188, 12, WHITE);
        snprintf(buf, sizeof(buf), "Biome: %s", biome ? biome->hud_tag : "DEFAULT");
        DrawText(buf, dbg_x + 12, dbg_y + 206, 12, SKYBLUE);
    }
}

void level_draw_victory_banner(const Level *lvl) {
    if (!lvl || !lvl->completed) return;

    int bw = 540;
    int bh = 175;
    int bx = (960 - bw) / 2;
    int by = 130;

    DrawRectangle(bx, by, bw, bh, Fade(BLACK, 0.88f));
    DrawRectangleLinesEx((Rectangle){ (float)bx, (float)by, (float)bw, (float)bh }, 3.0f, GOLD);

    const char *title_text = "ZONE CLEARED!";
    int tw = MeasureText(title_text, 28);
    DrawText(title_text, bx + (bw - tw) / 2, by + 18, 28, YELLOW);

    char buf[128];
    snprintf(buf, sizeof(buf), "%s PASSED", lvl->name);
    int sub_w = MeasureText(buf, 18);
    DrawText(buf, bx + (bw - sub_w) / 2, by + 56, 18, RAYWHITE);

    snprintf(buf, sizeof(buf), "TOTAL SCORE: %d  |  RINGS: %d", lvl->score, lvl->rings_collected);
    int sc_w = MeasureText(buf, 16);
    DrawText(buf, bx + (bw - sc_w) / 2, by + 86, 16, GOLD);

    bool blink = (((int)(GetTime() * 3.0)) & 1) != 0;
    if (blink) {
        const char *prompt = "[ENTER / SPACE] NEXT ZONE  |  [ESC] TITLE SCREEN";
        int pw = MeasureText(prompt, 14);
        DrawText(prompt, bx + (bw - pw) / 2, by + 130, 14, SKYBLUE);
    }
}

#endif // HEADLESS_TEST
