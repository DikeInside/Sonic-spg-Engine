#ifndef AUDIO_MANAGER_H
#define AUDIO_MANAGER_H

#include <stdbool.h>

typedef enum {
    SFX_JUMP,
    SFX_RING,
    SFX_SPINDASH_REV,
    SFX_SPINDASH_RELEASE,
    SFX_EXPLOSION,
    SFX_HURT,
    SFX_BUMPER,
    SFX_COUNT
} SfxType;

typedef enum {
    BGM_NONE,
    BGM_TITLE,
    BGM_STAGE,
    BGM_COUNT
} BgmType;

void audio_manager_init(void);
void audio_manager_close(void);
void audio_manager_play_sfx(SfxType sfx);
void audio_manager_play_spindash_rev(float charge);
void audio_manager_play_music(BgmType bgm);
void audio_manager_update(void);

#endif // AUDIO_MANAGER_H
