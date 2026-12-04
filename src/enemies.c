#include "enemies.h"
#include "level.h"
#include "audio_manager.h"
#include "physics_constants.h"
#include "sonic_math.h"
#include "score_system.h"
#include "objects.h"
#include "lab_gimmicks.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

void enemies_init(EnemyList *list) {
    if (!list) return;
    memset(list, 0, sizeof(EnemyList));
    list->enemy_count = 0;
    list->explosion_count = 0;
    list->ring_count = 0;
    list->projectile_count = 0;
    list->combo_count = 0;
    for (int i = 0; i < MAX_ENEMIES; i++) {
        list->enemies[i].alive = false;
    }
    for (int i = 0; i < MAX_EXPLOSIONS; i++) {
        list->explosions[i].active = false;
    }
    for (int i = 0; i < MAX_SCATTERED_RINGS; i++) {
        list->rings[i].active = false;
    }
    for (int i = 0; i < MAX_PROJECTILES; i++) {
        list->projectiles[i].active = false;
    }
}

void enemies_spawn_projectile(EnemyList *list, float x, float y, float vx, float vy) {
    if (!list) return;
    for (int i = 0; i < MAX_PROJECTILES; i++) {
        if (!list->projectiles[i].active) {
            list->projectiles[i].x = x;
            list->projectiles[i].y = y;
            list->projectiles[i].vx = vx;
            list->projectiles[i].vy = vy;
            list->projectiles[i].timer = 0.0f;
            list->projectiles[i].active = true;
            return;
        }
    }
}

static void add_enemy(EnemyList *list, EnemyType type, float x, float y, float min_x, float max_x, float vx) {
    if (!list || list->enemy_count >= MAX_ENEMIES) return;
    Enemy *e = &list->enemies[list->enemy_count++];
    e->type = type;
    e->x = x;
    e->y = y;
    e->base_y = y;
    e->vx = vx;
    e->vy = 0.0f;
    e->min_x = min_x;
    e->max_x = max_x;
    e->timer = 0.0f;
    e->alive = true;
    e->facing_right = (vx >= 0.0f);
    e->anim_timer = 0.0f;
    e->anim_frame = 0;
}

void enemies_add(EnemyList *list, EnemyType type, float x, float y, float min_x, float max_x) {
    float default_vx = 1.0f;
    if (type == ENEMY_BUZZ_BOMBER) default_vx = 1.5f;
    else if (type == ENEMY_CHOPPER) default_vx = 0.0f;
    else if (type == ENEMY_CRABMEAT) default_vx = 0.7f;
    add_enemy(list, type, x, y, min_x, max_x, default_vx);
}

