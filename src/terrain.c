#include "terrain.h"
#include "sonic_math.h"
#include <math.h>
#include <stddef.h>

void terrain_init(Terrain *terrain, float default_floor_y) {
    if (!terrain) return;
    terrain->default_floor_y = default_floor_y;
    terrain->segment_count = 0;
    terrain->wall_count = 0;
    terrain->loop.active = false;
}

void terrain_clear(Terrain *terrain) {
    if (!terrain) return;
    terrain->segment_count = 0;
    terrain->wall_count = 0;
    terrain->loop.active = false;
}

int terrain_add_platform(Terrain *terrain, float x1, float y1, float x2, float y2, int layer, bool thin_platform, SurfaceStyle style) {
    if (!terrain || terrain->segment_count >= MAX_TERRAIN_SEGMENTS) return -1;

    if (x1 > x2) {
        float tx = x1; float ty = y1;
        x1 = x2; y1 = y2;
        x2 = tx; y2 = ty;
    }

    int idx = terrain->segment_count++;
    TerrainSegment *seg = &terrain->segments[idx];
    seg->x1 = x1;
    seg->y1 = y1;
    seg->x2 = x2;
    seg->y2 = y2;
    seg->layer = layer;
    seg->active = true;
    seg->thin_platform = thin_platform;
    seg->surface_style = style;

    float dx = x2 - x1;
    float dy_elev = y1 - y2;
    float angle = 0.0f;
    if (dx > 0.0001f) {
        angle = rad_to_deg(atan2f(dy_elev, dx));
    }

    if (fabsf(angle) < 0.0001f) angle = 0.0f;
    else if (fabsf(angle - 30.0f) < 0.01f) angle = 30.0f;
    else if (fabsf(angle - 45.0f) < 0.01f) angle = 45.0f;
    else if (fabsf(angle - (-30.0f)) < 0.01f) angle = -30.0f;
    else if (fabsf(angle - (-45.0f)) < 0.01f) angle = -45.0f;

    seg->angle = angle;
    return idx;
}

void terrain_add_segment(Terrain *terrain, float x1, float y1, float x2, float y2, int layer) {
    terrain_add_platform(terrain, x1, y1, x2, y2, layer, false, SURFACE_SOLID);
}

void terrain_add_wall(Terrain *terrain, float x, float y_top, float y_bottom, int solid_direction, int layer) {
    if (!terrain || terrain->wall_count >= MAX_TERRAIN_WALLS) return;

    TerrainWall *wall = &terrain->walls[terrain->wall_count++];
    wall->x = x;
    wall->y_top = (y_top < y_bottom) ? y_top : y_bottom;
    wall->y_bottom = (y_top < y_bottom) ? y_bottom : y_top;
    wall->solid_direction = solid_direction;
    wall->layer = layer;
}

void terrain_set_loop(Terrain *terrain, float center_x, float center_y, float radius) {
    if (!terrain) return;
    TerrainLoop *loop = &terrain->loop;
    loop->center_x = center_x;
    loop->center_y = center_y;
    loop->radius = radius;
    loop->active = true;

    // Trigger A at 45°
    loop->trigger_a.type = 0;
    loop->trigger_a.trigger_angle = 45.0f;
    loop->trigger_a.x = center_x + radius * sonic_sin(45.0f);
    loop->trigger_a.y = center_y + radius * sonic_cos(45.0f);

    // Trigger B at 315°
    loop->trigger_b.type = 1;
    loop->trigger_b.trigger_angle = 315.0f;
    loop->trigger_b.x = center_x + radius * sonic_sin(315.0f);
    loop->trigger_b.y = center_y + radius * sonic_cos(315.0f);
}

bool terrain_has_loop(const Terrain *terrain) {
    return terrain && terrain->loop.active;
}

const TerrainLoop* terrain_get_loop(const Terrain *terrain) {
    if (!terrain || !terrain->loop.active) return NULL;
    return &terrain->loop;
}

