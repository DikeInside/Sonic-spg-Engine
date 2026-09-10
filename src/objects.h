#ifndef OBJECTS_H
#define OBJECTS_H

#include <stdbool.h>
#include "player.h"

#define MAX_SPRINGS 32
#define MAX_SPIKES 32
#define MAX_STARPOSTS 8
#define MAX_FLOATING_SCORES 32

typedef enum {
    SPRING_YELLOW_UP,
    SPRING_RED_UP,
    SPRING_YELLOW_RIGHT,
    SPRING_YELLOW_LEFT,
    SPRING_RED_RIGHT,
    SPRING_RED_LEFT
} SpringType;

typedef struct {
    float x;
    float y;
    SpringType type;
    float anim_timer; // > 0 when bouncing
} Spring;

typedef struct {
    Spring items[MAX_SPRINGS];
    int count;
} SpringList;

typedef enum {
    SPIKE_UP,
    SPIKE_DOWN,
    SPIKE_LEFT,
    SPIKE_RIGHT
} SpikeType;

typedef struct {
    float x;
    float y;
    float width;
    float height;
    SpikeType type;
} Spike;

typedef struct {
    Spike items[MAX_SPIKES];
    int count;
} SpikeList;

typedef struct {
    float x;
    float y;
    bool activated;
    float spin_timer;
    float spin_angle;
} Starpost;

typedef struct {
    Starpost items[MAX_STARPOSTS];
    int count;
} StarpostList;

typedef struct {
    float x;
    float y;
    int points;
    float lifetime;
    bool active;
} FloatingScore;

typedef struct {
    FloatingScore items[MAX_FLOATING_SCORES];
} ScorePopupList;

void objects_init_lists(SpringList *springs, SpikeList *spikes, StarpostList *starposts, ScorePopupList *popups);

void spring_add(SpringList *list, float x, float y, SpringType type);
void spike_add(SpikeList *list, float x, float y, float w, float h, SpikeType type);
void starpost_add(StarpostList *list, float x, float y);
void popup_add(ScorePopupList *list, float x, float y, int points);

typedef struct Level Level;

void objects_update(SpringList *springs, SpikeList *spikes, StarpostList *starposts, ScorePopupList *popups, Player *player, Level *level, float dt);

#ifndef HEADLESS_TEST
void objects_draw(const SpringList *springs, const SpikeList *spikes, const StarpostList *starposts, const ScorePopupList *popups);
#endif

#endif // OBJECTS_H
