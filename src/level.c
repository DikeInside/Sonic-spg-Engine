#include "level.h"
#include "audio_manager.h"
#include "sonic_math.h"
#include "physics_constants.h"
#include <stdio.h>
#include <math.h>

static void add_ring(Level *lvl, float x, float y) {
    if (lvl->ring_count >= MAX_LEVEL_RINGS) return;
    Ring *r = &lvl->rings[lvl->ring_count++];
    r->x = x;
    r->y = y;
    r->collected = false;
    r->anim_timer = (float)(lvl->ring_count % 4) * 0.02f;
    r->anim_frame = lvl->ring_count % 4;
}

void level_init(Level *lvl, LevelId id) {
    if (!lvl) return;
    lvl->id = id;
    lvl->ring_count = 0;
    lvl->rings_collected = 0;
    lvl->score = 0;
    lvl->level_time = 0.0f;
    lvl->completed = false;
    lvl->finish_timer = 0.0f;

    if (id == LEVEL_GREEN_COAST_ACT_1) {
        lvl->name = "Green Coast Act 1";
        lvl->start_x = 100.0f;
        lvl->start_y = 381.0f - PLAYER_HALF_HEIGHT; // 362.0f

        terrain_clear(&lvl->terrain);
        lvl->terrain.default_floor_y = 428.0f;

        // ====================================================================
        // AREA 1 (Start & Run): X = 0..700 (Pavimento piano a Y = 381.0f)
        // ====================================================================
        // Limite sinistro solido per evitare caduta nel vuoto
        terrain_add_wall(&lvl->terrain, -500.0f, 100.0f, 381.0f, -1, 0);
        // Pavimento piano Area 1
        terrain_add_segment(&lvl->terrain, -500.0f, 381.0f, 700.0f, 381.0f, 0);

        // ====================================================================
        // AREA 2 (Downhill Roll & Slopes): X = 700..1500
        // Discesa a 30° ripida da Y=381 a Y=550, valle e risalita a 30° fino a 428
        // ====================================================================
        // Discesa 30°: dy = 550 - 381 = 169. dx = 169 / tan(30°) = 292.7166f
        float slope_down_end_x = 700.0f + (169.0f / 0.577350269f); // ~992.72f
        terrain_add_segment(&lvl->terrain, 700.0f, 381.0f, slope_down_end_x, 550.0f, 0);

        // Fondo valle pianeggiante da 992.72f a 1150.0f
        terrain_add_segment(&lvl->terrain, slope_down_end_x, 550.0f, 1150.0f, 550.0f, 0);

        // Risalita 30°: dy = 550 - 428 = 122. dx = 122 / tan(30°) = 211.3095f
        float slope_up_end_x = 1150.0f + (122.0f / 0.577350269f); // ~1361.31f
        terrain_add_segment(&lvl->terrain, 1150.0f, 550.0f, slope_up_end_x, 428.0f, 0);

        // ====================================================================
        // AREA 3 (Gauntlet Loop 360°): X = 1500..2500
        // Centro Loop X = 2000, Y = 300, R = 128 (Punto basso Y = 300+128 = 428)
        // ====================================================================
        // Tratto di accelerazione prima del loop fino all'ingresso underpass
        float loop_cx = 2000.0f;
        float loop_cy = 300.0f;
        float loop_r  = 128.0f;
        float underpass_start = loop_cx - loop_r - 50.0f; // 1822.0f
        float underpass_end   = loop_cx + loop_r + 50.0f; // 2178.0f

        terrain_add_segment(&lvl->terrain, slope_up_end_x, 428.0f, underpass_start, 428.0f, 0);

        // Impostazione del Gauntlet Loop circolare 360° (Triggers A a 45° e B a 315°)
        terrain_set_loop(&lvl->terrain, loop_cx, loop_cy, loop_r);

        // Underpass alla base del loop (Layer 0)
        terrain_add_segment(&lvl->terrain, underpass_start, 428.0f, underpass_end, 428.0f, 0);

        // Uscita dal loop verso Area 4
        terrain_add_segment(&lvl->terrain, underpass_end, 428.0f, 2500.0f, 428.0f, 0);

        // ====================================================================
        // AREA 4 (Speed Run & Wall): X = 2500..3200
        // Tratto ad alta velocita' con parete a 90° a X = 3000
        // ====================================================================
        terrain_add_segment(&lvl->terrain, 2500.0f, 428.0f, 3200.0f, 428.0f, 0);
        // Parete a 90° a X = 3000 (scalabile con un salto sopra Y = 340.0f)
        terrain_add_wall(&lvl->terrain, 3000.0f, 340.0f, 428.0f, 0, 0);

        // ====================================================================
        // AREA 5 (Goal Post / Traguardo): X = 3200..4000
        // Goal Signpost rotante a X = 3600
        // ====================================================================
        terrain_add_segment(&lvl->terrain, 3200.0f, 428.0f, 4200.0f, 428.0f, 0);
        terrain_add_wall(&lvl->terrain, 4150.0f, 100.0f, 428.0f, 1, 0); // Muro di fine livello

        lvl->goal_post.x = 3600.0f;
        lvl->goal_post.y = 428.0f;
        lvl->goal_post.triggered = false;
        lvl->goal_post.spin_timer = 0.0f;
        lvl->goal_post.angle = 0.0f;
        lvl->goal_post.show_sonic = false;

        // ====================================================================
        // DISPOSIZIONE 49 ANELLI COLLEZIONABILI LUNGO IL PERCORSO
        // ====================================================================
        // 1. Area 1 (Start & Run): 10 anelli sul piano (Y = 381 - 25 = 356)
        for (int i = 0; i < 10; i++) {
            add_ring(lvl, 180.0f + (float)i * 50.0f, 356.0f);
        }

        // 2. Area 2 (Downhill Roll & Slopes):
        // 6 anelli lungo la discesa a 30°
        for (int i = 1; i <= 6; i++) {
            float t = (float)i / 7.0f;
            float rx = 700.0f + (slope_down_end_x - 700.0f) * t;
            float ry = 381.0f + (550.0f - 381.0f) * t - 25.0f;
            add_ring(lvl, rx, ry);
        }
        // 4 anelli sul fondo della valle (Y = 550 - 25 = 525)
        add_ring(lvl, 1020.0f, 525.0f);
        add_ring(lvl, 1060.0f, 525.0f);
        add_ring(lvl, 1100.0f, 525.0f);
        add_ring(lvl, 1140.0f, 525.0f);
        // 5 anelli lungo la risalita a 30°
        for (int i = 1; i <= 5; i++) {
            float t = (float)i / 6.0f;
            float rx = 1150.0f + (slope_up_end_x - 1150.0f) * t;
            float ry = 550.0f - (550.0f - 428.0f) * t - 25.0f;
            add_ring(lvl, rx, ry);
        }

        // 3. Area 3 (Gauntlet Loop 360°):
        // 4 anelli pre-loop (Y = 428 - 25 = 403)
        add_ring(lvl, 1580.0f, 403.0f);
        add_ring(lvl, 1660.0f, 403.0f);
        add_ring(lvl, 1740.0f, 403.0f);
        add_ring(lvl, 1800.0f, 403.0f);
        // 6 anelli interni al loop radiale a 360°
        float r_ring = loop_r - 24.0f; // 104.0f
        float loop_ring_angles[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
        for (int i = 0; i < 6; i++) {
            float ang = loop_ring_angles[i];
            float rx = loop_cx + r_ring * sonic_sin(ang);
            float ry = loop_cy + r_ring * sonic_cos(ang);
            add_ring(lvl, rx, ry);
        }
        // 2 anelli post-loop
        add_ring(lvl, 2240.0f, 403.0f);
        add_ring(lvl, 2320.0f, 403.0f);

        // 4. Area 4 (Speed Run & Wall):
        // 3 anelli rettilineo
        add_ring(lvl, 2650.0f, 403.0f);
        add_ring(lvl, 2750.0f, 403.0f);
        add_ring(lvl, 2850.0f, 403.0f);
        // 2 anelli sospesi sopra il muro a X = 3000 (ricompensa salto a Y = 315)
        add_ring(lvl, 2970.0f, 315.0f);
        add_ring(lvl, 3030.0f, 315.0f);
        // 2 anelli atterraggio oltre il muro
        add_ring(lvl, 3100.0f, 403.0f);
        add_ring(lvl, 3170.0f, 403.0f);

        // 5. Area 5 (Goal Post):
        // 5 anelli di corsa prima del traguardo
        add_ring(lvl, 3300.0f, 403.0f);
        add_ring(lvl, 3370.0f, 403.0f);
        add_ring(lvl, 3440.0f, 403.0f);
        add_ring(lvl, 3510.0f, 403.0f);
        add_ring(lvl, 3570.0f, 403.0f);
    }
    else {
        // LEVEL_GAUNTLET_ARENA (Arena classica di test Task 3)
        lvl->name = "Gauntlet Loop Arena";
        lvl->start_x = 100.0f;
        lvl->start_y = 400.0f - PLAYER_HALF_HEIGHT;

        terrain_create_default_world(&lvl->terrain);

        lvl->goal_post.x = 2800.0f;
        lvl->goal_post.y = 400.0f;
        lvl->goal_post.triggered = false;
        lvl->goal_post.spin_timer = 0.0f;
        lvl->goal_post.angle = 0.0f;
        lvl->goal_post.show_sonic = false;

        // Disposizione anelli arena
        for (int i = 0; i < 8; i++) {
            add_ring(lvl, 150.0f + (float)i * 60.0f, 375.0f);
        }
        if (terrain_has_loop(&lvl->terrain)) {
            const TerrainLoop *loop = terrain_get_loop(&lvl->terrain);
            float r_ring = loop->radius - 24.0f;
            float angs[6] = { 45.0f, 90.0f, 150.0f, 210.0f, 270.0f, 315.0f };
            for (int i = 0; i < 6; i++) {
                float rx = loop->center_x + r_ring * sonic_sin(angs[i]);
                float ry = loop->center_y + r_ring * sonic_cos(angs[i]);
                add_ring(lvl, rx, ry);
            }
        }
        for (int i = 0; i < 6; i++) {
            add_ring(lvl, 2200.0f + (float)i * 60.0f, 375.0f);
        }
    }
}

void level_update_rings(Level *lvl, Player *player) {
    if (!lvl || !player) return;

    for (int i = 0; i < lvl->ring_count; i++) {
        Ring *r = &lvl->rings[i];
        if (r->collected) continue;

        // Animazione continua degli anelli a circa 12 FPS
        r->anim_timer += 1.0f / 60.0f;
        if (r->anim_timer >= 0.08f) {
            r->anim_timer = 0.0f;
            r->anim_frame = (r->anim_frame + 1) % 4;
        }

        // Rilevamento collisione con Sonic (distanza euclidea < 16 px)
        float dx = player->x - r->x;
        float dy = player->y - r->y;
        float dist_sq = dx * dx + dy * dy;

        if (dist_sq < (16.0f * 16.0f)) {
            r->collected = true;
            lvl->rings_collected++;
            lvl->score += 100;
            audio_manager_play_sfx(SFX_RING);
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
            // Rotazione frenetica decrescente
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
    level_update_goal_post(lvl, player, dt);
}

#ifndef HEADLESS_TEST

void level_draw_rings(const Level *lvl) {
    if (!lvl) return;

    Color gold_outer = CLITERAL(Color){ 190, 120, 0, 255 };
    Color gold_main  = CLITERAL(Color){ 255, 215, 0, 255 };
    Color gold_shine = CLITERAL(Color){ 255, 255, 220, 255 };

    for (int i = 0; i < lvl->ring_count; i++) {
        const Ring *r = &lvl->rings[i];
        if (r->collected) continue;

        float rx = r->x;
        float ry = r->y;

        switch (r->anim_frame) {
            case 0:
                // Anello circolare pieno (vista frontale)
                DrawRing((Vector2){ rx, ry }, 3.5f, 7.5f, 0.0f, 360.0f, 20, gold_main);
                DrawRingLines((Vector2){ rx, ry }, 3.5f, 7.5f, 0.0f, 360.0f, 20, gold_outer);
                DrawCircle((int)(rx - 2.5f), (int)(ry - 2.5f), 1.8f, gold_shine);
                break;
            case 1:
                // Ellisse inclinata/ristretta a 3/4
                DrawEllipse((int)rx, (int)ry, 5.0f, 7.5f, gold_main);
                DrawEllipseLines((int)rx, (int)ry, 5.0f, 7.5f, gold_outer);
                DrawEllipse((int)rx, (int)ry, 1.8f, 4.0f, CLITERAL(Color){ 0, 0, 0, 0 });
                DrawCircle((int)(rx - 1.5f), (int)(ry - 2.5f), 1.4f, gold_shine);
                break;
            case 2:
                // Profilo verticale sottile
                DrawRectangle((int)(rx - 1.5f), (int)(ry - 7.5f), 3, 15, gold_main);
                DrawRectangleLines((int)(rx - 1.5f), (int)(ry - 7.5f), 3, 15, gold_outer);
                DrawLine((int)rx, (int)(ry - 4.0f), (int)rx, (int)(ry - 1.0f), gold_shine);
                break;
            case 3:
                // Ellisse a 3/4 (fase speculare)
                DrawEllipse((int)rx, (int)ry, 5.0f, 7.5f, gold_main);
                DrawEllipseLines((int)rx, (int)ry, 5.0f, 7.5f, gold_outer);
                DrawEllipse((int)rx, (int)ry, 1.8f, 4.0f, CLITERAL(Color){ 0, 0, 0, 0 });
                DrawCircle((int)(rx + 1.5f), (int)(ry - 2.5f), 1.4f, gold_shine);
                break;
        }
    }
}

void level_draw_goal_post(const Level *lvl) {
    if (!lvl) return;
    const GoalPost *gp = &lvl->goal_post;

    float px = gp->x;
    float py = gp->y;

    // 1. Palo metallico del traguardo
    float pole_h = 64.0f;
    float pole_w = 6.0f;
    Rectangle pole_rect = { px - pole_w * 0.5f, py - pole_h, pole_w, pole_h };
    DrawRectangleRec(pole_rect, CLITERAL(Color){ 180, 180, 190, 255 });
    DrawRectangleLinesEx(pole_rect, 1.0f, CLITERAL(Color){ 80, 80, 90, 255 });

    // Base del palo
    DrawRectangle((int)(px - 10), (int)(py - 6), 20, 6, CLITERAL(Color){ 100, 100, 110, 255 });
    DrawRectangleLines((int)(px - 10), (int)(py - 6), 20, 6, BLACK);

    // Cupola dorata in cima al palo
    DrawCircle((int)px, (int)(py - pole_h - 2.0f), 5.0f, GOLD);
    DrawCircleLines((int)px, (int)(py - pole_h - 2.0f), 5.0f, BLACK);

    // 2. Piastra del cartello rotante (Signpost plate)
    float sign_cy = py - 40.0f;
    float sign_h  = 38.0f;
    float full_w  = 38.0f;

    // Proiezione prospettica orizzontale in base all'angolo di rotazione
    float scale_x = cosf(gp->angle * DEG2RAD);
    float draw_w  = full_w * fabsf(scale_x);
    if (draw_w < 2.0f) draw_w = 2.0f;

    Rectangle sign_rect = { px - draw_w * 0.5f, sign_cy - sign_h * 0.5f, draw_w, sign_h };

    bool is_sonic = (gp->show_sonic) || (scale_x >= 0.0f);

    if (is_sonic) {
        // Faccia SONIC: Sfondo Blu con cornice dorata
        DrawRectangleRec(sign_rect, CLITERAL(Color){ 0, 80, 220, 255 });
        DrawRectangleLinesEx(sign_rect, 2.0f, GOLD);

        // Icona stilizzata di Sonic se la piastra e' abbastanza larga
        if (draw_w > 12.0f) {
            float ratio = draw_w / full_w;
            // Testa blu
            DrawCircle((int)px, (int)sign_cy, 11.0f * ratio, CLITERAL(Color){ 20, 110, 240, 255 });
            // Muso color pesca
            DrawEllipse((int)(px + 2.0f * ratio), (int)(sign_cy + 2.0f), 6.0f * ratio, 5.0f, CLITERAL(Color){ 248, 184, 136, 255 });
            // Occhio bianco
            DrawEllipse((int)(px - 1.0f * ratio), (int)(sign_cy - 3.0f), 3.5f * ratio, 5.0f, WHITE);
            DrawCircle((int)(px - 0.5f * ratio), (int)(sign_cy - 2.0f), 1.8f * ratio, BLACK);
            // Naso nero
            DrawCircle((int)(px + 6.0f * ratio), (int)(sign_cy + 1.0f), 1.5f * ratio, BLACK);
        }
    } else {
        // Faccia EGGMAN: Sfondo Rosso con cornice scura
        DrawRectangleRec(sign_rect, CLITERAL(Color){ 210, 30, 30, 255 });
        DrawRectangleLinesEx(sign_rect, 2.0f, CLITERAL(Color){ 50, 50, 60, 255 });

        // Icona stilizzata di Eggman se la piastra e' abbastanza larga
        if (draw_w > 12.0f) {
            float ratio = draw_w / full_w;
            // Testa ovale a uovo
            DrawEllipse((int)px, (int)sign_cy, 9.0f * ratio, 12.0f, CLITERAL(Color){ 240, 180, 150, 255 });
            // Occhiali scuri blu/neri
            DrawRectangle((int)(px - 7.0f * ratio), (int)(sign_cy - 5.0f), (int)(14.0f * ratio), 4, CLITERAL(Color){ 20, 30, 60, 255 });
            // Baffoni arancioni a punta
            DrawTriangle(
                (Vector2){ px - 11.0f * ratio, sign_cy + 4.0f },
                (Vector2){ px, sign_cy + 1.0f },
                (Vector2){ px - 3.0f * ratio, sign_cy + 8.0f },
                CLITERAL(Color){ 200, 100, 10, 255 }
            );
            DrawTriangle(
                (Vector2){ px + 11.0f * ratio, sign_cy + 4.0f },
                (Vector2){ px + 3.0f * ratio, sign_cy + 8.0f },
                (Vector2){ px, sign_cy + 1.0f },
                CLITERAL(Color){ 200, 100, 10, 255 }
            );
        }
    }

    // Scritta informativa traguardo in alto
    DrawText("GOAL SIGNPOST", (int)(px - 44), (int)(py - pole_h - 22.0f), 11, YELLOW);
}

void level_draw_hud(const Level *lvl, int fps, bool show_debug_panel, const Player *player, const BiomeData *biome) {
    if (!lvl) return;

    // ====================================================================
    // HUD CLASSICO SONIC 1 (In alto a sinistra, caratteri arcade puliti)
    // ====================================================================
    char buf[128];

    // 1. SCORE
    DrawText("SCORE", 24, 20, 18, YELLOW);
    snprintf(buf, sizeof(buf), "%6d", lvl->score);
    DrawText(buf, 100, 20, 18, WHITE);

    // 2. TIME (Formato M:SS.CC)
    int minutes = (int)(lvl->level_time / 60.0f);
    int seconds = (int)(lvl->level_time) % 60;
    int centis  = (int)((lvl->level_time - floorf(lvl->level_time)) * 100.0f);
    DrawText("TIME", 24, 42, 18, YELLOW);
    snprintf(buf, sizeof(buf), "%d:%02d.%02d", minutes, seconds, centis);
    DrawText(buf, 100, 42, 18, WHITE);

    // 3. RINGS (Lampeggia in rosso se rings == 0)
    Color ring_label_color = YELLOW;
    if (lvl->rings_collected == 0) {
        bool blink = ((int)(GetTime() * 4.0) & 1) != 0;
        ring_label_color = blink ? RED : YELLOW;
    }
    DrawText("RINGS", 24, 64, 18, ring_label_color);
    snprintf(buf, sizeof(buf), "%3d", lvl->rings_collected);
    DrawText(buf, 100, 64, 18, WHITE);

    // ====================================================================
    // PANNELLO DI TELEMETRIA & SENSORI DI DEBUG (Nascosto di default, tasto [H]/[F3])
    // ====================================================================
    if (show_debug_panel && player && biome) {
        int panel_x = 10;
        int panel_y = 100;
        int panel_w = 345;
        int panel_h = 240;

        DrawRectangle(panel_x, panel_y, panel_w, panel_h, Fade(BLACK, 0.85f));
        DrawRectangleLines(panel_x, panel_y, panel_w, panel_h, (biome->type == BIOME_NEON_METRO) ? MAGENTA : SKYBLUE);

        DrawText("TELEMETRY & SENSOR MONITOR", panel_x + 10, panel_y + 8, 13, YELLOW);

        // Biome badge
        Color badge_bg = (biome->type == BIOME_NEON_METRO) ? CLITERAL(Color){ 140, 20, 180, 255 } : CLITERAL(Color){ 30, 120, 50, 255 };
        DrawRectangle(panel_x + 220, panel_y + 6, 115, 18, badge_bg);
        DrawRectangleLines(panel_x + 220, panel_y + 6, 115, 18, WHITE);
        DrawText(biome->hud_tag, panel_x + 226, panel_y + 9, 10, RAYWHITE);

        snprintf(buf, sizeof(buf), "FPS: %d (60 Hz target)", fps);
        DrawText(buf, panel_x + 10, panel_y + 28, 12, WHITE);

        // Grounded / Airborne badge
        if (player->grounded) {
            DrawRectangle(panel_x + 10, panel_y + 44, 90, 18, DARKGREEN);
            DrawText("GROUNDED", panel_x + 20, panel_y + 47, 11, RAYWHITE);
        } else {
            DrawRectangle(panel_x + 10, panel_y + 44, 90, 18, MAROON);
            DrawText("AIRBORNE", panel_x + 22, panel_y + 47, 11, RAYWHITE);
        }

        // Layer badge
        Color layer_col = (player->collision_layer == 1) ? MAGENTA : SKYBLUE;
        DrawRectangle(panel_x + 110, panel_y + 44, 180, 18, Fade(layer_col, 0.35f));
        DrawRectangleLines(panel_x + 110, panel_y + 44, 180, 18, layer_col);
        snprintf(buf, sizeof(buf), "LAYER %d: %s",
                 player->collision_layer,
                 player->collision_layer == 1 ? "Overpass Loop" : "Underpass / Floor");
        DrawText(buf, panel_x + 116, panel_y + 47, 11, WHITE);

        // Adherence Indicator
        bool sticky = player->grounded && (fabsf(player->ground_speed) >= LOOP_DETACH_SPEED);
        snprintf(buf, sizeof(buf), "Adherence: %s",
                 sticky ? "STICKY (>= 2.5 px/fr)" : "DETACHED (< 2.5 px/fr)");
        DrawText(buf, panel_x + 10, panel_y + 68, 12, sticky ? LIME : RED);

        snprintf(buf, sizeof(buf), "Position:    X = %8.2f  Y = %8.2f", (double)player->x, (double)player->y);
        DrawText(buf, panel_x + 10, panel_y + 86, 12, LIGHTGRAY);

        snprintf(buf, sizeof(buf), "Ground Spd:  %8.4f px/fr", (double)player->ground_speed);
        DrawText(buf, panel_x + 10, panel_y + 104, 12, player->ground_speed != 0 ? SKYBLUE : LIGHTGRAY);

        snprintf(buf, sizeof(buf), "Velocity:    Vx = %6.3f   Vy = %6.3f", (double)player->vx, (double)player->vy);
        DrawText(buf, panel_x + 10, panel_y + 122, 12, LIGHTGRAY);

        snprintf(buf, sizeof(buf), "Surface Ang: %6.1f deg (0-360)", (double)player->angle);
        DrawText(buf, panel_x + 10, panel_y + 140, 12, fabsf(player->angle) > 0.1f ? GREEN : LIGHTGRAY);

        snprintf(buf, sizeof(buf), "Loop: %s | Roll: %s | SpinDash: %s (%.1f)",
                 player->on_loop ? "YES" : "NO",
                 player->rolling ? "YES" : "NO",
                 player->spindash ? "CHARGE" : "NO",
                 (double)player->spindash_charge);
        DrawText(buf, panel_x + 10, panel_y + 158, 12, player->spindash ? YELLOW : (player->on_loop ? GOLD : LIGHTGRAY));

        snprintf(buf, sizeof(buf), "Sensors: L(-9), R(+9) | Wall(+/-10)");
        DrawText(buf, panel_x + 10, panel_y + 176, 12, ORANGE);

        snprintf(buf, sizeof(buf), "Direction: %s", player->facing_right ? "RIGHT ->" : "<- LEFT");
        DrawText(buf, panel_x + 10, panel_y + 194, 12, WHITE);

        DrawText("[H] Hide Telemetry Panel", panel_x + 10, panel_y + 214, 11, GRAY);
    }
}

void level_draw_victory_banner(const Level *lvl) {
    if (!lvl || !lvl->completed) return;

    int banner_w = 480;
    int banner_h = 240;
    int banner_x = (960 - banner_w) / 2;
    int banner_y = (540 - banner_h) / 2 - 20;

    // Sfondo banner scuro con bordo dorato
    DrawRectangle(banner_x, banner_y, banner_w, banner_h, Fade(BLACK, 0.88f));
    DrawRectangleLinesEx((Rectangle){ banner_x, banner_y, banner_w, banner_h }, 3.0f, GOLD);

    // Titoli celebrativi
    DrawText("SONIC HAS PASSED", banner_x + 95, banner_y + 24, 28, YELLOW);
    DrawText(lvl->name, banner_x + 115, banner_y + 60, 22, SKYBLUE);

    DrawLine(banner_x + 30, banner_y + 95, banner_x + banner_w - 30, banner_y + 95, Fade(GOLD, 0.6f));

    // Calcolo punteggio bonus
    int ring_bonus = lvl->rings_collected * 100;
    int time_bonus = 0;
    if (lvl->level_time < 30.0f) time_bonus = 50000;
    else if (lvl->level_time < 45.0f) time_bonus = 10000;
    else if (lvl->level_time < 60.0f) time_bonus = 5000;
    else if (lvl->level_time < 90.0f) time_bonus = 3000;
    else if (lvl->level_time < 120.0f) time_bonus = 1000;

    int total_score = lvl->score + ring_bonus + time_bonus;

    char buf[64];
    DrawText("RING BONUS", banner_x + 60, banner_y + 112, 18, YELLOW);
    snprintf(buf, sizeof(buf), "%6d", ring_bonus);
    DrawText(buf, banner_x + 320, banner_y + 112, 18, WHITE);

    DrawText("TIME BONUS", banner_x + 60, banner_y + 138, 18, YELLOW);
    snprintf(buf, sizeof(buf), "%6d", time_bonus);
    DrawText(buf, banner_x + 320, banner_y + 138, 18, WHITE);

    DrawText("TOTAL SCORE", banner_x + 60, banner_y + 168, 20, GOLD);
    snprintf(buf, sizeof(buf), "%6d", total_score);
    DrawText(buf, banner_x + 320, banner_y + 168, 20, GREEN);

    // Istruzione per tornare al menu o rigiocare
    bool blink = ((int)(GetTime() * 3.0) & 1) != 0;
    if (blink) {
        DrawText("PRESS ENTER / SPACE TO RETURN TO TITLE", banner_x + 68, banner_y + 208, 15, RAYWHITE);
    }
}

#endif // HEADLESS_TEST
