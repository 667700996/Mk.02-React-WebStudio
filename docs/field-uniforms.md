# Field memory reference

This is the byte-level contract between the CPU and the two GPU backends of the particle field. The README draws the `Simulation` block as a packet diagram. This page lists every block, that one included.

[← Back to the README](../README.md#1--a-gpu-particle-field-off-the-main-thread)

Sources: [`src/lib/field/wgsl.ts`](../src/lib/field/wgsl.ts) (structs and size constants), [`src/lib/field/webgpu.ts`](../src/lib/field/webgpu.ts) (writes), [`src/lib/field/shaders.ts`](../src/lib/field/shaders.ts) and [`src/lib/field/renderer.ts`](../src/lib/field/renderer.ts) (the WebGL2 equivalents).

## Particle record

One `vec4f` per particle, 16&nbsp;bytes. The GPU owns it; the CPU writes it at creation (`mappedAtCreation` in WebGPU, `bufferData` in WebGL2), and again only after a device loss or a context restore, and never reads it back.

| Offset | Field | Type | Meaning |
|---:|---|---|---|
| 0 | `x` | f32 | position, unit space 0 → 1 |
| 4 | `y` | f32 | position, unit space 0 → 1 |
| 8 | `age` | f32 | 0 at birth, 1 at death; advanced by `dt / lifespan` |
| 12 | `seed` | f32 | fixed per particle; picks the lifespan, `mix(5, 11, fract(seed · 7.31))` s, and whether the particle is drawn in the accent colour (`seed ≤ accentRatio`) |

The buffer holds 65,536 × 16&nbsp;B = **1&nbsp;MiB** (2&nbsp;MiB on WebGL2, which has two buffers). It is allocated once, at the top tier's capacity, whatever the current tier. A tier change never reallocates it: it changes how many particles are dispatched and drawn, and the ink opacity; between T0, T1 and T2 it also changes the drawing-buffer scale, which reallocates and clears the trail textures (`loop.ts:129-138`).

* **WebGPU**: one `STORAGE` buffer, updated in place by the compute pass (`array<vec4f>`, `read_write`).
* **WebGL2**: two buffers that alternate as transform-feedback source and target.

## `Simulation` (WebGPU `@group(0) @binding(0)` of the compute pass)

64&nbsp;bytes (`SIMULATION_UNIFORM_SIZE`). It is written through one `ArrayBuffer` that has a `Float32Array` view and a `Uint32Array` view, so the two integer fields keep their bit patterns.

| Offset | Field | Type | Meaning |
|---:|---|---|---|
| 0 | `time` | f32 | seconds of field time; starts at a random point between 0 and 1,000&nbsp;s on each visit, so every visit sees a different part of the flow |
| 4 | `dt` | f32 | seconds since the last frame, at most 1/20&nbsp;s, so a stalled frame does not throw particles across the screen |
| 8 | `aspect` | f32 | drawing-buffer width / height |
| 12 | `count` | u32 | particles simulated this frame (the governor's tier) |
| 16 | `pointer` | vec4f | xy pointer in unit space; z strength 0 → 1 (eases in and out); w unused |
| 32 | `velocity` | vec4f | xy pointer velocity in field space per second; zw unused |
| 48 | `frame` | u32 | frame counter, wraps at 2³²; seeds respawn positions |
| 52 | (padding) | | struct size rounds up to a 16-byte multiple |

WebGL2 equivalents: `u_time`, `u_dt`, `u_aspect`, `u_pointer` (vec3), `u_pointerVelocity` (vec2) and `u_frame` (uint). Its particle count is the transform-feedback draw count, not a uniform.

## `Look` (WebGPU `@group(0) @binding(1)` of the draw pipeline)

64&nbsp;bytes (`LOOK_UNIFORM_SIZE`), all f32.

| Offset | Field | Type | Meaning |
|---:|---|---|---|
| 0 | `ink` | vec4f | theme ink colour: rgb, with w = 1 |
| 16 | `accent` | vec4f | theme accent colour: rgb, with w = 1 |
| 32 | `resolution` | vec2f | drawing-buffer size in device pixels |
| 40 | `opacity` | f32 | ink per particle per frame: `min(0.2, 0.11 · (ρ_ref / ρ)^0.75)` |
| 44 | `pointSize` | f32 | `max(1, round(height / 900))` device pixels |
| 48 | `accentRatio` | f32 | `0.006`, the share of particles drawn in the accent colour |
| 52 | (padding) | | |

WebGL2 equivalents: `u_ink`, `u_accent` (vec3), `u_opacity`, `u_pointSize`, `u_accentRatio`.

## Decay (WebGPU `@group(0) @binding(1)` of the fade pipeline)

16&nbsp;bytes, one `vec4f`. Fade and draw run in one render pass.

| Offset | Field | Type | Meaning |
|---:|---|---|---|
| 0 | `x`: multiplier | f32 | `persistence ^ dt` = `0.1 ^ dt`: in exact arithmetic a tenth of a trail would survive one second at any frame rate; in 8 bits it stalls on faint texels, which is why the floor exists (next row) |
| 4 | `y`: floor | f32 | `1.5 / 255`, subtracted every frame so 8-bit trails reach exactly zero (see below) |
| 8 | `z`, `w` | f32 | unused |

The floor is per frame, not per second. Ink per particle depends on the tier and the field's size. On the 1440×859 field a grey particle deposits at most about 10/255 at T4, 16/255 at T3, 27/255 at T2, 46/255 at T1 and the 0.2 cap, 51/255, at T0; at T4 it is about 14/255 on a 1920×1080 field and 22/255 on a 2560×1440 one. An accent particle deposits three times as much, capped at 0.6 rather than 0.2 ([`wgsl.ts:189`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L189)). Up to about 26/255 at 60&nbsp;Hz, and 52/255 at 120&nbsp;Hz, the multiplier cannot change an 8-bit value by a whole level, so each frame removes two levels: at T4 a single grey deposit clears in five, seven or eleven frames at every frame rate from about 43&nbsp;Hz up (at 30&nbsp;Hz the 22/255 one clears in ten). Above the threshold the multiplier shortens a deposit: at T2 on the 1440×859 field one grey deposit clears in 13 frames at 60&nbsp;Hz, against 14 by the floor alone, which is what it takes at 120&nbsp;Hz; at T0 the figures are 21 and 26. At T4, accent deposits (about 29, 42 and 65/255 on the three fields) lie above the 60&nbsp;Hz threshold on every field, and above the 120&nbsp;Hz one on 2560×1440: there one accent deposit (65/255) clears in 25 frames at 60&nbsp;Hz and 30 at 120&nbsp;Hz, against 33 by the floor alone. The README explains why neither the fade nor the ink is the same per second ([§1](../README.md#1--a-gpu-particle-field-off-the-main-thread)).

WebGL2 equivalents: `u_decay` (the multiplier); the floor is the literal `1.5 / 255.0` in the fade shader.

## Per-frame traffic

| Write | Bytes |
|---|---:|
| `Simulation` | 64 |
| `Look` | 64 |
| Decay | 16 |
| **Total, WebGPU** | **144** |

Nothing is read back except GPU time: when `timestamp-query` is available, the two timestamps are resolved into a 16-byte buffer and mapped asynchronously.
