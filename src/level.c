#include "level.h"
#include "audio_manager.h"
#include "sonic_math.h"
#include "physics_constants.h"
#include "score_system.h"
#include "objects.h"
#include <stdio.h>
#include <math.h>

const char* level_get_zone_name(int zone_id) {
    switch (zone_id) {
        case ZONE_1_INDUSTRIAL_LIGHT: return "Industrial Light Zone";
        case ZONE_2_GREEN_COAST:      return "Green Coast Zone";
        case ZONE_3_NEON_METRO:       return "Neon Metro Zone";
        case ZONE_4_MARBLE_RUINS:     return "Marble Ruins Zone";
        case ZONE_5_HYDRO_CAVERN:     return "Hydro Cavern Zone";
        case ZONE_6_CASINO_CARNIVAL:  return "Casino Carnival Zone";
        case ZONE_7_SKY_SANCTUARY:    return "Sky Sanctuary Zone";
        case ZONE_8_MAGMA_FOUNDRY:    return "Magma Foundry Zone";
        case ZONE_9_CYBER_FORTRESS:   return "Cyber Fortress Zone";
        default:                      return "Unknown Zone";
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

static void add_spring(Level *lvl, float x, float y, SpringType type) {
    spring_add(&lvl->springs, x, y, type);
}

static void add_spike(Level *lvl, float x, float y, float w, float h, SpikeType type) {
    spike_add(&lvl->spikes, x, y, w, h, type);
}

static void add_starpost(Level *lvl, float x, float y) {
    starpost_add(&lvl->starposts, x, y);
}

static void level_build_industrial_light(Level *lvl) {
    float floor_y = 420.0f;
    lvl->start_x = 120.0f;
    lvl->start_y = floor_y - PLAYER_HALF_HEIGHT;
    lvl->spawn_x = lvl->start_x;
    lvl->spawn_y = lvl->start_y;
    lvl->length = 14800.0f;
    lvl->terrain.default_floor_y = floor_y;

    terrain_add_wall(&lvl->terrain, -500.0f, 40.0f, floor_y, -1, 0);
    terrain_add_wall(&lvl->terrain, 14900.0f, 40.0f, floor_y, 1, 0);

    lvl->goal_post.x = 14400.0f;
    lvl->goal_post.y = floor_y;
    lvl->goal_post.triggered = false;
    lvl->goal_post.spin_timer = 0.0f;
    lvl->goal_post.angle = 0.0f;
    lvl->goal_post.show_sonic = false;

    add_starpost(lvl, 4800.0f, floor_y);
    add_starpost(lvl, 10000.0f, floor_y);

    // =========================================================================
    // SECTION 1: ATRIUM LAUNCH, PHOTONIC DIP & 360° LOOP (0 - 4800 px)
    // =========================================================================
    terrain_add_segment(&lvl->terrain, -500.0f, floor_y, 700.0f, floor_y, 0);
    for (int i = 0; i < 8; i++) add_ring(lvl, 220.0f + (float)i * 50.0f, floor_y - 25.0f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_ARMOR,   280.0f, floor_y, 1.0f, 0.0f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_DATA_MONITOR, 520.0f, floor_y, 1.0f, 0.8f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 360.0f, 150.0f, floor_y, 120.0f, false, 0.0f);

    // Photonic Accelerator Dip (700 - 1550 px)
    float dip_y = floor_y + 100.0f;
    terrain_add_segment(&lvl->terrain, 700.0f, floor_y, 980.0f, dip_y, 0);
    terrain_add_segment(&lvl->terrain, 980.0f, dip_y, 1300.0f, dip_y, 0);
    terrain_add_segment(&lvl->terrain, 1300.0f, dip_y, 1550.0f, floor_y, 0);
    for (int i = 0; i < 6; i++) add_ring(lvl, 1010.0f + (float)i * 44.0f, dip_y - 25.0f);
    lab_gimmicks_add_uv_boost(&lvl->lab_gimmicks, 1140.0f, dip_y, 96.0f, 1);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_UV_POD, 1050.0f, dip_y, 0.9f, 0.3f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_UV_POD, 1230.0f, dip_y, 0.9f, 1.7f);

    // 360° Photonic Loop (center x = 2150)
    float loop_cx = 2150.0f;
    float loop_r  = 128.0f;
    float loop_cy = floor_y - loop_r;
    float up_start = loop_cx - loop_r - 40.0f;
    float up_end   = loop_cx + loop_r + 40.0f;
    terrain_add_segment(&lvl->terrain, 1550.0f, floor_y, up_start, floor_y, 0);
    terrain_set_loop(&lvl->terrain, loop_cx, loop_cy, loop_r);
    terrain_add_segment(&lvl->terrain, up_start, floor_y, up_end, floor_y, 0);
    terrain_add_segment(&lvl->terrain, up_end, floor_y, 2750.0f, floor_y, 0);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_TORUS, 1760.0f, floor_y, 1.0f, 0.5f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 1760.0f, 150.0f, floor_y, 110.0f, false, 1.0f);

    float r_ring = loop_r - 24.0f;
    float angs[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
    for (int i = 0; i < 6; i++) {
        add_ring(lvl, loop_cx + r_ring * sonic_sin(angs[i]), loop_cy + r_ring * sonic_cos(angs[i]));
    }

    // Multi-Tier Holo-Catwalk Lab (2750 - 4800 px)
    terrain_add_segment(&lvl->terrain, 2750.0f, floor_y, 4800.0f, floor_y, 0);
    add_spring(lvl, 2840.0f, floor_y, SPRING_YELLOW_UP);
    terrain_add_platform(&lvl->terrain, 2920.0f, floor_y - 130.0f, 3680.0f, floor_y - 130.0f, 0, true, SURFACE_SOLID);
    lab_gimmicks_add_holo_platform(&lvl->lab_gimmicks, &lvl->terrain, 3680.0f, 4360.0f, floor_y - 130.0f, floor_y, false, false, 0.0f);
    for (int i = 0; i < 10; i++) add_ring(lvl, 3000.0f + (float)i * 125.0f, floor_y - 155.0f);
    add_spike(lvl, 3450.0f, floor_y - 16.0f, 64.0f, 16.0f, SPIKE_UP);
    for (int i = 0; i < 6; i++) add_ring(lvl, 3780.0f + (float)i * 52.0f, floor_y - 25.0f);

    // Stark Arc-Reactor Bumpers + UV Boost Exit
    add_bumper(lvl, 3300.0f, floor_y - 185.0f, 20.0f);
    add_bumper(lvl, 3520.0f, floor_y - 215.0f, 20.0f);
    add_bumper(lvl, 3740.0f, floor_y - 185.0f, 20.0f);
    add_bumper(lvl, 4050.0f, floor_y - 65.0f,  20.0f);
    lab_gimmicks_add_uv_boost(&lvl->lab_gimmicks, 4460.0f, floor_y, 88.0f, 1);

    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_ARMOR,   3150.0f, floor_y, 0.9f, 1.2f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_GANTRY_CRANE, 3550.0f, 110.0f, 1.0f, 0.4f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_TORUS,   4000.0f, floor_y - 130.0f, 0.85f, 1.6f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_DATA_MONITOR, 4600.0f, floor_y, 1.0f, 2.0f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 3150.0f, 150.0f, floor_y, 115.0f, false, 0.2f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 4150.0f, 150.0f, floor_y, 115.0f, false, 1.3f);

    // =========================================================================
    // SECTION 2: HOLO-BRIDGE GAUNTLET & UV LASER SECURITY (4800 - 10000 px)
    // =========================================================================
    terrain_add_segment(&lvl->terrain, 4800.0f, floor_y, 5250.0f, floor_y, 0);
    terrain_add_segment(&lvl->terrain, 5250.0f, floor_y, 5600.0f, floor_y - 90.0f, 0);
    terrain_add_segment(&lvl->terrain, 5600.0f, floor_y - 90.0f, 6200.0f, floor_y - 90.0f, 0);
    terrain_add_segment(&lvl->terrain, 6200.0f, floor_y - 90.0f, 6550.0f, floor_y, 0);
    for (int i = 0; i < 8; i++) add_ring(lvl, 5660.0f + (float)i * 65.0f, floor_y - 115.0f);
    lab_gimmicks_add_uv_boost(&lvl->lab_gimmicks, 5760.0f, floor_y - 90.0f, 88.0f, 1);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_UV_POD,     5000.0f, floor_y, 1.0f, 0.5f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_ARMOR, 5960.0f, floor_y - 90.0f, 0.95f, 2.1f);

    // Phasing Holographic Bridge Gauntlet (High) vs. UV Laser Security Wing (Low)
    terrain_add_segment(&lvl->terrain, 6550.0f, floor_y, 10000.0f, floor_y, 0);
    add_spring(lvl, 6720.0f, floor_y, SPRING_RED_UP);

    // Low route timed UV laser containment gates
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 7300.0f, 250.0f, floor_y, 40.0f, true, 0.0f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 7850.0f, 250.0f, floor_y, 40.0f, true, 1.8f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 8450.0f, 250.0f, floor_y, 40.0f, true, 0.9f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 9100.0f, 250.0f, floor_y, 40.0f, true, 2.4f);
    lab_gimmicks_add_uv_boost(&lvl->lab_gimmicks, 9450.0f, floor_y, 96.0f, 1);

    // High route: Landing catwalk -> 3 Phasing Holo-Platforms -> Reactor Terrace -> Static Holo Exit
    terrain_add_platform(&lvl->terrain, 6840.0f, floor_y - 150.0f, 7200.0f, floor_y - 150.0f, 0, true, SURFACE_SOLID);
    lab_gimmicks_add_holo_platform(&lvl->lab_gimmicks, &lvl->terrain, 7240.0f, 7580.0f, floor_y - 150.0f, floor_y, true, false, 0.0f);
    lab_gimmicks_add_holo_platform(&lvl->lab_gimmicks, &lvl->terrain, 7640.0f, 7980.0f, floor_y - 170.0f, floor_y, true, true,  1.6f);
    lab_gimmicks_add_holo_platform(&lvl->lab_gimmicks, &lvl->terrain, 8040.0f, 8380.0f, floor_y - 150.0f, floor_y, true, false, 0.8f);
    terrain_add_platform(&lvl->terrain, 8420.0f, floor_y - 150.0f, 9250.0f, floor_y - 150.0f, 0, true, SURFACE_SOLID);
    lab_gimmicks_add_holo_platform(&lvl->lab_gimmicks, &lvl->terrain, 9250.0f, 9600.0f, floor_y - 150.0f, floor_y, false, true, 0.0f);

    for (int i = 0; i < 12; i++) add_ring(lvl, 7300.0f + (float)i * 180.0f, floor_y - 195.0f);
    add_bumper(lvl, 8650.0f, floor_y - 220.0f, 20.0f);
    add_bumper(lvl, 8850.0f, floor_y - 245.0f, 22.0f);
    add_bumper(lvl, 9050.0f, floor_y - 220.0f, 20.0f);

    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_DATA_MONITOR, 6950.0f, floor_y, 1.0f, 0.5f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_GANTRY_CRANE, 7500.0f, 95.0f, 1.0f, 1.2f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_TORUS,   8850.0f, floor_y - 150.0f, 1.0f, 0.2f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_ARMOR,   9750.0f, floor_y, 1.0f, 1.4f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 6950.0f, 140.0f, floor_y, 115.0f, false, 0.4f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 8800.0f, 100.0f, floor_y - 150.0f, 110.0f, false, 1.5f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 9700.0f, 150.0f, floor_y, 115.0f, false, 0.7f);

    // =========================================================================
    // SECTION 3: UV CURING VALLEY & TRIPLE-TIER STARK CORE CLIMAX (10000 - 14800)
    // =========================================================================
    float chasm_y = floor_y + 110.0f;
    terrain_add_segment(&lvl->terrain, 10000.0f, floor_y, 10350.0f, floor_y, 0);
    terrain_add_segment(&lvl->terrain, 10350.0f, floor_y, 10650.0f, chasm_y, 0);
    terrain_add_segment(&lvl->terrain, 10650.0f, chasm_y, 11150.0f, chasm_y, 0);
    terrain_add_segment(&lvl->terrain, 11150.0f, chasm_y, 11500.0f, floor_y, 0);
    for (int i = 0; i < 6; i++) add_ring(lvl, 10680.0f + (float)i * 62.0f, chasm_y - 25.0f);
    lab_gimmicks_add_uv_boost(&lvl->lab_gimmicks, 10850.0f, chasm_y, 104.0f, 1);
    add_spring(lvl, 11080.0f, chasm_y, SPRING_RED_RIGHT);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_UV_POD, 10720.0f, chasm_y, 1.0f, 0.1f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_UV_POD, 11040.0f, chasm_y, 1.0f, 1.5f);

    // Triple-Tier Holo-Deck Climax (11500 - 13600 px)
    terrain_add_segment(&lvl->terrain, 11500.0f, floor_y, 13600.0f, floor_y, 0);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 12150.0f, 300.0f, floor_y, 40.0f, true, 0.5f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 12850.0f, 300.0f, floor_y, 40.0f, true, 2.0f);
    add_spike(lvl, 12480.0f, floor_y - 16.0f, 64.0f, 16.0f, SPIKE_UP);
    for (int i = 0; i < 6; i++) add_ring(lvl, 13100.0f + (float)i * 60.0f, floor_y - 25.0f);

    // Tier 1: Mid Titanium Catwalk (y = floor_y - 120)
    add_spring(lvl, 11650.0f, floor_y, SPRING_YELLOW_UP);
    terrain_add_platform(&lvl->terrain, 11740.0f, floor_y - 120.0f, 13350.0f, floor_y - 120.0f, 0, true, SURFACE_SOLID);
    lab_gimmicks_add_uv_boost(&lvl->lab_gimmicks, 12400.0f, floor_y - 120.0f, 88.0f, 1);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_ARMOR,   12000.0f, floor_y - 120.0f, 0.85f, 0.8f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_DATA_MONITOR, 12900.0f, floor_y - 120.0f, 0.9f, 1.9f);

    // Tier 2: Top Holo-Skyline (y = floor_y - 235)
    add_spring(lvl, 11850.0f, floor_y - 120.0f, SPRING_RED_UP);
    lab_gimmicks_add_holo_platform(&lvl->lab_gimmicks, &lvl->terrain, 11950.0f, 12350.0f, floor_y - 235.0f, floor_y - 120.0f, true,  false, 0.0f);
    lab_gimmicks_add_holo_platform(&lvl->lab_gimmicks, &lvl->terrain, 12420.0f, 12780.0f, floor_y - 235.0f, floor_y - 120.0f, false, true,  0.0f);
    lab_gimmicks_add_holo_platform(&lvl->lab_gimmicks, &lvl->terrain, 12850.0f, 13250.0f, floor_y - 235.0f, floor_y - 120.0f, true,  true,  1.4f);
    for (int i = 0; i < 8; i++) add_ring(lvl, 12020.0f + (float)i * 165.0f, floor_y - 260.0f);
    add_bumper(lvl, 12520.0f, floor_y - 295.0f, 18.0f);
    add_bumper(lvl, 12620.0f, floor_y - 320.0f, 20.0f);
    add_bumper(lvl, 12720.0f, floor_y - 295.0f, 18.0f);

    // Final UV Hyper-Runway & Goal Post (13600 - 14900 px)
    terrain_add_segment(&lvl->terrain, 13600.0f, floor_y, 14900.0f, floor_y, 0);
    lab_gimmicks_add_uv_boost(&lvl->lab_gimmicks, 13750.0f, floor_y, 96.0f, 1);
    for (int i = 0; i < 10; i++) add_ring(lvl, 13860.0f + (float)i * 48.0f, floor_y - 25.0f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 13850.0f, 150.0f, floor_y, 115.0f, false, 0.0f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 14150.0f, 150.0f, floor_y, 115.0f, false, 1.0f);
    lab_gimmicks_add_uv_lamp(&lvl->lab_gimmicks, 14400.0f, 150.0f, floor_y, 115.0f, false, 2.0f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_TORUS,   14050.0f, floor_y, 1.05f, 0.3f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_HOLO_ARMOR,   14250.0f, floor_y, 1.0f, 1.6f);
    lab_gimmicks_add_prop(&lvl->lab_gimmicks, PROP_GANTRY_CRANE, 14400.0f, 110.0f, 1.0f, 0.9f);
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
    objects_init_lists(&lvl->springs, &lvl->spikes, &lvl->starposts, &lvl->popups);
    lab_gimmicks_init(&lvl->lab_gimmicks);

    if (zone_id == ZONE_1_INDUSTRIAL_LIGHT) {
        level_build_industrial_light(lvl);
        enemies_init_for_zone(&lvl->enemies, zone_id);
        return;
    }

    float floor_y = 420.0f;
    if (zone_id == ZONE_2_GREEN_COAST) floor_y = 428.0f;
    else if (zone_id == ZONE_4_MARBLE_RUINS) floor_y = 400.0f;
    else if (zone_id == ZONE_6_CASINO_CARNIVAL) floor_y = 410.0f;
    else if (zone_id == ZONE_7_SKY_SANCTUARY) floor_y = 360.0f;
    else if (zone_id == ZONE_8_MAGMA_FOUNDRY) floor_y = 410.0f;
    else if (zone_id == ZONE_9_CYBER_FORTRESS) floor_y = 410.0f;

    lvl->start_x = 100.0f;
    lvl->start_y = floor_y - PLAYER_HALF_HEIGHT;
    lvl->spawn_x = lvl->start_x;
    lvl->spawn_y = lvl->start_y;
    lvl->length = 14000.0f;
    lvl->terrain.default_floor_y = floor_y;

    // Boundaries
    terrain_add_wall(&lvl->terrain, -500.0f, 50.0f, floor_y, -1, 0);
    terrain_add_wall(&lvl->terrain, 14100.0f, 50.0f, floor_y, 1, 0);

    // Goal Post at end of the 14,000 px level
    lvl->goal_post.x = 13600.0f;
    lvl->goal_post.y = floor_y;
    lvl->goal_post.triggered = false;
    lvl->goal_post.spin_timer = 0.0f;
    lvl->goal_post.angle = 0.0f;
    lvl->goal_post.show_sonic = false;

    // Checkpoints: 2 Starposts per zone at ~33% and ~66% of the 14,000 px length
    add_starpost(lvl, 4600.0f, floor_y);
    add_starpost(lvl, 9500.0f, floor_y);

    // SECTION 1: INTRO & FIRST 360° LOOP (0 - 4600 px)
    terrain_add_segment(&lvl->terrain, -500.0f, floor_y, 700.0f, floor_y, 0);
    for (int i = 0; i < 8; i++) add_ring(lvl, 180.0f + (float)i * 55.0f, floor_y - 25.0f);

    // Speed Valley Dip (700 - 1600 px)
    float dip_y = floor_y + 110.0f;
    terrain_add_segment(&lvl->terrain, 700.0f, floor_y, 1000.0f, dip_y, 0);
    terrain_add_segment(&lvl->terrain, 1000.0f, dip_y, 1300.0f, dip_y, 0);
    terrain_add_segment(&lvl->terrain, 1300.0f, dip_y, 1600.0f, floor_y, 0);
    for (int i = 0; i < 6; i++) add_ring(lvl, 1020.0f + (float)i * 45.0f, dip_y - 25.0f);
    add_spring(lvl, 1260.0f, dip_y, SPRING_YELLOW_RIGHT);

    // 360° Loop at x = 2200
    float loop_cx = 2200.0f;
    float loop_cy = floor_y - 128.0f;
    float loop_r  = 128.0f;
    float up_start = loop_cx - loop_r - 40.0f;
    float up_end   = loop_cx + loop_r + 40.0f;
    terrain_add_segment(&lvl->terrain, 1600.0f, floor_y, up_start, floor_y, 0);
    terrain_set_loop(&lvl->terrain, loop_cx, loop_cy, loop_r);
    terrain_add_segment(&lvl->terrain, up_start, floor_y, up_end, floor_y, 0);
    terrain_add_segment(&lvl->terrain, up_end, floor_y, 2700.0f, floor_y, 0);

    float r_ring = loop_r - 24.0f;
    float angs[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
    for (int i = 0; i < 6; i++) {
        add_ring(lvl, loop_cx + r_ring * sonic_sin(angs[i]), loop_cy + r_ring * sonic_cos(angs[i]));
    }

    // Multi-tier split 1 (2700 - 4600 px)
    // Low tier: main floor with spike hazard
    terrain_add_segment(&lvl->terrain, 2700.0f, floor_y, 4600.0f, floor_y, 0);
    add_spike(lvl, 3400.0f, floor_y - 16.0f, 64.0f, 16.0f, SPIKE_UP);
    for (int i = 0; i < 8; i++) add_ring(lvl, 2750.0f + (float)i * 50.0f, floor_y - 25.0f);

    // High tier platform (y = floor_y - 130) reached by spring at 2850
    add_spring(lvl, 2850.0f, floor_y, SPRING_YELLOW_UP);
    terrain_add_segment(&lvl->terrain, 2920.0f, floor_y - 130.0f, 4300.0f, floor_y - 130.0f, 0);
    for (int i = 0; i < 12; i++) add_ring(lvl, 3050.0f + (float)i * 80.0f, floor_y - 155.0f);
    add_spring(lvl, 3800.0f, floor_y - 130.0f, SPRING_YELLOW_RIGHT);

    // SECTION 2: MID-STAGE PLATFORMING & SECOND RAMP (4600 - 9500 px)
    for (int i = 0; i < 8; i++) add_ring(lvl, 4680.0f + (float)i * 50.0f, floor_y - 25.0f);

    // Rolling hill ramps (5200 - 6600 px)
    terrain_add_segment(&lvl->terrain, 4600.0f, floor_y, 5200.0f, floor_y, 0);
    terrain_add_segment(&lvl->terrain, 5200.0f, floor_y, 5600.0f, floor_y - 80.0f, 0);
    terrain_add_segment(&lvl->terrain, 5600.0f, floor_y - 80.0f, 6200.0f, floor_y - 80.0f, 0);
    terrain_add_segment(&lvl->terrain, 6200.0f, floor_y - 80.0f, 6600.0f, floor_y, 0);
    for (int i = 0; i < 8; i++) add_ring(lvl, 5650.0f + (float)i * 55.0f, floor_y - 105.0f);
    add_spring(lvl, 5700.0f, floor_y - 80.0f, SPRING_RED_RIGHT);

    // Multi-tier split 2 (6600 - 9500 px)
    terrain_add_segment(&lvl->terrain, 6600.0f, floor_y, 9500.0f, floor_y, 0);
    add_spike(lvl, 7600.0f, floor_y - 16.0f, 80.0f, 16.0f, SPIKE_UP);
    for (int i = 0; i < 8; i++) add_ring(lvl, 8200.0f + (float)i * 50.0f, floor_y - 25.0f);

    // High tier suspension route (y = floor_y - 140)
    add_spring(lvl, 6800.0f, floor_y, SPRING_RED_UP);
    terrain_add_segment(&lvl->terrain, 6900.0f, floor_y - 140.0f, 9100.0f, floor_y - 140.0f, 0);
    for (int i = 0; i < 14; i++) add_ring(lvl, 7050.0f + (float)i * 75.0f, floor_y - 165.0f);
    add_spring(lvl, 8400.0f, floor_y - 140.0f, SPRING_YELLOW_RIGHT);

    // SECTION 3: CLIMAX GAUNTLET & FINAL STRAIGHTAWAY (9500 - 14000 px)
    for (int i = 0; i < 8; i++) add_ring(lvl, 9580.0f + (float)i * 50.0f, floor_y - 25.0f);

    // Pre-climax speed chasm (10200 - 11400 px)
    float chasm_y = floor_y + 100.0f;
    terrain_add_segment(&lvl->terrain, 9500.0f, floor_y, 10200.0f, floor_y, 0);
    terrain_add_segment(&lvl->terrain, 10200.0f, floor_y, 10500.0f, chasm_y, 0);
    terrain_add_segment(&lvl->terrain, 10500.0f, chasm_y, 11000.0f, chasm_y, 0);
    terrain_add_segment(&lvl->terrain, 11000.0f, chasm_y, 11300.0f, floor_y, 0);
    for (int i = 0; i < 6; i++) add_ring(lvl, 10550.0f + (float)i * 60.0f, chasm_y - 25.0f);
    add_spring(lvl, 10900.0f, chasm_y, SPRING_RED_RIGHT);

    // Multi-tier split 3 (11300 - 13400 px)
    terrain_add_segment(&lvl->terrain, 11300.0f, floor_y, 13400.0f, floor_y, 0);
    add_spike(lvl, 12200.0f, floor_y - 16.0f, 80.0f, 16.0f, SPIKE_UP);
    for (int i = 0; i < 8; i++) add_ring(lvl, 12600.0f + (float)i * 50.0f, floor_y - 25.0f);

    // High tier terrace (y = floor_y - 130)
    add_spring(lvl, 11500.0f, floor_y, SPRING_RED_UP);
    terrain_add_segment(&lvl->terrain, 11600.0f, floor_y - 130.0f, 13300.0f, floor_y - 130.0f, 0);
    for (int i = 0; i < 12; i++) add_ring(lvl, 11750.0f + (float)i * 75.0f, floor_y - 155.0f);
    add_spring(lvl, 12700.0f, floor_y - 130.0f, SPRING_RED_RIGHT);

    // Final Victory Dash (13400 - 14200 px)
    terrain_add_segment(&lvl->terrain, 13400.0f, floor_y, 14200.0f, floor_y, 0);
    for (int i = 0; i < 10; i++) add_ring(lvl, 13450.0f + (float)i * 45.0f, floor_y - 25.0f);

    // SPECIAL ZONE FEATURES:
    if (zone_id == ZONE_6_CASINO_CARNIVAL) {
        // Pinball Bumpers
        add_bumper(lvl, 1150.0f, dip_y - 45.0f, 18.0f);
        add_bumper(lvl, 3400.0f, floor_y - 70.0f, 20.0f);
        add_bumper(lvl, 3600.0f, floor_y - 100.0f, 20.0f);
        add_bumper(lvl, 3800.0f, floor_y - 70.0f, 20.0f);
        add_bumper(lvl, 5800.0f, floor_y - 130.0f, 18.0f);
        add_bumper(lvl, 6000.0f, floor_y - 130.0f, 18.0f);
        add_bumper(lvl, 7400.0f, floor_y - 65.0f, 22.0f);
        add_bumper(lvl, 7600.0f, floor_y - 105.0f, 22.0f);
        add_bumper(lvl, 7800.0f, floor_y - 65.0f, 22.0f);
        add_bumper(lvl, 10700.0f, chasm_y - 45.0f, 20.0f);
        add_bumper(lvl, 12000.0f, floor_y - 65.0f, 22.0f);
        add_bumper(lvl, 12200.0f, floor_y - 105.0f, 22.0f);
    }
    else if (zone_id == ZONE_3_NEON_METRO || zone_id == ZONE_9_CYBER_FORTRESS) {
        // Additional high-speed boosters
        add_spring(lvl, 2100.0f, floor_y, SPRING_RED_RIGHT);
        add_spring(lvl, 7100.0f, floor_y, SPRING_RED_RIGHT);
        add_spring(lvl, 11800.0f, floor_y, SPRING_RED_RIGHT);
    }

    // Inizializzazione Badniks ed effetti per la zona
    enemies_init_for_zone(&lvl->enemies, zone_id);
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

            // Compute bonuses and save high score
            int time_bonus = score_calc_time_bonus(lvl->level_time);
            int ring_bonus = score_calc_ring_bonus(lvl->rings);
            lvl->score += (time_bonus + ring_bonus);
            score_save_record(lvl->id, lvl->score, lvl->level_time);

            audio_manager_play_music(BGM_ACT_CLEAR);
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
    lab_gimmicks_update(&lvl->lab_gimmicks, &lvl->terrain, player, lvl, dt);
    objects_update(&lvl->springs, &lvl->spikes, &lvl->starposts, &lvl->popups, player, lvl, dt);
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
    Texture2D props_tex = lab_gimmicks_get_props_texture();
    bool use_arc_reactor = (lvl->id == ZONE_1_INDUSTRIAL_LIGHT) && IsTextureReady(props_tex);

    for (int i = 0; i < lvl->bumper_count; i++) {
        const Bumper *b = &lvl->bumpers[i];
        bool flash = (b->hit_timer > 0.0f);
        float r = b->radius + (flash ? 3.5f : 0.0f);

        if (use_arc_reactor) {
            DrawCircle((int)b->x, (int)b->y, r + 5.0f, Fade(flash ? WHITE : CLITERAL(Color){ 0, 232, 255, 255 }, flash ? 0.65f : 0.25f));
            Rectangle src = { 256.0f, 0.0f, 128.0f, 128.0f };
            Rectangle dst = { b->x - r, b->y - r, r * 2.0f, r * 2.0f };
            DrawTexturePro(props_tex, src, dst, (Vector2){ 0, 0 }, 0.0f, flash ? CLITERAL(Color){ 210, 255, 255, 255 } : WHITE);
            continue;
        }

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

void level_draw_lab_props_bg(const Level *lvl) {
    if (!lvl) return;
    lab_gimmicks_draw_background_props(&lvl->lab_gimmicks);
}

void level_draw_lab_gimmicks_fg(const Level *lvl) {
    if (!lvl) return;
    lab_gimmicks_draw_foreground(&lvl->lab_gimmicks);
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

    int hud_x = 20;
    int hud_y = 16;

    Color hud_bg   = CLITERAL(Color){ 11, 16, 33, 215 };
    Color hud_cyan = CLITERAL(Color){ 0, 229, 255, 255 };
    Color hud_gold = CLITERAL(Color){ 255, 209, 102, 255 };
    Color hud_uv   = CLITERAL(Color){ 157, 78, 221, 255 };

    // Top-left Sonic Mania beveled HUD box
    DrawRectangle(hud_x - 6, hud_y - 4, 198, 80, hud_bg);
    DrawRectangle(hud_x - 6, hud_y - 4, 4, 80, hud_cyan);
    DrawRectangleLines(hud_x - 6, hud_y - 4, 198, 80, Fade(hud_cyan, 0.70f));

    DrawText("SCORE", hud_x + 4, hud_y, 16, hud_gold);
    char buf[64];
    snprintf(buf, sizeof(buf), "%d", lvl->score);
    DrawText(buf, hud_x + 74, hud_y, 16, WHITE);

    int total_cs = (int)(lvl->level_time * 100.0f);
    int minutes = total_cs / 6000;
    int seconds = (total_cs / 100) % 60;
    int centis  = total_cs % 100;
    DrawText("TIME", hud_x + 4, hud_y + 24, 16, hud_gold);
    snprintf(buf, sizeof(buf), "%d:%02d:%02d", minutes, seconds, centis);
    DrawText(buf, hud_x + 74, hud_y + 24, 16, WHITE);

    bool ring_flash = (lvl->rings == 0) && (((int)(GetTime() * 4.0)) & 1);
    Color ring_label_color = ring_flash ? RED : hud_gold;
    DrawText("RINGS", hud_x + 4, hud_y + 48, 16, ring_label_color);
    snprintf(buf, sizeof(buf), "%d", lvl->rings);
    DrawText(buf, hud_x + 74, hud_y + 48, 16, ring_flash ? RED : WHITE);

    // Top-right Zone Badge & Mania Ability Indicators
    char tag_buf[96];
    if (lvl->id == ZONE_1_INDUSTRIAL_LIGHT) {
        snprintf(tag_buf, sizeof(tag_buf), "INDUSTRIAL LIGHT - ACT 1");
    } else {
        snprintf(tag_buf, sizeof(tag_buf), "%s", lvl->name);
    }
    int tw = MeasureText(tag_buf, 13);
    int tag_w = (tw + 24 > 218) ? tw + 24 : 218;
    int tag_x = 960 - tag_w - 16;
    DrawRectangle(tag_x, 14, tag_w, 28, hud_bg);
    DrawRectangle(tag_x, 14, tag_w, 3, hud_cyan);
    DrawRectangleLines(tag_x, 14, tag_w, 28, Fade(hud_gold, 0.85f));
    DrawText(tag_buf, tag_x + 12, 21, 13, hud_gold);

    if (player) {
        int badge_y = 48;
        if (player->dropdash_ready) {
            DrawRectangle(960 - 160, badge_y, 144, 20, Fade(hud_cyan, 0.25f));
            DrawRectangleLines(960 - 160, badge_y, 144, 20, hud_cyan);
            DrawText("DROP DASH READY!", 960 - 152, badge_y + 4, 11, WHITE);
            badge_y += 24;
        }
        if (player->uv_surge_timer > 0.0f) {
            DrawRectangle(960 - 140, badge_y, 124, 20, Fade(hud_uv, 0.35f));
            DrawRectangleLines(960 - 140, badge_y, 124, 20, CLITERAL(Color){ 210, 140, 255, 255 });
            DrawText("UV SURGE ACTIVE", 960 - 131, badge_y + 4, 11, WHITE);
        }
    }

    // Bottom-left Sonic Mania life badge (above control hint strip)
    DrawRectangle(14, 476, 118, 28, hud_bg);
    DrawRectangle(14, 476, 4, 28, hud_cyan);
    DrawRectangleLines(14, 476, 118, 28, Fade(hud_gold, 0.75f));
    DrawCircle(31, 490, 8.0f, CLITERAL(Color){ 0, 90, 240, 255 });
    DrawCircle(34, 488, 3.0f, CLITERAL(Color){ 0, 229, 255, 255 });
    DrawText("SONIC", 45, 480, 12, hud_cyan);
    DrawText("x 3", 92, 484, 12, WHITE);

    if (show_debug_panel && player) {
        int dbg_x = 960 - 240;
        int dbg_y = 98;
        DrawRectangle(dbg_x, dbg_y, 225, 230, Fade(BLACK, 0.85f));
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

void level_draw_objects(const Level *lvl) {
    if (!lvl) return;
    objects_draw(&lvl->springs, &lvl->spikes, &lvl->starposts, &lvl->popups);
}

void level_draw_victory_banner(const Level *lvl) {
    if (!lvl || !lvl->completed) return;

    int bw = 560;
    int bh = 210;
    int bx = (960 - bw) / 2;
    int by = 110;

    DrawRectangle(bx, by, bw, bh, Fade(BLACK, 0.90f));
    DrawRectangleLinesEx((Rectangle){ (float)bx, (float)by, (float)bw, (float)bh }, 3.0f, GOLD);

    const char *title_text = "ZONE CLEARED!";
    int tw = MeasureText(title_text, 28);
    DrawText(title_text, bx + (bw - tw) / 2, by + 16, 28, YELLOW);

    char buf[128];
    snprintf(buf, sizeof(buf), "%s PASSED", lvl->name);
    int sub_w = MeasureText(buf, 18);
    DrawText(buf, bx + (bw - sub_w) / 2, by + 50, 18, RAYWHITE);

    int time_bonus = score_calc_time_bonus(lvl->level_time);
    int ring_bonus = score_calc_ring_bonus(lvl->rings);

    snprintf(buf, sizeof(buf), "TIME BONUS: %5d     RING BONUS: %5d", time_bonus, ring_bonus);
    int bon_w = MeasureText(buf, 15);
    DrawText(buf, bx + (bw - bon_w) / 2, by + 80, 15, SKYBLUE);

    snprintf(buf, sizeof(buf), "TOTAL SCORE: %d", lvl->score);
    int sc_w = MeasureText(buf, 20);
    DrawText(buf, bx + (bw - sc_w) / 2, by + 112, 20, GOLD);

    int best_score = 0;
    float best_time = 0.0f;
    score_get_record(lvl->id, &best_score, &best_time);
    if (lvl->score >= best_score && best_score > 0) {
        const char *rec_str = "*** NEW RECORD! ***";
        int rw = MeasureText(rec_str, 14);
        DrawText(rec_str, bx + (bw - rw) / 2, by + 140, 14, GREEN);
    }

    bool blink = (((int)(GetTime() * 3.0)) & 1) != 0;
    if (blink) {
        const char *prompt = "[ENTER / SPACE] NEXT ZONE  |  [ESC] TITLE SCREEN";
        int pw = MeasureText(prompt, 14);
        DrawText(prompt, bx + (bw - pw) / 2, by + 172, 14, WHITE);
    }
}

#endif // HEADLESS_TEST