void enemies_init_for_zone(EnemyList *list, int zone_id) {
    enemies_init(list);

    if (zone_id == 0) {
        // ZONE_1_INDUSTRIAL_LIGHT: Bespoke Stark-Lab Security Badniks across 14,800px
        list->lab_theme = true;
        // Section 1 (0 - 4800 px)
        add_enemy(list, ENEMY_MOTOBUG,     480.0f, 420.0f - 14.0f,  300.0f,  650.0f,  1.1f);
        add_enemy(list, ENEMY_BUZZ_BOMBER, 1750.0f, 310.0f,         1600.0f, 1900.0f,  1.4f);
        add_enemy(list, ENEMY_CRABMEAT,    3200.0f, 420.0f - 14.0f, 3000.0f, 3400.0f,  0.7f);
        add_enemy(list, ENEMY_MOTOBUG,     3260.0f, 290.0f - 14.0f, 2980.0f, 3600.0f, -1.1f);
        add_enemy(list, ENEMY_BUZZ_BOMBER, 3980.0f, 220.0f,         3760.0f, 4260.0f, -1.5f);
        add_enemy(list, ENEMY_CRABMEAT,    4320.0f, 420.0f - 14.0f, 4150.0f, 4430.0f, -0.7f);
        add_enemy(list, ENEMY_MOTOBUG,     4650.0f, 420.0f - 14.0f, 4520.0f, 4760.0f,  1.0f);

        // Section 2 (4800 - 10000 px)
        add_enemy(list, ENEMY_MOTOBUG,     5050.0f, 420.0f - 14.0f, 4900.0f, 5200.0f,  1.2f);
        add_enemy(list, ENEMY_BUZZ_BOMBER, 5900.0f, 250.0f,         5650.0f, 6150.0f,  1.6f);
        add_enemy(list, ENEMY_CRABMEAT,    6400.0f, 420.0f - 14.0f, 6300.0f, 6520.0f, -0.7f);
        add_enemy(list, ENEMY_BUZZ_BOMBER, 7450.0f, 195.0f,         7250.0f, 7650.0f,  1.5f);
        add_enemy(list, ENEMY_CRABMEAT,    7580.0f, 420.0f - 14.0f, 7380.0f, 7780.0f,  0.7f);
        add_enemy(list, ENEMY_MOTOBUG,     8150.0f, 420.0f - 14.0f, 7950.0f, 8380.0f, -1.2f);
        add_enemy(list, ENEMY_BUZZ_BOMBER, 8200.0f, 195.0f,         8000.0f, 8400.0f, -1.5f);
        add_enemy(list, ENEMY_MOTOBUG,     8750.0f, 270.0f - 14.0f, 8480.0f, 9150.0f,  1.3f);
        add_enemy(list, ENEMY_CRABMEAT,    9750.0f, 420.0f - 14.0f, 9550.0f, 9920.0f, -0.8f);

        // Section 3 (10000 - 14800 px)
        add_enemy(list, ENEMY_MOTOBUG,     10200.0f, 420.0f - 14.0f, 10050.0f, 10330.0f,  1.1f);
        add_enemy(list, ENEMY_BUZZ_BOMBER, 10880.0f, 410.0f,         10680.0f, 11080.0f,  1.6f);
        add_enemy(list, ENEMY_MOTOBUG,     11920.0f, 420.0f - 14.0f, 11720.0f, 12080.0f,  1.2f);
        add_enemy(list, ENEMY_MOTOBUG,     12100.0f, 300.0f - 14.0f, 11820.0f, 12340.0f, -1.2f);
        add_enemy(list, ENEMY_BUZZ_BOMBER, 12600.0f, 230.0f,         12400.0f, 12850.0f,  1.7f);
        add_enemy(list, ENEMY_CRABMEAT,    13050.0f, 300.0f - 14.0f, 12800.0f, 13300.0f, -0.8f);
        add_enemy(list, ENEMY_CRABMEAT,    13200.0f, 420.0f - 14.0f, 13000.0f, 13450.0f,  0.8f);
        add_enemy(list, ENEMY_BUZZ_BOMBER, 13900.0f, 320.0f,         13650.0f, 14100.0f, -1.6f);
        return;
    }

    // Distribute 25-30 enemies across 3 expansive sections (0-4500, 4500-9000, 9000-13500 px)
    for (int sec = 0; sec < 3; sec++) {
        float bx = (float)sec * 4500.0f;

        switch (zone_id) {
            case 1: // ZONE_2_GREEN_COAST: Motobugs, Buzz Bombers & Crabmeats
                add_enemy(list, ENEMY_MOTOBUG, bx + 380.0f, 381.0f - 14.0f, bx + 260.0f, bx + 520.0f, 1.0f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 650.0f, 300.0f, bx + 500.0f, bx + 800.0f, 1.4f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 1100.0f, 428.0f - 14.0f, bx + 950.0f, bx + 1250.0f, 0.7f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 1550.0f, 320.0f, bx + 1400.0f, bx + 1700.0f, 1.5f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 1850.0f, 428.0f - 14.0f, bx + 1700.0f, bx + 2000.0f, -1.0f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 2450.0f, 310.0f, bx + 2300.0f, bx + 2600.0f, -1.3f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 2900.0f, 428.0f - 14.0f, bx + 2750.0f, bx + 3050.0f, -0.7f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 3350.0f, 428.0f - 14.0f, bx + 3200.0f, bx + 3500.0f, 1.1f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 3800.0f, 330.0f, bx + 3650.0f, bx + 3950.0f, 1.6f);
                break;

            case 2: // ZONE_3_NEON_METRO: High-speed Cyber Buzz Bombers & Motobugs
                add_enemy(list, ENEMY_MOTOBUG, bx + 350.0f, 420.0f - 14.0f, bx + 200.0f, bx + 500.0f, 1.3f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 600.0f, 310.0f, bx + 450.0f, bx + 750.0f, 1.7f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 1050.0f, 420.0f - 14.0f, bx + 900.0f, bx + 1200.0f, 0.8f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 1500.0f, 290.0f, bx + 1350.0f, bx + 1650.0f, -1.8f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 1900.0f, 420.0f - 14.0f, bx + 1750.0f, bx + 2050.0f, -1.2f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 2500.0f, 300.0f, bx + 2350.0f, bx + 2650.0f, 1.6f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 3000.0f, 420.0f - 14.0f, bx + 2850.0f, bx + 3150.0f, -0.8f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 3400.0f, 420.0f - 14.0f, bx + 3250.0f, bx + 3550.0f, 1.2f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 3850.0f, 290.0f, bx + 3700.0f, bx + 4000.0f, -1.7f);
                break;

            case 3: // ZONE_4_MARBLE_RUINS: Crypt Choppers & Ancient Guardians
                add_enemy(list, ENEMY_MOTOBUG, bx + 400.0f, 400.0f - 14.0f, bx + 250.0f, bx + 550.0f, 1.0f);
                add_enemy(list, ENEMY_CHOPPER, bx + 780.0f, 430.0f, bx + 780.0f, bx + 780.0f, 0.0f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 1150.0f, 400.0f - 14.0f, bx + 1000.0f, bx + 1300.0f, 0.7f);
                add_enemy(list, ENEMY_CHOPPER, bx + 1550.0f, 430.0f, bx + 1550.0f, bx + 1550.0f, 0.0f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 1950.0f, 400.0f - 14.0f, bx + 1800.0f, bx + 2100.0f, -1.0f);
                add_enemy(list, ENEMY_CHOPPER, bx + 2400.0f, 430.0f, bx + 2400.0f, bx + 2400.0f, 0.0f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 2850.0f, 400.0f - 14.0f, bx + 2700.0f, bx + 3000.0f, -0.7f);
                add_enemy(list, ENEMY_CHOPPER, bx + 3300.0f, 430.0f, bx + 3300.0f, bx + 3300.0f, 0.0f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 3700.0f, 400.0f - 14.0f, bx + 3550.0f, bx + 3850.0f, 1.1f);
                break;

            case 4: // ZONE_5_HYDRO_CAVERN: Submerged Choppers & Grotto Buzzers
                add_enemy(list, ENEMY_CHOPPER, bx + 450.0f, 450.0f, bx + 450.0f, bx + 450.0f, 0.0f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 750.0f, 310.0f, bx + 600.0f, bx + 900.0f, 1.5f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 1200.0f, 420.0f - 14.0f, bx + 1050.0f, bx + 1350.0f, 0.7f);
                add_enemy(list, ENEMY_CHOPPER, bx + 1650.0f, 450.0f, bx + 1650.0f, bx + 1650.0f, 0.0f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 2100.0f, 300.0f, bx + 1950.0f, bx + 2250.0f, -1.6f);
                add_enemy(list, ENEMY_CHOPPER, bx + 2600.0f, 450.0f, bx + 2600.0f, bx + 2600.0f, 0.0f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 3050.0f, 420.0f - 14.0f, bx + 2900.0f, bx + 3200.0f, -0.7f);
                add_enemy(list, ENEMY_CHOPPER, bx + 3450.0f, 450.0f, bx + 3450.0f, bx + 3450.0f, 0.0f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 3850.0f, 310.0f, bx + 3700.0f, bx + 4000.0f, 1.5f);
                break;

            case 5: // ZONE_6_CASINO_CARNIVAL: Pinball Sentries & Speed Drones
                add_enemy(list, ENEMY_MOTOBUG, bx + 400.0f, 410.0f - 14.0f, bx + 250.0f, bx + 550.0f, 1.2f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 700.0f, 280.0f, bx + 550.0f, bx + 850.0f, 1.8f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 1150.0f, 410.0f - 14.0f, bx + 1000.0f, bx + 1300.0f, 0.8f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 1600.0f, 270.0f, bx + 1450.0f, bx + 1750.0f, -1.7f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 2050.0f, 410.0f - 14.0f, bx + 1900.0f, bx + 2200.0f, -1.3f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 2550.0f, 280.0f, bx + 2400.0f, bx + 2700.0f, 1.7f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 3000.0f, 410.0f - 14.0f, bx + 2850.0f, bx + 3150.0f, -0.8f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 3450.0f, 410.0f - 14.0f, bx + 3300.0f, bx + 3600.0f, 1.3f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 3900.0f, 280.0f, bx + 3750.0f, bx + 4050.0f, 1.6f);
                break;

            case 6: // ZONE_7_SKY_SANCTUARY: Cloud patrols & Aerial Choppers
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 450.0f, 260.0f, bx + 300.0f, bx + 600.0f, 1.6f);
                add_enemy(list, ENEMY_CHOPPER, bx + 850.0f, 410.0f, bx + 850.0f, bx + 850.0f, 0.0f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 1250.0f, 360.0f - 14.0f, bx + 1100.0f, bx + 1400.0f, 0.7f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 1700.0f, 250.0f, bx + 1550.0f, bx + 1850.0f, -1.8f);
                add_enemy(list, ENEMY_CHOPPER, bx + 2150.0f, 410.0f, bx + 2150.0f, bx + 2150.0f, 0.0f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 2600.0f, 260.0f, bx + 2450.0f, bx + 2750.0f, 1.7f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 3050.0f, 360.0f - 14.0f, bx + 2900.0f, bx + 3200.0f, -0.7f);
                add_enemy(list, ENEMY_CHOPPER, bx + 3500.0f, 410.0f, bx + 3500.0f, bx + 3500.0f, 0.0f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 3900.0f, 250.0f, bx + 3750.0f, bx + 4050.0f, -1.7f);
                break;

            case 7: // ZONE_8_MAGMA_FOUNDRY: Lava Jumpers & Industrial Crabmeats
                add_enemy(list, ENEMY_MOTOBUG, bx + 400.0f, 410.0f - 14.0f, bx + 250.0f, bx + 550.0f, 1.2f);
                add_enemy(list, ENEMY_CHOPPER, bx + 800.0f, 440.0f, bx + 800.0f, bx + 800.0f, 0.0f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 1200.0f, 410.0f - 14.0f, bx + 1050.0f, bx + 1350.0f, 0.8f);
                add_enemy(list, ENEMY_CHOPPER, bx + 1600.0f, 440.0f, bx + 1600.0f, bx + 1600.0f, 0.0f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 2000.0f, 410.0f - 14.0f, bx + 1850.0f, bx + 2150.0f, -1.3f);
                add_enemy(list, ENEMY_CHOPPER, bx + 2500.0f, 440.0f, bx + 2500.0f, bx + 2500.0f, 0.0f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 2950.0f, 410.0f - 14.0f, bx + 2800.0f, bx + 3100.0f, -0.8f);
                add_enemy(list, ENEMY_CHOPPER, bx + 3400.0f, 440.0f, bx + 3400.0f, bx + 3400.0f, 0.0f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 3800.0f, 410.0f - 14.0f, bx + 3650.0f, bx + 3950.0f, 1.4f);
                break;

            case 8: // ZONE_9_CYBER_FORTRESS: Full Defense Array (All 4 Archetypes)
            default:
                add_enemy(list, ENEMY_MOTOBUG, bx + 350.0f, 410.0f - 14.0f, bx + 200.0f, bx + 500.0f, 1.5f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 650.0f, 270.0f, bx + 500.0f, bx + 800.0f, 1.9f);
                add_enemy(list, ENEMY_CHOPPER, bx + 1050.0f, 430.0f, bx + 1050.0f, bx + 1050.0f, 0.0f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 1450.0f, 410.0f - 14.0f, bx + 1300.0f, bx + 1600.0f, 0.9f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 1900.0f, 260.0f, bx + 1750.0f, bx + 2050.0f, -1.9f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 2350.0f, 410.0f - 14.0f, bx + 2200.0f, bx + 2500.0f, -1.5f);
                add_enemy(list, ENEMY_CHOPPER, bx + 2750.0f, 430.0f, bx + 2750.0f, bx + 2750.0f, 0.0f);
                add_enemy(list, ENEMY_CRABMEAT, bx + 3150.0f, 410.0f - 14.0f, bx + 3000.0f, bx + 3300.0f, -0.9f);
                add_enemy(list, ENEMY_BUZZ_BOMBER, bx + 3600.0f, 270.0f, bx + 3450.0f, bx + 3750.0f, 2.0f);
                add_enemy(list, ENEMY_MOTOBUG, bx + 3950.0f, 410.0f - 14.0f, bx + 3800.0f, bx + 4100.0f, 1.6f);
                break;
        }
    }
}

