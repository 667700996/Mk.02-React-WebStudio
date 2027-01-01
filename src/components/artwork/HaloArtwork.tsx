'use client';

import { PointerEvent, useEffect, useId, useRef } from 'react';
import { useAnimationFrame } from '@/hooks/useAnimationFrame';
import { useInView } from '@/hooks/useInView';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const W = 800;
const H = 520;
const CX = W / 2;
const CY = H / 2;
const PLANET_R = 34;

const orbits = [
  { rx: 132, phase: 0.6 },
  { rx: 214, phase: 2.4 },
  { rx: 304, phase: 4.1 },
];

// Kepler-flavoured: outer orbits move slower.
const angularVelocity = (rx: number) => 460 / Math.pow(rx, 1.5);

/** The orbit that is read out. If the planet were the Earth, drawn to scale, this is how high and how fast it would be. */
const READ = 1;
const EARTH = { radius: 6371, pull: 398_600 }; // km, km³/s²
const distance = (orbits[READ].rx / PLANET_R) * EARTH.radius;
const altitude = Math.round(distance - EARTH.radius).toLocaleString('en-US');
const speed = Math.sqrt(EARTH.pull / distance).toFixed(2);

/** The label stands on the side away from the planet: left or right, below while the satellite passes in front, and above when it goes behind. */
function labelAt({ x, y }: { x: number; y: number }) {
  const side = Math.max(-1, Math.min(1, (x - CX) / 90));
  const turn = (y > CY ? 26 : -22) * (1 - side * side);
  return `translate(${(side * 74).toFixed(1)} ${(4 + turn).toFixed(1)})`;
}

const BASE_TILT = -12;
const BASE_INCLINATION = 0.3;

function project(rx: number, angle: number, tiltDeg: number, inclination: number) {
  const x = Math.cos(angle) * rx;
  const y = Math.sin(angle) * rx * inclination;
  const t = (tiltDeg * Math.PI) / 180;
  return {
    x: CX + x * Math.cos(t) - y * Math.sin(t),
    y: CY + x * Math.sin(t) + y * Math.cos(t),
    // Far side of the orbit, and inside the planet's silhouette → occluded.
    hidden: Math.sin(angle) < 0 && Math.abs(x) < PLANET_R + 4,
  };
}

export type HaloParams = { inclination: number; timeScale: number };
export const haloDefaults: HaloParams = { inclination: BASE_INCLINATION, timeScale: 1 };

export default function HaloArtwork({ params = haloDefaults }: { params?: HaloParams }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<SVGGElement>(null);
  const ellipseRefs = useRef<Array<SVGEllipseElement | null>>([]);
  const satelliteRefs = useRef<Array<SVGGElement | null>>([]);
  const readoutRef = useRef<SVGTextElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const state = useRef({ tilt: BASE_TILT, inclination: params.inclination, clock: 0 });
  const paramsRef = useRef(params);

  const gridId = `halo-grid${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const inView = useInView(rootRef);
  const reducedMotion = useReducedMotion();

  const animating = inView && !reducedMotion;

  // One step of the scene. `delta` drives easing; `advance` moves orbital time.
  const step = (delta: number, advance = true) => {
    const s = state.current;
    const { inclination, timeScale } = paramsRef.current;
    if (advance) s.clock += delta * timeScale;
    const time = s.clock;
    const target = pointer.current;
    const targetTilt = target ? BASE_TILT + (target.x - 0.5) * 14 : BASE_TILT;
    const targetInclination = target ? inclination + (0.5 - target.y) * 0.22 : inclination;
    const ease = 1 - Math.exp(-delta * 4);
    s.tilt += (targetTilt - s.tilt) * ease;
    s.inclination += (targetInclination - s.inclination) * ease;

    planeRef.current?.setAttribute('transform', `rotate(${s.tilt.toFixed(3)} ${CX} ${CY})`);

    orbits.forEach((orbit, index) => {
      ellipseRefs.current[index]?.setAttribute('ry', (orbit.rx * s.inclination).toFixed(2));

      const angle = orbit.phase + time * angularVelocity(orbit.rx);
      const p = project(orbit.rx, angle, s.tilt, s.inclination);
      const node = satelliteRefs.current[index];
      if (!node) return;
      node.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
      node.style.opacity = p.hidden ? '0' : '1';

      if (index === READ && readoutRef.current) {
        const deg = (((angle * 180) / Math.PI) % 360 + 360) % 360;
        readoutRef.current.setAttribute('transform', labelAt(p));
        readoutRef.current.textContent = `OBJ-07 · ${deg.toFixed(1).padStart(5, '0')}°`;
      }
    });
  };

  useAnimationFrame((_, delta) => step(delta), animating);

  // Keep parameters live; when the loop is paused (reduced motion), settle the scene once.
  useEffect(() => {
    paramsRef.current = params;
    if (!animating) step(10, false);
  }, [params, animating]);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointer.current = { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  };

  // Deterministic first frame for SSR and reduced motion.
  const initial = orbits.map((orbit) => project(orbit.rx, orbit.phase, BASE_TILT, BASE_INCLINATION));

  return (
    <div
      ref={rootRef}
      className="art art--halo"
      onPointerMove={onPointerMove}
      onPointerLeave={() => (pointer.current = null)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <defs>
          <pattern id={gridId} width="40" height="40" patternUnits="userSpaceOnUse" x={CX % 40} y={CY % 40}>
            <path d="M40 0H0V40" className="art__grid" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill={`url(#${gridId})`} />
        <line x1="0" y1={CY} x2={W} y2={CY} className="art__axis" />
        <line x1={CX} y1="0" x2={CX} y2={H} className="art__axis" />

        <g ref={planeRef} transform={`rotate(${BASE_TILT} ${CX} ${CY})`}>
          {orbits.map((orbit, index) => (
            <ellipse
              key={orbit.rx}
              ref={(node) => {
                ellipseRefs.current[index] = node;
              }}
              cx={CX}
              cy={CY}
              rx={orbit.rx}
              ry={orbit.rx * BASE_INCLINATION}
              className={index === 2 ? 'art__orbit art__orbit--dashed' : 'art__orbit'}
            />
          ))}
        </g>

        <circle cx={CX} cy={CY} r={PLANET_R + 14} className="art__halo-ring" />
        <circle cx={CX} cy={CY} r={PLANET_R} className="art__planet" />

        {orbits.map((orbit, index) => (
          <g
            key={orbit.rx}
            ref={(node) => {
              satelliteRefs.current[index] = node;
            }}
            transform={`translate(${initial[index].x} ${initial[index].y})`}
            className="art__satellite"
          >
            {index === READ ? (
              <>
                <circle r="11" className="art__target" />
                <circle r="4" className="art__dot art__dot--accent" />
                <text ref={readoutRef} transform={labelAt(initial[index])} className="art__readout">
                  OBJ-07 · 137.5°
                </text>
              </>
            ) : (
              <circle r="3.5" className="art__dot" />
            )}
          </g>
        ))}
      </svg>

      <span className="art__label art__label--tl">ORBIT / {(orbits[READ].rx / PLANET_R).toFixed(2)} RADII</span>
      <span className="art__label art__label--bl">ALT {altitude} KM</span>
      <span className="art__label art__label--br">VEL {speed} KM/S</span>
    </div>
  );
}
