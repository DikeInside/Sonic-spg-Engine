#include "enemies.h"
#include "level.h"
#include "audio_manager.h"
#include "physics_constants.h"
#include "sonic_math.h"
#include <math.h>
#include <stdlib.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

void enemies_init(EnemyList *list) {
    if (!list) return;
    list->enemy_count = 0;
    list->explosion_count = 0;
    list->ring_count = 0;
    for (int i = 0; i < MAX_ENEMIES; i++) {
        list->enemies[i].alive = false;
    }
    for (int i = 0; i < MAX_EXPLOSIONS; i++) {
        list->explosions[i].active = false;
    }
    for (int i = 0; i < MAX_SCATTERED_RINGS; i++) {
        list->rings[i].active = false;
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

void enemies_init_for_zone(EnemyList *list, int zone_id) {
    enemies_init(list);

    switch (zone_id) {
        case 0: // ZONE_1_GREEN_COAST (3600 px) - Motobug & Buzz Bomber
            add_enemy(list, ENEMY_MOTOBUG, 380.0f, 381.0f - 14.0f, 260.0f, 520.0f, 1.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 600.0f, 300.0f, 500.0f, 750.0f, 1.4f);
            add_enemy(list, ENEMY_MOTOBUG, 1050.0f, 550.0f - 14.0f, 1000.0f, 1140.0f, -0.9f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 1450.0f, 350.0f, 1380.0f, 1600.0f, 1.5f);
            add_enemy(list, ENEMY_MOTOBUG, 1720.0f, 428.0f - 14.0f, 1650.0f, 1800.0f, 1.1f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 2350.0f, 340.0f, 2260.0f, 2480.0f, -1.3f);
            add_enemy(list, ENEMY_MOTOBUG, 2700.0f, 428.0f - 14.0f, 2580.0f, 2850.0f, 1.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3150.0f, 330.0f, 3050.0f, 3300.0f, 1.6f);
            add_enemy(list, ENEMY_MOTOBUG, 3400.0f, 428.0f - 14.0f, 3320.0f, 3520.0f, -1.0f);
            break;

        case 1: // ZONE_2_NEON_METRO (3800 px) - Buzz Bomber & Motobug
            add_enemy(list, ENEMY_MOTOBUG, 350.0f, 420.0f - 14.0f, 200.0f, 500.0f, 1.2f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 550.0f, 320.0f, 450.0f, 700.0f, 1.6f);
            add_enemy(list, ENEMY_MOTOBUG, 850.0f, 420.0f - 14.0f, 720.0f, 980.0f, -1.1f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 1200.0f, 300.0f, 1050.0f, 1350.0f, 1.8f);
            add_enemy(list, ENEMY_MOTOBUG, 1600.0f, 420.0f - 14.0f, 1480.0f, 1750.0f, 1.3f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 2200.0f, 310.0f, 2050.0f, 2350.0f, -1.7f);
            add_enemy(list, ENEMY_MOTOBUG, 2600.0f, 420.0f - 14.0f, 2450.0f, 2780.0f, 1.2f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 2950.0f, 310.0f, 2820.0f, 3100.0f, 1.5f);
            add_enemy(list, ENEMY_MOTOBUG, 3300.0f, 420.0f - 14.0f, 3180.0f, 3450.0f, -1.2f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3550.0f, 320.0f, 3420.0f, 3680.0f, 1.5f);
            break;

        case 2: // ZONE_3_MARBLE_RUINS (3600 px) - Chopper & Motobug
            add_enemy(list, ENEMY_MOTOBUG, 400.0f, 400.0f - 14.0f, 250.0f, 550.0f, 1.0f);
            add_enemy(list, ENEMY_CHOPPER, 750.0f, 420.0f, 750.0f, 750.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 1050.0f, 400.0f - 14.0f, 920.0f, 1200.0f, -1.1f);
            add_enemy(list, ENEMY_CHOPPER, 1380.0f, 430.0f, 1380.0f, 1380.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 1700.0f, 400.0f - 14.0f, 1580.0f, 1850.0f, 1.0f);
            add_enemy(list, ENEMY_CHOPPER, 2100.0f, 420.0f, 2100.0f, 2100.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 2500.0f, 400.0f - 14.0f, 2380.0f, 2680.0f, -1.0f);
            add_enemy(list, ENEMY_CHOPPER, 2850.0f, 430.0f, 2850.0f, 2850.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 3200.0f, 400.0f - 14.0f, 3080.0f, 3350.0f, 1.1f);
            break;

        case 3: // ZONE_4_HYDRO_CAVERN (3800 px) - Chopper & Buzz Bomber
            add_enemy(list, ENEMY_CHOPPER, 450.0f, 450.0f, 450.0f, 450.0f, 0.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 680.0f, 320.0f, 550.0f, 820.0f, 1.4f);
            add_enemy(list, ENEMY_CHOPPER, 950.0f, 460.0f, 950.0f, 950.0f, 0.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 1300.0f, 310.0f, 1150.0f, 1450.0f, -1.5f);
            add_enemy(list, ENEMY_CHOPPER, 1650.0f, 450.0f, 1650.0f, 1650.0f, 0.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 2050.0f, 300.0f, 1900.0f, 2220.0f, 1.6f);
            add_enemy(list, ENEMY_CHOPPER, 2450.0f, 460.0f, 2450.0f, 2450.0f, 0.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 2850.0f, 310.0f, 2700.0f, 3000.0f, -1.4f);
            add_enemy(list, ENEMY_CHOPPER, 3250.0f, 450.0f, 3250.0f, 3250.0f, 0.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3500.0f, 320.0f, 3380.0f, 3650.0f, 1.5f);
            break;

        case 4: // ZONE_5_CASINO_CARNIVAL (4000 px) - Motobug & Buzz Bomber
            add_enemy(list, ENEMY_MOTOBUG, 380.0f, 410.0f - 14.0f, 240.0f, 520.0f, 1.3f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 620.0f, 290.0f, 500.0f, 750.0f, 1.7f);
            add_enemy(list, ENEMY_MOTOBUG, 950.0f, 410.0f - 14.0f, 800.0f, 1100.0f, -1.2f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 1350.0f, 280.0f, 1200.0f, 1500.0f, 1.8f);
            add_enemy(list, ENEMY_MOTOBUG, 1750.0f, 410.0f - 14.0f, 1600.0f, 1920.0f, 1.4f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 2150.0f, 290.0f, 2000.0f, 2300.0f, -1.6f);
            add_enemy(list, ENEMY_MOTOBUG, 2600.0f, 410.0f - 14.0f, 2450.0f, 2780.0f, 1.3f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3050.0f, 290.0f, 2900.0f, 3200.0f, 1.7f);
            add_enemy(list, ENEMY_MOTOBUG, 3450.0f, 410.0f - 14.0f, 3300.0f, 3620.0f, -1.4f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3750.0f, 290.0f, 3600.0f, 3880.0f, 1.6f);
            break;

        case 5: // ZONE_6_SKY_SANCTUARY (4000 px) - Buzz Bomber & Chopper
            add_enemy(list, ENEMY_BUZZ_BOMBER, 400.0f, 280.0f, 250.0f, 550.0f, 1.6f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 750.0f, 270.0f, 600.0f, 900.0f, -1.7f);
            add_enemy(list, ENEMY_CHOPPER, 1100.0f, 430.0f, 1100.0f, 1100.0f, 0.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 1450.0f, 260.0f, 1300.0f, 1620.0f, 1.8f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 1850.0f, 280.0f, 1700.0f, 2000.0f, -1.6f);
            add_enemy(list, ENEMY_CHOPPER, 2250.0f, 430.0f, 2250.0f, 2250.0f, 0.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 2650.0f, 270.0f, 2500.0f, 2820.0f, 1.7f);
            add_enemy(list, ENEMY_CHOPPER, 3050.0f, 430.0f, 3050.0f, 3050.0f, 0.0f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3450.0f, 260.0f, 3300.0f, 3620.0f, -1.8f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3750.0f, 280.0f, 3600.0f, 3900.0f, 1.6f);
            break;

        case 6: // ZONE_7_MAGMA_FOUNDRY (3800 px) - Motobug & Chopper (Lava Jumper)
            add_enemy(list, ENEMY_MOTOBUG, 380.0f, 410.0f - 14.0f, 240.0f, 520.0f, 1.2f);
            add_enemy(list, ENEMY_CHOPPER, 700.0f, 440.0f, 700.0f, 700.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 1050.0f, 410.0f - 14.0f, 900.0f, 1200.0f, -1.3f);
            add_enemy(list, ENEMY_CHOPPER, 1400.0f, 440.0f, 1400.0f, 1400.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 1750.0f, 410.0f - 14.0f, 1600.0f, 1920.0f, 1.2f);
            add_enemy(list, ENEMY_CHOPPER, 2150.0f, 440.0f, 2150.0f, 2150.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 2550.0f, 410.0f - 14.0f, 2400.0f, 2720.0f, -1.4f);
            add_enemy(list, ENEMY_CHOPPER, 2950.0f, 440.0f, 2950.0f, 2950.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 3350.0f, 410.0f - 14.0f, 3200.0f, 3500.0f, 1.3f);
            add_enemy(list, ENEMY_CHOPPER, 3600.0f, 440.0f, 3600.0f, 3600.0f, 0.0f);
            break;

        case 7: // ZONE_8_CYBER_FORTRESS (4200 px) - Massima densita' nemici (15 nemici)
        default:
            add_enemy(list, ENEMY_MOTOBUG, 300.0f, 410.0f - 14.0f, 180.0f, 450.0f, 1.4f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 550.0f, 280.0f, 420.0f, 680.0f, 1.8f);
            add_enemy(list, ENEMY_CHOPPER, 800.0f, 430.0f, 800.0f, 800.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 1050.0f, 410.0f - 14.0f, 920.0f, 1200.0f, -1.5f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 1350.0f, 270.0f, 1200.0f, 1500.0f, 1.9f);
            add_enemy(list, ENEMY_CHOPPER, 1600.0f, 430.0f, 1600.0f, 1600.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 1900.0f, 410.0f - 14.0f, 1750.0f, 2050.0f, 1.5f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 2200.0f, 280.0f, 2050.0f, 2350.0f, -1.8f);
            add_enemy(list, ENEMY_CHOPPER, 2500.0f, 430.0f, 2500.0f, 2500.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 2800.0f, 410.0f - 14.0f, 2650.0f, 2980.0f, 1.6f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3100.0f, 270.0f, 2950.0f, 3280.0f, 1.9f);
            add_enemy(list, ENEMY_CHOPPER, 3350.0f, 430.0f, 3350.0f, 3350.0f, 0.0f);
            add_enemy(list, ENEMY_MOTOBUG, 3600.0f, 410.0f - 14.0f, 3450.0f, 3750.0f, -1.5f);
            add_enemy(list, ENEMY_BUZZ_BOMBER, 3850.0f, 280.0f, 3700.0f, 4000.0f, 2.0f);
            add_enemy(list, ENEMY_CHOPPER, 4050.0f, 430.0f, 4050.0f, 4050.0f, 0.0f);
            break;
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

        // Enemy Hitbox
        float ew = (e->type == ENEMY_BUZZ_BOMBER) ? 32.0f : (e->type == ENEMY_CHOPPER ? 26.0f : 34.0f);
        float eh = (e->type == ENEMY_BUZZ_BOMBER) ? 22.0f : (e->type == ENEMY_CHOPPER ? 30.0f : 26.0f);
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
                if (level) {
                    level->score += 200;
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
                        // rings == 0: Player death & respawn at starting position
                        if (level) {
                            player_init(player, level->start_x, level->start_y);
                        } else {
                            player_init(player, 100.0f, DEFAULT_FLOOR_Y - PLAYER_HALF_HEIGHT);
                        }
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

    // 3. Update scattered rings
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

    // Draw active enemies
    for (int i = 0; i < list->enemy_count; i++) {
        const Enemy *e = &list->enemies[i];
        if (!e->alive) continue;

        float x = e->x;
        float y = e->y;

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
    }

    // Draw explosion effects
    for (int i = 0; i < MAX_EXPLOSIONS; i++) {
        const ExplosionEffect *exp = &list->explosions[i];
        if (!exp->active) continue;

        float p = exp->timer / exp->max_time;
        float r = 8.0f + p * 18.0f;
        float alpha = 1.0f - p;

        DrawCircle((int)exp->x, (int)exp->y, r, Fade(ORANGE, alpha * 0.8f));
        DrawCircle((int)exp->x, (int)exp->y, r * 0.65f, Fade(YELLOW, alpha * 0.9f));
        DrawCircle((int)exp->x, (int)exp->y, r * 0.35f, Fade(WHITE, alpha));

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
