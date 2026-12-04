#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>
#include <math.h>

#include "raylib.h"
#include "rlgl.h"
#include "physics_constants.h"
#include "sonic_math.h"
#include "terrain.h"
#include "biomes.h"
#include "player.h"
#include "animation.h"
#include "audio_manager.h"
#include "enemies.h"
#include "level.h"
#include "score_system.h"
#include "lab_gimmicks.h"
#include "vfx.h"

#define SCREEN_WIDTH  960
#define SCREEN_HEIGHT 540

// Retro Sonic color palette
#define SONIC_BLUE     CLITERAL(Color){ 0, 48, 200, 255 }
#define SONIC_DARK     CLITERAL(Color){ 0, 24, 128, 255 }
#define SONIC_PEACH    CLITERAL(Color){ 248, 184, 136, 255 }
#define SONIC_RED      CLITERAL(Color){ 224, 32, 32, 255 }
#define SONIC_WHITE    CLITERAL(Color){ 248, 248, 248, 255 }
#define SKY_BLUE       CLITERAL(Color){ 64, 144, 240, 255 }

typedef enum {
    STATE_TITLE_SCREEN,
    STATE_GAMEPLAY,
    STATE_CREDITS
} GameState;

static void draw_sonic(Texture2D texture, const Player *player, const Terrain *terrain, const PlayerAnimator *anim, bool show_debug) {
    // Invulnerability flashing (30 Hz flickering)
    if (player->invuln_timer > 0.0f) {
        bool blink = (((int)(player->invuln_timer * 60.0f + 0.5f)) % 2) != 0;
        if (blink) return;
    }

    float x = player->x;
    float y = player->y;

    if (show_debug) {
        float x_left  = x + SENSOR_LEFT_X;
        float x_right = x + SENSOR_RIGHT_X;
        float a_l, a_r;
        float y_l = terrain_get_ground_height(terrain, x_left, y, player->collision_layer, &a_l);
        float y_r = terrain_get_ground_height(terrain, x_right, y, player->collision_layer, &a_r);

        Color foot_col = player->grounded ? GREEN : RED;
        if (!player->on_loop) {
            DrawLine((int)x_left, (int)y, (int)x_left, (int)y_l, Fade(foot_col, 0.6f));
            DrawLine((int)x_right, (int)y, (int)x_right, (int)y_r, Fade(foot_col, 0.6f));
            DrawCircle((int)x_left, (int)y_l, 2.5f, foot_col);
            DrawCircle((int)x_right, (int)y_r, 2.5f, foot_col);
        }

        // Waist horizontal sensors
        float wall_left_x  = x - SENSOR_WALL_OFFSET_X;
        float wall_right_x = x + SENSOR_WALL_OFFSET_X;
        DrawLine((int)wall_left_x, (int)y, (int)wall_right_x, (int)y, Fade(YELLOW, 0.8f));
        DrawCircle((int)wall_left_x, (int)y, 2.0f, GOLD);
        DrawCircle((int)wall_right_x, (int)y, 2.0f, GOLD);
    }

    animation_draw_player(texture, player, anim);
}

