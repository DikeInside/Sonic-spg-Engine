#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>
#include <string.h>
#include <math.h>

#include "physics_constants.h"
#include "sonic_math.h"
#include "terrain.h"
#include "player.h"
#include "enemies.h"
#include "level.h"
#include "lab_gimmicks.h"

#define TEST_EPSILON 0.0001f

#define ASSERT_DELTA(actual, expected, delta, msg) do { \
    float _a = (actual); \
    float _e = (expected); \
    float _d = fabsf(_a - _e); \
    if (_d > (delta)) { \
        printf("  [FAIL] %s: actual=%.6f, expected=%.6f, diff=%.6f (limit=%.6f)\n", \
               (msg), (double)_a, (double)_e, (double)_d, (double)(delta)); \
        return false; \
    } \
} while (0)

#define ASSERT_TRUE(condition, msg) do { \
    if (!(condition)) { \
        printf("  [FAIL] %s: condition failed!\n", (msg)); \
        return false; \
    } \
} while (0)

// ============================================================================
// Scenario 1: Accelerazione da fermo a top speed (128 frame per 6.0 px/frame)
// ============================================================================
static bool test_scenario_1_acceleration(void) {
    printf("\n=== [SCENARIO 1] Acceleration from standstill to Top Speed (6.0 px/frame in 128 frames) ===\n");
    
    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    Player player;
    player_init(&player, 100.0f, DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT);

    PlayerInput input = {0};
    input.right = true;

    for (int frame = 1; frame <= 128; frame++) {
        player_update(&player, input, &terrain);
        float expected_gsp = (float)frame * ACC;
        if (expected_gsp > TOP_SPEED) expected_gsp = TOP_SPEED;
        ASSERT_DELTA(player.ground_speed, expected_gsp, TEST_EPSILON, "Scenario 1 intermediate ground_speed");
    }

    ASSERT_DELTA(player.ground_speed, TOP_SPEED, TEST_EPSILON, "Scenario 1 top speed reached at frame 128");

    player_update(&player, input, &terrain);
    ASSERT_DELTA(player.ground_speed, TOP_SPEED, TEST_EPSILON, "Scenario 1 speed clamped at TOP_SPEED beyond 128 frames");

    printf("--> SCENARIO 1 PASSED: Reached exactly 6.0 px/frame at frame 128 and stayed clamped.\n");
    return true;
}