void enemies_spawn_explosion(EnemyList *list, float x, float y) {
    if (!list) return;
    int idx = -1;
    for (int i = 0; i < MAX_EXPLOSIONS; i++) {
        if (!list->explosions[i].active) {
            idx = i;
            break;
        }
    }
    if (idx < 0) {
        idx = list->explosion_count % MAX_EXPLOSIONS;
    }
    ExplosionEffect *exp = &list->explosions[idx];
    exp->x = x;
    exp->y = y;
    exp->timer = 0.0f;
    exp->max_time = 0.35f;
    exp->active = true;
    if (idx >= list->explosion_count) {
        list->explosion_count = idx + 1;
    }
}

void enemies_scatter_rings(EnemyList *list, float x, float y, int count) {
    if (!list || count <= 0) return;
    int num_rings = count > 16 ? 16 : count;
    for (int i = 0; i < num_rings; i++) {
        int idx = (list->ring_count + i) % MAX_SCATTERED_RINGS;
        ScatteredRing *sr = &list->rings[idx];
        sr->x = x;
        sr->y = y;

        // Fan distribution upward
        float angle = -1.5707963f + ((float)i - (float)(num_rings - 1) * 0.5f) * 0.24f;
        float speed = 3.6f + (float)(i % 3) * 0.7f;
        sr->vx = cosf(angle) * speed;
        sr->vy = sinf(angle) * speed;
        sr->timer = 0.0f;
        sr->active = true;
    }
    list->ring_count = (list->ring_count + num_rings);
    if (list->ring_count > MAX_SCATTERED_RINGS) {
        list->ring_count = MAX_SCATTERED_RINGS;
    }
}