void terrain_get_loop_point(const Terrain *terrain, float angle_deg, float half_height, float *out_x, float *out_y) {
    if (!terrain || !terrain->loop.active) return;
    float r = terrain->loop.radius - half_height;
    if (out_x) *out_x = terrain->loop.center_x + r * sonic_sin(angle_deg);
    if (out_y) *out_y = terrain->loop.center_y + r * sonic_cos(angle_deg);
}

void terrain_check_loop_triggers(const Terrain *terrain, float prev_angle, float current_angle, float ground_speed, int *inout_layer) {
    if (!terrain || !terrain->loop.active || !inout_layer) return;

    float trig_a = terrain->loop.trigger_a.trigger_angle; // 45.0f
    float trig_b = terrain->loop.trigger_b.trigger_angle; // 315.0f

    // Forward motion (ground_speed > 0)
    if (ground_speed > 0.0f) {
        // Crossing Trigger A (entering loop overpass)
        if (prev_angle < trig_a && current_angle >= trig_a && current_angle < 180.0f) {
            *inout_layer = 1;
        }
        // Crossing Trigger B (exiting loop overpass)
        if (prev_angle < trig_b && current_angle >= trig_b) {
            *inout_layer = 0;
        }
    }
    // Backward motion (ground_speed < 0)
    else if (ground_speed < 0.0f) {
        // Crossing Trigger B in reverse (entering loop backwards)
        if (prev_angle >= trig_b && current_angle < trig_b && current_angle > 180.0f) {
            *inout_layer = 1;
        }
        // Crossing Trigger A in reverse (exiting loop backwards)
        if (prev_angle >= trig_a && current_angle < trig_a) {
            *inout_layer = 0;
        }
    }
}

float terrain_get_ground_height(const Terrain *terrain, float x, float current_y, int layer, float *out_angle) {
    if (!terrain) {
        if (out_angle) *out_angle = 0.0f;
        return DEFAULT_FLOOR_Y;
    }

    if (terrain->segment_count == 0) {
        if (out_angle) *out_angle = 0.0f;
        return terrain->default_floor_y;
    }

    int best_seg = -1;
    float best_dist = 1e9f;

    for (int i = 0; i < terrain->segment_count; i++) {
        const TerrainSegment *seg = &terrain->segments[i];
        if (!seg->active) continue;
        if (layer != -1 && seg->layer != -1 && seg->layer != layer) {
            continue;
        }

        if (x >= seg->x1 - 0.001f && x <= seg->x2 + 0.001f) {
            float dx = seg->x2 - seg->x1;
            float t = (dx > 0.0001f) ? ((x - seg->x1) / dx) : 0.0f;
            if (t < 0.0f) t = 0.0f;
            if (t > 1.0f) t = 1.0f;

            float y = seg->y1 + t * (seg->y2 - seg->y1);
            if (seg->thin_platform && current_y > y + 10.0f) {
                continue;
            }
            float dist = fabsf(y - current_y);

            if (dist < best_dist) {
                best_dist = dist;
                best_seg = i;
            }
        }
    }

    if (best_seg >= 0) {
        const TerrainSegment *seg = &terrain->segments[best_seg];
        float dx = seg->x2 - seg->x1;
        float t = (dx > 0.0001f) ? ((x - seg->x1) / dx) : 0.0f;
        if (t < 0.0f) t = 0.0f;
        if (t > 1.0f) t = 1.0f;

        if (out_angle) *out_angle = seg->angle;
        return seg->y1 + t * (seg->y2 - seg->y1);
    }

    if (out_angle) *out_angle = 0.0f;
    return terrain->default_floor_y;
}

