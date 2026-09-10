#include <stdio.h>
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
#include "level.h"

#define SCREEN_WIDTH  960
#define SCREEN_HEIGHT 540

// Colori tema Sonic retro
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
    float x = player->x;
    float y = player->y;

    // Disegna sensori solo se il pannello di debug e' abilitato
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

        // Sensori orizzontali vita
        float wall_left_x  = x - SENSOR_WALL_OFFSET_X;
        float wall_right_x = x + SENSOR_WALL_OFFSET_X;
        DrawLine((int)wall_left_x, (int)y, (int)wall_right_x, (int)y, Fade(YELLOW, 0.8f));
        DrawCircle((int)wall_left_x, (int)y, 2.0f, GOLD);
        DrawCircle((int)wall_right_x, (int)y, 2.0f, GOLD);
    }

    // Rendering sprite animato con rotazione continua per pendenze e loop 360°
    animation_draw_player(texture, player, anim);
}

// Disegna il logo retro Sonic con ali dorate, emblema centrale e nastro stilizzato
static void draw_retro_logo(int center_x, int center_y) {
    // 1. Ali dorate retro
    int wing_span = 175;
    int wing_h    = 34;

    // Ala sinistra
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

    // Ala destra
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

    // 2. Medaglione circolare centrale
    DrawCircle(center_x, center_y, 64.0f, CLITERAL(Color){ 180, 110, 0, 255 });
    DrawCircle(center_x, center_y, 59.0f, GOLD);
    DrawCircle(center_x, center_y, 52.0f, CLITERAL(Color){ 10, 50, 190, 255 });

    // Piume / raggi interni
    DrawCircle(center_x, center_y, 47.0f, CLITERAL(Color){ 20, 90, 240, 255 });

    // Disegno stilizzato della sagoma di Sonic che spunta dal medaglione
    DrawCircle(center_x - 2, center_y - 4, 25.0f, SONIC_BLUE);
    // Aculei a sinistra
    DrawTriangle(
        (Vector2){ (float)(center_x - 15), (float)(center_y - 15) },
        (Vector2){ (float)(center_x - 42), (float)(center_y - 25) },
        (Vector2){ (float)(center_x - 20), (float)(center_y - 2) },
        SONIC_BLUE
    );
    DrawTriangle(
        (Vector2){ (float)(center_x - 20), (float)(center_y - 2) },
        (Vector2){ (float)(center_x - 44), (float)(center_y + 8) },
        (Vector2){ (float)(center_x - 12), (float)(center_y + 14) },
        SONIC_BLUE
    );
    // Muso pesca
    DrawEllipse(center_x + 8, center_y + 2, 16.0f, 13.0f, SONIC_PEACH);
    // Occhio bianco
    DrawEllipse(center_x - 2, center_y - 8, 9.0f, 13.0f, WHITE);
    DrawCircle(center_x + 1, center_y - 6, 4.0f, BLACK);
    DrawCircle(center_x + 2, center_y - 8, 1.5f, WHITE);
    // Naso
    DrawCircle(center_x + 18, center_y - 2, 3.5f, BLACK);
    // Sorriso smagliante
    DrawLine(center_x + 6, center_y + 8, center_x + 16, center_y + 4, BLACK);

    // 3. Nastro / Banner stilizzato sotto il medaglione
    int ribbon_w = 420;
    int ribbon_h = 44;
    int ribbon_x = center_x - ribbon_w / 2;
    int ribbon_y = center_y + 36;

    // Code nastro sinistra e destra
    DrawTriangle(
        (Vector2){ (float)ribbon_x, (float)ribbon_y },
        (Vector2){ (float)(ribbon_x - 24), (float)(ribbon_y + ribbon_h / 2) },
        (Vector2){ (float)ribbon_x, (float)(ribbon_y + ribbon_h) },
        CLITERAL(Color){ 160, 20, 20, 255 }
    );
    DrawTriangle(
        (Vector2){ (float)(ribbon_x + ribbon_w), (float)ribbon_y },
        (Vector2){ (float)(ribbon_x + ribbon_w), (float)(ribbon_y + ribbon_h) },
        (Vector2){ (float)(ribbon_x + ribbon_w + 24), (float)(ribbon_y + ribbon_h / 2) },
        CLITERAL(Color){ 160, 20, 20, 255 }
    );

    // Corpo centrale del nastro
    DrawRectangle(ribbon_x, ribbon_y, ribbon_w, ribbon_h, CLITERAL(Color){ 245, 245, 240, 255 });
    DrawRectangleLinesEx((Rectangle){ (float)ribbon_x, (float)ribbon_y, (float)ribbon_w, (float)ribbon_h }, 3.0f, GOLD);

    // Testo nel nastro
    const char *title_text = "SONIC THE HEDGEHOG";
    int title_fs = 26;
    int title_tw = MeasureText(title_text, title_fs);
    // Ombra 3D
    DrawText(title_text, center_x - title_tw / 2 + 2, ribbon_y + 10, title_fs, CLITERAL(Color){ 180, 20, 20, 255 });
    DrawText(title_text, center_x - title_tw / 2, ribbon_y + 8, title_fs, SONIC_BLUE);

    // Sottotitolo elegante
    const char *sub_text = "C99 CLASSIC 60 FPS ENGINE";
    int sub_fs = 13;
    int sub_tw = MeasureText(sub_text, sub_fs);
    DrawText(sub_text, center_x - sub_tw / 2, ribbon_y + ribbon_h + 6, sub_fs, GOLD);
}

