#include "objects.h"
#include "level.h"
#include "physics_constants.h"
#include "audio_manager.h"
#include <math.h>
#include <stdio.h>

void objects_init_lists(SpringList *springs, SpikeList *spikes, StarpostList *starposts, ScorePopupList *popups) {
    if (springs) springs->count = 0;
    if (spikes) spikes->count = 0;
    if (starposts) starposts->count = 0;
    if (popups) {
        for (int i = 0; i < MAX_FLOATING_SCORES; i++) {
            popups->items[i].active = false;
        }
    }
}

void spring_add(SpringList *list, float x, float y, SpringType type) {
    if (!list || list->count >= MAX_SPRINGS) return;
    Spring *s = &list->items[list->count++];
    s->x = x;
    s->y = y;
    s->type = type;
    s->anim_timer = 0.0f;
}

void spike_add(SpikeList *list, float x, float y, float w, float h, SpikeType type) {
    if (!list || list->count >= MAX_SPIKES) return;
    Spike *s = &list->items[list->count++];
    s->x = x;
    s->y = y;
    s->width = w;
    s->height = h;
    s->type = type;
}

void starpost_add(StarpostList *list, float x, float y) {
    if (!list || list->count >= MAX_STARPOSTS) return;
    Starpost *sp = &list->items[list->count++];
    sp->x = x;
    sp->y = y;
    sp->activated = false;
    sp->spin_timer = 0.0f;
    sp->spin_angle = 0.0f;
}

void popup_add(ScorePopupList *list, float x, float y, int points) {
    if (!list) return;
    for (int i = 0; i < MAX_FLOATING_SCORES; i++) {
        if (!list->items[i].active) {
            list->items[i].x = x;
            list->items[i].y = y;
            list->items[i].points = points;
            list->items[i].lifetime = 0.85f;
            list->items[i].active = true;
            return;
        }
    }
}

void objects_update(SpringList *springs, SpikeList *spikes, StarpostList *starposts, ScorePopupList *popups, Player *player, Level *level, float dt) {
    if (!player) return;

    float pw = player_get_width(player);
    float ph = player_get_height(player);
    float px1 = player->x - pw * 0.5f;
    float px2 = player->x + pw * 0.5f;
    float py1 = player->y - ph * 0.5f;
    float py2 = player->y + ph * 0.5f;

    // 1. Springs
    if (springs) {
        for (int i = 0; i < springs->count; i++) {
            Spring *s = &springs->items[i];
            if (s->anim_timer > 0.0f) {
                s->anim_timer -= dt;
                if (s->anim_timer < 0.0f) s->anim_timer = 0.0f;
            }

            // Hitbox checks
            float sx1 = s->x - 14.0f;
            float sx2 = s->x + 14.0f;
            float sy1 = s->y - 12.0f;
            float sy2 = s->y + 12.0f;

            if (px2 >= sx1 && px1 <= sx2 && py2 >= sy1 && py1 <= sy2) {
                if (s->type == SPRING_YELLOW_UP || s->type == SPRING_RED_UP) {
                    if (player->vy >= -1.0f) {
                        player->grounded = false;
                        player->jumping = false;
                        player->rolling = false;
                        player->on_loop = false;
                        player->vy = (s->type == SPRING_RED_UP) ? -16.0f : -10.0f;
                        s->anim_timer = 0.25f;
                        audio_manager_play_sfx(SFX_SPRING);
                    }
                } else if (s->type == SPRING_YELLOW_RIGHT || s->type == SPRING_RED_RIGHT) {
                    player->ground_speed = (s->type == SPRING_RED_RIGHT) ? 16.0f : 10.0f;
                    player->vx = player->ground_speed;
                    player->facing_right = true;
                    s->anim_timer = 0.25f;
                    audio_manager_play_sfx(SFX_SPRING);
                } else if (s->type == SPRING_YELLOW_LEFT || s->type == SPRING_RED_LEFT) {
                    player->ground_speed = (s->type == SPRING_RED_LEFT) ? -16.0f : -10.0f;
                    player->vx = player->ground_speed;
                    player->facing_right = false;
                    s->anim_timer = 0.25f;
                    audio_manager_play_sfx(SFX_SPRING);
                }
            }
        }
    }

    // 2. Spikes
    if (spikes && player->invuln_timer <= 0.0f) {
        for (int i = 0; i < spikes->count; i++) {
            Spike *sp = &spikes->items[i];
            float kx1 = sp->x;
            float kx2 = sp->x + sp->width;
            float ky1 = sp->y;
            float ky2 = sp->y + sp->height;

            if (px2 >= kx1 && px1 <= kx2 && py2 >= ky1 && py1 <= ky2) {
                // Sonic touched spike!
                audio_manager_play_sfx(SFX_SPIKE);
                player->grounded = false;
                player->jumping = false;
                player->rolling = false;
                player->on_loop = false;
                player->vy = -4.0f;
                player->vx = player->facing_right ? -3.0f : 3.0f;
                player->ground_speed = player->vx;
                player->invuln_timer = 2.0f;

                if (level) {
                    level->rings = 0;
                }
                break;
            }
        }
    }

    // 3. Starposts (Checkpoints)
    if (starposts) {
        for (int i = 0; i < starposts->count; i++) {
            Starpost *sp = &starposts->items[i];
            if (sp->spin_timer > 0.0f) {
                sp->spin_timer -= dt;
                sp->spin_angle += 720.0f * dt;
                if (sp->spin_timer <= 0.0f) {
                    sp->spin_timer = 0.0f;
                    sp->spin_angle = 0.0f;
                }
            }

            if (!sp->activated) {
                if (fabsf(player->x - sp->x) < 20.0f && fabsf(player->y - (sp->y - 24.0f)) < 36.0f) {
                    sp->activated = true;
                    sp->spin_timer = 1.6f;
                    if (level) {
                        level->spawn_x = sp->x;
                        level->spawn_y = sp->y - 24.0f;
                    }
                    audio_manager_play_sfx(SFX_CHECKPOINT);
                }
            }
        }
    }

    // 4. Floating Score Popups
    if (popups) {
        for (int i = 0; i < MAX_FLOATING_SCORES; i++) {
            FloatingScore *fs = &popups->items[i];
            if (fs->active) {
                fs->y -= 45.0f * dt;
                fs->lifetime -= dt;
                if (fs->lifetime <= 0.0f) {
                    fs->active = false;
                }
            }
        }
    }
}