bool terrain_check_wall(const Terrain *terrain, float x, float y, float radius, int layer, float *out_pushback_x) {
    if (!terrain) return false;

    for (int i = 0; i < terrain->wall_count; i++) {
        const TerrainWall *w = &terrain->walls[i];
        if (layer != -1 && w->layer != -1 && w->layer != layer) {
            continue;
        }

        if (y + 19.0f >= w->y_top && y - 19.0f <= w->y_bottom) {
            if (w->solid_direction >= 0) {
                if (x <= w->x && (x + radius) >= w->x) {
                    if (out_pushback_x) *out_pushback_x = w->x - radius;
                    return true;
                }
            }

            if (w->solid_direction <= 0) {
                if (x >= w->x && (x - radius) <= w->x) {
                    if (out_pushback_x) *out_pushback_x = w->x + radius;
                    return true;
                }
            }
        }
    }

    return false;
}

void terrain_create_default_world(Terrain *terrain) {
    if (!terrain) return;
    terrain_clear(terrain);
    terrain->default_floor_y = DEFAULT_FLOOR_Y;

    // Segment 1: Starting flat floor
    terrain_add_segment(terrain, -2000.0f, 400.0f, 250.0f, 400.0f, 0);

    // Segment 2: 30° Uphill ramp
    float ramp_dx = 250.0f;
    float ramp_dy = ramp_dx * 0.577350269f; // tan(30°)
    terrain_add_segment(terrain, 250.0f, 400.0f, 250.0f + ramp_dx, 400.0f - ramp_dy, 0);

    // Segment 3: High plateau
    float plat_x1 = 250.0f + ramp_dx;
    float plat_y = 400.0f - ramp_dy;
    float plat_x2 = plat_x1 + 250.0f;
    terrain_add_segment(terrain, plat_x1, plat_y, plat_x2, plat_y, 0);

    // Segment 4: 30° Downhill ramp back to floor
    terrain_add_segment(terrain, plat_x2, plat_y, plat_x2 + ramp_dx, 400.0f, 0);

    // Segment 5: Approach to Loop
    float post_x1 = plat_x2 + ramp_dx;
    terrain_add_segment(terrain, post_x1, 400.0f, post_x1 + 300.0f, 400.0f, 0);

    // 360° Loop: Center X = post_x1 + 300 + 128 = post_x1 + 428, Center Y = 400 - 128 = 272, Radius = 128
    float loop_cx = post_x1 + 450.0f;
    float loop_r  = 128.0f;
    float loop_cy = 400.0f - loop_r;
    terrain_set_loop(terrain, loop_cx, loop_cy, loop_r);

    // Segment 6: Layer 0 underpass across the bottom of the loop
    terrain_add_segment(terrain, loop_cx - loop_r - 50.0f, 400.0f, loop_cx + loop_r + 50.0f, 400.0f, 0);

    // Segment 7: Flat floor after loop towards wall
    float loop_exit_x = loop_cx + loop_r + 50.0f;
    terrain_add_segment(terrain, loop_exit_x, 400.0f, loop_exit_x + 400.0f, 400.0f, 0);

    // Wall at loop_exit_x + 400.0f
    terrain_add_wall(terrain, loop_exit_x + 400.0f, 240.0f, 400.0f, 1, 0);

    // Segment 8: Floor beyond wall
    terrain_add_segment(terrain, loop_exit_x + 400.0f, 400.0f, loop_exit_x + 2500.0f, 400.0f, 0);
}

// Backward-compatibility wrappers
float terrain_get_height(const Terrain *terrain, float x, int layer) {
    float angle;
    return terrain_get_ground_height(terrain, x, 0.0f, layer, &angle);
}

float terrain_get_angle(const Terrain *terrain, float x, int layer) {
    float angle = 0.0f;
    terrain_get_ground_height(terrain, x, 0.0f, layer, &angle);
    return angle;
}

bool terrain_check_floor(const Terrain *terrain, float x, float y, int layer, float *out_floor_y, float *out_angle) {
    float angle = 0.0f;
    float floor_y = terrain_get_ground_height(terrain, x, y, layer, &angle);
    if (y >= floor_y) {
        if (out_floor_y) *out_floor_y = floor_y;
        if (out_angle) *out_angle = angle;
        return true;
    }
    return false;
}