static void draw_retro_logo(int center_x, int center_y) {
    int wing_span = 175;
    int wing_h    = 34;

    // Left wing
    DrawTriangle(
        (Vector2){ (float)(center_x - 30), (float)(center_y + 10) },
        (Vector2){ (float)(center_x - 30 - wing_span), (float)(center_y - 12) },
        (Vector2){ (float)(center_x - 30 - wing_span + 35), (float)(center_y + wing_h) },
        GOLD
    );
    DrawTriangle(
        (Vector2){ (float)(center_x - 30), (float)(center_y + 10) },
        (Vector2){ (float)(center_x - 30 - wing_span + 35), (float)(center_y + wing_h) },
        (Vector2){ (float)(center_x - 30), (float)(center_y + wing_h + 15) },
        CLITERAL(Color){ 210, 140, 0, 255 }
    );
    DrawLine((int)(center_x - 30), (int)(center_y + 10), (int)(center_x - 30 - wing_span), (int)(center_y - 12), WHITE);

    // Right wing
    DrawTriangle(
        (Vector2){ (float)(center_x + 30), (float)(center_y + 10) },
        (Vector2){ (float)(center_x + 30 + wing_span - 35), (float)(center_y + wing_h) },
        (Vector2){ (float)(center_x + 30 + wing_span), (float)(center_y - 12) },
        GOLD
    );
    DrawTriangle(
        (Vector2){ (float)(center_x + 30), (float)(center_y + 10) },
        (Vector2){ (float)(center_x + 30), (float)(center_y + wing_h + 15) },
        (Vector2){ (float)(center_x + 30 + wing_span - 35), (float)(center_y + wing_h) },
        CLITERAL(Color){ 210, 140, 0, 255 }
    );
    DrawLine((int)(center_x + 30), (int)(center_y + 10), (int)(center_x + 30 + wing_span), (int)(center_y - 12), WHITE);

    // Center circular medallion
    DrawCircle(center_x, center_y, 64.0f, CLITERAL(Color){ 180, 110, 0, 255 });
    DrawCircle(center_x, center_y, 59.0f, GOLD);
    DrawCircle(center_x, center_y, 52.0f, CLITERAL(Color){ 10, 50, 190, 255 });
    DrawCircle(center_x, center_y, 47.0f, CLITERAL(Color){ 20, 90, 240, 255 });

    // Stylized Sonic face silhouette
    DrawCircle(center_x - 2, center_y - 4, 25.0f, SONIC_BLUE);
    DrawTriangle(
        (Vector2){ (float)(center_x - 15), (float)(center_y - 15) },
        (Vector2){ (float)(center_x - 42), (float)(center_y - 25) },
        (Vector2){ (float)(center_x - 20), (float)(center_y - 2) },
        SONIC_BLUE
    );
    DrawTriangle(
        (Vector2){ (float)(center_x - 20), (float)(center_y - 2) },
        (Vector2){ (float)(center_x - 44), (float)(center_y + 8) },
        (Vector2){ (float)(center_x - 16), (float)(center_y + 15) },
        SONIC_BLUE
    );
    DrawCircle(center_x + 10, center_y + 5, 14.0f, SONIC_PEACH);
    DrawEllipse(center_x + 2, center_y - 8, 8.0f, 13.0f, WHITE);
    DrawEllipse(center_x + 14, center_y - 8, 8.0f, 13.0f, WHITE);
    DrawCircle(center_x + 5, center_y - 7, 4.0f, BLACK);
    DrawCircle(center_x + 17, center_y - 7, 4.0f, BLACK);
    DrawCircle(center_x + 6, center_y - 8, 1.5f, WHITE);
    DrawCircle(center_x + 18, center_y - 8, 1.5f, WHITE);
    DrawCircle(center_x + 22, center_y + 2, 4.0f, BLACK);

    // Banner ribbon below medallion
    int rib_w = 270;
    int rib_h = 36;
    int rib_x = center_x - rib_w / 2;
    int rib_y = center_y + 35;

    DrawRectangle(rib_x, rib_y, rib_w, rib_h, Fade(BLACK, 0.85f));
    DrawRectangleLinesEx((Rectangle){ (float)rib_x, (float)rib_y, (float)rib_w, (float)rib_h }, 2.5f, GOLD);

    const char *title_text = "SONIC MANIA";
    int tw = MeasureText(title_text, 20);
    DrawText(title_text, center_x - tw / 2, rib_y + 8, 20, YELLOW);

    const char *sub_text = "INDUSTRIAL LIGHT EDITION - 9 ZONES";
    int stw = MeasureText(sub_text, 10);
    DrawText(sub_text, center_x - stw / 2, rib_y + rib_h + 5, 10, CLITERAL(Color){ 0, 232, 255, 255 });
}

static void draw_pause_overlay(int pause_selection, int zone_id) {
    DrawRectangle(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT, Fade(BLACK, 0.65f));

    int menu_w = 460;
    int menu_h = 260;
    int menu_x = (SCREEN_WIDTH - menu_w) / 2;
    int menu_y = (SCREEN_HEIGHT - menu_h) / 2;

    DrawRectangle(menu_x, menu_y, menu_w, menu_h, Fade(BLACK, 0.90f));
    DrawRectangleLinesEx((Rectangle){ (float)menu_x, (float)menu_y, (float)menu_w, (float)menu_h }, 3.0f, GOLD);

    const char *title = "GAME PAUSED";
    int tw = MeasureText(title, 24);
    DrawText(title, menu_x + (menu_w - tw) / 2, menu_y + 18, 24, YELLOW);

    char z_buf[128];
    snprintf(z_buf, sizeof(z_buf), "ZONE %d: %s", zone_id + 1, level_get_zone_name(zone_id));
    int zw = MeasureText(z_buf, 13);
    DrawText(z_buf, menu_x + (menu_w - zw) / 2, menu_y + 50, 13, SKYBLUE);

    const char *options[4] = {
        "RESUME (ESC / ENTER)",
        "RESTART ZONE (R)",
        "CHANGE ZONE (TAB)",
        "EXIT TO TITLE (Q / BACKSPACE)"
    };

    int opt_y = menu_y + 80;
    int spacing = 36;

    for (int i = 0; i < 4; i++) {
        bool is_sel = (i == pause_selection);
        int item_y = opt_y + i * spacing;

        DrawRectangle(menu_x + 30, item_y, menu_w - 60, 28, is_sel ? Fade(DARKBLUE, 0.90f) : Fade(BLACK, 0.55f));
        DrawRectangleLinesEx((Rectangle){ (float)(menu_x + 30), (float)item_y, (float)(menu_w - 60), 28.0f }, is_sel ? 2.0f : 1.0f, is_sel ? GOLD : GRAY);

        if (is_sel) {
            DrawText(">", menu_x + 40, item_y + 6, 15, GOLD);
            DrawText(options[i], menu_x + 60, item_y + 6, 15, YELLOW);
        } else {
            DrawText(options[i], menu_x + 60, item_y + 6, 15, RAYWHITE);
        }
    }
}