void enemies_update(EnemyList *list, Player *player, Level *level, float dt) {
    if (!list || !player) return;

    // Sonic dimensions and bounding box
    float pw = player_get_width(player);
    float ph = player_get_height(player);
    float px1 = player->x - pw * 0.5f;
    float px2 = player->x + pw * 0.5f;
    float py1 = player->y - ph * 0.5f;
    float py2 = player->y + ph * 0.5f;

    bool attacking = player->jumping || player->rolling || player->spindash;

    // Reset combo counter when Sonic is on the ground
    if (player->grounded) {
        list->combo_count = 0;
    }

    // 1. Update enemies & collision
    for (int i = 0; i < list->enemy_count; i++) {
        Enemy *e = &list->enemies[i];
        if (!e->alive) continue;

        // Pattern updates
        if (e->type == ENEMY_MOTOBUG) {
            e->x += e->vx;
            if (e->vx > 0.0f && e->x >= e->max_x) {
                e->x = e->max_x;
                e->vx = -e->vx;
                e->facing_right = false;
            } else if (e->vx < 0.0f && e->x <= e->min_x) {
                e->x = e->min_x;
                e->vx = -e->vx;
                e->facing_right = true;
            }
            e->anim_timer += dt;
            if (e->anim_timer >= 0.12f) {
                e->anim_timer = 0.0f;
                e->anim_frame = (e->anim_frame + 1) % 4;
            }
        }
        else if (e->type == ENEMY_BUZZ_BOMBER) {
            e->x += e->vx;
            if (e->vx > 0.0f && e->x >= e->max_x) {
                e->x = e->max_x;
                e->vx = -e->vx;
                e->facing_right = false;
            } else if (e->vx < 0.0f && e->x <= e->min_x) {
                e->x = e->min_x;
                e->vx = -e->vx;
                e->facing_right = true;
            }
            e->timer += dt;
            e->y = e->base_y + sinf(e->timer * 3.5f) * 20.0f;
            e->anim_timer += dt;
            if (e->anim_timer >= 0.08f) {
                e->anim_timer = 0.0f;
                e->anim_frame = (e->anim_frame + 1) % 2;
            }
        }
        else if (e->type == ENEMY_CHOPPER) {
            e->timer += dt;
            if (e->timer >= 1.8f) {
                e->timer = 0.0f;
                e->y = e->base_y;
                e->vy = -6.5f;
            }
            if (e->vy != 0.0f || e->y < e->base_y) {
                e->y += e->vy;
                e->vy += 0.20f; // Gravity pull
                if (e->y >= e->base_y) {
                    e->y = e->base_y;
                    e->vy = 0.0f;
                }
            }
            e->anim_timer += dt;
            if (e->anim_timer >= 0.10f) {
                e->anim_timer = 0.0f;
                e->anim_frame = (e->anim_frame + 1) % 2;
            }
        }
        else if (e->type == ENEMY_CRABMEAT) {
            e->timer += dt;
            if (e->timer < 2.0f) {
                // Patrol walking
                e->x += e->vx;
                if (e->vx > 0.0f && e->x >= e->max_x) {
                    e->x = e->max_x;
                    e->vx = -e->vx;
                    e->facing_right = false;
                } else if (e->vx < 0.0f && e->x <= e->min_x) {
                    e->x = e->min_x;
                    e->vx = -e->vx;
                    e->facing_right = true;
                }
                e->anim_timer += dt;
                if (e->anim_timer >= 0.14f) {
                    e->anim_timer = 0.0f;
                    e->anim_frame = (e->anim_frame + 1) % 4;
                }
            } else if (e->timer >= 2.0f && e->timer < 2.8f) {
                // Stop and fire dual angled projectiles
                if (e->timer - dt < 2.2f && e->timer >= 2.2f) {
                    enemies_spawn_projectile(list, e->x - 12.0f, e->y - 8.0f, -1.8f, -4.2f);
                    enemies_spawn_projectile(list, e->x + 12.0f, e->y - 8.0f, 1.8f, -4.2f);
                }
            } else {
                e->timer = 0.0f;
            }
        }

        // Enemy Hitbox
        float ew = (e->type == ENEMY_BUZZ_BOMBER) ? 32.0f : (e->type == ENEMY_CHOPPER ? 26.0f : (e->type == ENEMY_CRABMEAT ? 36.0f : 34.0f));
        float eh = (e->type == ENEMY_BUZZ_BOMBER) ? 22.0f : (e->type == ENEMY_CHOPPER ? 30.0f : (e->type == ENEMY_CRABMEAT ? 28.0f : 26.0f));
        float ex1 = e->x - ew * 0.5f;
        float ex2 = e->x + ew * 0.5f;
        float ey1 = e->y - eh * 0.5f;
        float ey2 = e->y + eh * 0.5f;

        // Check AABB Overlap
        if (px1 < ex2 && px2 > ex1 && py1 < ey2 && py2 > ey1) {
            if (attacking) {
                // Enemy defeated
                e->alive = false;
                enemies_spawn_explosion(list, e->x, e->y);
                audio_manager_play_sfx(SFX_EXPLOSION);
                list->combo_count++;
                int pts = score_get_combo_points(list->combo_count);
                if (level) {
                    level->score += pts;
                    popup_add(&level->popups, e->x, e->y - 12.0f, pts);
                }
                player->vy = -4.0f;
                player->grounded = false;
            } else {
                // Sonic is vulnerable
                if (player->invuln_timer > 0.0f) {
                    // Currently invincible, pass through unharmed
                } else {
                    int rings = level ? level->rings : 0;
                    if (rings > 0) {
                        // Take damage & scatter rings
                        player->vx = player->facing_right ? -3.0f : 3.0f;
                        player->vy = -4.0f;
                        player->ground_speed = player->vx;
                        player->grounded = false;
                        enemies_scatter_rings(list, player->x, player->y, rings);
                        if (level) {
                            level->rings = 0;
                            level->rings_collected = 0;
                        }
                        audio_manager_play_sfx(SFX_HURT);
                        player->invuln_timer = 2.0f;
                    } else {
                        // rings == 0: Player death & respawn at checkpoint or starting position
                        float rx = 100.0f;
                        float ry = DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT;
                        if (level) {
                            if (level->spawn_x > 0.0f) {
                                rx = level->spawn_x;
                                ry = level->spawn_y;
                            } else {
                                rx = level->start_x;
                                ry = level->start_y;
                            }
                        }
                        player_init(player, rx, ry);
                        audio_manager_play_sfx(SFX_HURT);
                    }
                }
            }
        }
    }

    // 2. Update explosions
    for (int i = 0; i < MAX_EXPLOSIONS; i++) {
        ExplosionEffect *exp = &list->explosions[i];
        if (!exp->active) continue;
        exp->timer += dt;
        if (exp->timer >= exp->max_time) {
            exp->active = false;
        }
    }

    // 3. Update projectiles & collision
    for (int i = 0; i < MAX_PROJECTILES; i++) {
        EnemyProjectile *p = &list->projectiles[i];
        if (!p->active) continue;

        p->x += p->vx;
        p->y += p->vy;
        p->vy += 0.20f; // Gravity
        p->timer += dt;

        if (p->timer >= 3.5f || p->y > 1000.0f) {
            p->active = false;
            continue;
        }

        // Check collision with Sonic
        if (px1 < p->x + 6.0f && px2 > p->x - 6.0f && py1 < p->y + 6.0f && py2 > p->y - 6.0f) {
            if (player->invuln_timer <= 0.0f) {
                int rings = level ? level->rings : 0;
                if (rings > 0) {
                    player->vx = player->facing_right ? -3.0f : 3.0f;
                    player->vy = -4.0f;
                    player->ground_speed = player->vx;
                    player->grounded = false;
                    enemies_scatter_rings(list, player->x, player->y, rings);
                    if (level) {
                        level->rings = 0;
                        level->rings_collected = 0;
                    }
                    audio_manager_play_sfx(SFX_HURT);
                    player->invuln_timer = 2.0f;
                } else {
                    float rx = 100.0f;
                    float ry = DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT;
                    if (level) {
                        if (level->spawn_x > 0.0f) {
                            rx = level->spawn_x;
                            ry = level->spawn_y;
                        } else {
                            rx = level->start_x;
                            ry = level->start_y;
                        }
                    }
                    player_init(player, rx, ry);
                    audio_manager_play_sfx(SFX_HURT);
                }
                p->active = false;
            }
        }
    }

    // 4. Update scattered rings
    for (int i = 0; i < MAX_SCATTERED_RINGS; i++) {
        ScatteredRing *sr = &list->rings[i];
        if (!sr->active) continue;

        sr->x += sr->vx;
        sr->y += sr->vy;
        sr->vy += 0.18f; // Gravity
        sr->timer += dt;

        // Ground bounce
        float floor_y = DEFAULT_FLOOR_Y;
        if (level) {
            floor_y = terrain_get_ground_height(&level->terrain, sr->x, sr->y, 0, NULL);
        }
        if (sr->y >= floor_y - 6.0f) {
            sr->y = floor_y - 6.0f;
            sr->vy = -sr->vy * 0.65f;
            sr->vx *= 0.85f;
        }

        if (sr->timer >= 3.5f) {
            sr->active = false;
        }
    }
}

