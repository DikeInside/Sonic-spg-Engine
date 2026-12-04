#include "lab_gimmicks.h"
#include "level.h"
#include "physics_constants.h"
#include "audio_manager.h"
#include "enemies.h"
#include <math.h>
#include <string.h>

void lab_gimmicks_init(LabGimmickSet *set) {
    if (!set) return;
    memset(set, 0, sizeof(LabGimmickSet));
}

int lab_gimmicks_add_holo_platform(
    LabGimmickSet *set,
    Terrain *terrain,
    float x1,
    float x2,
    float y,
    float emitter_y,
    bool is_phasing,
    bool uv_variant,
    float initial_phase
) {
    if (!set || !terrain || set->holo_count >= MAX_HOLO_PLATFORMS) return -1;
    int seg_idx = terrain_add_platform(
        terrain, x1, y, x2, y, 0, true,
        uv_variant ? SURFACE_HOLO_UV : SURFACE_HOLO_CYAN
    );
    if (seg_idx < 0) return -1;

    int idx = set->holo_count++;
    HoloPlatform *hp = &set->holo_platforms[idx];
    hp->x1 = (x1 < x2) ? x1 : x2;
    hp->x2 = (x1 < x2) ? x2 : x1;
    hp->y = y;
    hp->emitter_y = emitter_y;
    hp->terrain_seg_idx = seg_idx;
    hp->is_phasing = is_phasing;
    hp->uv_variant = uv_variant;
    hp->solid_dur = 3.0f;
    hp->warn_dur = 0.7f;
    hp->off_dur = 1.3f;
    hp->phase_timer = initial_phase;
    hp->state = HOLO_SOLID;
    return idx;
}

void lab_gimmicks_add_uv_boost(LabGimmickSet *set, float x, float y, float width, int direction) {
    if (!set || set->boost_count >= MAX_UV_BOOSTS) return;
    UVBoostPad *pad = &set->uv_boosts[set->boost_count++];
    pad->x = x;
    pad->y = y;
    pad->width = width;
    pad->direction = (direction >= 0) ? 1 : -1;
    pad->anim_timer = 0.0f;
    pad->cooldown = 0.0f;
}

void lab_gimmicks_add_uv_lamp(
    LabGimmickSet *set,
    float x,
    float y_top,
    float y_bottom,
    float width,
    bool is_hazard_laser,
    float initial_phase
) {
    if (!set || set->lamp_count >= MAX_UV_LAMPS) return;
    UVLampBeam *lamp = &set->uv_lamps[set->lamp_count++];
    lamp->x = x;
    lamp->y_top = y_top;
    lamp->y_bottom = y_bottom;
    lamp->width = width;
    lamp->is_hazard_laser = is_hazard_laser;
    lamp->off_dur = 2.2f;
    lamp->charge_dur = 0.8f;
    lamp->active_dur = 1.6f;
    lamp->cycle_timer = initial_phase;
    lamp->state = is_hazard_laser ? 0 : 2;
}

void lab_gimmicks_add_prop(LabGimmickSet *set, LabPropType type, float x, float y, float scale, float phase) {
    if (!set || set->prop_count >= MAX_LAB_PROPS) return;
    LabProp *p = &set->props[set->prop_count++];
    p->type = type;
    p->x = x;
    p->y = y;
    p->scale = scale;
    p->phase = phase;
}