// ============================================================================
// Scenario 2: Decelerazione per attrito naturale fino allo zero
// ============================================================================
static bool test_scenario_2_friction(void) {
    printf("\n=== [SCENARIO 2] Natural Friction Deceleration to 0 (from 6.0 px/frame in 128 frames) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    Player player;
    player_init(&player, 100.0f, DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT);
    player.ground_speed = TOP_SPEED;
    player.vx = TOP_SPEED;

    PlayerInput input = {0};

    for (int frame = 1; frame <= 128; frame++) {
        player_update(&player, input, &terrain);
        float expected_gsp = TOP_SPEED - ((float)frame * FRC);
        if (expected_gsp < 0.0f) expected_gsp = 0.0f;
        ASSERT_DELTA(player.ground_speed, expected_gsp, TEST_EPSILON, "Scenario 2 intermediate friction speed");
    }

    ASSERT_DELTA(player.ground_speed, 0.0f, TEST_EPSILON, "Scenario 2 zero speed reached at frame 128");

    player_update(&player, input, &terrain);
    ASSERT_DELTA(player.ground_speed, 0.0f, TEST_EPSILON, "Scenario 2 speed remains at 0.0 with no negative overshoot");

    printf("--> SCENARIO 2 PASSED: Stopped smoothly at 0.0 px/frame after 128 frames of natural friction.\n");
    return true;
}

// ============================================================================
// Scenario 3: Decelerazione per frenata attiva (inversione input)
// ============================================================================
static bool test_scenario_3_active_braking(void) {
    printf("\n=== [SCENARIO 3] Active Braking / Deceleration (from 6.0 px/frame to 0 in 12 frames) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    Player player;
    player_init(&player, 100.0f, DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT);
    player.ground_speed = TOP_SPEED;
    player.vx = TOP_SPEED;

    PlayerInput input = {0};
    input.left = true;

    for (int frame = 1; frame <= 12; frame++) {
        player_update(&player, input, &terrain);
        float expected_gsp = TOP_SPEED - ((float)frame * DEC);
        if (expected_gsp < 0.0f) expected_gsp = 0.0f;
        ASSERT_DELTA(player.ground_speed, expected_gsp, TEST_EPSILON, "Scenario 3 active braking step");
    }

    ASSERT_DELTA(player.ground_speed, 0.0f, TEST_EPSILON, "Scenario 3 zero reached at frame 12 (12 * 0.5 = 6.0)");

    player_update(&player, input, &terrain);
    ASSERT_DELTA(player.ground_speed, -ACC, TEST_EPSILON, "Scenario 3 reverse acceleration on frame 13");
    ASSERT_TRUE(!player.facing_right, "Scenario 3 player facing left after reverse");

    printf("--> SCENARIO 3 PASSED: Active braking stopped character in 12 frames (10.6x faster than friction) and reversed.\n");
    return true;
}

// ============================================================================
// Scenario 4: Salto completo con traiettoria parabolica e atterraggio
// ============================================================================
static bool test_scenario_4_full_jump(void) {
    printf("\n=== [SCENARIO 4] Full Jump Parabolic Trajectory & Landing ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    float start_y = DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT;
    Player player;
    player_init(&player, 100.0f, start_y);

    PlayerInput input = {0};
    input.jump = true;
    input.jump_pressed = true;

    float min_y = start_y;
    int land_frame = 0;

    for (int frame = 1; frame <= 70; frame++) {
        player_update(&player, input, &terrain);
        input.jump_pressed = false;

        if (player.y < min_y) {
            min_y = player.y;
        }

        if (player.grounded && land_frame == 0) {
            land_frame = frame;
        }

        if (player.grounded && frame > 1) {
            break;
        }
    }

    ASSERT_TRUE(land_frame == 61, "Scenario 4 landing occurs at frame 61");
    ASSERT_DELTA(player.y, start_y, TEST_EPSILON, "Scenario 4 landed Y matches starting Y");
    ASSERT_TRUE(player.grounded, "Scenario 4 grounded status restored");
    ASSERT_TRUE(!player.jumping, "Scenario 4 jumping status cleared");
    ASSERT_DELTA(player.vy, 0.0f, TEST_EPSILON, "Scenario 4 vertical velocity reset to 0 upon landing");
    ASSERT_DELTA(start_y - min_y, 99.84375f, TEST_EPSILON, "Scenario 4 exact jump peak height");

    printf("--> SCENARIO 4 PASSED: Trajectory strictly conforms to Euler integration under gravity (peak height 99.84 px, 61 frames airtime).\n");
    return true;
}

// ============================================================================
// Scenario 5: Salto con rilascio anticipato (capping a -4.0 px/frame)
// ============================================================================
static bool test_scenario_5_short_hop(void) {
    printf("\n=== [SCENARIO 5] Short Hop (Variable Jump Release Capping at -4.0 px/frame) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    float start_y = DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT;
    Player player;
    player_init(&player, 100.0f, start_y);

    PlayerInput input = {0};
    input.jump = true;
    input.jump_pressed = true;

    float min_y = start_y;
    int land_frame = 0;

    for (int frame = 1; frame <= 50; frame++) {
        if (frame == 2) {
            input.jump = false;
            input.jump_pressed = false;
        }

        player_update(&player, input, &terrain);

        if (player.y < min_y) {
            min_y = player.y;
        }

        if (frame == 2) {
            ASSERT_DELTA(player.y, 370.5f, TEST_EPSILON, "Scenario 5 Y on frame 2 after capping to -4.0");
            ASSERT_DELTA(player.vy, -3.78125f, TEST_EPSILON, "Scenario 5 Vy on frame 2 after gravity added to -4.0");
        }

        if (player.grounded && land_frame == 0) {
            land_frame = frame;
        }

        if (player.grounded && frame > 1) {
            break;
        }
    }

    ASSERT_TRUE(land_frame == 41, "Scenario 5 landing occurs at frame 41");
    ASSERT_DELTA(player.y, start_y, TEST_EPSILON, "Scenario 5 landed Y matches starting Y");
    ASSERT_DELTA(start_y - min_y, 45.09375f, TEST_EPSILON, "Scenario 5 exact short-hop peak height");
    ASSERT_TRUE(player.grounded, "Scenario 5 grounded status restored");

    printf("--> SCENARIO 5 PASSED: Variable jump release capped upward velocity at -4.0 px/frame accurately.\n");
    return true;
}

// ============================================================================
// Scenario 6: Salita su rampa a 30° senza input con velocità iniziale 6.0 px/frame
// ============================================================================
static bool test_scenario_6_uphill_slope_deceleration(void) {
    printf("\n=== [SCENARIO 6] 30-deg Uphill Slope Deceleration (Friction 0.046875 + Slope 0.0625 = 0.109375 px/frame^2) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    float x1 = -500.0f;
    float y1 = 400.0f;
    float x2 = 2500.0f;
    float y2 = y1 - (x2 - x1) * 0.577350269f;
    terrain_add_segment(&terrain, x1, y1, x2, y2, 0);

    float start_x = 100.0f;
    float start_angle = 0.0f;
    float start_ground_y = terrain_get_ground_height(&terrain, start_x, 0.0f, 0, &start_angle);

    Player player;
    player_init(&player, start_x, start_ground_y - PLAYER_HALF_HEIGHT);
    player.ground_speed = 6.0f;
    player.grounded = true;
    player.angle = 30.0f;

    PlayerInput input = {0};
    float expected_decel = FRC + (SLOPE_FACTOR * 0.5f); // 0.109375 px/frame^2

    for (int frame = 1; frame <= 25; frame++) {
        player_update(&player, input, &terrain);
        float expected_gsp = 6.0f - (float)frame * expected_decel;
        if (expected_gsp < 0.0f) expected_gsp = 0.0f;

        ASSERT_DELTA(player.ground_speed, expected_gsp, TEST_EPSILON, "Scenario 6 uphill ground_speed step");
        ASSERT_TRUE(player.grounded, "Scenario 6 player remains grounded on slope");
        ASSERT_DELTA(player.angle, 30.0f, TEST_EPSILON, "Scenario 6 surface angle maintained at 30 deg");
    }

    printf("--> SCENARIO 6 PASSED: Combined deceleration (friction + 30-deg slope) exact to 0.109375 px/frame^2.\n");
    return true;
}

// ============================================================================
// Scenario 7: Rotolamento in discesa a 30°
// ============================================================================
static bool test_scenario_7_downhill_rolling(void) {
    printf("\n=== [SCENARIO 7] 30-deg Downhill Rolling Acceleration (Slope 0.15625 - Friction 0.0234375 = 0.1328125 px/frame^2) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    float x1 = -500.0f;
    float y1 = 200.0f;
    float x2 = 2500.0f;
    float y2 = y1 + (x2 - x1) * 0.577350269f;
    terrain_add_segment(&terrain, x1, y1, x2, y2, 0);

    float start_x = 100.0f;
    float start_angle = 0.0f;
    float start_ground_y = terrain_get_ground_height(&terrain, start_x, 0.0f, 0, &start_angle);

    Player player;
    player_init(&player, start_x, start_ground_y - PLAYER_ROLL_HALF_HEIGHT);
    player.ground_speed = 2.0f;
    player.grounded = true;
    player.rolling = true;
    player.angle = -30.0f;

    PlayerInput input = {0};
    float expected_accel = (ROLL_SLOPE_DOWN * 0.5f) - ROLL_FRICTION; // 0.1328125 px/frame^2

    for (int frame = 1; frame <= 20; frame++) {
        player_update(&player, input, &terrain);
        float expected_gsp = 2.0f + (float)frame * expected_accel;
        ASSERT_DELTA(player.ground_speed, expected_gsp, TEST_EPSILON, "Scenario 7 downhill rolling speed step");
        ASSERT_TRUE(player.rolling, "Scenario 7 player remains rolling while accelerating");
        ASSERT_TRUE(player.grounded, "Scenario 7 player remains grounded on downhill slope");
    }

    // Test automatic unroll condition when speed drops below MIN_ROLL_SPEED
    Player flat_roller;
    player_init(&flat_roller, 100.0f, DEFAULT_FLOOR_Y - PLAYER_ROLL_HALF_HEIGHT);
    flat_roller.rolling = true;
    flat_roller.ground_speed = 0.8f;

    Terrain flat_terrain;
    terrain_init(&flat_terrain, DEFAULT_FLOOR_Y);
    player_update(&flat_roller, input, &flat_terrain);
    ASSERT_TRUE(!flat_roller.rolling, "Scenario 7 player auto-unrolls when speed < MIN_ROLL_SPEED");

    printf("--> SCENARIO 7 PASSED: Downhill roll accelerated at exact 0.1328125 px/frame^2, auto-unroll verified.\n");
    return true;
}

// ============================================================================
// Scenario 8: Allineamento e snap dei sensori a doppio raggio (L/R) su pendenza continua a 30°
// ============================================================================
static bool test_scenario_8_dual_sensor_slope_alignment(void) {
    printf("\n=== [SCENARIO 8] Dual-Ray Vertical Sensors Alignment & Snap on 30-deg Continuous Slope ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    float x1 = -500.0f;
    float y1 = 400.0f;
    float x2 = 3000.0f;
    float y2 = y1 - (x2 - x1) * 0.577350269f;
    terrain_add_segment(&terrain, x1, y1, x2, y2, 0);

    float start_x = 200.0f;
    float dummy_ang;
    float start_ground_y = terrain_get_ground_height(&terrain, start_x, 0.0f, 0, &dummy_ang);

    Player player;
    player_init(&player, start_x, start_ground_y - PLAYER_HALF_HEIGHT);
    player.ground_speed = 4.0f;
    player.grounded = true;

    PlayerInput input = {0};
    input.right = true;

    for (int frame = 1; frame <= 50; frame++) {
        player_update(&player, input, &terrain);
        ASSERT_TRUE(player.grounded, "Scenario 8 player remains grounded throughout slope ascent");
        ASSERT_DELTA(player.angle, 30.0f, TEST_EPSILON, "Scenario 8 angle strictly aligned to 30 deg");
    }

    printf("--> SCENARIO 8 PASSED: Dual foot sensors maintained surface alignment at 30.0 deg without jitter or disconnection.\n");
    return true;
}

// ============================================================================
// Scenario 9: Collisione con parete verticale
// ============================================================================
static bool test_scenario_9_vertical_wall_collision(void) {
    printf("\n=== [SCENARIO 9] Vertical Wall Collision & Anti-Tunneling Pushback (Wall at X = 500, Stop at X = 490) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);
    terrain_add_segment(&terrain, 0.0f, 400.0f, 1000.0f, 400.0f, 0);
    terrain_add_wall(&terrain, 500.0f, 200.0f, 400.0f, 1, 0);

    Player player;
    player_init(&player, 475.0f, 400.0f - PLAYER_HALF_HEIGHT);
    player.ground_speed = TOP_SPEED;
    player.grounded = true;

    PlayerInput input = {0};
    input.right = true;

    bool collision_triggered = false;

    for (int frame = 1; frame <= 20; frame++) {
        player_update(&player, input, &terrain);

        if (player.x >= 489.999f) {
            collision_triggered = true;
            ASSERT_DELTA(player.x, 490.0f, TEST_EPSILON, "Scenario 9 player X pinned at 490.0f");
            ASSERT_DELTA(player.ground_speed, 0.0f, TEST_EPSILON, "Scenario 9 ground speed zeroed at wall");
            ASSERT_DELTA(player.vx, 0.0f, TEST_EPSILON, "Scenario 9 horizontal velocity zeroed at wall");
        }
        ASSERT_TRUE(player.x <= 490.0001f, "Scenario 9 player never penetrates through wall beyond X=490");
    }

    ASSERT_TRUE(collision_triggered, "Scenario 9 wall collision was successfully detected and resolved");

    printf("--> SCENARIO 9 PASSED: Horizontal wall sensor detected wall at X=500, prevented tunneling and pinned player at X=490.\n");
    return true;
}

// ============================================================================
// Scenario 10: Giro della morte completo a 360° con velocità >= 2.5 px/frame
// ============================================================================
static bool test_scenario_10_full_360_loop(void) {
    printf("\n=== [SCENARIO 10] Complete 360-degree Loop Traversal with Adherence (|gsp| >= 2.5 px/fr) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);
    float loop_cx = 600.0f;
    float loop_r  = 128.0f;
    float loop_cy = DEFAULT_FLOOR_Y - loop_r; // 272.0f
    terrain_set_loop(&terrain, loop_cx, loop_cy, loop_r);

    Player player;
    player_init(&player, loop_cx, DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT);
    player.on_loop = true;
    player.angle = 0.0f;
    player.collision_layer = 0;
    player.ground_speed = 12.0f; // Sufficient speed to stay above 2.5 px/frame at top (min speed ~6.28 px/fr)
    player.grounded = true;

    PlayerInput input = {0}; // Neutral input (inertia & slope physics)

    bool passed_trigger_a = false;
    bool passed_wall_right = false;
    bool passed_ceiling = false;
    bool passed_wall_left = false;
    bool passed_trigger_b = false;
    bool completed_loop = false;

    printf("Frame | Angle (deg) | Ground Spd | Layer | Position (X, Y)       | Milestone\n");
    printf("------+-------------+------------+-------+-----------------------+------------------------\n");

    for (int frame = 1; frame <= 200; frame++) {
        player_update(&player, input, &terrain);

        const char *milestone = "";

        // Check Trigger A (45°)
        if (!passed_trigger_a && player.angle >= 45.0f && player.angle < 180.0f) {
            passed_trigger_a = true;
            milestone = "Trigger A Crossed -> Layer = 1";
            ASSERT_TRUE(player.collision_layer == 1, "Scenario 10 Trigger A switches collision_layer to 1");
        }

        // Check Right Wall (90°)
        if (!passed_wall_right && player.angle >= 90.0f && player.angle < 180.0f) {
            passed_wall_right = true;
            milestone = "Right Wall Passed (90 deg)";
            ASSERT_TRUE(player.grounded, "Scenario 10 player grounded at right wall");
            ASSERT_TRUE(fabsf(player.ground_speed) >= LOOP_DETACH_SPEED, "Scenario 10 speed >= 2.5 at 90 deg");
        }

        // Check Ceiling (180°)
        if (!passed_ceiling && player.angle >= 180.0f && player.angle < 270.0f) {
            passed_ceiling = true;
            milestone = "Ceiling Passed (180 deg, Upside Down)";
            ASSERT_TRUE(player.grounded, "Scenario 10 player grounded on upside-down ceiling");
            ASSERT_TRUE(fabsf(player.ground_speed) >= LOOP_DETACH_SPEED, "Scenario 10 speed >= 2.5 at ceiling");
        }

        // Check Left Wall (270°)
        if (!passed_wall_left && player.angle >= 270.0f && player.angle < 315.0f) {
            passed_wall_left = true;
            milestone = "Left Wall Passed (270 deg)";
            ASSERT_TRUE(player.grounded, "Scenario 10 player grounded at left wall");
            ASSERT_TRUE(fabsf(player.ground_speed) >= LOOP_DETACH_SPEED, "Scenario 10 speed >= 2.5 at left wall");
        }

        // Check Trigger B (315°)
        if (!passed_trigger_b && player.angle >= 315.0f && player.angle <= 360.0f) {
            passed_trigger_b = true;
            milestone = "Trigger B Crossed -> Layer = 0";
            ASSERT_TRUE(player.collision_layer == 0, "Scenario 10 Trigger B switches collision_layer to 0");
        }

        // Check Loop Exit
        if (!player.on_loop && passed_trigger_b) {
            completed_loop = true;
            milestone = "Loop Completed -> Exited to Floor";
            printf("%5d | %11.2f | %10.4f | %5d | (%8.2f, %8.2f) | %s\n",
                   frame, (double)player.angle, (double)player.ground_speed,
                   player.collision_layer, (double)player.x, (double)player.y, milestone);
            break;
        }

        if (milestone[0] != '\0' || frame == 1 || frame == 25 || frame == 50 || frame == 75) {
            printf("%5d | %11.2f | %10.4f | %5d | (%8.2f, %8.2f) | %s\n",
                   frame, (double)player.angle, (double)player.ground_speed,
                   player.collision_layer, (double)player.x, (double)player.y, milestone);
        }

        // Throughout the entire loop, character must never detach prematurely
        ASSERT_TRUE(player.grounded, "Scenario 10 character remains grounded throughout full loop");
    }

    ASSERT_TRUE(passed_trigger_a, "Scenario 10 crossed Trigger A");
    ASSERT_TRUE(passed_wall_right, "Scenario 10 crossed right wall");
    ASSERT_TRUE(passed_ceiling, "Scenario 10 crossed upside-down ceiling");
    ASSERT_TRUE(passed_wall_left, "Scenario 10 crossed left wall");
    ASSERT_TRUE(passed_trigger_b, "Scenario 10 crossed Trigger B");
    ASSERT_TRUE(completed_loop, "Scenario 10 completed full 360 loop onto floor");

    printf("--> SCENARIO 10 PASSED: 360-degree loop traversed smoothly without detachment; triggers switched Layer 0 -> 1 -> 0.\n");
    return true;
}

// ============================================================================
// Scenario 11: Distacco dal loop per velocità insufficiente (< 2.5 px/frame)
// ============================================================================
static bool test_scenario_11_loop_detachment(void) {
    printf("\n=== [SCENARIO 11] Loop Detachment on Insufficient Speed (|gsp| < 2.5 px/fr in [45, 315] deg) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);
    float loop_cx = 600.0f;
    float loop_r  = 128.0f;
    float loop_cy = DEFAULT_FLOOR_Y - loop_r;
    terrain_set_loop(&terrain, loop_cx, loop_cy, loop_r);

    // Place character upside down at loop ceiling (180°) with insufficient speed (2.0 px/frame < 2.5)
    Player player;
    player_init(&player, loop_cx, loop_cy - (loop_r - PLAYER_HALF_HEIGHT));
    player.on_loop = true;
    player.angle = 180.0f;
    player.collision_layer = 1;
    player.ground_speed = 2.0f; // Strictly below LOOP_DETACH_SPEED (2.5f)
    player.grounded = true;

    PlayerInput input = {0};

    printf("Initial: Angle = %.1f deg, Ground Speed = %.4f px/fr (Threshold: 2.5 px/fr)\n",
           (double)player.angle, (double)player.ground_speed);

    // Frame 1: Should detach immediately!
    player_update(&player, input, &terrain);

    printf("Frame 1 (Detached): Grounded = %s, Vx = %.4f, Vy = %.4f, Y = %.4f\n",
           player.grounded ? "TRUE" : "FALSE", (double)player.vx, (double)player.vy, (double)player.y);

    ASSERT_TRUE(!player.grounded, "Scenario 11 player detaches immediately when speed < 2.5 on ceiling");
    ASSERT_TRUE(!player.on_loop, "Scenario 11 on_loop cleared upon detachment");
    
    // Check vector decomposition: vx = gsp * cos(180) = -2.0, vy = gsp * -sin(180) + GRAVITY = 0.21875
    ASSERT_DELTA(player.vx, -2.0f, TEST_EPSILON, "Scenario 11 horizontal velocity decomposed from tangential");
    ASSERT_DELTA(player.vy, GRAVITY, TEST_EPSILON, "Scenario 11 vertical velocity receives gravity upon detachment");

    // Frame 2: Parabolic fall downwards
    float prev_y = player.y;
    player_update(&player, input, &terrain);

    printf("Frame 2 (Falling): Grounded = %s, Vx = %.4f, Vy = %.4f, Y = %.4f (fell by %.4f px)\n",
           player.grounded ? "TRUE" : "FALSE", (double)player.vx, (double)player.vy, (double)player.y,
           (double)(player.y - prev_y));

    ASSERT_TRUE(!player.grounded, "Scenario 11 player continues falling in midair");
    ASSERT_DELTA(player.vx, -2.0f, TEST_EPSILON, "Scenario 11 horizontal velocity preserved in air");
    ASSERT_DELTA(player.vy, 2.0f * GRAVITY, TEST_EPSILON, "Scenario 11 gravity continues accumulating (+0.21875)");
    ASSERT_TRUE(player.y > prev_y, "Scenario 11 player is falling downward towards floor");

    printf("--> SCENARIO 11 PASSED: Immediate detachment at |gsp| < 2.5 px/frame; Cartesian vector decomposition & parabolic fall verified.\n");
    return true;
}

// ============================================================================
// Scenario 12: Commutazione inversa dei trigger A e B
// ============================================================================
static bool test_scenario_12_trigger_layer_switching(void) {
    printf("\n=== [SCENARIO 12] Bidirectional Trigger Layer Switching (Forward & Reverse) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);
    terrain_set_loop(&terrain, 600.0f, 272.0f, 128.0f);

    int layer = 0;

    // 1. Forward crossing Trigger A (40° -> 50°, gsp = +4.0): Layer 0 -> 1
    layer = 0;
    terrain_check_loop_triggers(&terrain, 40.0f, 50.0f, 4.0f, &layer);
    printf("1. Forward crossing Trigger A (40 -> 50 deg): Layer = %d (Expected: 1)\n", layer);
    ASSERT_TRUE(layer == 1, "Forward Trigger A sets layer to 1");

    // 2. Forward crossing Trigger B (310° -> 320°, gsp = +4.0): Layer 1 -> 0
    layer = 1;
    terrain_check_loop_triggers(&terrain, 310.0f, 320.0f, 4.0f, &layer);
    printf("2. Forward crossing Trigger B (310 -> 320 deg): Layer = %d (Expected: 0)\n", layer);
    ASSERT_TRUE(layer == 0, "Forward Trigger B sets layer to 0");

    // 3. Reverse crossing Trigger B (320° -> 310°, gsp = -4.0): Layer 0 -> 1
    layer = 0;
    terrain_check_loop_triggers(&terrain, 320.0f, 310.0f, -4.0f, &layer);
    printf("3. Reverse crossing Trigger B (320 -> 310 deg): Layer = %d (Expected: 1)\n", layer);
    ASSERT_TRUE(layer == 1, "Reverse Trigger B sets layer to 1");

    // 4. Reverse crossing Trigger A (50° -> 40°, gsp = -4.0): Layer 1 -> 0
    layer = 1;
    terrain_check_loop_triggers(&terrain, 50.0f, 40.0f, -4.0f, &layer);
    printf("4. Reverse crossing Trigger A (50 -> 40 deg): Layer = %d (Expected: 0)\n", layer);
    ASSERT_TRUE(layer == 0, "Reverse Trigger A sets layer to 0");

    printf("--> SCENARIO 12 PASSED: All 4 forward and reverse trigger transitions strictly verified.\n");
    return true;
}

// ============================================================================
// Scenario 13: Spin Dash charging da fermo
// ============================================================================
static bool test_scenario_13_spindash_charging(void) {
    printf("\n=== [SCENARIO 13] Spin Dash Charging from Standstill (3 JUMP taps with DOWN held -> Charge 6.0) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    float start_y = DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT; // 400.0f - 19.0f = 381.0f
    Player player;
    player_init(&player, 100.0f, start_y);

    // Sonic a terra a velocità 0
    ASSERT_TRUE(player.grounded, "Scenario 13 player starts grounded");
    ASSERT_DELTA(player.ground_speed, 0.0f, TEST_EPSILON, "Scenario 13 player initial ground speed is 0.0");
    ASSERT_DELTA(player.y, 381.0f, TEST_EPSILON, "Scenario 13 initial Y is 381.0f");

    PlayerInput input = {0};
    input.down = true;

    // DOWN tenuto premuto + 3 pressioni di JUMP
    for (int tap = 1; tap <= 3; tap++) {
        input.jump_pressed = true;
        input.jump = true;
        player_update(&player, input, &terrain);

        float expected_charge = (float)tap * SPINDASH_CHARGE_STEP;
        ASSERT_TRUE(player.spindash, "Scenario 13 player is in spindash mode");
        ASSERT_DELTA(player.spindash_charge, expected_charge, TEST_EPSILON, "Scenario 13 intermediate charge");
        ASSERT_TRUE(player.grounded, "Scenario 13 player remains grounded during charge");
        ASSERT_DELTA(player.vy, 0.0f, TEST_EPSILON, "Scenario 13 Vy remains 0.0 (no jump launch)");
        ASSERT_DELTA(player.y, 381.0f, TEST_EPSILON, "Scenario 13 Y maintained at 381.0f (no jump/jitter)");

        // Rilascio di JUMP mantenendo DOWN premuto
        input.jump_pressed = false;
        input.jump = false;
        player_update(&player, input, &terrain);
        ASSERT_DELTA(player.spindash_charge, expected_charge, TEST_EPSILON, "Scenario 13 charge retained between taps");
    }

    ASSERT_TRUE(player.spindash, "Scenario 13 player->spindash == true");
    ASSERT_DELTA(player.spindash_charge, 6.0f, TEST_EPSILON, "Scenario 13 player->spindash_charge == 6.0f");
    ASSERT_TRUE(player.grounded, "Scenario 13 player->grounded == true");
    ASSERT_DELTA(player.vy, 0.0f, TEST_EPSILON, "Scenario 13 player->vy == 0.0f");
    ASSERT_DELTA(player.y, 381.0f, TEST_EPSILON, "Scenario 13 player->y == 381.0f (nessun salto involontario)");

    printf("--> SCENARIO 13 PASSED: Spin Dash charged from standstill to 6.0 px/frame without unintended jumping (Y=381.0f, Vy=0.0f).\n");
    return true;
}

// ============================================================================
// Scenario 14: Spin Dash lancio a carica massima (12.0 px/frame)
// ============================================================================
static bool test_scenario_14_spindash_launch_max_charge(void) {
    printf("\n=== [SCENARIO 14] Spin Dash Max Charge Launch (6 JUMP taps -> 12.0 px/fr launch on DOWN release) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    float start_y = DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT; // 381.0f
    Player player;
    player_init(&player, 100.0f, start_y);

    PlayerInput input = {0};
    input.down = true;

    // DOWN tenuto premuto + 6 pressioni di JUMP (cap a 12.0f)
    for (int tap = 1; tap <= 6; tap++) {
        input.jump_pressed = true;
        input.jump = true;
        player_update(&player, input, &terrain);

        input.jump_pressed = false;
        input.jump = false;
        player_update(&player, input, &terrain);
    }

    ASSERT_TRUE(player.spindash, "Scenario 14 player in spindash before release");
    ASSERT_DELTA(player.spindash_charge, 12.0f, TEST_EPSILON, "Scenario 14 reached SPINDASH_MAX_CHARGE (12.0f)");

    // Rilascio di DOWN al frame successivo
    input.down = false;
    input.jump_pressed = false;
    input.jump = false;
    player_update(&player, input, &terrain);

    // Asserisci che player->spindash == false, player->rolling == true, player->ground_speed == 12.000000f, player->vx == 12.000000f
    ASSERT_TRUE(!player.spindash, "Scenario 14 player->spindash == false");
    ASSERT_TRUE(player.rolling, "Scenario 14 player->rolling == true");
    ASSERT_DELTA(player.ground_speed, 12.000000f, TEST_EPSILON, "Scenario 14 player->ground_speed == 12.000000f");
    ASSERT_DELTA(player.vx, 12.000000f, TEST_EPSILON, "Scenario 14 player->vx == 12.000000f");

    // Al frame dopo si muove di 12 px in avanti (meno attrito di rotolamento ROLL_FRICTION = 0.0234375f)
    float x_before = player.x;
    player_update(&player, input, &terrain);
    float dx = player.x - x_before;

    // Il movimento effettivo e' esattamente (12.0 - ROLL_FRICTION) = 11.9765625 px
    ASSERT_DELTA(dx, 12.0f - ROLL_FRICTION, TEST_EPSILON, "Scenario 14 moves forward by 12 px minus roll friction (11.976563 px)");
    ASSERT_TRUE(dx > 11.9f && dx <= 12.0f, "Scenario 14 moved forward by ~12 px");
    ASSERT_TRUE(player.rolling, "Scenario 14 player continues rolling");

    printf("--> SCENARIO 14 PASSED: Max charge launch reached 12.000000 px/frame and moved character forward by 12 px.\n");
    return true;
}

// ============================================================================
// Scenario 15: Sonic in salto distrugge un Motobug (+200 score, Vy = -4.0 px/fr)
// ============================================================================
static bool test_scenario_15_badnik_defeat_in_jump(void) {
    printf("\n=== [SCENARIO 15] Jumping Sonic Destroys Motobug (Badnik Defeated, Score +200, Vy = -4.0 px/fr) ===\n");

    Level level = { 0 };
    level.score = 0;
    level.rings = 10;

    EnemyList enemies;
    enemies_init(&enemies);

    // Popola un Motobug alle coordinate (300.0f, 367.0f)
    Enemy *motobug = &enemies.enemies[enemies.enemy_count++];
    motobug->type = ENEMY_MOTOBUG;
    motobug->x = 300.0f;
    motobug->y = 367.0f;
    motobug->base_y = 367.0f;
    motobug->vx = 1.0f;
    motobug->vy = 0.0f;
    motobug->min_x = 200.0f;
    motobug->max_x = 400.0f;
    motobug->timer = 0.0f;
    motobug->alive = true;
    motobug->facing_right = true;

    // Sonic in stato di salto attivo che impatta dall'alto
    Player player;
    player_init(&player, 300.0f, 360.0f);
    player.jumping = true;
    player.grounded = false;
    player.vy = 2.5f;

    // Update nemici e combattimento
    enemies_update(&enemies, &player, &level, 1.0f / 60.0f);

    ASSERT_TRUE(!motobug->alive, "Scenario 15: Motobug must be defeated (alive == false)");
    ASSERT_DELTA(player.vy, -4.0f, TEST_EPSILON, "Scenario 15: Sonic bounces upward with Vy = -4.0 px/frame");
    ASSERT_TRUE(!player.grounded, "Scenario 15: Sonic is airborne after bounce");
    ASSERT_DELTA((float)level.score, 200.0f, TEST_EPSILON, "Scenario 15: Score incremented by exactly +200");

    printf("--> SCENARIO 15 PASSED: Motobug defeated, Sonic bounced upward at Vy=-4.0 px/fr, score incremented to 200.\n");
    return true;
}

// ============================================================================
// Scenario 16: Sonic vulnerabile in corsa subisce danno (-3.0 Vx, 0 rings, invuln 2.0s)
// ============================================================================
static bool test_scenario_16_player_hurt_ring_scatter(void) {
    printf("\n=== [SCENARIO 16] Vulnerable Sonic Hurt by Enemy (Recoil Vx = -3.0, Vy = -4.0, Rings = 0, Invuln = 2.0s) ===\n");

    Level level = { 0 };
    level.score = 500;
    level.rings = 15;
    level.rings_collected = 15;
    level.start_x = 100.0f;
    level.start_y = 362.0f;

    EnemyList enemies;
    enemies_init(&enemies);

    Enemy *motobug = &enemies.enemies[enemies.enemy_count++];
    motobug->type = ENEMY_MOTOBUG;
    motobug->x = 300.0f;
    motobug->y = 367.0f;
    motobug->base_y = 367.0f;
    motobug->vx = -1.0f;
    motobug->vy = 0.0f;
    motobug->min_x = 200.0f;
    motobug->max_x = 400.0f;
    motobug->timer = 0.0f;
    motobug->alive = true;
    motobug->facing_right = false;

    // Sonic in corsa normale verso destra (vulnerabile: !jumping, !rolling, !spindash)
    Player player;
    player_init(&player, 300.0f, 367.0f);
    player.ground_speed = 4.5f;
    player.vx = 4.5f;
    player.vy = 0.0f;
    player.facing_right = true;
    player.grounded = true;
    player.jumping = false;
    player.rolling = false;
    player.spindash = false;
    player.invuln_timer = 0.0f;

    // Tick di combattimento
    enemies_update(&enemies, &player, &level, 1.0f / 60.0f);

    ASSERT_TRUE(motobug->alive, "Scenario 16: Badnik remains alive when hurting Sonic");
    ASSERT_DELTA(player.vx, -3.0f, TEST_EPSILON, "Scenario 16: Sonic knocked back horizontally (Vx = -3.0 px/frame)");
    ASSERT_DELTA(player.vy, -4.0f, TEST_EPSILON, "Scenario 16: Sonic knocked back upward (Vy = -4.0 px/frame)");
    ASSERT_TRUE(!player.grounded, "Scenario 16: Sonic becomes airborne due to recoil");
    ASSERT_TRUE(level.rings == 0, "Scenario 16: All rings scattered (rings == 0)");
    ASSERT_DELTA(player.invuln_timer, 2.0f, TEST_EPSILON, "Scenario 16: Invulnerability timer set to exactly 2.0s");

    // Verifica protezione del timer di invulnerabilità al frame successivo
    enemies_update(&enemies, &player, &level, 1.0f / 60.0f);
    ASSERT_DELTA(player.vx, -3.0f, TEST_EPSILON, "Scenario 16: Sonic invulnerable does not take additional knockback");

    printf("--> SCENARIO 16 PASSED: Sonic took damage, recoiled with Vx=-3.0, Vy=-4.0, rings=0, invuln_timer=2.0s.\n");
    return true;
}

// ============================================================================
// Scenario 17: Validazione fisica molle (Spring Yellow/Red, Up/Right)
// ============================================================================
static bool test_scenario_17_spring_physics(void) {
    printf("\n=== [SCENARIO 17] Spring Bouncing (Vertical Vy = -16.0 px/fr, Horizontal Vx = 16.0 px/fr) ===\n");

    SpringList springs;
    SpikeList spikes;
    StarpostList starposts;
    ScorePopupList popups;
    objects_init_lists(&springs, &spikes, &starposts, &popups);

    // Add Red Up Spring at x=500, y=400
    spring_add(&springs, 500.0f, 400.0f, SPRING_RED_UP);
    // Add Red Right Spring at x=800, y=400
    spring_add(&springs, 800.0f, 400.0f, SPRING_RED_RIGHT);

    Level level = { 0 };

    Player player;
    player_init(&player, 500.0f, 400.0f - PLAYER_HALF_HEIGHT);
    player.vy = 2.0f;
    player.grounded = true;
    player.jumping = true;

    // Tick: Sonic overlaps with Red Up Spring
    objects_update(&springs, &spikes, &starposts, &popups, &player, &level, 1.0f / 60.0f);

    ASSERT_DELTA(player.vy, -16.0f, TEST_EPSILON, "Scenario 17: Red Up Spring launches player with Vy = -16.0 px/fr");
    ASSERT_TRUE(!player.grounded, "Scenario 17: Player is airborne after spring bounce");
    ASSERT_TRUE(!player.jumping, "Scenario 17: Player jumping flag cleared");

    // Test Horizontal Launch on Red Right Spring
    player_init(&player, 800.0f, 400.0f - PLAYER_HALF_HEIGHT);
    player.facing_right = false;
    player.ground_speed = 0.0f;
    objects_update(&springs, &spikes, &starposts, &popups, &player, &level, 1.0f / 60.0f);

    ASSERT_DELTA(player.ground_speed, 16.0f, TEST_EPSILON, "Scenario 17: Red Right Spring launches player with Gsp = 16.0 px/fr");
    ASSERT_DELTA(player.vx, 16.0f, TEST_EPSILON, "Scenario 17: Red Right Spring sets Vx = 16.0 px/fr");
    ASSERT_TRUE(player.facing_right, "Scenario 17: Player forced to face right on rightward spring launch");

    printf("--> SCENARIO 17 PASSED: Springs provide accurate vertical (-16.0 px/fr) and horizontal (16.0 px/fr) impulses.\n");
    return true;
}

// ============================================================================
// Scenario 18: Starpost Checkpoint & Coordinate di Respawn
// ============================================================================
static bool test_scenario_18_starpost_checkpoint(void) {
    printf("\n=== [SCENARIO 18] Starpost Checkpoint Activation & Respawn Coordinates ===\n");

    SpringList springs;
    SpikeList spikes;
    StarpostList starposts;
    ScorePopupList popups;
    objects_init_lists(&springs, &spikes, &starposts, &popups);

    starpost_add(&starposts, 4600.0f, 420.0f);

    Level level = { 0 };
    level.start_x = 100.0f;
    level.start_y = 401.0f;
    level.spawn_x = level.start_x;
    level.spawn_y = level.start_y;
    level.rings = 0;

    Player player;
    player_init(&player, 4600.0f, 420.0f - 24.0f);

    ASSERT_TRUE(!starposts.items[0].activated, "Scenario 18: Starpost initial state inactive");

    // Player crosses Starpost
    objects_update(&springs, &spikes, &starposts, &popups, &player, &level, 1.0f / 60.0f);

    ASSERT_TRUE(starposts.items[0].activated, "Scenario 18: Starpost activates on player contact");
    ASSERT_TRUE(starposts.items[0].spin_timer > 0.0f, "Scenario 18: Starpost starts spinning animation");
    ASSERT_DELTA(level.spawn_x, 4600.0f, TEST_EPSILON, "Scenario 18: Level spawn_x updated to Starpost X");
    ASSERT_DELTA(level.spawn_y, 420.0f - 24.0f, TEST_EPSILON, "Scenario 18: Level spawn_y updated to Starpost Y");

    // Now test respawn after defeat: player killed by enemy when rings == 0
    EnemyList enemies;
    enemies_init(&enemies);
    Enemy *motobug = &enemies.enemies[enemies.enemy_count++];
    motobug->type = ENEMY_MOTOBUG;
    motobug->x = 5200.0f;
    motobug->y = 420.0f - 14.0f;
    motobug->vx = 0.0f;
    motobug->vy = 0.0f;
    motobug->min_x = 5000.0f;
    motobug->max_x = 5400.0f;
    motobug->alive = true;

    player_init(&player, 5200.0f, 420.0f - 14.0f);
    player.jumping = false;
    player.rolling = false;
    player.spindash = false;
    player.invuln_timer = 0.0f;
    level.rings = 0;

    enemies_update(&enemies, &player, &level, 1.0f / 60.0f);

    // Player should respawn at level.spawn_x (4600) rather than level.start_x (100)!
    ASSERT_DELTA(player.x, 4600.0f, TEST_EPSILON, "Scenario 18: Player respawns at active checkpoint X (4600.0)");
    ASSERT_DELTA(player.y, 420.0f - 24.0f, TEST_EPSILON, "Scenario 18: Player respawns at active checkpoint Y (396.0)");

    printf("--> SCENARIO 18 PASSED: Starpost checkpoint activates correctly and restores player at checkpoint coords on death.\n");
    return true;
}

// ============================================================================
// Scenario 19: Sonic Mania Drop Dash (20-frame mid-air charge & 8.0 px/fr launch)
// ============================================================================
static bool test_scenario_19_drop_dash_launch(void) {
    printf("\n=== [SCENARIO 19] Sonic Mania Drop Dash (20-Frame Charge -> 8.0 px/fr Rolling Launch) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    float start_y = DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT;
    Player player;
    player_init(&player, 100.0f, start_y);

    PlayerInput input = { 0 };
    // Frame 1: jump off the ground
    input.jump = true;
    input.jump_pressed = true;
    player_update(&player, input, &terrain);
    ASSERT_TRUE(!player.grounded && player.jumping, "Scenario 19: Player is jumping after launch");

    // Frames 2..4: continue holding jump
    input.jump_pressed = false;
    for (int f = 2; f <= 4; f++) {
        player_update(&player, input, &terrain);
    }

    // Frame 5: tap jump again in mid-air and hold to charge Drop Dash
    input.jump_pressed = true;
    player_update(&player, input, &terrain);
    input.jump_pressed = false;
    ASSERT_TRUE(player.dropdash_charging, "Scenario 19: Drop Dash charging begins on mid-air jump press");

    bool charged_noticed = false;
    bool released_noticed = false;
    for (int f = 6; f <= 70; f++) {
        player_update(&player, input, &terrain);
        if (player.dropdash_charged_this_frame) {
            charged_noticed = true;
        }
        if (player.grounded) {
            released_noticed = player.dropdash_released_this_frame;
            break;
        }
    }

    ASSERT_TRUE(charged_noticed, "Scenario 19: Drop Dash completed 20-frame charge in mid-air");
    ASSERT_TRUE(released_noticed, "Scenario 19: Drop Dash fired on landing");
    ASSERT_TRUE(player.rolling, "Scenario 19: Player stays rolling after Drop Dash landing");
    ASSERT_DELTA(player.ground_speed, DROPDASH_SPEED, TEST_EPSILON, "Scenario 19: Ground speed equals DROPDASH_SPEED (8.0 px/frame)");
    ASSERT_DELTA(player.y, DEFAULT_FLOOR_Y - PLAYER_ROLL_HALF_HEIGHT, TEST_EPSILON, "Scenario 19: Rolling hitbox bottom aligned to floor");

    printf("--> SCENARIO 19 PASSED: Drop Dash charged in 20 frames and launched rolling at %.1f px/frame.\n", (double)player.ground_speed);
    return true;
}

// ============================================================================
// Scenario 20: Sonic Mania Drop Dash Mid-Air Release Cancel
// ============================================================================
static bool test_scenario_20_drop_dash_cancel(void) {
    printf("\n=== [SCENARIO 20] Drop Dash Mid-Air Release Cancel (Lands Without Boost) ===\n");

    Terrain terrain;
    terrain_init(&terrain, DEFAULT_FLOOR_Y);

    Player player;
    player_init(&player, 100.0f, DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT);

    PlayerInput input = { 0 };
    input.jump = true;
    input.jump_pressed = true;
    player_update(&player, input, &terrain);
    input.jump_pressed = false;
    for (int f = 2; f <= 4; f++) player_update(&player, input, &terrain);

    input.jump_pressed = true;
    player_update(&player, input, &terrain);
    input.jump_pressed = false;
    for (int f = 6; f <= 26; f++) player_update(&player, input, &terrain);
    ASSERT_TRUE(player.dropdash_ready, "Scenario 20: Drop Dash reached ready state before release");

    // Release jump before landing -> cancels Drop Dash
    input.jump = false;
    player_update(&player, input, &terrain);
    ASSERT_TRUE(!player.dropdash_charging && !player.dropdash_ready, "Scenario 20: Drop Dash cancelled on mid-air button release");

    for (int f = 28; f <= 75; f++) {
        player_update(&player, input, &terrain);
        if (player.grounded) break;
    }

    ASSERT_TRUE(player.grounded, "Scenario 20: Player landed on floor");
    ASSERT_TRUE(!player.rolling, "Scenario 20: Player does not roll after cancelled Drop Dash");
    ASSERT_TRUE(!player.dropdash_released_this_frame, "Scenario 20: No Drop Dash release trigger on landing");
    ASSERT_DELTA(player.ground_speed, 0.0f, TEST_EPSILON, "Scenario 20: Ground speed remains 0.0 px/frame");

    printf("--> SCENARIO 20 PASSED: Mid-air jump release cleanly cancelled Drop Dash before landing.\n");
    return true;
}

// ============================================================================
// Scenario 21: Industrial Light Phasing Holographic Platform Cycle
// ============================================================================
static bool test_scenario_21_phasing_holo_platform(void) {
    printf("\n=== [SCENARIO 21] Industrial Light Phasing Hologram Cycle (Solid -> Off Detach -> Re-Solidify) ===\n");

    Terrain terrain;
    terrain_init(&terrain, 500.0f);

    LabGimmickSet set;
    lab_gimmicks_init(&set);
    int idx = lab_gimmicks_add_holo_platform(&set, &terrain, 200.0f, 500.0f, 300.0f, 500.0f, true, false, 0.0f);
    ASSERT_TRUE(idx == 0, "Scenario 21: Phasing holo platform registered at index 0");

    Player player;
    player_init(&player, 350.0f, 300.0f - PLAYER_HALF_HEIGHT);
    PlayerInput input = { 0 };
    const float dt = 1.0f / 60.0f;

    // 1. Solid state
    lab_gimmicks_update(&set, &terrain, &player, NULL, dt);
    player_update(&player, input, &terrain);
    ASSERT_TRUE(set.holo_platforms[0].state == HOLO_SOLID, "Scenario 21: Holo platform starts in HOLO_SOLID state");
    ASSERT_TRUE(player.grounded, "Scenario 21: Player stands grounded on solid holo platform");
    ASSERT_DELTA(player.y, 300.0f - PLAYER_HALF_HEIGHT, TEST_EPSILON, "Scenario 21: Player Y aligns to 300 - PLAYER_HALF_HEIGHT");

    // 2. Advance past solid_dur (3.0s) + warn_dur (0.7s) -> HOLO_OFF
    for (int f = 0; f < 228; f++) {
        lab_gimmicks_update(&set, &terrain, &player, NULL, dt);
        player_update(&player, input, &terrain);
    }
    ASSERT_TRUE(set.holo_platforms[0].state == HOLO_OFF, "Scenario 21: Holo platform enters HOLO_OFF state");
    ASSERT_TRUE(!terrain.segments[set.holo_platforms[0].terrain_seg_idx].active, "Scenario 21: Terrain segment disabled while HOLO_OFF");
    ASSERT_TRUE(!player.grounded, "Scenario 21: Player detaches cleanly when platform phases out");
    ASSERT_TRUE(player.y > 300.0f - PLAYER_HALF_HEIGHT + 1.0f, "Scenario 21: Player falls under gravity after phase-out");

    // 3. Advance past off_dur (1.3s) -> HOLO_SOLID restored
    for (int f = 0; f < 85; f++) {
        lab_gimmicks_update(&set, &terrain, &player, NULL, dt);
    }
    ASSERT_TRUE(set.holo_platforms[0].state == HOLO_SOLID, "Scenario 21: Holo platform re-solidifies after off_dur");
    ASSERT_TRUE(terrain.segments[set.holo_platforms[0].terrain_seg_idx].active, "Scenario 21: Terrain segment re-enabled");

    printf("--> SCENARIO 21 PASSED: Phasing holo-platform solidifies, warns, detaches player on phase-out, and re-solidifies.\n");
    return true;
}

// ============================================================================
// Scenario 22: Industrial Light Zone Init & UV Photonic Boost Pad
// ============================================================================
static bool test_scenario_22_industrial_light_zone_and_uv_boost(void) {
    printf("\n=== [SCENARIO 22] Industrial Light Zone Integrity & UV Boost Pad (13.5 px/fr + UV Surge) ===\n");

    Level lvl;
    level_init(&lvl, ZONE_1_INDUSTRIAL_LIGHT);

    ASSERT_TRUE(strcmp(lvl.name, "Industrial Light Zone") == 0, "Scenario 22: Zone 1 is Industrial Light Zone");
    ASSERT_TRUE(lvl.lab_gimmicks.holo_count >= 4, "Scenario 22: Zone 1 contains >= 4 holographic platforms");
    ASSERT_TRUE(lvl.lab_gimmicks.boost_count >= 4, "Scenario 22: Zone 1 contains >= 4 UV boost pads");
    ASSERT_TRUE(lvl.lab_gimmicks.lamp_count >= 8, "Scenario 22: Zone 1 contains >= 8 UV lamps/lasers");
    ASSERT_TRUE(lvl.enemies.lab_theme, "Scenario 22: Zone 1 activates Stark-Lab Badnik theme");
    ASSERT_TRUE(lvl.enemies.enemy_count >= 20, "Scenario 22: Zone 1 populates >= 20 Badniks");

    // Place Sonic on the first UV Boost Pad
    UVBoostPad *pad = &lvl.lab_gimmicks.uv_boosts[0];
    Player player;
    player_init(&player, pad->x, pad->y - PLAYER_HALF_HEIGHT);
    level_update(&lvl, &player, 1.0f / 60.0f);

    ASSERT_DELTA(player.ground_speed, UV_BOOST_SPEED, TEST_EPSILON, "Scenario 22: UV Boost Pad launches Sonic at 13.5 px/frame");
    ASSERT_TRUE(player.uv_surge_timer > 1.0f, "Scenario 22: UV Surge afterimage timer activated (> 1.0s)");

    printf("--> SCENARIO 22 PASSED: Industrial Light Zone layout, Stark Badniks, and UV Boost Pad validated.\n");
    return true;
}

// ============================================================================
// Main Runner
// ============================================================================
int main(void) {
    printf("====================================================================\n");
    printf("       SONIC MANIA ENGINE TEST RUNNER - C99 HEADLESS VALIDATION      \n");
    printf("     (22-SUITE: CLASSIC PHYSICS, DROP DASH & INDUSTRIAL LIGHT LAB)   \n");
    printf("====================================================================\n");

    int total_tests = 22;
    int passed_tests = 0;

    if (test_scenario_1_acceleration()) passed_tests++;
    if (test_scenario_2_friction()) passed_tests++;
    if (test_scenario_3_active_braking()) passed_tests++;
    if (test_scenario_4_full_jump()) passed_tests++;
    if (test_scenario_5_short_hop()) passed_tests++;
    if (test_scenario_6_uphill_slope_deceleration()) passed_tests++;
    if (test_scenario_7_downhill_rolling()) passed_tests++;
    if (test_scenario_8_dual_sensor_slope_alignment()) passed_tests++;
    if (test_scenario_9_vertical_wall_collision()) passed_tests++;
    if (test_scenario_10_full_360_loop()) passed_tests++;
    if (test_scenario_11_loop_detachment()) passed_tests++;
    if (test_scenario_12_trigger_layer_switching()) passed_tests++;
    if (test_scenario_13_spindash_charging()) passed_tests++;
    if (test_scenario_14_spindash_launch_max_charge()) passed_tests++;
    if (test_scenario_15_badnik_defeat_in_jump()) passed_tests++;
    if (test_scenario_16_player_hurt_ring_scatter()) passed_tests++;
    if (test_scenario_17_spring_physics()) passed_tests++;
    if (test_scenario_18_starpost_checkpoint()) passed_tests++;
    if (test_scenario_19_drop_dash_launch()) passed_tests++;
    if (test_scenario_20_drop_dash_cancel()) passed_tests++;
    if (test_scenario_21_phasing_holo_platform()) passed_tests++;
    if (test_scenario_22_industrial_light_zone_and_uv_boost()) passed_tests++;

    printf("\n====================================================================\n");
    printf("TEST RESULTS: %d / %d Scenarios Passed.\n", passed_tests, total_tests);
    printf("====================================================================\n");

    if (passed_tests == total_tests) {
        printf("[SUCCESS] All %d physics & Industrial Light validation scenarios passed with numerical delta < %.6f!\n\n", total_tests, (double)TEST_EPSILON);
        return 0;
    } else {
        printf("[FAILURE] One or more scenarios failed.\n\n");
        return 1;
    }
}

