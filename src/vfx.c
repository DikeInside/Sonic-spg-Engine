#ifndef HEADLESS_TEST

#include "vfx.h"
#include "sprite_meta.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifndef PI
#define PI 3.14159265358979323846f
#endif

void vfx_init(VfxSystem *sys) {
    if (!sys) return;
    memset(sys, 0, sizeof(VfxSystem));
}

static void spawn_one(VfxSystem *sys, float x, float y, float vx, float vy, Color color, float life, float size) {
    for (int i = 0; i < MAX_VFX_PARTICLES; i++) {
        if (!sys->particles[i].active) {
            VfxParticle *p = &sys->particles[i];
            p->x = x;
            p->y = y;
            p->vx = vx;
            p->vy = vy;
            p->color = color;
            p->life = life;
            p->max_life = life;
            p->size = size;
            p->active = true;
            return;
        }
    }
}

void vfx_spawn_burst(VfxSystem *sys, float x, float y, int count, Color color, float speed_min, float speed_max, float life, float size) {
    if (!sys) return;
    for (int i = 0; i < count; i++) {
        float ang = ((float)i / (float)(count > 0 ? count : 1)) * 2.0f * PI + ((float)(rand() % 100) * 0.005f);
        float t = (float)(rand() % 100) / 100.0f;
        float spd = speed_min + (speed_max - speed_min) * t;
        spawn_one(sys, x, y, cosf(ang) * spd, sinf(ang) * spd, color, life, size);
    }
}

void vfx_spawn_ring_sparkle(VfxSystem *sys, float x, float y) {
    vfx_spawn_burst(sys, x, y, 8, CLITERAL(Color){ 255, 240, 110, 255 }, 35.0f, 95.0f, 0.35f, 3.0f);
}

void vfx_spawn_uv_trail(VfxSystem *sys, float x, float y, float vx, float vy, bool is_dropdash) {
    if (!sys) return;
    Color col = is_dropdash
        ? CLITERAL(Color){ 0, 235, 255, 255 }
        : CLITERAL(Color){ 170, 90, 255, 255 };
    float jx = ((float)(rand() % 20) - 10.0f);
    float jy = ((float)(rand() % 20) - 10.0f);
    spawn_one(sys, x + jx, y + jy, -vx * 4.0f, -vy * 4.0f - 10.0f, col, 0.28f, is_dropdash ? 3.5f : 2.8f);
}

void vfx_record_afterimage(VfxSystem *sys, float x, float y, AnimationState state, int frame, bool facing_right, float angle, Color tint) {
    if (!sys) return;
    sys->frame_counter++;
    if ((sys->frame_counter & 1) != 0) return;

    Afterimage *a = &sys->afterimages[sys->afterimage_cursor];
    sys->afterimage_cursor = (sys->afterimage_cursor + 1) % MAX_AFTERIMAGES;

    a->x = x;
    a->y = y;
    a->state = state;
    a->frame = frame;
    a->facing_right = facing_right;
    a->angle = angle;
    a->alpha = 0.55f;
    a->tint = tint;
    a->active = true;
}

void vfx_update(VfxSystem *sys, float dt) {
    if (!sys) return;
    for (int i = 0; i < MAX_VFX_PARTICLES; i++) {
        VfxParticle *p = &sys->particles[i];
        if (!p->active) continue;
        p->x += p->vx * dt;
        p->y += p->vy * dt;
        p->vx *= 0.94f;
        p->vy *= 0.94f;
        p->life -= dt;
        if (p->life <= 0.0f) p->active = false;
    }

    for (int i = 0; i < MAX_AFTERIMAGES; i++) {
        Afterimage *a = &sys->afterimages[i];
        if (!a->active) continue;
        a->alpha -= dt * 2.8f;
        if (a->alpha <= 0.0f) a->active = false;
    }
}

void vfx_draw_afterimages(const VfxSystem *sys, Texture2D sonic_texture) {
    if (!sys) return;
    for (int i = 0; i < MAX_AFTERIMAGES; i++) {
        const Afterimage *a = &sys->afterimages[i];
        if (!a->active) continue;

        Rectangle src_rec;
        Vector2 origin;
        int f = a->frame;

        if (a->state == ANIM_RUN) {
            if (f < 0 || f >= SPRITE_RUN_FRAME_COUNT) f = 0;
            src_rec = SPRITE_RUN_RECTS[f];
            origin = SPRITE_RUN_ORIGIN;
        } else if (a->state == ANIM_ROLL) {
            if (f < 0 || f >= SPRITE_ROLL_FRAME_COUNT) f = 0;
            src_rec = SPRITE_ROLL_RECTS[f];
            origin = SPRITE_ROLL_ORIGIN;
        } else {
            src_rec = SPRITE_IDLE_RECTS[0];
            origin = SPRITE_IDLE_ORIGIN;
        }

        if (!a->facing_right) src_rec.width = -src_rec.width;
        Rectangle dest_rec = { a->x, a->y, SPRITE_DRAW_WIDTH, SPRITE_DRAW_HEIGHT };
        float rot = (a->state == ANIM_ROLL) ? 0.0f : -a->angle;
        DrawTexturePro(sonic_texture, src_rec, dest_rec, origin, rot, Fade(a->tint, a->alpha));
    }
}