void lab_gimmicks_update(LabGimmickSet *set, Terrain *terrain, Player *player, Level *level, float dt) {
    if (!set) return;

    // 1. Phasing Holographic Platforms
    for (int i = 0; i < set->holo_count; i++) {
        HoloPlatform *hp = &set->holo_platforms[i];
        if (!hp->is_phasing) continue;

        float total_cycle = hp->solid_dur + hp->warn_dur + hp->off_dur;
        hp->phase_timer = fmodf(hp->phase_timer + dt, total_cycle);
        if (hp->phase_timer < 0.0f) hp->phase_timer += total_cycle;

        HoloState prev_state = hp->state;
        if (hp->phase_timer < hp->solid_dur) {
            hp->state = HOLO_SOLID;
        } else if (hp->phase_timer < hp->solid_dur + hp->warn_dur) {
            hp->state = HOLO_WARN;
        } else {
            hp->state = HOLO_OFF;
        }

        if (terrain && hp->terrain_seg_idx >= 0 && hp->terrain_seg_idx < terrain->segment_count) {
            bool should_be_active = (hp->state != HOLO_OFF);
            terrain->segments[hp->terrain_seg_idx].active = should_be_active;

            if (prev_state != HOLO_OFF && hp->state == HOLO_OFF && player) {
                float feet_y = player->y + player_get_half_height(player);
                if (player->grounded && !player->on_loop &&
                    player->x >= hp->x1 - 12.0f && player->x <= hp->x2 + 12.0f &&
                    fabsf(feet_y - hp->y) <= 18.0f) {
                    player->grounded = false;
                    player->jumping = false;
                }
            }
            if (prev_state == HOLO_OFF && hp->state == HOLO_SOLID && player) {
                float cx = 0.5f * (hp->x1 + hp->x2);
                if (fabsf(player->x - cx) < 620.0f) {
                    audio_manager_play_sfx(SFX_HOLO_TOGGLE);
                }
            }
        }
    }

    // 2. UV Photonic Boost Pads
    for (int i = 0; i < set->boost_count; i++) {
        UVBoostPad *pad = &set->uv_boosts[i];
        pad->anim_timer += dt * 8.0f;
        if (pad->cooldown > 0.0f) {
            pad->cooldown -= dt;
            if (pad->cooldown < 0.0f) pad->cooldown = 0.0f;
        }
        if (!player) continue;

        float half_w = pad->width * 0.5f;
        float feet_y = player->y + player_get_half_height(player);
        if (player->x >= pad->x - half_w && player->x <= pad->x + half_w &&
            fabsf(feet_y - pad->y) <= 28.0f) {
            float target_spd = (float)pad->direction * UV_BOOST_SPEED;
            if ((pad->direction > 0 && player->ground_speed < target_spd) ||
                (pad->direction < 0 && player->ground_speed > target_spd) ||
                !player->grounded) {
                player->ground_speed = target_spd;
                player->vx = target_spd;
                player->facing_right = (pad->direction > 0);
                player->uv_surge_timer = 1.5f;
            }
            if (pad->cooldown <= 0.0f) {
                audio_manager_play_sfx(SFX_UV_BOOST);
                pad->cooldown = 0.35f;
            }
        }
    }

    // 3. UV Lamp Cones & Laser Containment Gates
    for (int i = 0; i < set->lamp_count; i++) {
        UVLampBeam *lamp = &set->uv_lamps[i];
        if (!lamp->is_hazard_laser) {
            lamp->cycle_timer += dt;
            lamp->state = 2;
            if (player &&
                fabsf(player->x - lamp->x) < lamp->width * 0.55f &&
                player->y >= lamp->y_top && player->y <= lamp->y_bottom) {
                if (player->uv_surge_timer < 0.25f) {
                    player->uv_surge_timer = 0.25f;
                }
            }
            continue;
        }

        float total = lamp->off_dur + lamp->charge_dur + lamp->active_dur;
        lamp->cycle_timer = fmodf(lamp->cycle_timer + dt, total);
        if (lamp->cycle_timer < 0.0f) lamp->cycle_timer += total;

        if (lamp->cycle_timer < lamp->off_dur) {
            lamp->state = 0;
        } else if (lamp->cycle_timer < lamp->off_dur + lamp->charge_dur) {
            lamp->state = 1;
        } else {
            lamp->state = 2;
        }

        if (lamp->state == 2 && player && player->invuln_timer <= 0.0f) {
            float pw = player_get_half_width(player);
            float ph = player_get_half_height(player);
            float beam_half = 8.0f;
            if (player->x + pw >= lamp->x - beam_half &&
                player->x - pw <= lamp->x + beam_half &&
                player->y + ph >= lamp->y_top + 12.0f &&
                player->y - ph <= lamp->y_bottom) {
                audio_manager_play_sfx(SFX_SPIKE);
                player->grounded = false;
                player->jumping = false;
                player->rolling = false;
                player->on_loop = false;
                player->dropdash_charging = false;
                player->dropdash_ready = false;
                player->vy = -4.0f;
                player->vx = player->facing_right ? -3.0f : 3.0f;
                player->ground_speed = player->vx;
                player->invuln_timer = 2.0f;

                if (level) {
                    if (level->rings > 0) {
                        int count = (level->rings > 16) ? 16 : level->rings;
                        enemies_scatter_rings(&level->enemies, player->x, player->y, count);
                        level->rings = 0;
                    } else {
                        player_init(player, level->spawn_x, level->spawn_y);
                    }
                }
            }
        }
    }
}