#ifndef HEADLESS_TEST
#include "raylib.h"
#include "rlgl.h"
#include "tile_meta.h"
#include "biomes.h"

void terrain_draw(const Terrain *terrain, const BiomeData *biome, bool show_debug) {
    if (!terrain || !biome) return;

    Texture2D tileset_texture = biome->tileset;
    const float bottom_y = 800.0f;
    const float block_size = 48.0f;
    float time_sec = (float)GetTime();

    // 1. Rendering dei segmenti di terreno con tileset del bioma attivo
    for (int i = 0; i < terrain->segment_count; i++) {
        const TerrainSegment *s = &terrain->segments[i];
        if (!s->active) continue;
        float seg_w = s->x2 - s->x1;
        if (seg_w <= 0.0f) continue;

        // Piattaforma olografica traslucida (Stark Lab Cyan / UV)
        if (s->surface_style == SURFACE_HOLO_CYAN || s->surface_style == SURFACE_HOLO_UV) {
            Color holo_main = (s->surface_style == SURFACE_HOLO_UV)
                ? CLITERAL(Color){ 170, 85, 255, 255 }
                : CLITERAL(Color){ 0, 232, 255, 255 };
            Color holo_core = (s->surface_style == SURFACE_HOLO_UV)
                ? CLITERAL(Color){ 235, 195, 255, 255 }
                : CLITERAL(Color){ 195, 252, 255, 255 };
            float deck_h = 18.0f;

            if (fabsf(s->angle) < 0.1f || fabsf(s->y1 - s->y2) < 0.1f) {
                float y_top = s->y1;
                float pulse = 0.85f + 0.15f * sinf(time_sec * 6.0f + s->x1 * 0.01f);
                DrawRectangle((int)s->x1, (int)y_top, (int)seg_w, (int)deck_h, Fade(holo_main, 0.28f * pulse));
                // Animated scanlines inside holographic deck
                float scan_off = fmodf(time_sec * 40.0f, 16.0f);
                for (float hx = s->x1 + scan_off; hx < s->x2 - 4.0f; hx += 16.0f) {
                    DrawLine((int)hx, (int)(y_top + 2.0f), (int)(hx + 6.0f), (int)(y_top + deck_h - 2.0f), Fade(holo_core, 0.45f));
                }
                DrawRectangle((int)s->x1, (int)y_top, (int)seg_w, 3, holo_core);
                DrawRectangle((int)s->x1, (int)(y_top + 3), (int)seg_w, 2, holo_main);
                DrawRectangle((int)s->x1, (int)(y_top + deck_h - 2), (int)seg_w, 2, Fade(holo_main, 0.85f));
                // End emitter brackets
                DrawRectangle((int)s->x1 - 3, (int)y_top - 2, 7, (int)deck_h + 4, CLITERAL(Color){ 36, 44, 66, 255 });
                DrawRectangleLines((int)s->x1 - 3, (int)y_top - 2, 7, (int)deck_h + 4, holo_main);
                DrawRectangle((int)s->x2 - 4, (int)y_top - 2, 7, (int)deck_h + 4, CLITERAL(Color){ 36, 44, 66, 255 });
                DrawRectangleLines((int)s->x2 - 4, (int)y_top - 2, 7, (int)deck_h + 4, holo_main);
            } else {
                DrawLineEx((Vector2){ s->x1, s->y1 + 8.0f }, (Vector2){ s->x2, s->y2 + 8.0f }, 16.0f, Fade(holo_main, 0.35f));
                DrawLineEx((Vector2){ s->x1, s->y1 }, (Vector2){ s->x2, s->y2 }, 4.0f, holo_core);
                DrawLineEx((Vector2){ s->x1, s->y1 + 16.0f }, (Vector2){ s->x2, s->y2 + 16.0f }, 2.0f, Fade(holo_main, 0.85f));
            }
            continue;
        }

        // Segmento piatto orizzontale
        if (fabsf(s->angle) < 0.1f || fabsf(s->y1 - s->y2) < 0.1f) {
            float y_top = s->y1;
            float plat_h = s->thin_platform ? 30.0f : block_size;

            for (float bx = s->x1; bx < s->x2; bx += block_size) {
                float bw = ((bx + block_size) > s->x2) ? (s->x2 - bx) : block_size;
                int tile_idx = (int)(floorf(bx / block_size)) & 3;
                if (tile_idx < 0) tile_idx = -tile_idx & 3;

                // Blocco superficie
                Rectangle src_grass = TILE_GRASS_FLAT[tile_idx];
                src_grass.width = (bw / block_size) * TILE_NATIVE_SIZE;
                if (s->thin_platform) {
                    src_grass.height = (plat_h / block_size) * TILE_NATIVE_SIZE;
                }
                Rectangle dst_grass = { bx, y_top, bw, plat_h };
                DrawTexturePro(tileset_texture, src_grass, dst_grass, (Vector2){ 0, 0 }, 0.0f, WHITE);

                if (!s->thin_platform) {
                    // Riempimento sottosuolo fino al fondo
                    for (float by = y_top + block_size; by < bottom_y; by += block_size) {
                        float bh = ((by + block_size) > bottom_y) ? (bottom_y - by) : block_size;
                        int dirt_idx = (int)(floorf((bx + by) / block_size)) & 3;
                        if (dirt_idx < 0) dirt_idx = -dirt_idx & 3;

                        Rectangle src_dirt = TILE_DIRT_FILL[dirt_idx];
                        src_dirt.width = (bw / block_size) * TILE_NATIVE_SIZE;
                        src_dirt.height = (bh / block_size) * TILE_NATIVE_SIZE;

                        Rectangle dst_dirt = { bx, by, bw, bh };
                        DrawTexturePro(tileset_texture, src_dirt, dst_dirt, (Vector2){ 0, 0 }, 0.0f, WHITE);
                    }
                }
            }

            // Sleek metallic under-truss for suspended thin catwalks
            if (s->thin_platform) {
                float beam_y = y_top + plat_h;
                DrawRectangle((int)s->x1, (int)beam_y, (int)seg_w, 6, CLITERAL(Color){ 20, 26, 42, 255 });
                DrawLine((int)s->x1, (int)(beam_y + 6), (int)s->x2, (int)(beam_y + 6), biome->loop_inner_edge);
                for (float tx = s->x1; tx < s->x2 - 12.0f; tx += 24.0f) {
                    DrawLine((int)tx, (int)beam_y, (int)(tx + 12.0f), (int)(beam_y + 6), CLITERAL(Color){ 70, 90, 120, 255 });
                    DrawLine((int)(tx + 12.0f), (int)(beam_y + 6), (int)(tx + 24.0f), (int)beam_y, CLITERAL(Color){ 70, 90, 120, 255 });
                }
            }
        }
        // Rampa inclinata (deck continuo senza seghettatura)
        else {
            float dx = s->x2 - s->x1;
            float step = 16.0f;
            Color deck_dark = biome->loop_track_color2;
            for (float bx = s->x1; bx < s->x2; bx += step) {
                float bw = ((bx + step) > s->x2) ? (s->x2 - bx) : step;
                float t0 = (bx - s->x1) / dx;
                float t1 = (bx + bw - s->x1) / dx;
                float y0 = s->y1 + t0 * (s->y2 - s->y1);
                float y1 = s->y1 + t1 * (s->y2 - s->y1);
                float y_fill_top = (y0 > y1) ? y0 : y1;

                // Small triangle bridging step slope smoothly under deck
                if (y0 < y1) {
                    DrawTriangle((Vector2){ bx, y0 }, (Vector2){ bx, y1 }, (Vector2){ bx + bw, y1 }, deck_dark);
                } else if (y1 < y0) {
                    DrawTriangle((Vector2){ bx + bw, y1 }, (Vector2){ bx, y0 }, (Vector2){ bx + bw, y0 }, deck_dark);
                }

                // Sottosuolo
                for (float by = y_fill_top; by < bottom_y; by += block_size) {
                    float bh = ((by + block_size) > bottom_y) ? (bottom_y - by) : block_size;
                    int dirt_idx = (int)(floorf((bx + by) / block_size)) & 3;
                    if (dirt_idx < 0) dirt_idx = -dirt_idx & 3;

                    Rectangle src_dirt = TILE_DIRT_FILL[dirt_idx];
                    src_dirt.width = (bw / block_size) * TILE_NATIVE_SIZE;
                    src_dirt.height = (bh / block_size) * TILE_NATIVE_SIZE;
                    Rectangle dst_dirt = { bx, by, bw, bh };
                    DrawTexturePro(tileset_texture, src_dirt, dst_dirt, (Vector2){ 0, 0 }, 0.0f, WHITE);
                }
            }

            // Bordo strutturale e binario luminoso continuo lungo la rampa
            DrawLineEx((Vector2){ s->x1, s->y1 + 7.0f }, (Vector2){ s->x2, s->y2 + 7.0f }, 14.0f, deck_dark);
            DrawLineEx((Vector2){ s->x1, s->y1 + 11.0f }, (Vector2){ s->x2, s->y2 + 11.0f }, 3.0f, biome->loop_outer_edge);
            DrawLineEx((Vector2){ s->x1, s->y1 + 2.0f }, (Vector2){ s->x2, s->y2 + 2.0f }, 5.0f, biome->loop_inner_edge);
            DrawLineEx((Vector2){ s->x1, s->y1 + 1.0f }, (Vector2){ s->x2, s->y2 + 1.0f }, 2.0f, biome->loop_inner_glow);
        }
    }

    // 2. Rendering Gauntlet Loop a 360° (Scacchiera circolare radiale + Pista interna tematica)
    if (terrain_has_loop(terrain)) {
        const TerrainLoop *loop = terrain_get_loop(terrain);
        Vector2 center = { loop->center_x, loop->center_y };
        float r = loop->radius;
        float r_inner = r - 2.0f;
        float r_outer = r + 26.0f;

        const int num_sectors = 64;
        const Color col_track1 = biome->loop_track_color1;
        const Color col_track2 = biome->loop_track_color2;

        for (int i = 0; i < num_sectors; i++) {
            float a1 = (float)i * (360.0f / (float)num_sectors);
            float a2 = (float)(i + 1) * (360.0f / (float)num_sectors);
            Color sec_col = ((i & 1) == 0) ? col_track1 : col_track2;

            float rad1 = a1 * DEG2RAD;
            float rad2 = a2 * DEG2RAD;

            Vector2 p1 = { center.x + r_inner * sinf(rad1), center.y + r_inner * cosf(rad1) };
            Vector2 p2 = { center.x + r_outer * sinf(rad1), center.y + r_outer * cosf(rad1) };
            Vector2 p3 = { center.x + r_outer * sinf(rad2), center.y + r_outer * cosf(rad2) };
            Vector2 p4 = { center.x + r_inner * sinf(rad2), center.y + r_inner * cosf(rad2) };

            DrawTriangle(p1, p2, p3, sec_col);
            DrawTriangle(p1, p3, p4, sec_col);
        }

        // Bordo tematico lungo l'anello interno (pista di aderenza di Sonic)
        DrawRing(center, r - 5.0f, r, 0.0f, 360.0f, 64, biome->loop_inner_edge);
        DrawRing(center, r - 2.0f, r, 0.0f, 360.0f, 64, biome->loop_inner_glow);

        // Bordo esterno del loop
        DrawRing(center, r_outer - 2.0f, r_outer, 0.0f, 360.0f, 64, biome->loop_outer_edge);

        // Directional photonic light nodes along loop track
        int pulse_idx = ((int)(time_sec * 10.0f)) % 12;
        for (int c = 0; c < 12; c++) {
            float ang = (float)c * 30.0f * DEG2RAD;
            float cr = r + 13.0f;
            float cx = center.x + cr * sinf(ang);
            float cy = center.y + cr * cosf(ang);
            Color ccol = (c == pulse_idx) ? WHITE : ((c % 2 == 0) ? biome->loop_inner_edge : biome->loop_outer_edge);
            DrawCircle((int)cx, (int)cy, (c == pulse_idx) ? 4.5f : 2.8f, Fade(ccol, (c == pulse_idx) ? 0.95f : 0.70f));
        }

        // Layer 0 Underpass: tunnel alla base del loop che attraversa orizzontalmente
        float underpass_w = 48.0f;
        Rectangle underpass_box = {
            loop->center_x - underpass_w,
            loop->center_y + r - 22.0f,
            underpass_w * 2.0f,
            26.0f
        };
        DrawRectangleRec(underpass_box, biome->loop_underpass_bg);
        DrawRectangleLinesEx(underpass_box, 2.0f, biome->loop_underpass_line);

        if (show_debug) {
            DrawText("UNDERPASS (LAYER 0)", (int)(loop->center_x - 62), (int)(loop->center_y + r - 8.0f), 10, biome->loop_underpass_line);
            DrawText("OVERPASS 360 (LAYER 1)", (int)(loop->center_x - 70), (int)(loop->center_y - r - 22.0f), 11, biome->loop_outer_edge);

            float ta_x = loop->center_x + r * sonic_sin(45.0f);
            float ta_y = loop->center_y + r * sonic_cos(45.0f);
            DrawCircle((int)ta_x, (int)ta_y, 6.0f, biome->trigger_a_color);
            DrawCircle((int)ta_x, (int)ta_y, 3.0f, WHITE);
            DrawLineEx((Vector2){ ta_x - 14, ta_y - 14 }, (Vector2){ ta_x + 14, ta_y + 14 }, 3.5f, biome->trigger_a_color);
            DrawText("TRIGGER A [Layer 1]", (int)(ta_x + 10), (int)(ta_y - 14), 11, biome->trigger_a_color);

            float tb_x = loop->center_x + r * sonic_sin(315.0f);
            float tb_y = loop->center_y + r * sonic_cos(315.0f);
            DrawCircle((int)tb_x, (int)tb_y, 6.0f, biome->trigger_b_color);
            DrawCircle((int)tb_x, (int)tb_y, 3.0f, WHITE);
            DrawLineEx((Vector2){ tb_x - 14, tb_y + 14 }, (Vector2){ tb_x + 14, tb_y - 14 }, 3.5f, biome->trigger_b_color);
            DrawText("TRIGGER B [Layer 0]", (int)(tb_x - 120), (int)(tb_y - 14), 11, biome->trigger_b_color);
        }
    }

    // 3. Rendering Pareti verticali con texture rocciosa / muro
    for (int i = 0; i < terrain->wall_count; i++) {
        const TerrainWall *w = &terrain->walls[i];
        float wall_h = w->y_bottom - w->y_top;
        if (wall_h <= 0.0f) continue;

        float wall_thick = 24.0f;
        float wx = w->x - wall_thick * 0.5f;

        for (float wy = w->y_top; wy < w->y_bottom; wy += block_size) {
            float bh = ((wy + block_size) > w->y_bottom) ? (w->y_bottom - wy) : block_size;
            Rectangle src_wall = TILE_WALL_VERTICAL;
            src_wall.height = (bh / block_size) * TILE_NATIVE_SIZE;
            Rectangle dst_wall = { wx, wy, wall_thick, bh };
            DrawTexturePro(tileset_texture, src_wall, dst_wall, (Vector2){ 0, 0 }, 0.0f, WHITE);
        }

        DrawRectangleLinesEx((Rectangle){ wx, w->y_top, wall_thick, wall_h }, 2.0f, biome->loop_outer_edge);
    }
}
#endif