static void draw_credits_screen(void) {
    int box_w = 700;
    int box_h = 420;
    int box_x = (SCREEN_WIDTH - box_w) / 2;
    int box_y = (SCREEN_HEIGHT - box_h) / 2;

    DrawRectangle(box_x, box_y, box_w, box_h, Fade(BLACK, 0.88f));
    DrawRectangleLinesEx((Rectangle){ (float)box_x, (float)box_y, (float)box_w, (float)box_h }, 3.0f, GOLD);

    const char *c_title = "SONIC MANIA CLONE - INDUSTRIAL LIGHT CREDITS";
    int tw = MeasureText(c_title, 20);
    DrawText(c_title, box_x + (box_w - tw) / 2, box_y + 20, 20, YELLOW);

    int line_y = box_y + 60;
    int spacing = 30;

    DrawText("INDUSTRIAL LIGHT ZONE & MANIA EDITION", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("9 Zones featuring Stark-Lab UV Lasers, Phasing Holograms, Custom Sprites & Electro-Funk OST", box_x + 40, line_y + 16, 13, WHITE);

    line_y += spacing + 12;
    DrawText("PHYSICS & ENGINE ARCHITECTURE", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("C99 Modular Physics, Mania Drop Dash, 360 Loop Gravity, Spin Dash, 22-Suite Validation", box_x + 40, line_y + 16, 13, WHITE);

    line_y += spacing + 12;
    DrawText("AUDIO SUBSYSTEM", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("YM2612 FM Synth SFX (Explosion, Hurt, Bumper), Seamless OGG Music", box_x + 40, line_y + 16, 13, WHITE);

    line_y += spacing + 12;
    DrawText("ORIGINAL CONCEPT & CHARACTERS", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("Sonic Team / SEGA Genesis (1991)", box_x + 40, line_y + 16, 13, WHITE);

    bool blink = ((int)(GetTime() * 3.0) & 1) != 0;
    if (blink) {
        DrawText("PRESS ENTER / SPACE / ESC TO RETURN", box_x + 165, box_y + box_h - 35, 16, RAYWHITE);
    }
}

static void draw_parallax_layer(Texture2D tex, float scroll_x, int screen_w, int screen_h) {
    if (!IsTextureReady(tex)) return;
    float bg_scale = (float)screen_h / (float)tex.height;
    float bg_draw_w = tex.width * bg_scale;
    float offset_x = fmodf(scroll_x, bg_draw_w);
    if (offset_x < 0.0f) offset_x += bg_draw_w;

    for (float bx = -offset_x; bx < screen_w; bx += bg_draw_w) {
        Rectangle src = { 0.0f, 0.0f, (float)tex.width, (float)tex.height };
        Rectangle dst = { bx, 0.0f, bg_draw_w, (float)screen_h };
        DrawTexturePro(tex, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
    }
}

int main(int argc, char **argv) {
    bool capture_mode = false;
    const char *capture_out = NULL;
    int capture_frames = 0;
    int capture_zone = ZONE_1_INDUSTRIAL_LIGHT;

    if (argc >= 4 && strcmp(argv[1], "--capture") == 0) {
        capture_mode = true;
        capture_out = argv[2];
        capture_frames = atoi(argv[3]);
        if (capture_frames < 1) capture_frames = 1;
        if (argc >= 5) capture_zone = atoi(argv[4]);
        if (capture_zone < 0 || capture_zone >= ZONE_COUNT) capture_zone = ZONE_1_INDUSTRIAL_LIGHT;
    }

    InitWindow(SCREEN_WIDTH, SCREEN_HEIGHT, "Sonic Mania Clone - Industrial Light Zone (C99)");
    // Fix ESC key closing Raylib window: Set exit key to NULL so ESC is caught in game logic
    SetExitKey(KEY_NULL);
    SetTargetFPS(60);

    RenderTexture2D render_target = LoadRenderTexture(SCREEN_WIDTH, SCREEN_HEIGHT);
    SetTextureFilter(render_target.texture, TEXTURE_FILTER_POINT);

    audio_manager_init();
    score_system_init();

    Texture2D sonic_texture = FileExists("assets/sprites/mania_sonic_sheet.png")
        ? LoadTexture("assets/sprites/mania_sonic_sheet.png")
        : LoadTexture("assets/sprites/sonic_sheet.png");
    SetTextureFilter(sonic_texture, TEXTURE_FILTER_POINT);

    BiomeManager biome_mgr;
    biome_manager_init(&biome_mgr);
    lab_gimmicks_load_assets();

    PlayerAnimator animator;
    animation_init(&animator);

    VfxSystem vfx;
    vfx_init(&vfx);

    ManiaTitleCard title_card = { 0 };

    int selected_zone = capture_mode ? capture_zone : ZONE_1_INDUSTRIAL_LIGHT;
    biome_manager_set_zone(&biome_mgr, selected_zone);
    Level current_level;
    level_init(&current_level, selected_zone);

    Player player;
    player_init(&player, current_level.start_x, current_level.start_y);

    Camera2D camera = { 0 };
    camera.target = (Vector2){ player.x, player.y - 40.0f };
    camera.offset = (Vector2){ SCREEN_WIDTH / 2.0f, SCREEN_HEIGHT / 2.0f };
    camera.rotation = 0.0f;
    camera.zoom = 1.75f;
    bool camera_zoom_2x = true;

    GameState game_state = capture_mode ? STATE_GAMEPLAY : STATE_TITLE_SCREEN;
    if (capture_mode) {
        title_card_trigger(&title_card, current_level.name, 1);
    } else {
        audio_manager_play_music(BGM_MANIA_TITLE);
    }

    int menu_selection = 0; // 0: Start Game, 1: Zone Select, 2: Credits
    bool is_paused = false;
    int pause_selection = 0; // 0: Resume, 1: Restart, 2: Change Zone, 3: Exit Title
    bool show_debug_panel = false;
    int sim_frame = 0;

    while (!WindowShouldClose()) {
        audio_manager_update();

        // Fullscreen toggle: F11 or Alt+Enter
        if (IsKeyPressed(KEY_F11) || (IsKeyDown(KEY_LEFT_ALT) && IsKeyPressed(KEY_ENTER))) {
            ToggleFullscreen();
        }

        float dt = capture_mode ? (1.0f / 60.0f) : GetFrameTime();
        if (dt > 0.033f) dt = 1.0f / 60.0f;

        // ====================================================================
        // GESTIONE STATO: TITLE SCREEN
        // ====================================================================
        if (game_state == STATE_TITLE_SCREEN) {
            // Carousel and vertical menu navigation
            if (IsKeyPressed(KEY_UP) || IsKeyPressed(KEY_W)) {
                menu_selection = (menu_selection + 2) % 3;
            }
            if (IsKeyPressed(KEY_DOWN) || IsKeyPressed(KEY_S)) {
                menu_selection = (menu_selection + 1) % 3;
            }

            // Carousel Zones with LEFT/RIGHT or A/D
            if (IsKeyPressed(KEY_LEFT) || IsKeyPressed(KEY_A)) {
                selected_zone = (selected_zone + ZONE_COUNT - 1) % ZONE_COUNT;
                biome_manager_set_zone(&biome_mgr, selected_zone);
            }
            if (IsKeyPressed(KEY_RIGHT) || IsKeyPressed(KEY_D)) {
                selected_zone = (selected_zone + 1) % ZONE_COUNT;
                biome_manager_set_zone(&biome_mgr, selected_zone);
            }

            // Confirm
            if (IsKeyPressed(KEY_ENTER) || IsKeyPressed(KEY_SPACE)) {
                if (menu_selection == 0 || menu_selection == 1) {
                    level_init(&current_level, selected_zone);
                    player_init(&player, current_level.start_x, current_level.start_y);
                    camera.target = (Vector2){ player.x, player.y - 40.0f };
                    vfx_init(&vfx);
                    title_card_trigger(&title_card, current_level.name, 1);
                    biome_manager_set_zone(&biome_mgr, selected_zone);
                    game_state = STATE_GAMEPLAY;
                    is_paused = false;
                    audio_manager_play_zone_music(selected_zone);
                } else if (menu_selection == 2) {
                    game_state = STATE_CREDITS;
                }
            }

            const BiomeData *cur_biome = biome_manager_get_current(&biome_mgr);
            Color clear_col = (cur_biome->sky_clear_color.a > 0) ? cur_biome->sky_clear_color : SKY_BLUE;

            BeginTextureMode(render_target);
            ClearBackground(clear_col);

            draw_parallax_layer(cur_biome->background, (float)GetTime() * 24.0f, SCREEN_WIDTH, SCREEN_HEIGHT);
            draw_parallax_layer(cur_biome->background_mid, (float)GetTime() * 48.0f, SCREEN_WIDTH, SCREEN_HEIGHT);

            draw_retro_logo(SCREEN_WIDTH / 2, 135);

            float pulse = sinf((float)GetTime() * 5.0f);
            if (pulse > -0.2f) {
                const char *press_txt = "PRESS ENTER / SPACE TO PLAY";
                int p_tw = MeasureText(press_txt, 18);
                DrawRectangle((SCREEN_WIDTH - p_tw) / 2 - 12, 276, p_tw + 24, 28, Fade(BLACK, 0.65f));
                DrawRectangleLines((SCREEN_WIDTH - p_tw) / 2 - 12, 276, p_tw + 24, 28, GOLD);
                DrawText(press_txt, (SCREEN_WIDTH - p_tw) / 2, 281, 18, YELLOW);
            }

            int menu_y = 330;
            int menu_spacing = 38;
            int menu_w = 540;
            int menu_x = (SCREEN_WIDTH - menu_w) / 2;

            for (int i = 0; i < 3; i++) {
                int item_y = menu_y + i * menu_spacing;
                bool is_sel = (i == menu_selection);

                DrawRectangle(menu_x, item_y, menu_w, 32, is_sel ? Fade(DARKBLUE, 0.85f) : Fade(BLACK, 0.70f));
                DrawRectangleLinesEx((Rectangle){ (float)menu_x, (float)item_y, (float)menu_w, 32.0f }, is_sel ? 2.0f : 1.0f, is_sel ? GOLD : GRAY);

                char opt_buf[128];
                if (i == 0) {
                    snprintf(opt_buf, sizeof(opt_buf), "1. START GAME: Zone %d (%s)", selected_zone + 1, level_get_zone_name(selected_zone));
                } else if (i == 1) {
                    snprintf(opt_buf, sizeof(opt_buf), "2. ZONE SELECT: < Zone %d: %s >", selected_zone + 1, level_get_zone_name(selected_zone));
                } else {
                    snprintf(opt_buf, sizeof(opt_buf), "3. CREDITS & SONIC MANIA EDITION SPECS");
                }

                if (is_sel) {
                    DrawText(">", menu_x + 12, item_y + 7, 18, GOLD);
                    DrawText("<", menu_x + menu_w - 22, item_y + 7, 18, GOLD);
                    DrawText(opt_buf, menu_x + 30, item_y + 7, 15, YELLOW);
                } else {
                    DrawText(opt_buf, menu_x + 30, item_y + 7, 15, RAYWHITE);
                }
            }

            // Display persistent high score record for selected zone
            int hi_sc = 0;
            float hi_t = 0.0f;
            score_get_record(selected_zone, &hi_sc, &hi_t);
            char rec_buf[128];
            int b_sec = (int)hi_t;
            snprintf(rec_buf, sizeof(rec_buf), "BEST RECORD: %d PTS  |  RECORD TIME: %d:%02d", hi_sc, b_sec / 60, b_sec % 60);
            int rw = MeasureText(rec_buf, 13);
            DrawRectangle((SCREEN_WIDTH - rw) / 2 - 10, menu_y + 3 * menu_spacing + 4, rw + 20, 22, Fade(BLACK, 0.65f));
            DrawRectangleLines((SCREEN_WIDTH - rw) / 2 - 10, menu_y + 3 * menu_spacing + 4, rw + 20, 22, GOLD);
            DrawText(rec_buf, (SCREEN_WIDTH - rw) / 2, menu_y + 3 * menu_spacing + 8, 13, GOLD);

            DrawRectangle(10, SCREEN_HEIGHT - 32, SCREEN_WIDTH - 20, 24, Fade(BLACK, 0.75f));
            DrawText("[UP/DOWN] Menu  [LEFT/RIGHT] Carousel 9 Zones  [ENTER/SPACE] Start  [F11] Fullscreen",
                     24, SCREEN_HEIGHT - 27, 13, LIGHTGRAY);

            EndTextureMode();
            BeginDrawing();
            ClearBackground(BLACK);
            DrawTexturePro(render_target.texture,
                           (Rectangle){ 0.0f, 0.0f, (float)SCREEN_WIDTH, -(float)SCREEN_HEIGHT },
                           (Rectangle){ 0.0f, 0.0f, (float)GetScreenWidth(), (float)GetScreenHeight() },
                           (Vector2){ 0.0f, 0.0f }, 0.0f, WHITE);
            EndDrawing();
        }

        // ====================================================================
        // GESTIONE STATO: CREDITS
        // ====================================================================
        else if (game_state == STATE_CREDITS) {
            if (IsKeyPressed(KEY_ENTER) || IsKeyPressed(KEY_SPACE) || IsKeyPressed(KEY_ESCAPE)) {
                game_state = STATE_TITLE_SCREEN;
            }

            const BiomeData *cur_biome = biome_manager_get_current(&biome_mgr);
            Color clear_col = (cur_biome->sky_clear_color.a > 0) ? cur_biome->sky_clear_color : SKY_BLUE;

            BeginTextureMode(render_target);
            ClearBackground(clear_col);

            draw_parallax_layer(cur_biome->background, 0.0f, SCREEN_WIDTH, SCREEN_HEIGHT);
            draw_parallax_layer(cur_biome->background_mid, 0.0f, SCREEN_WIDTH, SCREEN_HEIGHT);

            draw_credits_screen();
            EndTextureMode();
            BeginDrawing();
            ClearBackground(BLACK);
            DrawTexturePro(render_target.texture,
                           (Rectangle){ 0.0f, 0.0f, (float)SCREEN_WIDTH, -(float)SCREEN_HEIGHT },
                           (Rectangle){ 0.0f, 0.0f, (float)GetScreenWidth(), (float)GetScreenHeight() },
                           (Vector2){ 0.0f, 0.0f }, 0.0f, WHITE);
            EndDrawing();
        }

        // ====================================================================
        // GESTIONE STATO: GAMEPLAY
        // ====================================================================
        else if (game_state == STATE_GAMEPLAY) {
            // 1. Level Complete Flow
            if (current_level.completed && current_level.finish_timer > 3.5f) {
                if (IsKeyPressed(KEY_ENTER) || IsKeyPressed(KEY_SPACE)) {
                    selected_zone = (selected_zone + 1) % ZONE_COUNT;
                    level_init(&current_level, selected_zone);
                    player_init(&player, current_level.start_x, current_level.start_y);
                    camera.target = (Vector2){ player.x, player.y - 40.0f };
                    vfx_init(&vfx);
                    title_card_trigger(&title_card, current_level.name, 1);
                    biome_manager_set_zone(&biome_mgr, selected_zone);
                    audio_manager_play_zone_music(selected_zone);
                    continue;
                }
                if (IsKeyPressed(KEY_ESCAPE)) {
                    game_state = STATE_TITLE_SCREEN;
                    audio_manager_play_music(BGM_MANIA_TITLE);
                    continue;
                }
            }

            // 2. ESC key toggles Pause Overlay during active gameplay
            if (IsKeyPressed(KEY_ESCAPE) && !current_level.completed) {
                is_paused = !is_paused;
                pause_selection = 0;
            }

            // 3. Pause overlay interaction
            if (is_paused) {
                if (IsKeyPressed(KEY_UP) || IsKeyPressed(KEY_W)) {
                    pause_selection = (pause_selection + 3) % 4;
                }
                if (IsKeyPressed(KEY_DOWN) || IsKeyPressed(KEY_S)) {
                    pause_selection = (pause_selection + 1) % 4;
                }

                bool confirm = IsKeyPressed(KEY_ENTER) || IsKeyPressed(KEY_SPACE);

                if (IsKeyPressed(KEY_R) || (confirm && pause_selection == 1)) {
                    level_init(&current_level, selected_zone);
                    player_init(&player, current_level.start_x, current_level.start_y);
                    camera.target = (Vector2){ player.x, player.y - 40.0f };
                    vfx_init(&vfx);
                    title_card_trigger(&title_card, current_level.name, 1);
                    audio_manager_play_zone_music(selected_zone);
                    is_paused = false;
                } else if (IsKeyPressed(KEY_TAB) || (confirm && pause_selection == 2)) {
                    selected_zone = (selected_zone + 1) % ZONE_COUNT;
                    level_init(&current_level, selected_zone);
                    player_init(&player, current_level.start_x, current_level.start_y);
                    camera.target = (Vector2){ player.x, player.y - 40.0f };
                    vfx_init(&vfx);
                    title_card_trigger(&title_card, current_level.name, 1);
                    biome_manager_set_zone(&biome_mgr, selected_zone);
                    audio_manager_play_zone_music(selected_zone);
                    is_paused = false;
                } else if (IsKeyPressed(KEY_Q) || IsKeyPressed(KEY_BACKSPACE) || (confirm && pause_selection == 3)) {
                    is_paused = false;
                    game_state = STATE_TITLE_SCREEN;
                    audio_manager_play_music(BGM_MANIA_TITLE);
                    continue;
                } else if (confirm && pause_selection == 0) {
                    is_paused = false;
                }
            }

            if (!is_paused) {
                if (IsKeyPressed(KEY_H) || IsKeyPressed(KEY_F3)) {
                    show_debug_panel = !show_debug_panel;
                }

                if (IsKeyPressed(KEY_R)) {
                    level_init(&current_level, selected_zone);
                    player_init(&player, current_level.start_x, current_level.start_y);
                    camera.target = (Vector2){ player.x, player.y - 40.0f };
                    vfx_init(&vfx);
                    title_card_trigger(&title_card, current_level.name, 1);
                }

                if (IsKeyPressed(KEY_L)) {
                    if (terrain_has_loop(&current_level.terrain)) {
                        const TerrainLoop *loop = terrain_get_loop(&current_level.terrain);
                        player_init(&player, loop->center_x - 160.0f, loop->center_y + loop->radius - PLAYER_HALF_HEIGHT);
                        player.ground_speed = 12.0f;
                        player.facing_right = true;
                        camera.target = (Vector2){ player.x, player.y - 40.0f };
                    }
                }

                if (IsKeyPressed(KEY_C)) {
                    camera_zoom_2x = !camera_zoom_2x;
                    camera.zoom = camera_zoom_2x ? 1.75f : 1.0f;
                }

                if (IsKeyPressed(KEY_B)) {
                    biome_manager_toggle(&biome_mgr);
                }

                PlayerInput input = { 0 };
                if (capture_mode) {
                    input.right = true;
                } else {
                    input.left         = IsKeyDown(KEY_LEFT) || IsKeyDown(KEY_A);
                    input.right        = IsKeyDown(KEY_RIGHT) || IsKeyDown(KEY_D);
                    input.up           = IsKeyDown(KEY_UP) || IsKeyDown(KEY_W);
                    input.down         = IsKeyDown(KEY_DOWN) || IsKeyDown(KEY_S);
                    input.jump_pressed = IsKeyPressed(KEY_SPACE) || IsKeyPressed(KEY_Z);
                    input.jump         = IsKeyDown(KEY_SPACE) || IsKeyDown(KEY_Z);
                }

                bool was_grounded = player.grounded;
                bool was_spindash = player.spindash;
                float prev_charge = player.spindash_charge;
                int prev_rings_collected = current_level.rings_collected;

                player_update(&player, input, &current_level.terrain);
                level_update(&current_level, &player, dt);

                // Audio & VFX triggers
                if (was_grounded && !was_spindash && player.jumping) {
                    audio_manager_play_sfx(SFX_JUMP);
                }
                if (!was_spindash && player.spindash) {
                    audio_manager_play_spindash_rev(player.spindash_charge);
                } else if (was_spindash && player.spindash && player.spindash_charge > prev_charge) {
                    audio_manager_play_spindash_rev(player.spindash_charge);
                }
                if (was_spindash && !player.spindash) {
                    audio_manager_play_sfx(SFX_SPINDASH_RELEASE);
                    vfx_spawn_burst(&vfx, player.x, player.y + 10.0f, 10, CLITERAL(Color){ 0, 232, 255, 255 }, 40.0f, 120.0f, 0.30f, 3.0f);
                }
                if (player.dropdash_charged_this_frame) {
                    audio_manager_play_sfx(SFX_DROPDASH_CHARGE);
                    vfx_spawn_burst(&vfx, player.x, player.y, 12, CLITERAL(Color){ 0, 235, 255, 255 }, 50.0f, 140.0f, 0.32f, 3.2f);
                }
                if (player.dropdash_released_this_frame) {
                    audio_manager_play_sfx(SFX_DROPDASH_RELEASE);
                    vfx_spawn_burst(&vfx, player.x, player.y + 14.0f, 16, WHITE, 60.0f, 180.0f, 0.38f, 3.8f);
                }
                if (current_level.rings_collected > prev_rings_collected) {
                    vfx_spawn_ring_sparkle(&vfx, player.x, player.y);
                }

                animation_update(&animator, &player);

                if (player.dropdash_ready || player.uv_surge_timer > 0.0f) {
                    vfx_spawn_uv_trail(&vfx, player.x, player.y, player.vx, player.vy, player.dropdash_ready);
                }
                if (fabsf(player.vx) > 8.5f || player.uv_surge_timer > 0.0f || player.dropdash_ready) {
                    Color tint = player.dropdash_ready
                        ? CLITERAL(Color){ 0, 235, 255, 255 }
                        : CLITERAL(Color){ 165, 90, 255, 255 };
                    vfx_record_afterimage(&vfx, player.x, player.y, animator.state, animator.current_frame, player.facing_right, player.angle, tint);
                }

                vfx_update(&vfx, dt);
                title_card_update(&title_card, dt);

                // Smooth Sonic Mania look-ahead camera
                float look_ahead = player.vx * 5.0f;
                if (look_ahead > 55.0f) look_ahead = 55.0f;
                if (look_ahead < -55.0f) look_ahead = -55.0f;
                camera.target.x += ((player.x + look_ahead) - camera.target.x) * 0.20f;
                camera.target.y += ((player.y - 40.0f) - camera.target.y) * 0.25f;
            }

            const BiomeData *cur_biome = biome_manager_get_current(&biome_mgr);
            Color clear_col = (cur_biome->sky_clear_color.a > 0)
                ? cur_biome->sky_clear_color
                : ((cur_biome->type == BIOME_NEON_METRO) ? CLITERAL(Color){ 10, 8, 24, 255 } : SKY_BLUE);

            BeginTextureMode(render_target);
            ClearBackground(clear_col);

            // 1. Multi-layer Parallax Background
            draw_parallax_layer(cur_biome->background, camera.target.x * 0.15f, SCREEN_WIDTH, SCREEN_HEIGHT);
            draw_parallax_layer(cur_biome->background_mid, camera.target.x * 0.40f, SCREEN_WIDTH, SCREEN_HEIGHT);

            // 2. World rendering in 2D camera mode
            BeginMode2D(camera);

            level_draw_lab_props_bg(&current_level);
            terrain_draw(&current_level.terrain, cur_biome, show_debug_panel);
            level_draw_lab_gimmicks_fg(&current_level);
            level_draw_objects(&current_level);
            level_draw_bumpers(&current_level);
            level_draw_rings(&current_level);
            enemies_draw(&current_level.enemies);
            level_draw_goal_post(&current_level);
            vfx_draw_afterimages(&vfx, sonic_texture);
            draw_sonic(sonic_texture, &player, &current_level.terrain, &animator, show_debug_panel);
            vfx_draw_particles(&vfx);

            EndMode2D();

            // 3. HUD & Sonic Mania Title Card
            level_draw_hud(&current_level, GetFPS(), show_debug_panel, &player, cur_biome);
            title_card_draw(&title_card, SCREEN_WIDTH, SCREEN_HEIGHT);

            // 4. Victory banner
            if (current_level.completed) {
                level_draw_victory_banner(&current_level);
            }

            // 5. Pause menu overlay
            if (is_paused) {
                draw_pause_overlay(pause_selection, selected_zone);
            }

            // Bottom bar
            DrawRectangle(10, SCREEN_HEIGHT - 28, SCREEN_WIDTH - 20, 22, Fade(BLACK, 0.72f));
            DrawText("[A/D] Move  [S] Roll  [S+SPACE] Spin Dash  [SPACE x2] Drop Dash  [ESC] Pause  [TAB] Zone  [R] Reset",
                     20, SCREEN_HEIGHT - 23, 12, RAYWHITE);

            EndTextureMode();

            BeginDrawing();
            ClearBackground(BLACK);
            DrawTexturePro(render_target.texture,
                           (Rectangle){ 0.0f, 0.0f, (float)SCREEN_WIDTH, -(float)SCREEN_HEIGHT },
                           (Rectangle){ 0.0f, 0.0f, (float)GetScreenWidth(), (float)GetScreenHeight() },
                           (Vector2){ 0.0f, 0.0f }, 0.0f, WHITE);
            EndDrawing();

            if (capture_mode) {
                sim_frame++;
                if (sim_frame >= capture_frames) {
                    Image shot_img = LoadImageFromTexture(render_target.texture);
                    ImageFlipVertical(&shot_img);
                    ExportImage(shot_img, capture_out);
                    UnloadImage(shot_img);
                    break;
                }
            }
        }
    }

    audio_manager_close();
    UnloadRenderTexture(render_target);
    UnloadTexture(sonic_texture);
    lab_gimmicks_unload_assets();
    biome_manager_unload(&biome_mgr);

    CloseWindow();
    return 0;
}