#ifndef HEADLESS_TEST

static Texture2D s_props_texture = { 0 };
static bool s_props_loaded = false;

void lab_gimmicks_load_assets(void) {
    if (s_props_loaded) return;
    if (FileExists("assets/sprites/industrial_light_props.png")) {
        s_props_texture = LoadTexture("assets/sprites/industrial_light_props.png");
        SetTextureFilter(s_props_texture, TEXTURE_FILTER_POINT);
        s_props_loaded = true;
    }
}

void lab_gimmicks_unload_assets(void) {
    if (s_props_loaded) {
        UnloadTexture(s_props_texture);
        s_props_loaded = false;
    }
}

Texture2D lab_gimmicks_get_props_texture(void) {
    return s_props_texture;
}

void lab_gimmicks_draw_background_props(const LabGimmickSet *set) {
    if (!set) return;
    float t = (float)GetTime();

    Color holo_cyan = CLITERAL(Color){ 0, 232, 255, 255 };
    Color holo_uv   = CLITERAL(Color){ 165, 90, 255, 255 };
    Color steel     = CLITERAL(Color){ 28, 34, 54, 255 };

    for (int i = 0; i < set->prop_count; i++) {
        const LabProp *p = &set->props[i];
        float sc = p->scale;
        float bob = sinf(t * 2.2f + p->phase) * 5.0f;

        if (p->type == PROP_HOLO_ARMOR) {
            // Stark-style holographic exosuit wireframe projection display
            float bw = 116.0f * sc;
            float bh = 148.0f * sc;
            float bx = p->x - bw * 0.5f;
            float by = p->y - bh + bob * 0.4f;

            // Projector base pedestal
            DrawRectangle((int)(p->x - 36.0f * sc), (int)(p->y - 12.0f), (int)(72.0f * sc), 12, steel);
            DrawRectangleLines((int)(p->x - 36.0f * sc), (int)(p->y - 12.0f), (int)(72.0f * sc), 12, holo_cyan);
            // Holographic projection screen
            DrawRectangle((int)bx, (int)by, (int)bw, (int)(bh - 16.0f), Fade(holo_cyan, 0.14f));
            DrawRectangleLines((int)bx, (int)by, (int)bw, (int)(bh - 16.0f), Fade(holo_cyan, 0.65f));
            // Stylized wireframe suit torso + helmet + arc core
            float cx = p->x;
            float cy = by + (bh - 16.0f) * 0.46f;
            DrawCircleLines((int)cx, (int)(cy - 34.0f * sc), 13.0f * sc, Fade(holo_cyan, 0.85f));
            DrawRectangleLines((int)(cx - 22.0f * sc), (int)(cy - 18.0f * sc), (int)(44.0f * sc), (int)(46.0f * sc), Fade(holo_cyan, 0.85f));
            DrawCircle((int)cx, (int)(cy - 4.0f * sc), 7.0f * sc, Fade(WHITE, 0.85f));
            DrawCircleLines((int)cx, (int)(cy - 4.0f * sc), 10.0f * sc, holo_uv);
            // Scanline sweep
            float scan_y = by + fmodf(t * 48.0f + p->phase * 20.0f, bh - 20.0f);
            DrawLine((int)bx + 2, (int)scan_y, (int)(bx + bw - 2), (int)scan_y, Fade(WHITE, 0.55f));
        }
        else if (p->type == PROP_HOLO_TORUS) {
            // Rotating 3D-style holographic torus / ring reactor schematic
            float cx = p->x;
            float cy = p->y - 68.0f * sc + bob;
            float r_outer = 42.0f * sc;
            DrawTriangle(
                (Vector2){ p->x - 24.0f * sc, p->y },
                (Vector2){ p->x + 24.0f * sc, p->y },
                (Vector2){ cx, cy + r_outer * 0.5f },
                Fade(holo_cyan, 0.14f)
            );
            DrawCircleLines((int)cx, (int)cy, r_outer, Fade(holo_cyan, 0.75f));
            float rx = fabsf(cosf(t * 1.8f + p->phase)) * r_outer;
            if (rx < 6.0f) rx = 6.0f;
            DrawEllipseLines((int)cx, (int)cy, rx, r_outer, Fade(WHITE, 0.85f));
            DrawEllipseLines((int)cx, (int)cy, r_outer, rx * 0.7f + 6.0f, Fade(holo_uv, 0.80f));
            DrawCircle((int)cx, (int)cy, 9.0f * sc, Fade(holo_cyan, 0.65f));
            DrawRectangle((int)(p->x - 22.0f * sc), (int)(p->y - 8.0f), (int)(44.0f * sc), 8, steel);
        }
        else if (p->type == PROP_DATA_MONITOR) {
            float mw = 82.0f * sc;
            float mh = 46.0f * sc;
            float mx = p->x - mw * 0.5f;
            float my = p->y - mh - 14.0f;
            DrawRectangle((int)(mx - 3), (int)(my - 3), (int)(mw + 6), (int)(mh + 6), steel);
            DrawRectangle((int)mx, (int)my, (int)mw, (int)mh, Fade(CLITERAL(Color){ 6, 20, 42, 255 }, 0.85f));
            DrawRectangleLinesEx((Rectangle){ mx, my, mw, mh }, 1.5f, Fade(holo_cyan, 0.85f));
            // Subtle telemetry bars + glowing wave
            for (int row = 8; row < (int)mh - 6; row += 10) {
                DrawLine((int)(mx + 4), (int)(my + row), (int)(mx + mw - 4), (int)(my + row), Fade(holo_cyan, 0.15f));
            }
            for (int x = 4; x < (int)mw - 8; x += 5) {
                float y1 = my + mh * 0.55f + sinf(t * 5.0f + x * 0.16f + p->phase) * (mh * 0.24f);
                float y2 = my + mh * 0.55f + sinf(t * 5.0f + (x + 5) * 0.16f + p->phase) * (mh * 0.24f);
                DrawLine((int)(mx + x), (int)y1, (int)(mx + x + 5), (int)y2, holo_cyan);
            }
            // Stand & base flange
            DrawRectangle((int)(p->x - 4.0f), (int)(my + mh + 3), 8, 11, steel);
            DrawRectangle((int)(p->x - 14.0f), (int)(p->y - 4.0f), 28, 4, CLITERAL(Color){ 50, 62, 92, 255 });
        }
        else if (p->type == PROP_UV_POD) {
            float pw = 40.0f * sc;
            float ph = 110.0f * sc;
            float px = p->x - pw * 0.5f;
            float py = p->y - ph;
            DrawRectangle((int)px, (int)py, (int)pw, (int)ph, Fade(holo_uv, 0.24f));
            DrawRectangleLinesEx((Rectangle){ px, py, pw, ph }, 2.0f, holo_uv);
            DrawRectangle((int)(px - 4), (int)py, (int)(pw + 8), 10, steel);
            DrawRectangle((int)(px - 4), (int)(p->y - 10), (int)(pw + 8), 10, steel);
            // Floating UV energy orb inside cylinder
            float orb_y = py + ph * 0.5f + sinf(t * 3.0f + p->phase) * (ph * 0.25f);
            DrawCircle((int)p->x, (int)orb_y, 8.0f * sc, Fade(holo_uv, 0.75f));
            DrawCircle((int)p->x, (int)orb_y, 4.0f * sc, WHITE);
        }
        else if (p->type == PROP_GANTRY_CRANE) {
            // Ceiling articulated robotic arm
            float sway = sinf(t * 1.4f + p->phase) * 18.0f;
            Vector2 p0 = { p->x, p->y };
            Vector2 p1 = { p->x + sway * 0.6f, p->y + 62.0f * sc };
            Vector2 p2 = { p->x + sway * 1.2f, p->y + 110.0f * sc };
            DrawRectangle((int)(p->x - 16), (int)(p->y - 8), 32, 12, steel);
            DrawLineEx(p0, p1, 8.0f * sc, CLITERAL(Color){ 48, 58, 84, 255 });
            DrawLineEx(p1, p2, 6.0f * sc, CLITERAL(Color){ 210, 155, 35, 255 });
            DrawCircle((int)p1.x, (int)p1.y, 6.0f * sc, holo_cyan);
            DrawCircle((int)p2.x, (int)p2.y, 5.0f * sc, holo_uv);
        }
    }
}

