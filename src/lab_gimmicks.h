#ifndef LAB_GIMMICKS_H
#define LAB_GIMMICKS_H

#include <stdbool.h>
#include "player.h"
#include "terrain.h"

#define MAX_HOLO_PLATFORMS 24
#define MAX_UV_BOOSTS      16
#define MAX_UV_LAMPS       24
#define MAX_LAB_PROPS      48

typedef struct Level Level;

typedef enum {
    HOLO_SOLID = 0,
    HOLO_WARN  = 1,
    HOLO_OFF   = 2
} HoloState;

typedef struct {
    float x1, x2, y;
    float emitter_y;
    int terrain_seg_idx;
    bool is_phasing;
    bool uv_variant;
    float phase_timer;
    float solid_dur;
    float warn_dur;
    float off_dur;
    HoloState state;
} HoloPlatform;

typedef struct {
    float x, y, width;
    int direction; // +1 right, -1 left
    float anim_timer;
    float cooldown;
} UVBoostPad;

typedef struct {
    float x, y_top, y_bottom, width;
    bool is_hazard_laser;
    float cycle_timer;
    float off_dur;
    float charge_dur;
    float active_dur;
    int state; // 0 = OFF, 1 = CHARGE, 2 = ACTIVE
} UVLampBeam;

typedef enum {
    PROP_HOLO_ARMOR   = 0,
    PROP_HOLO_TORUS   = 1,
    PROP_DATA_MONITOR = 2,
    PROP_UV_POD       = 3,
    PROP_GANTRY_CRANE = 4
} LabPropType;

typedef struct {
    float x, y, scale, phase;
    LabPropType type;
} LabProp;

typedef struct {
    HoloPlatform holo_platforms[MAX_HOLO_PLATFORMS];
    int holo_count;
    UVBoostPad uv_boosts[MAX_UV_BOOSTS];
    int boost_count;
    UVLampBeam uv_lamps[MAX_UV_LAMPS];
    int lamp_count;
    LabProp props[MAX_LAB_PROPS];
    int prop_count;
} LabGimmickSet;

void lab_gimmicks_init(LabGimmickSet *set);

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
);

void lab_gimmicks_add_uv_boost(LabGimmickSet *set, float x, float y, float width, int direction);

void lab_gimmicks_add_uv_lamp(
    LabGimmickSet *set,
    float x,
    float y_top,
    float y_bottom,
    float width,
    bool is_hazard_laser,
    float initial_phase
);

void lab_gimmicks_add_prop(LabGimmickSet *set, LabPropType type, float x, float y, float scale, float phase);

void lab_gimmicks_update(LabGimmickSet *set, Terrain *terrain, Player *player, Level *level, float dt);

#ifndef HEADLESS_TEST
#include "raylib.h"
void lab_gimmicks_load_assets(void);
void lab_gimmicks_unload_assets(void);
Texture2D lab_gimmicks_get_props_texture(void);
void lab_gimmicks_draw_background_props(const LabGimmickSet *set);
void lab_gimmicks_draw_foreground(const LabGimmickSet *set);
#endif

#endif // LAB_GIMMICKS_H
