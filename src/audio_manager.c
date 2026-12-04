#include "audio_manager.h"

#ifdef HEADLESS_TEST

// Headless / CI mock implementation (no-ops, no Raylib / raudio dependencies)
void audio_manager_init(void) {}
void audio_manager_close(void) {}
void audio_manager_play_sfx(SfxType sfx) { (void)sfx; }
void audio_manager_play_spindash_rev(float charge) { (void)charge; }
void audio_manager_play_music(BgmType bgm) { (void)bgm; }
void audio_manager_play_zone_music(int zone_id) { (void)zone_id; }
void audio_manager_update(void) {}

#else

#include <stdio.h>
#include "raylib.h"

static Sound s_sounds[SFX_COUNT];
static Music s_musics[BGM_COUNT];
static BgmType s_current_bgm = BGM_NONE;
static bool s_audio_ready = false;

void audio_manager_init(void) {
    InitAudioDevice();
    if (!IsAudioDeviceReady()) {
        printf("[AUDIO] Warning: Audio device could not be initialized.\n");
        s_audio_ready = false;
        return;
    }

    s_audio_ready = true;

    // Load SFX
    s_sounds[SFX_JUMP]             = LoadSound("assets/sfx/jump.wav");
    s_sounds[SFX_RING]             = LoadSound("assets/sfx/ring.wav");
    s_sounds[SFX_SPINDASH_REV]     = LoadSound("assets/sfx/spindash_rev.wav");
    s_sounds[SFX_SPINDASH_RELEASE] = LoadSound("assets/sfx/spindash_release.wav");
    s_sounds[SFX_EXPLOSION]        = LoadSound("assets/sfx/explosion.wav");
    s_sounds[SFX_HURT]             = LoadSound("assets/sfx/hurt.wav");
    s_sounds[SFX_BUMPER]           = LoadSound("assets/sfx/bumper.wav");
    s_sounds[SFX_SPRING]           = LoadSound("assets/sfx/spring.wav");
    s_sounds[SFX_CHECKPOINT]       = LoadSound("assets/sfx/checkpoint.wav");
    s_sounds[SFX_SPIKE]            = LoadSound("assets/sfx/spike.wav");
    s_sounds[SFX_DROPDASH_CHARGE]  = LoadSound("assets/sfx/dropdash_charge.wav");
    s_sounds[SFX_DROPDASH_RELEASE] = LoadSound("assets/sfx/dropdash_release.wav");
    s_sounds[SFX_HOLO_TOGGLE]      = LoadSound("assets/sfx/holo_toggle.wav");
    s_sounds[SFX_UV_BOOST]         = LoadSound("assets/sfx/uv_boost.wav");

    // Load BGM Streams
    s_musics[BGM_TITLE]            = LoadMusicStream("assets/music/title_theme.ogg");
    s_musics[BGM_MANIA_TITLE]      = LoadMusicStream("assets/music/mania_title.ogg");
    s_musics[BGM_INDUSTRIAL_LIGHT] = LoadMusicStream("assets/music/industrial_light.ogg");
    s_musics[BGM_GREEN_COAST]      = LoadMusicStream("assets/music/green_coast.ogg");
    s_musics[BGM_NEON_METRO]      = LoadMusicStream("assets/music/neon_metro.ogg");
    s_musics[BGM_MARBLE_RUINS]    = LoadMusicStream("assets/music/marble_ruins.ogg");
    s_musics[BGM_HYDRO_CAVERN]    = LoadMusicStream("assets/music/hydro_cavern.ogg");
    s_musics[BGM_CASINO_CARNIVAL] = LoadMusicStream("assets/music/casino_carnival.ogg");
    s_musics[BGM_SKY_SANCTUARY]   = LoadMusicStream("assets/music/sky_sanctuary.ogg");
    s_musics[BGM_MAGMA_FOUNDRY]   = LoadMusicStream("assets/music/magma_foundry.ogg");
    s_musics[BGM_CYBER_FORTRESS]  = LoadMusicStream("assets/music/cyber_fortress.ogg");
    s_musics[BGM_ACT_CLEAR]       = LoadMusicStream("assets/music/act_clear.ogg");

    for (int i = 1; i < BGM_COUNT; i++) {
        if (IsMusicReady(s_musics[i])) {
            s_musics[i].looping = (i != BGM_ACT_CLEAR);
        }
    }

    s_current_bgm = BGM_NONE;
    printf("[AUDIO] Expanded 10-track audio manager initialized successfully (raudio).\n");
}

void audio_manager_close(void) {
    if (!s_audio_ready) return;

    if (s_current_bgm > BGM_NONE && s_current_bgm < BGM_COUNT) {
        if (IsMusicReady(s_musics[s_current_bgm])) {
            StopMusicStream(s_musics[s_current_bgm]);
        }
    }

    for (int i = 1; i < BGM_COUNT; i++) {
        if (IsMusicReady(s_musics[i])) {
            UnloadMusicStream(s_musics[i]);
        }
    }

    for (int i = 0; i < SFX_COUNT; i++) {
        if (IsSoundReady(s_sounds[i])) {
            UnloadSound(s_sounds[i]);
        }
    }

    CloseAudioDevice();
    s_audio_ready = false;
    printf("[AUDIO] Audio manager shut down.\n");
}

void audio_manager_play_sfx(SfxType sfx) {
    if (!s_audio_ready) return;
    if (sfx >= 0 && sfx < SFX_COUNT) {
        if (IsSoundReady(s_sounds[sfx])) {
            SetSoundPitch(s_sounds[sfx], 1.0f);
            PlaySound(s_sounds[sfx]);
        }
    }
}

void audio_manager_play_spindash_rev(float charge) {
    if (!s_audio_ready) return;
    if (IsSoundReady(s_sounds[SFX_SPINDASH_REV])) {
        float pitch = 1.0f + (charge / 12.0f) * 0.8f;
        SetSoundPitch(s_sounds[SFX_SPINDASH_REV], pitch);
        PlaySound(s_sounds[SFX_SPINDASH_REV]);
    }
}

void audio_manager_play_music(BgmType bgm) {
    if (!s_audio_ready) return;
    if (bgm == s_current_bgm) return;

    if (s_current_bgm > BGM_NONE && s_current_bgm < BGM_COUNT) {
        if (IsMusicReady(s_musics[s_current_bgm])) {
            StopMusicStream(s_musics[s_current_bgm]);
        }
    }

    s_current_bgm = bgm;

    if (s_current_bgm > BGM_NONE && s_current_bgm < BGM_COUNT) {
        if (IsMusicReady(s_musics[s_current_bgm])) {
            PlayMusicStream(s_musics[s_current_bgm]);
        }
    }
}

void audio_manager_play_zone_music(int zone_id) {
    if (zone_id >= 0 && zone_id < 9) {
        audio_manager_play_music((BgmType)(BGM_INDUSTRIAL_LIGHT + zone_id));
    } else {
        audio_manager_play_music(BGM_INDUSTRIAL_LIGHT);
    }
}

void audio_manager_update(void) {
    if (!s_audio_ready) return;

    if (s_current_bgm > BGM_NONE && s_current_bgm < BGM_COUNT) {
        if (IsMusicReady(s_musics[s_current_bgm])) {
            UpdateMusicStream(s_musics[s_current_bgm]);
        }
    }
}

#endif // HEADLESS_TEST