#ifndef HEADLESS_TEST
#include "raylib.h"

void objects_draw(const SpringList *springs, const SpikeList *spikes, const StarpostList *starposts, const ScorePopupList *popups) {
    // 1. Draw Springs
    if (springs) {
        for (int i = 0; i < springs->count; i++) {
            const Spring *s = &springs->items[i];
            bool is_red = (s->type == SPRING_RED_UP || s->type == SPRING_RED_RIGHT || s->type == SPRING_RED_LEFT);
            Color base_col = is_red ? RED : GOLD;
            Color plate_col = is_red ? MAROON : ORANGE;
            float ext = (s->anim_timer > 0.0f) ? 8.0f : 0.0f;

            if (s->type == SPRING_YELLOW_UP || s->type == SPRING_RED_UP) {
                // Base
                DrawRectangle((int)(s->x - 14), (int)(s->y - 4), 28, 6, DARKGRAY);
                // Coil
                DrawLine((int)(s->x - 10), (int)(s->y - 4), (int)(s->x + 10), (int)(s->y - 8 - ext * 0.5f), LIGHTGRAY);
                // Top Plate
                DrawRectangle((int)(s->x - 13), (int)(s->y - 10 - ext), 26, 6, base_col);
                DrawRectangleLines((int)(s->x - 13), (int)(s->y - 10 - ext), 26, 6, plate_col);
            } else if (s->type == SPRING_YELLOW_RIGHT || s->type == SPRING_RED_RIGHT) {
                DrawRectangle((int)(s->x - 4), (int)(s->y - 14), 6, 28, DARKGRAY);
                DrawRectangle((int)(s->x + 2 + ext), (int)(s->y - 13), 6, 26, base_col);
            } else if (s->type == SPRING_YELLOW_LEFT || s->type == SPRING_RED_LEFT) {
                DrawRectangle((int)(s->x - 2), (int)(s->y - 14), 6, 28, DARKGRAY);
                DrawRectangle((int)(s->x - 8 - ext), (int)(s->y - 13), 6, 26, base_col);
            }
        }
    }

    // 2. Draw Spikes
    if (spikes) {
        for (int i = 0; i < spikes->count; i++) {
            const Spike *sp = &spikes->items[i];
            int count = (int)(sp->width / 16.0f);
            if (count < 1) count = 1;
            float step = sp->width / count;
            for (int k = 0; k < count; k++) {
                float sx = sp->x + k * step;
                Vector2 v1 = { sx + step * 0.5f, sp->y };
                Vector2 v2 = { sx, sp->y + sp->height };
                Vector2 v3 = { sx + step, sp->y + sp->height };
                DrawTriangle(v1, v2, v3, LIGHTGRAY);
                DrawTriangleLines(v1, v2, v3, GRAY);
                // Highlight tip
                DrawPixelV(v1, WHITE);
            }
        }
    }

    // 3. Draw Starposts
    if (starposts) {
        for (int i = 0; i < starposts->count; i++) {
            const Starpost *sp = &starposts->items[i];
            // Post pole
            DrawRectangle((int)(sp->x - 3), (int)(sp->y - 40), 6, 40, GRAY);
            DrawRectangleLines((int)(sp->x - 3), (int)(sp->y - 40), 6, 40, DARKGRAY);
            // Collar
            DrawRectangle((int)(sp->x - 6), (int)(sp->y - 32), 12, 4, GOLD);

            // Ball orb
            Color orb_col = sp->activated ? RED : SKYBLUE;
            Color ring_col = sp->activated ? GOLD : WHITE;
            float orb_y = sp->y - 44.0f;

            if (sp->spin_timer > 0.0f) {
                // Spinning animation
                float ang_rad = sp->spin_angle * (3.14159f / 180.0f);
                float orb_off_x = cosf(ang_rad) * 12.0f;
                DrawCircle((int)(sp->x + orb_off_x), (int)orb_y, 7.0f, orb_col);
                DrawCircleLines((int)(sp->x + orb_off_x), (int)orb_y, 7.0f, ring_col);
            } else {
                DrawCircle((int)sp->x, (int)orb_y, 7.0f, orb_col);
                DrawCircleLines((int)sp->x, (int)orb_y, 7.0f, ring_col);
            }
        }
    }

    // 4. Draw Floating Score Popups
    if (popups) {
        for (int i = 0; i < MAX_FLOATING_SCORES; i++) {
            const FloatingScore *fs = &popups->items[i];
            if (fs->active) {
                char buf[16];
                snprintf(buf, sizeof(buf), "+%d", fs->points);
                float alpha = (fs->lifetime < 0.25f) ? (fs->lifetime / 0.25f) : 1.0f;
                Color col = (fs->points >= 1000) ? Fade(GOLD, alpha) : (fs->points >= 500 ? Fade(YELLOW, alpha) : Fade(WHITE, alpha));
                DrawText(buf, (int)fs->x - 14, (int)fs->y, 14, col);
            }
        }
    }
}
#endif