void vfx_draw_particles(const VfxSystem *sys) {
    if (!sys) return;
    for (int i = 0; i < MAX_VFX_PARTICLES; i++) {
        const VfxParticle *p = &sys->particles[i];
        if (!p->active) continue;
        float a = p->life / (p->max_life > 0.0f ? p->max_life : 1.0f);
        DrawCircle((int)p->x, (int)p->y, p->size * a + 0.8f, Fade(p->color, a));
    }
}

void title_card_trigger(ManiaTitleCard *tc, const char *zone_title, int act_num) {
    if (!tc) return;
    tc->active = true;
    tc->timer = 0.0f;
    tc->duration = 2.8f;
    tc->act_num = act_num;
    snprintf(tc->zone_title, sizeof(tc->zone_title), "%s", zone_title ? zone_title : "ZONE");
}

void title_card_update(ManiaTitleCard *tc, float dt) {
    if (!tc || !tc->active) return;
    tc->timer += dt;
    if (tc->timer >= tc->duration) {
        tc->active = false;
    }
}

void title_card_draw(const ManiaTitleCard *tc, int screen_w, int screen_h) {
    if (!tc || !tc->active) return;

    float t = tc->timer;
    float enter = 0.45f;
    float hold_end = 2.15f;
    float exit_end = tc->duration;

    float slide = 1.0f;
    if (t < enter) {
        float u = t / enter;
        slide = 1.0f - powf(1.0f - u, 3.0f);
    } else if (t > hold_end) {
        float u = (t - hold_end) / (exit_end - hold_end);
        if (u > 1.0f) u = 1.0f;
        slide = 1.0f - (u * u * u);
    }

    Color obsidian = CLITERAL(Color){ 11, 16, 33, 240 };
    Color cyan     = CLITERAL(Color){ 0, 229, 255, 255 };
    Color uv       = CLITERAL(Color){ 157, 78, 221, 255 };
    Color gold     = CLITERAL(Color){ 255, 209, 102, 255 };

    // Top-right descending Mania color bars
    float ribbon_x = (float)screen_w - 300.0f * slide;
    DrawRectangle((int)ribbon_x, 0, 320, (int)(screen_h * 0.48f), Fade(obsidian, 0.92f));
    DrawRectangle((int)(ribbon_x - 16), 0, 16, (int)(screen_h * 0.48f), cyan);
    DrawRectangle((int)(ribbon_x - 28), 0, 12, (int)(screen_h * 0.48f), uv);

    // Horizontal sliding main title banner
    float banner_w = 600.0f;
    float banner_x = -banner_w + (banner_w + 180.0f) * slide;
    float banner_y = 148.0f;

    DrawRectangle((int)banner_x, (int)banner_y, (int)banner_w, 86, obsidian);
    DrawRectangle((int)banner_x, (int)banner_y, (int)banner_w, 5, cyan);
    DrawRectangle((int)banner_x, (int)(banner_y + 81), (int)banner_w, 5, gold);

    // Strip " Zone" suffix visually if present, or display full uppercase title cleanly
    char upper[64];
    size_t len = strlen(tc->zone_title);
    for (size_t i = 0; i < len && i < sizeof(upper) - 1; i++) {
        char c = tc->zone_title[i];
        upper[i] = (c >= 'a' && c <= 'z') ? (char)(c - 32) : c;
    }
    upper[(len < sizeof(upper)) ? len : sizeof(upper) - 1] = '\0';

    DrawText(upper, (int)banner_x + 26, (int)banner_y + 18, 28, WHITE);
    DrawText("SONIC MANIA EDITION", (int)banner_x + 26, (int)banner_y + 54, 14, cyan);

    // Act diamond/badge sliding from right
    float badge_x = (float)screen_w - 220.0f * slide;
    float badge_y = 224.0f;
    DrawRectangle((int)badge_x, (int)badge_y, 140, 54, uv);
    DrawRectangleLinesEx((Rectangle){ badge_x, badge_y, 140.0f, 54.0f }, 3.0f, gold);
    char act_buf[16];
    snprintf(act_buf, sizeof(act_buf), "ACT %d", tc->act_num);
    DrawText(act_buf, (int)badge_x + 22, (int)badge_y + 14, 28, gold);
}

#endif // HEADLESS_TEST