void lab_gimmicks_draw_foreground(const LabGimmickSet *set) {
    if (!set) return;
    float t = (float)GetTime();

    Color holo_cyan = CLITERAL(Color){ 0, 232, 255, 255 };
    Color holo_uv   = CLITERAL(Color){ 170, 85, 255, 255 };

    // 1. Holo Platform emitters, cones & ghost outlines
    for (int i = 0; i < set->holo_count; i++) {
        const HoloPlatform *hp = &set->holo_platforms[i];
        Color col = hp->uv_variant ? holo_uv : holo_cyan;
        float cx = 0.5f * (hp->x1 + hp->x2);

        // Draw holographic projector pedestal sprite at emitter_y if loaded
        if (s_props_loaded) {
            Rectangle src = { 0.0f, 0.0f, 128.0f, 128.0f };
            Rectangle dst = { cx - 22.0f, hp->emitter_y - 40.0f, 44.0f, 44.0f };
            DrawTexturePro(s_props_texture, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
        } else {
            DrawRectangle((int)(cx - 16.0f), (int)(hp->emitter_y - 12.0f), 32, 12, DARKGRAY);
        }

        if (hp->state != HOLO_OFF) {
            float alpha = (hp->state == HOLO_WARN)
                ? ((((int)(t * 18.0f)) & 1) ? 0.24f : 0.06f)
                : 0.16f;
            DrawTriangle(
                (Vector2){ cx - 10.0f, hp->emitter_y - 24.0f },
                (Vector2){ cx + 10.0f, hp->emitter_y - 24.0f },
                (Vector2){ hp->x2, hp->y + 18.0f },
                Fade(col, alpha)
            );
            DrawTriangle(
                (Vector2){ cx - 10.0f, hp->emitter_y - 24.0f },
                (Vector2){ hp->x2, hp->y + 18.0f },
                (Vector2){ hp->x1, hp->y + 18.0f },
                Fade(col, alpha)
            );

            if (hp->state == HOLO_WARN && (((int)(t * 18.0f)) & 1)) {
                DrawRectangleLinesEx(
                    (Rectangle){ hp->x1, hp->y, hp->x2 - hp->x1, 18.0f },
                    2.5f, WHITE
                );
            }
        } else {
            // Faint wireframe ghost indicating where platform will re-appear
            for (float gx = hp->x1; gx < hp->x2 - 8.0f; gx += 16.0f) {
                DrawLine((int)gx, (int)hp->y, (int)(gx + 8.0f), (int)hp->y, Fade(col, 0.35f));
                DrawLine((int)gx, (int)(hp->y + 16.0f), (int)(gx + 8.0f), (int)(hp->y + 16.0f), Fade(col, 0.25f));
            }
            DrawRectangle((int)hp->x1, (int)hp->y, 4, 18, Fade(col, 0.55f));
            DrawRectangle((int)(hp->x2 - 4.0f), (int)hp->y, 4, 18, Fade(col, 0.55f));
        }
    }

    // 2. UV Photonic Boost Pads
    for (int i = 0; i < set->boost_count; i++) {
        const UVBoostPad *pad = &set->uv_boosts[i];
        float px = pad->x - pad->width * 0.5f;
        float py = pad->y - 10.0f;

        DrawRectangle((int)px, (int)py, (int)pad->width, 10, CLITERAL(Color){ 20, 24, 42, 255 });
        DrawRectangleLinesEx((Rectangle){ px, py, pad->width, 10.0f }, 1.5f, holo_cyan);
        DrawRectangle((int)px, (int)(py - 12.0f), (int)pad->width, 12, Fade(holo_uv, 0.18f));

        float scroll = fmodf(pad->anim_timer * 14.0f, 18.0f);
        for (float cx = px + 8.0f; cx < px + pad->width - 10.0f; cx += 18.0f) {
            float ax = (pad->direction > 0) ? (cx + scroll) : (cx + 18.0f - scroll);
            if (ax < px + 4.0f || ax > px + pad->width - 6.0f) continue;
            if (pad->direction > 0) {
                DrawLine((int)(ax - 5), (int)(py + 2), (int)(ax + 3), (int)(py + 5), holo_cyan);
                DrawLine((int)(ax + 3), (int)(py + 5), (int)(ax - 5), (int)(py + 8), WHITE);
            } else {
                DrawLine((int)(ax + 5), (int)(py + 2), (int)(ax - 3), (int)(py + 5), holo_cyan);
                DrawLine((int)(ax - 3), (int)(py + 5), (int)(ax + 5), (int)(py + 8), WHITE);
            }
        }
    }

    // 3. UV Lamp Cones & Laser Containment Gates
    for (int i = 0; i < set->lamp_count; i++) {
        const UVLampBeam *lamp = &set->uv_lamps[i];

        if (!lamp->is_hazard_laser) {
            // Ambient UV Curing Cone
            float hw_top = lamp->width * 0.30f;
            float hw_bot = lamp->width * 0.65f;
            Color cone_col = Fade(holo_uv, 0.16f + 0.04f * sinf(t * 2.5f + lamp->x * 0.01f));
            DrawTriangle(
                (Vector2){ lamp->x - hw_top, lamp->y_top + 18.0f },
                (Vector2){ lamp->x - hw_bot, lamp->y_bottom },
                (Vector2){ lamp->x + hw_bot, lamp->y_bottom },
                cone_col
            );
            DrawTriangle(
                (Vector2){ lamp->x - hw_top, lamp->y_top + 18.0f },
                (Vector2){ lamp->x + hw_bot, lamp->y_bottom },
                (Vector2){ lamp->x + hw_top, lamp->y_top + 18.0f },
                cone_col
            );
            // Floating UV dust motes
            for (int m = 0; m < 4; m++) {
                float frac = fmodf(t * 0.35f + m * 0.25f + lamp->x * 0.002f, 1.0f);
                float my = lamp->y_top + 24.0f + frac * (lamp->y_bottom - lamp->y_top - 28.0f);
                float mx = lamp->x + sinf(t * 3.0f + m * 1.7f) * hw_top;
                DrawCircle((int)mx, (int)my, 2.0f, Fade(CLITERAL(Color){ 220, 180, 255, 255 }, 0.70f));
            }
        } else {
            // Laser containment emitter base
            DrawRectangle((int)(lamp->x - 14.0f), (int)(lamp->y_bottom - 8.0f), 28, 8, CLITERAL(Color){ 34, 38, 58, 255 });
            DrawRectangleLines((int)(lamp->x - 14.0f), (int)(lamp->y_bottom - 8.0f), 28, 8, holo_uv);

            if (lamp->state == 1) {
                // Warning charge line
                if (((int)(t * 16.0f)) & 1) {
                    DrawLine((int)lamp->x, (int)(lamp->y_top + 16.0f), (int)lamp->x, (int)(lamp->y_bottom - 8.0f), Fade(holo_uv, 0.85f));
                }
                DrawCircle((int)lamp->x, (int)(lamp->y_top + 16.0f), 6.0f, Fade(WHITE, 0.85f));
            } else if (lamp->state == 2) {
                // Active intense UV plasma laser beam
                float y1 = lamp->y_top + 16.0f;
                float y2 = lamp->y_bottom - 8.0f;
                DrawLineEx((Vector2){ lamp->x, y1 }, (Vector2){ lamp->x, y2 }, 12.0f, Fade(holo_uv, 0.38f));
                DrawLineEx((Vector2){ lamp->x, y1 }, (Vector2){ lamp->x, y2 }, 6.0f, CLITERAL(Color){ 210, 120, 255, 255 });
                DrawLineEx((Vector2){ lamp->x, y1 }, (Vector2){ lamp->x, y2 }, 2.5f, WHITE);
                DrawCircle((int)lamp->x, (int)y2, 8.0f + 2.0f * sinf(t * 24.0f), Fade(WHITE, 0.75f));
            }
        }

        // Draw overhead UV Lamp Bank sprite
        if (s_props_loaded) {
            Rectangle src = { 128.0f, 0.0f, 128.0f, 128.0f };
            Rectangle dst = { lamp->x - 28.0f, lamp->y_top - 12.0f, 56.0f, 38.0f };
            DrawTexturePro(s_props_texture, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
        } else {
            DrawRectangle((int)(lamp->x - 24.0f), (int)lamp->y_top, 48, 16, DARKGRAY);
        }
    }
}

#endif // HEADLESS_TEST
