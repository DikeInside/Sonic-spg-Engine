#ifndef VFX_H
#define VFX_H

#ifndef HEADLESS_TEST
#include <stdbool.h>
#include "raylib.h"
#include "animation.h"

#define MAX_VFX_PARTICLES 160
#define MAX_AFTERIMAGES   8

typedef struct {
    float x, y;
    float vx, vy;
    float life, max_life;
    float size;
    Color color;
    bool active;
} VfxParticle;

typedef struct {
    float x, y;
    AnimationState state;
    int frame;
    bool facing_right;
    float angle;
    float alpha;
    Color tint;
    bool active;
} Afterimage;

typedef struct {
    VfxParticle particles[MAX_VFX_PARTICLES];
    Afterimage afterimages[MAX_AFTERIMAGES];
    int afterimage_cursor;
    int frame_counter;
} VfxSystem;

typedef struct {
    bool active;
    float timer;
    float duration;
    char zone_title[64];
    int act_num;
} ManiaTitleCard;

void vfx_init(VfxSystem *sys);
void vfx_spawn_burst(VfxSystem *sys, float x, float y, int count, Color color, float speed_min, float speed_max, float life, float size);
void vfx_spawn_ring_sparkle(VfxSystem *sys, float x, float y);
void vfx_spawn_uv_trail(VfxSystem *sys, float x, float y, float vx, float vy, bool is_dropdash);
void vfx_record_afterimage(VfxSystem *sys, float x, float y, AnimationState state, int frame, bool facing_right, float angle, Color tint);
void vfx_update(VfxSystem *sys, float dt);
void vfx_draw_afterimages(const VfxSystem *sys, Texture2D sonic_texture);
void vfx_draw_particles(const VfxSystem *sys);

void title_card_trigger(ManiaTitleCard *tc, const char *zone_title, int act_num);
void title_card_update(ManiaTitleCard *tc, float dt);
void title_card_draw(const ManiaTitleCard *tc, int screen_w, int screen_h);

#endif // HEADLESS_TEST
#endif // VFX_H
