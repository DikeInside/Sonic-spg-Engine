#ifndef TERRAIN_H
#define TERRAIN_H

#include <stdbool.h>

#define DEFAULT_FLOOR_Y 400.0f
#define MAX_TERRAIN_SEGMENTS 512
#define MAX_TERRAIN_WALLS 64

typedef enum {
    SURFACE_SOLID = 0,
    SURFACE_HOLO_CYAN = 1,
    SURFACE_HOLO_UV = 2
} SurfaceStyle;

typedef struct {
    float x1, y1;
    float x2, y2;
    float angle; // Degrees (0 = flat, >0 = uphill to right, <0 = downhill to right)
    int layer;
    bool active;
    bool thin_platform;
    SurfaceStyle surface_style;
} TerrainSegment;

typedef struct {
    float x;
    float y_top;
    float y_bottom;
    int solid_direction; // +1: blocks rightward motion, -1: blocks leftward motion, 0: both
    int layer;
} TerrainWall;

// Loop trigger structure
typedef struct {
    float x;
    float y;
    float trigger_angle; // Degrees on loop (45.0 for Trigger A, 315.0 for Trigger B)
    int type;            // 0 = Trigger A (entry), 1 = Trigger B (exit)
} LoopTrigger;

// 360-degree circular loop structure
typedef struct {
    float center_x;
    float center_y;
    float radius;
    LoopTrigger trigger_a; // Entry trigger (~45 deg)
    LoopTrigger trigger_b; // Exit trigger (~315 deg)
    bool active;
} TerrainLoop;

typedef struct {
    float default_floor_y;
    TerrainSegment segments[MAX_TERRAIN_SEGMENTS];
    int segment_count;
    TerrainWall walls[MAX_TERRAIN_WALLS];
    int wall_count;
    TerrainLoop loop;
} Terrain;

void terrain_init(Terrain *terrain, float default_floor_y);
void terrain_clear(Terrain *terrain);
void terrain_add_segment(Terrain *terrain, float x1, float y1, float x2, float y2, int layer);
int terrain_add_platform(Terrain *terrain, float x1, float y1, float x2, float y2, int layer, bool thin_platform, SurfaceStyle style);
void terrain_add_wall(Terrain *terrain, float x, float y_top, float y_bottom, int solid_direction, int layer);
void terrain_set_loop(Terrain *terrain, float center_x, float center_y, float radius);
bool terrain_has_loop(const Terrain *terrain);
const TerrainLoop* terrain_get_loop(const Terrain *terrain);

void terrain_create_default_world(Terrain *terrain);

// Core sampling functions for Tasks 1 & 2
float terrain_get_ground_height(const Terrain *terrain, float x, float current_y, int layer, float *out_angle);
bool terrain_check_wall(const Terrain *terrain, float x, float y, float radius, int layer, float *out_pushback_x);

// Task 3: 360 Loop sampling and layer trigger checks
void terrain_get_loop_point(const Terrain *terrain, float angle_deg, float half_height, float *out_x, float *out_y);
void terrain_check_loop_triggers(const Terrain *terrain, float prev_angle, float current_angle, float ground_speed, int *inout_layer);

// Backward-compatibility wrappers for Task 1
float terrain_get_height(const Terrain *terrain, float x, int layer);
float terrain_get_angle(const Terrain *terrain, float x, int layer);
bool terrain_check_floor(const Terrain *terrain, float x, float y, int layer, float *out_floor_y, float *out_angle);

#ifndef HEADLESS_TEST
#include "raylib.h"
#include "biomes.h"
void terrain_draw(const Terrain *terrain, const BiomeData *biome, bool show_debug);
#endif

#endif // TERRAIN_H