#ifndef HEADLESS_TEST

void enemies_draw(const EnemyList *list) {
    if (!list) return;

    Texture2D props_tex = lab_gimmicks_get_props_texture();
    bool use_lab_sprites = list->lab_theme && IsTextureReady(props_tex);

    // Draw active enemies
    for (int i = 0; i < list->enemy_count; i++) {
        const Enemy *e = &list->enemies[i];
        if (!e->alive) continue;

        float x = e->x;
        float y = e->y;

        if (use_lab_sprites) {
            if (e->type == ENEMY_MOTOBUG) {
                Rectangle src = { 128.0f, 128.0f, 128.0f, 128.0f };
                if (!e->facing_right) src.width = -src.width;
                float bob = (e->anim_frame % 2 == 0) ? 0.0f : -1.0f;
                Rectangle dst = { x - 22.0f, y - 20.0f + bob, 44.0f, 36.0f };
                DrawTexturePro(props_tex, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
                continue;
            } else if (e->type == ENEMY_BUZZ_BOMBER) {
                float thrust_x = e->facing_right ? (x - 16.0f) : (x + 16.0f);
                DrawCircle((int)thrust_x, (int)y, (e->anim_frame == 0) ? 6.0f : 4.0f, Fade(CLITERAL(Color){ 0, 232, 255, 255 }, 0.65f));
                Rectangle src = { 0.0f, 128.0f, 128.0f, 128.0f };
                if (!e->facing_right) src.width = -src.width;
                Rectangle dst = { x - 20.0f, y - 17.0f, 40.0f, 34.0f };
                DrawTexturePro(props_tex, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
                continue;
            } else if (e->type == ENEMY_CRABMEAT) {
                float shoot_lift = (e->timer >= 2.0f && e->timer < 2.8f) ? -3.0f : 0.0f;
                Rectangle src = { 256.0f, 128.0f, 128.0f, 128.0f };
                if (!e->facing_right) src.width = -src.width;
                Rectangle dst = { x - 23.0f, y - 18.0f + shoot_lift, 46.0f, 34.0f };
                DrawTexturePro(props_tex, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
                continue;
            }
        }

        if (e->type == ENEMY_MOTOBUG) {
            // Motobug pixel art rendering
            // Red rounded carapace
            DrawEllipse((int)x, (int)(y - 4.0f), 15.0f, 11.0f, CLITERAL(Color){ 220, 32, 32, 255 });
            DrawEllipse((int)(x - (e->facing_right ? 3.0f : -3.0f)), (int)(y - 7.0f), 9.0f, 4.0f, CLITERAL(Color){ 255, 96, 96, 255 });
            DrawEllipseLines((int)x, (int)(y - 4.0f), 15.0f, 11.0f, CLITERAL(Color){ 120, 16, 16, 255 });

            // Back wheel
            float wx = e->facing_right ? (x - 10.0f) : (x + 10.0f);
            float wy = y + 6.0f;
            DrawCircle((int)wx, (int)wy, 6.5f, DARKGRAY);
            DrawCircle((int)wx, (int)wy, 4.0f, GRAY);
            DrawCircle((int)wx, (int)wy, 2.0f, BLACK);

            // Front mechanical claws/treads
            float cx = e->facing_right ? (x + 10.0f) : (x - 10.0f);
            float claw_offset_y = (e->anim_frame % 2 == 0) ? 7.0f : 9.0f;
            DrawLine((int)cx, (int)y, (int)(cx + (e->facing_right ? 5.0f : -5.0f)), (int)(y + claw_offset_y), BLACK);
            DrawLine((int)(cx + (e->facing_right ? 5.0f : -5.0f)), (int)(y + claw_offset_y),
                     (int)(cx + (e->facing_right ? 9.0f : -9.0f)), (int)(y + claw_offset_y), BLACK);

            // Insect eye
            float eye_x = e->facing_right ? (x + 8.0f) : (x - 8.0f);
            float eye_y = y - 5.0f;
            DrawCircle((int)eye_x, (int)eye_y, 3.5f, YELLOW);
            DrawCircle((int)(eye_x + (e->facing_right ? 1.0f : -1.0f)), (int)eye_y, 1.8f, BLACK);

            // Antenna
            DrawLine((int)eye_x, (int)(eye_y - 3.0f), (int)(eye_x + (e->facing_right ? 5.0f : -5.0f)), (int)(eye_y - 9.0f), BLACK);
            DrawCircle((int)(eye_x + (e->facing_right ? 5.0f : -5.0f)), (int)(eye_y - 9.0f), 2.0f, RED);
        }
        else if (e->type == ENEMY_BUZZ_BOMBER) {
            // Buzz Bomber pixel art rendering
            // Wings
            float wing_y = (e->anim_frame == 0) ? -9.0f : -4.0f;
            DrawEllipse((int)(x - 2.0f), (int)(y + wing_y), 9.0f, 3.5f, Fade(SKYBLUE, 0.70f));
            DrawEllipse((int)(x + 4.0f), (int)(y + wing_y), 9.0f, 3.5f, Fade(WHITE, 0.85f));

            // Blue body abdomen
            DrawEllipse((int)x, (int)y, 14.0f, 9.0f, CLITERAL(Color){ 30, 110, 220, 255 });
            DrawEllipseLines((int)x, (int)y, 14.0f, 9.0f, CLITERAL(Color){ 10, 40, 120, 255 });

            // Yellow wasp stripes
            DrawRectangle((int)(x - 4.0f), (int)(y - 7.0f), 3, 14, YELLOW);
            DrawRectangle((int)(x + 2.0f), (int)(y - 7.0f), 3, 14, YELLOW);

            // Rear stinger
            float stinger_x = e->facing_right ? (x - 14.0f) : (x + 14.0f);
            DrawTriangle((Vector2){ stinger_x, y },
                         (Vector2){ x - (e->facing_right ? 10.0f : -10.0f), y - 4.0f },
                         (Vector2){ x - (e->facing_right ? 10.0f : -10.0f), y + 4.0f },
                         DARKGRAY);

            // Head and red visor
            float hx = e->facing_right ? (x + 10.0f) : (x - 10.0f);
            DrawCircle((int)hx, (int)(y - 1.0f), 6.0f, CLITERAL(Color){ 45, 45, 55, 255 });
            DrawCircle((int)(hx + (e->facing_right ? 2.0f : -2.0f)), (int)(y - 1.0f), 3.0f, RED);
        }
        else if (e->type == ENEMY_CHOPPER) {
            // Chopper pixel art rendering
            // Crimson body
            DrawEllipse((int)x, (int)y, 13.0f, 15.0f, CLITERAL(Color){ 225, 35, 35, 255 });
            DrawEllipseLines((int)x, (int)y, 13.0f, 15.0f, CLITERAL(Color){ 130, 15, 15, 255 });

            // Underbelly
            DrawEllipse((int)x, (int)(y + 5.0f), 8.0f, 6.0f, CLITERAL(Color){ 245, 235, 205, 255 });

            // Mouth & sharp white teeth
            DrawRectangle((int)(x - 7.0f), (int)(y - 3.0f), 14, 5, BLACK);
            for (int t = 0; t < 3; t++) {
                DrawTriangle((Vector2){ x - 5.0f + (float)t * 4.0f, y - 3.0f },
                             (Vector2){ x - 3.0f + (float)t * 4.0f, y - 3.0f },
                             (Vector2){ x - 4.0f + (float)t * 4.0f, y },
                             WHITE);
                DrawTriangle((Vector2){ x - 5.0f + (float)t * 4.0f, y + 2.0f },
                             (Vector2){ x - 3.0f + (float)t * 4.0f, y + 2.0f },
                             (Vector2){ x - 4.0f + (float)t * 4.0f, y - 1.0f },
                             WHITE);
            }

            // Big fish eye
            DrawCircle((int)(x + 4.0f), (int)(y - 6.0f), 4.0f, WHITE);
            DrawCircle((int)(x + 5.0f), (int)(y - 6.0f), 2.0f, BLACK);

            // Dorsal fin
            DrawTriangle((Vector2){ x - 6.0f, y - 12.0f },
                         (Vector2){ x + 4.0f, y - 12.0f },
                         (Vector2){ x - 1.0f, y - 19.0f },
                         CLITERAL(Color){ 245, 235, 205, 255 });
        }
        else if (e->type == ENEMY_CRABMEAT) {
            // Crabmeat pixel art rendering
            // Main carapace (crimson red)
            DrawEllipse((int)x, (int)(y - 2.0f), 16.0f, 10.0f, CLITERAL(Color){ 220, 35, 35, 255 });
            DrawEllipseLines((int)x, (int)(y - 2.0f), 16.0f, 10.0f, CLITERAL(Color){ 120, 15, 15, 255 });

            // Grey mechanical underbelly
            DrawEllipse((int)x, (int)(y + 2.0f), 10.0f, 5.0f, CLITERAL(Color){ 190, 195, 205, 255 });
            DrawEllipseLines((int)x, (int)(y + 2.0f), 10.0f, 5.0f, DARKGRAY);

            // Stalk eyes
            DrawLine((int)(x - 6.0f), (int)(y - 6.0f), (int)(x - 8.0f), (int)(y - 12.0f), DARKGRAY);
            DrawLine((int)(x + 6.0f), (int)(y - 6.0f), (int)(x + 8.0f), (int)(y - 12.0f), DARKGRAY);
            DrawCircle((int)(x - 8.0f), (int)(y - 12.0f), 3.5f, WHITE);
            DrawCircle((int)(x + 8.0f), (int)(y - 12.0f), 3.5f, WHITE);
            DrawCircle((int)(x - 8.0f), (int)(y - 12.0f), 1.8f, BLACK);
            DrawCircle((int)(x + 8.0f), (int)(y - 12.0f), 1.8f, BLACK);

            // Pincers / Claws
            float claw_off_y = (e->timer >= 2.0f && e->timer < 2.8f) ? -4.0f : 0.0f;
            // Left claw
            DrawCircle((int)(x - 14.0f), (int)(y - 2.0f + claw_off_y), 5.5f, RED);
            DrawCircleLines((int)(x - 14.0f), (int)(y - 2.0f + claw_off_y), 5.5f, MAROON);
            DrawLine((int)(x - 17.0f), (int)(y - 5.0f + claw_off_y), (int)(x - 12.0f), (int)(y - 2.0f + claw_off_y), BLACK);
            // Right claw
            DrawCircle((int)(x + 14.0f), (int)(y - 2.0f + claw_off_y), 5.5f, RED);
            DrawCircleLines((int)(x + 14.0f), (int)(y - 2.0f + claw_off_y), 5.5f, MAROON);
            DrawLine((int)(x + 17.0f), (int)(y - 5.0f + claw_off_y), (int)(x + 12.0f), (int)(y - 2.0f + claw_off_y), BLACK);

            // Walking legs (3 per side)
            for (int leg = -1; leg <= 1; leg++) {
                float leg_x_left = x - 10.0f + (float)leg * 4.0f;
                float leg_x_right = x + 10.0f + (float)leg * 4.0f;
                float leg_tip_y = y + 9.0f + ((e->anim_frame + leg) % 2 == 0 ? 2.0f : 0.0f);
                DrawLine((int)leg_x_left, (int)(y + 4.0f), (int)(leg_x_left - 4.0f), (int)leg_tip_y, DARKGRAY);
                DrawLine((int)leg_x_right, (int)(y + 4.0f), (int)(leg_x_right + 4.0f), (int)leg_tip_y, DARKGRAY);
            }
        }
    }

    // Draw projectiles
    for (int i = 0; i < MAX_PROJECTILES; i++) {
        const EnemyProjectile *p = &list->projectiles[i];
        if (!p->active) continue;
        if (list->lab_theme) {
            DrawCircle((int)p->x, (int)p->y, 6.0f, Fade(CLITERAL(Color){ 165, 85, 255, 255 }, 0.65f));
            DrawCircle((int)p->x, (int)p->y, 3.5f, CLITERAL(Color){ 215, 160, 255, 255 });
            DrawCircle((int)p->x, (int)p->y, 1.8f, WHITE);
        } else {
            DrawCircle((int)p->x, (int)p->y, 5.0f, ORANGE);
            DrawCircle((int)p->x, (int)p->y, 3.0f, YELLOW);
            DrawCircle((int)p->x, (int)p->y, 1.5f, WHITE);
        }
    }

    // Draw explosion effects
    for (int i = 0; i < MAX_EXPLOSIONS; i++) {
        const ExplosionEffect *exp = &list->explosions[i];
        if (!exp->active) continue;

        float p = exp->timer / exp->max_time;
        float r = 8.0f + p * 18.0f;
        float alpha = 1.0f - p;

        if (list->lab_theme) {
            DrawCircle((int)exp->x, (int)exp->y, r, Fade(CLITERAL(Color){ 0, 232, 255, 255 }, alpha * 0.75f));
            DrawCircle((int)exp->x, (int)exp->y, r * 0.65f, Fade(CLITERAL(Color){ 170, 90, 255, 255 }, alpha * 0.85f));
            DrawCircle((int)exp->x, (int)exp->y, r * 0.35f, Fade(WHITE, alpha));
        } else {
            DrawCircle((int)exp->x, (int)exp->y, r, Fade(ORANGE, alpha * 0.8f));
            DrawCircle((int)exp->x, (int)exp->y, r * 0.65f, Fade(YELLOW, alpha * 0.9f));
            DrawCircle((int)exp->x, (int)exp->y, r * 0.35f, Fade(WHITE, alpha));
        }

        // Retro spark puffs
        for (int s = 0; s < 4; s++) {
            float sp_ang = (float)s * 1.5707963f + p * 1.2f;
            float dist = r * 1.1f;
            DrawCircle((int)(exp->x + cosf(sp_ang) * dist), (int)(exp->y + sinf(sp_ang) * dist), 2.5f, Fade(GOLD, alpha));
        }
    }

    // Draw scattered rings
    for (int i = 0; i < MAX_SCATTERED_RINGS; i++) {
        const ScatteredRing *sr = &list->rings[i];
        if (!sr->active) continue;

        // Flickering ring when despawning
        if (sr->timer > 2.5f && ((int)(sr->timer * 20.0f) % 2 == 0)) {
            continue;
        }

        DrawRing((Vector2){ sr->x, sr->y }, 2.5f, 6.0f, 0.0f, 360.0f, 14, GOLD);
        DrawRingLines((Vector2){ sr->x, sr->y }, 2.5f, 6.0f, 0.0f, 360.0f, 14, CLITERAL(Color){ 180, 110, 0, 255 });
        DrawCircle((int)(sr->x - 1.5f), (int)(sr->y - 1.5f), 1.2f, WHITE);
    }
}

#endif // HEADLESS_TEST
