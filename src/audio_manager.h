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
    SFX_SPRING,
    SFX_CHECKPOINT,
    SFX_SPIKE,
    SFX_DROPDASH_CHARGE,
    SFX_DROPDASH_RELEASE,
    SFX_HOLO_TOGGLE,
    SFX_UV_BOOST,
    SFX_COUNT
} SfxType;

typedef enum {
    BGM_NONE,
    BGM_TITLE,
    BGM_MANIA_TITLE,
    BGM_INDUSTRIAL_LIGHT,
    BGM_GREEN_COAST,
    BGM_NEON_METRO,
    BGM_MARBLE_RUINS,
    BGM_HYDRO_CAVERN,
    BGM_CASINO_CARNIVAL,
    BGM_SKY_SANCTUARY,
    BGM_MAGMA_FOUNDRY,
    BGM_CYBER_FORTRESS,
    BGM_ACT_CLEAR,
    BGM_COUNT
} BgmType;

void audio_manager_init(void);
void audio_manager_close(void);
void audio_manager_play_sfx(SfxType sfx);
void audio_manager_play_spindash_rev(float charge);
void audio_manager_play_music(BgmType bgm);
void audio_manager_play_zone_music(int zone_id);
void audio_manager_update(void);

#endif // AUDIO_MANAGER_H