// Disegna la schermata dei Crediti
static void draw_credits_screen(void) {
    int box_w = 660;
    int box_h = 420;
    int box_x = (SCREEN_WIDTH - box_w) / 2;
    int box_y = (SCREEN_HEIGHT - box_h) / 2;

    DrawRectangle(box_x, box_y, box_w, box_h, Fade(BLACK, 0.92f));
    DrawRectangleLinesEx((Rectangle){ (float)box_x, (float)box_y, (float)box_w, (float)box_h }, 3.0f, GOLD);

    DrawText("SONIC PHYSICS ENGINE - CREDITS", box_x + 95, box_y + 24, 24, YELLOW);
    DrawLine(box_x + 40, box_y + 58, box_x + box_w - 40, box_y + 58, Fade(GOLD, 0.6f));

    int line_y = box_y + 75;
    int spacing = 28;

    DrawText("ENGINE & MATH ARCHITECTURE", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("C99 Modular Euler Integration, Subpixel Precision", box_x + 40, line_y + 16, 13, WHITE);

    line_y += spacing + 12;
    DrawText("PHYSICS VALIDATION SUITE", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("14 Scenarios 100% Passed (Friction, Roll, Jump, Loop 360, SpinDash)", box_x + 40, line_y + 16, 13, WHITE);

    line_y += spacing + 12;
    DrawText("LEVEL & COLLISION SYSTEM", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("Green Coast Act 1 (4000px), Dual Foot Sensors, Waist Pushback", box_x + 40, line_y + 16, 13, WHITE);

    line_y += spacing + 12;
    DrawText("AUDIO & GRAPHICS SUBSYSTEMS", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("Streaming BGM (Title/Stage), Genesis-style Synth SFX, Raylib 60 FPS", box_x + 40, line_y + 16, 13, WHITE);

    line_y += spacing + 12;
    DrawText("ORIGINAL CONCEPT & CHARACTERS", box_x + 40, line_y, 14, SKYBLUE);
    DrawText("Sonic Team / SEGA Genesis (1991)", box_x + 40, line_y + 16, 13, WHITE);

    // Prompt di ritorno
    bool blink = ((int)(GetTime() * 3.0) & 1) != 0;
    if (blink) {
        DrawText("PRESS ENTER / SPACE / ESC TO RETURN", box_x + 165, box_y + box_h - 35, 16, RAYWHITE);
    }
}

int main(void) {
    InitWindow(SCREEN_WIDTH, SCREEN_HEIGHT, "Sonic Physics Engine - C99 60 FPS");
    SetTargetFPS(60);

    // Inizializzazione modulo audio e avvio musica Title Screen
    audio_manager_init();
    audio_manager_play_music(BGM_TITLE);

    // Caricamento texture sprite Sonic all'avvio
    Texture2D sonic_texture = LoadTexture("assets/sprites/sonic_sheet.png");
    SetTextureFilter(sonic_texture, TEXTURE_FILTER_POINT);

    // Gestore biomi grafici (Green Hill & Neon Metro)
    BiomeManager biome_mgr;
    biome_manager_init(&biome_mgr);

    PlayerAnimator animator;
    animation_init(&animator);

    // Livello e Giocatore
    Level current_level;
    LevelId selected_level = LEVEL_GREEN_COAST_ACT_1;
    level_init(&current_level, selected_level);

    Player player;
    player_init(&player, current_level.start_x, current_level.start_y);

    Camera2D camera = { 0 };
    camera.target = (Vector2){ player.x, player.y - 40.0f };
    camera.offset = (Vector2){ SCREEN_WIDTH / 2.0f, SCREEN_HEIGHT / 2.0f };
    camera.rotation = 0.0f;
    camera.zoom = 1.75f;
    bool camera_zoom_2x = true;

    // Macchina a stati
    GameState game_state = STATE_TITLE_SCREEN;
    int menu_selection = 0; // 0: Start Game, 1: Level Select, 2: Credits
    bool show_debug_panel = false; // Pannello telemetria nascosto di default

    while (!WindowShouldClose()) {
        // Streaming audio continuo ad ogni frame
        audio_manager_update();

        float dt = GetFrameTime();
        if (dt > 0.033f) dt = 1.0f / 60.0f; // Clamp per evitare salti a 60 FPS

        // ====================================================================
        // GESTIONE STATO: TITLE SCREEN
        // ====================================================================
        if (game_state == STATE_TITLE_SCREEN) {
            // Navigazione menu
            if (IsKeyPressed(KEY_UP) || IsKeyPressed(KEY_W)) {
                menu_selection = (menu_selection + 2) % 3;
            }
            if (IsKeyPressed(KEY_DOWN) || IsKeyPressed(KEY_S)) {
                menu_selection = (menu_selection + 1) % 3;
            }

            // Selezione opzioni / cambio livello
            if (menu_selection == 1) {
                if (IsKeyPressed(KEY_LEFT) || IsKeyPressed(KEY_A) || IsKeyPressed(KEY_RIGHT) || IsKeyPressed(KEY_D)) {
                    selected_level = (selected_level == LEVEL_GREEN_COAST_ACT_1) ? LEVEL_GAUNTLET_ARENA : LEVEL_GREEN_COAST_ACT_1;
                }
            }

            // Conferma
            if (IsKeyPressed(KEY_ENTER) || IsKeyPressed(KEY_SPACE)) {
                if (menu_selection == 0) {
                    // START GAME
                    level_init(&current_level, selected_level);
                    player_init(&player, current_level.start_x, current_level.start_y);
                    game_state = STATE_GAMEPLAY;
                    audio_manager_play_music(BGM_STAGE);
                } else if (menu_selection == 1) {
                    // Commuta livello e avvia
                    selected_level = (selected_level == LEVEL_GREEN_COAST_ACT_1) ? LEVEL_GAUNTLET_ARENA : LEVEL_GREEN_COAST_ACT_1;
                } else if (menu_selection == 2) {
                    // CREDITS
                    game_state = STATE_CREDITS;
                }
            }

            // Disegno Title Screen
            BeginDrawing();
            ClearBackground(SKY_BLUE);

            // Sfondo panoramico del bioma
            const BiomeData *cur_biome = biome_manager_get_current(&biome_mgr);
            {
                Texture2D bg_tex = cur_biome->background;
                float bg_scale = (float)SCREEN_HEIGHT / (float)bg_tex.height;
                float bg_draw_w = bg_tex.width * bg_scale;
                float scroll_x = GetTime() * 30.0f; // Lieve scorrimento continuo
                float offset_x = fmodf(scroll_x, bg_draw_w);

                for (float bx = -offset_x; bx < SCREEN_WIDTH; bx += bg_draw_w) {
                    Rectangle src = { 0.0f, 0.0f, (float)bg_tex.width, (float)bg_tex.height };
                    Rectangle dst = { bx, 0.0f, bg_draw_w, (float)SCREEN_HEIGHT };
                    DrawTexturePro(bg_tex, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
                }
            }

            // Logo retro Sonic al centro
            draw_retro_logo(SCREEN_WIDTH / 2, 135);

            // Scritta lampeggiante / pulsante
            float pulse = sinf(GetTime() * 5.0f);
            if (pulse > -0.2f) {
                const char *press_txt = "PRESS ENTER / SPACE TO PLAY";
                int p_tw = MeasureText(press_txt, 18);
                DrawRectangle((SCREEN_WIDTH - p_tw) / 2 - 12, 276, p_tw + 24, 28, Fade(BLACK, 0.65f));
                DrawRectangleLines((SCREEN_WIDTH - p_tw) / 2 - 12, 276, p_tw + 24, 28, GOLD);
                DrawText(press_txt, (SCREEN_WIDTH - p_tw) / 2, 281, 18, YELLOW);
            }

            // Menu Opzioni di Selezione
            int menu_y = 330;
            int menu_spacing = 38;
            int menu_w = 480;
            int menu_x = (SCREEN_WIDTH - menu_w) / 2;

            for (int i = 0; i < 3; i++) {
                int item_y = menu_y + i * menu_spacing;
                bool is_sel = (i == menu_selection);

                DrawRectangle(menu_x, item_y, menu_w, 32, is_sel ? Fade(DARKBLUE, 0.85f) : Fade(BLACK, 0.70f));
                DrawRectangleLinesEx((Rectangle){ (float)menu_x, (float)item_y, (float)menu_w, 32.0f }, is_sel ? 2.0f : 1.0f, is_sel ? GOLD : GRAY);

                char opt_buf[128];
                if (i == 0) {
                    snprintf(opt_buf, sizeof(opt_buf), "1. START GAME (%s)", (selected_level == LEVEL_GREEN_COAST_ACT_1) ? "Green Coast Act 1" : "Gauntlet Loop Arena");
                } else if (i == 1) {
                    snprintf(opt_buf, sizeof(opt_buf), "2. LEVEL SELECT: < %s >", (selected_level == LEVEL_GREEN_COAST_ACT_1) ? "Green Coast Act 1" : "Gauntlet Loop Arena");
                } else {
                    snprintf(opt_buf, sizeof(opt_buf), "3. CREDITS");
                }

                if (is_sel) {
                    DrawText(">", menu_x + 15, item_y + 7, 18, GOLD);
                    DrawText("<", menu_x + menu_w - 25, item_y + 7, 18, GOLD);
                    DrawText(opt_buf, menu_x + 35, item_y + 7, 17, YELLOW);
                } else {
                    DrawText(opt_buf, menu_x + 35, item_y + 7, 17, RAYWHITE);
                }
            }

            // Guida controlli menu a fondo schermo
            DrawRectangle(10, SCREEN_HEIGHT - 32, SCREEN_WIDTH - 20, 24, Fade(BLACK, 0.75f));
            DrawText("[UP/DOWN / W/S] Select  [LEFT/RIGHT] Toggle Level  [ENTER/SPACE] Confirm", 24, SCREEN_HEIGHT - 27, 13, LIGHTGRAY);

            EndDrawing();
        }

        // ====================================================================
        // GESTIONE STATO: CREDITS
        // ====================================================================
        else if (game_state == STATE_CREDITS) {
            if (IsKeyPressed(KEY_ENTER) || IsKeyPressed(KEY_SPACE) || IsKeyPressed(KEY_ESCAPE)) {
                game_state = STATE_TITLE_SCREEN;
            }

            BeginDrawing();
            ClearBackground(SKY_BLUE);

            const BiomeData *cur_biome = biome_manager_get_current(&biome_mgr);
            {
                Texture2D bg_tex = cur_biome->background;
                float bg_scale = (float)SCREEN_HEIGHT / (float)bg_tex.height;
                float bg_draw_w = bg_tex.width * bg_scale;
                for (float bx = 0; bx < SCREEN_WIDTH; bx += bg_draw_w) {
                    Rectangle src = { 0.0f, 0.0f, (float)bg_tex.width, (float)bg_tex.height };
                    Rectangle dst = { bx, 0.0f, bg_draw_w, (float)SCREEN_HEIGHT };
                    DrawTexturePro(bg_tex, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
                }
            }

            draw_credits_screen();
            EndDrawing();
        }

        // ====================================================================
        // GESTIONE STATO: GAMEPLAY
        // ====================================================================
        else if (game_state == STATE_GAMEPLAY) {
            // Tasto ESC: ritorno a Title Screen con ripristino di BGM_TITLE
            if (IsKeyPressed(KEY_ESCAPE)) {
                game_state = STATE_TITLE_SCREEN;
                audio_manager_play_music(BGM_TITLE);
                continue;
            }

            // Tasto H o F3: Toggle pannello telemetria debug
            if (IsKeyPressed(KEY_H) || IsKeyPressed(KEY_F3)) {
                show_debug_panel = !show_debug_panel;
            }

            // Tasto R: reset del livello e del giocatore
            if (IsKeyPressed(KEY_R)) {
                level_init(&current_level, selected_level);
                player_init(&player, current_level.start_x, current_level.start_y);
            }

            // Tasto L: Warp prima del loop a velocità elevata (test)
            if (IsKeyPressed(KEY_L)) {
                if (terrain_has_loop(&current_level.terrain)) {
                    const TerrainLoop *loop = terrain_get_loop(&current_level.terrain);
                    player_init(&player, loop->center_x - 160.0f, loop->center_y + loop->radius - PLAYER_HALF_HEIGHT);
                    player.ground_speed = 12.0f;
                    player.facing_right = true;
                }
            }

            // Toggle camera zoom (C)
            if (IsKeyPressed(KEY_C)) {
                camera_zoom_2x = !camera_zoom_2x;
                camera.zoom = camera_zoom_2x ? 1.75f : 1.0f;
            }

            // Toggle Bioma (B)
            if (IsKeyPressed(KEY_B)) {
                biome_manager_toggle(&biome_mgr);
            }

            // Se il livello e' completato e si preme ENTER/SPACE: ritorna al menu
            if (current_level.completed && current_level.finish_timer > 3.5f) {
                if (IsKeyPressed(KEY_ENTER) || IsKeyPressed(KEY_SPACE)) {
                    game_state = STATE_TITLE_SCREEN;
                    audio_manager_play_music(BGM_TITLE);
                    continue;
                }
            }

            // --- INPUT HANDLING DEL GIOCATORE ---
            PlayerInput input = { 0 };
            input.left         = IsKeyDown(KEY_LEFT) || IsKeyDown(KEY_A);
            input.right        = IsKeyDown(KEY_RIGHT) || IsKeyDown(KEY_D);
            input.up           = IsKeyDown(KEY_UP) || IsKeyDown(KEY_W);
            input.down         = IsKeyDown(KEY_DOWN) || IsKeyDown(KEY_S);
            input.jump_pressed = IsKeyPressed(KEY_SPACE) || IsKeyPressed(KEY_Z);
            input.jump         = IsKeyDown(KEY_SPACE) || IsKeyDown(KEY_Z);

            // Cattura stati fisici precedenti per rilevazione trigger audio
            bool was_grounded = player.grounded;
            bool was_spindash = player.spindash;
            float prev_charge = player.spindash_charge;

            // --- AGGIORNAMENTO SIMULAZIONE FISICA ---
            player_update(&player, input, &current_level.terrain);

            // --- AGGIORNAMENTO LIVELLO (Anelli & Goal Post) ---
            level_update(&current_level, &player, dt);

            // --- TRIGGER AUDIO SFX ---
            // 1. Jump SFX
            if (was_grounded && !was_spindash && player.jumping) {
                audio_manager_play_sfx(SFX_JUMP);
            }
            // 2. Spin Dash Rev SFX
            if (!was_spindash && player.spindash) {
                audio_manager_play_spindash_rev(player.spindash_charge);
            } else if (was_spindash && player.spindash && player.spindash_charge > prev_charge) {
                audio_manager_play_spindash_rev(player.spindash_charge);
            }
            // 3. Spin Dash Release SFX
            if (was_spindash && !player.spindash) {
                audio_manager_play_sfx(SFX_SPINDASH_RELEASE);
            }

            // Aggiornamento animazione sprite Sonic
            animation_update(&animator, &player);

            // --- AGGIORNAMENTO TELECAMERA ---
            camera.target.x = player.x;
            camera.target.y = player.y - 40.0f;

            const BiomeData *cur_biome = biome_manager_get_current(&biome_mgr);

            // --- RENDERING MONDO & HUD ---
            BeginDrawing();
            ClearBackground((cur_biome->type == BIOME_NEON_METRO) ? CLITERAL(Color){ 10, 8, 24, 255 } : SKY_BLUE);

            // 1. Sfondo panoramico con parallasse
            {
                Texture2D bg_tex = cur_biome->background;
                float bg_scale = (float)SCREEN_HEIGHT / (float)bg_tex.height;
                float bg_draw_w = bg_tex.width * bg_scale;
                float scroll_x = camera.target.x * 0.2f;
                float offset_x = fmodf(scroll_x, bg_draw_w);
                if (offset_x < 0.0f) offset_x += bg_draw_w;

                for (float bx = -offset_x; bx < SCREEN_WIDTH; bx += bg_draw_w) {
                    Rectangle src = { 0.0f, 0.0f, (float)bg_tex.width, (float)bg_tex.height };
                    Rectangle dst = { bx, 0.0f, bg_draw_w, (float)SCREEN_HEIGHT };
                    DrawTexturePro(bg_tex, src, dst, (Vector2){ 0, 0 }, 0.0f, WHITE);
                }
            }

            // 2. Mondo con telecamera 2D
            BeginMode2D(camera);

            // Geometria terreno e Gauntlet Loop 360°
            terrain_draw(&current_level.terrain, cur_biome);

            // Anelli dorati animati
            level_draw_rings(&current_level);

            // Goal Post (Signpost animato)
            level_draw_goal_post(&current_level);

            // Personaggio Sonic animato
            draw_sonic(sonic_texture, &player, &current_level.terrain, &animator, show_debug_panel);

            EndMode2D();

            // 3. HUD Classico Sonic in alto a sinistra e Debug Overlay (se abilitato con [H])
            level_draw_hud(&current_level, GetFPS(), show_debug_panel, &player, cur_biome);

            // 4. Banner celebrativo a fine livello
            if (current_level.completed) {
                level_draw_victory_banner(&current_level);
            }

            // Barra di aiuto rapido in basso
            DrawRectangle(10, SCREEN_HEIGHT - 28, SCREEN_WIDTH - 20, 22, Fade(BLACK, 0.70f));
            DrawText("[A/D] Run  [S] Roll  [S+SPACE] Spin Dash  [SPACE] Jump  [H] Debug Panel  [B] Biome  [R] Reset  [ESC] Title",
                     20, SCREEN_HEIGHT - 23, 12, RAYWHITE);

            EndDrawing();
        }
    }

    // Chiusura e rilascio delle risorse VRAM ed audio
    audio_manager_close();
    UnloadTexture(sonic_texture);
    biome_manager_unload(&biome_mgr);

    CloseWindow();
    return 0;
}
