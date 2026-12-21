# Field memory reference

This is the byte-level contract between the CPU and the two GPU backends of the particle field. The README draws the `Simulation` block as a packet diagram. This page lists every block, that one included.

[← Back to the README](../README.md#1--a-gpu-particle-field-off-the-main-thread)

Sources: [`src/lib/field/wgsl.ts`](../src/lib/field/wgsl.ts) (structs and size constants), [`src/lib/field/webgpu.ts`](../src/lib/field/webgpu.ts) (writes), [`src/lib/field/shaders.ts`](../src/lib/field/shaders.ts) and [`src/lib/field/renderer.ts`](../src/lib/field/renderer.ts) (the WebGL2 equivalents).

## Particle record

One `vec4<f32>` per particle, 16 bytes. The GPU owns it; the CPU writes it once, at creation (`mappedAtCreation`), and never reads it back.

| Offset | Field | Type | Meaning |
|---:|---|---|---|
| 0 | `x` | f32 | position, unit space 0 → 1 |
| 4 | `y` | f32 | position, unit space 0 → 1 |
| 8 | `age` | f32 | 0 at birth, 1 at death; advanced by `dt / lifespan` |
| 12 | `seed` | f32 | fixed per particle; picks the lifespan, `mix(5, 11, fract(seed · 7.31))` s, and whether the particle is drawn in the accent colour (`seed < accentRatio`) |

Buffer size = capacity × 16 B. At the top tier (65,536 particles) that is **1 MiB**.

* **WebGPU**: one `STORAGE` buffer, updated in place by the compute pass (`array<vec4f>`, `read_write`).
* **WebGL2**: two buffers that alternate as transform-feedback source and target.

## `Simulation` (WebGPU `@group(0) @binding(0)` of the compute pass)

64 bytes (`SIMULATION_UNIFORM_SIZE`). It is written through one `ArrayBuffer` that has a `Float32Array` view and a `Uint32Array` view, so the two integer fields keep their bit patterns.

| Offset | Field | Type | Written from |
|---:|---|---|---|
| 0 | `time` | f32 | seconds since start |
| 4 | `dt` | f32 | seconds since the last frame |
| 8 | `aspect` | f32 | drawing-buffer width / height |
| 12 | `count` | u32 | particles simulated this frame (the governor's tier) |
| 16 | `pointer` | vec4f | xy pointer in unit space; z strength 0 → 1 (eases in and out); w unused |
| 32 | `velocity` | vec4f | xy pointer velocity in field space per second; zw unused |
| 48 | `frame` | u32 | frame counter, wraps at 2³²; seeds respawn positions |
| 52 | (padding) | | struct size rounds up to a 16-byte multiple |

WebGL2 equivalents: `u_time`, `u_dt`, `u_aspect`, `u_pointer` (vec3), `u_pointerVelocity` (vec2). Its particle count is the transform-feedback draw count, not a uniform.

## `Look` (WebGPU `@group(0) @binding(1)` of the draw pass)

64 bytes (`LOOK_UNIFORM_SIZE`), all f32.

| Offset | Field | Type | Value |
|---:|---|---|---|
| 0 | `ink` | vec4f | theme ink colour, rgb + 1 |
| 16 | `accent` | vec4f | theme accent colour, rgb + 1 |
| 32 | `resolution` | vec2f | drawing-buffer size in device pixels |
| 40 | `opacity` | f32 | ink per particle per frame: `min(0.2, 0.11 · (ρ_ref / ρ)^0.75)` |
| 44 | `pointSize` | f32 | `max(1, round(height / 900))` device pixels |
| 48 | `accentRatio` | f32 | `0.006`, the share of particles drawn in the accent colour |
| 52 | (padding) | | |

WebGL2 equivalents: `u_ink`, `u_accent` (vec3), `u_opacity`, `u_pointSize`, `u_accentRatio`.

## Decay (WebGPU `@group(0) @binding(1)` of the fade pass)

16 bytes, one `vec4f`.

| Offset | Field | Value |
|---:|---|---|
| 0 | `x`: multiplier | `persistence ^ dt` = `0.1 ^ dt`: a tenth of a trail survives one second, at any frame rate |
| 4 | `y`: floor | `1.5 / 255`, subtracted so 8-bit trails reach exactly zero |
| 8 | `z`, `w` | unused |

WebGL2 equivalents: `u_decay` (the multiplier); the floor is the literal `1.5 / 255.0` in the fade shader.

## Per-frame traffic

| Write | Bytes |
|---|---:|
| `Simulation` | 64 |
| `Look` | 64 |
| Decay | 16 |
| **Total, WebGPU** | **144** |

Nothing is read back except GPU time: when `timestamp-query` is available, the two timestamps are resolved into a 16-byte buffer and mapped asynchronously.
