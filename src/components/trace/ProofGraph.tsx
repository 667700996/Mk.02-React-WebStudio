'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motionPaused } from '@/lib/motion';
import type { GraphNode } from '@/lib/shader/graph';
import { layOut, type Place } from '@/lib/trace/layout';
import { behind, type Proof } from '@/lib/trace/prove';

const EDGE = 14;
/** How long the result takes to cross the picture. */
const SWEEP = 900;

/** What a node does, in the notation of the page. */
const SIGNS: Partial<Record<GraphNode['op'], string>> = { '*': '×', '/': '÷', negate: 'minus', select: 'one of two', and: 'and', or: 'or', '<=': '≤', '==': '=' };

/** The GLSL side does not change here, so its places are worked out once. */
let settled: { size: number; places: (Place | null)[] } | null = null;
function placesOf({ graph, roots }: Proof) {
  const shown = behind(graph, roots.glsl);
  if (settled?.size !== shown.size) settled = { size: shown.size, places: layOut(graph.nodes, shown) };
  return settled.places;
}

type GraphProps = {
  proof: Proof;
  /** The WGSL that was held against the GLSL. */
  source: string;
};

/**
 * Everything that the GLSL computes for one particle, from its inputs on the left to its new state
 * on the right. In ink: what the WGSL computes too. In colour: what it does not.
 */
export default function ProofGraph({ proof, source }: GraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const marksRef = useRef<HTMLCanvasElement>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  const placesRef = useRef<(Place | null)[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const context = canvas.getContext('2d')!;
    const places = placesRef.current = placesOf(proof);
    const { nodes } = proof.graph;
    let frame = 0;
    let started = 0;

    const draw = (share: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const [width, height] = [canvas.clientWidth, canvas.clientHeight];
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const style = getComputedStyle(canvas);
      const [ink, accent] = [style.color, style.getPropertyValue('--accent')];
      const x = ({ x }: Place) => EDGE + x * (width - 2 * EDGE);
      const y = ({ y }: Place) => EDGE + y * (height - 2 * EDGE);
      const dot = Math.max(1, Math.min(width / 560, 2.2));
      const paths = { both: [new Path2D(), new Path2D()], glsl: [new Path2D(), new Path2D()] };
      nodes.forEach((node, id) => {
        const place = places[id];
        const side = proof.sides[id];
        if (!place || (side !== 'both' && side !== 'glsl')) return;
        const [lines, dots] = paths[side];
        for (const arg of node.args) {
          const from = places[arg];
          if (!from || nodes[arg].op === 'const') continue; // Constants are everywhere, and lines from them would hide the rest.
          lines.moveTo(x(from), y(from));
          lines.lineTo(x(place), y(place));
        }
        dots.rect(x(place) - dot / 2, y(place) - dot / 2, dot, dot);
      });
      context.scale(dpr, dpr);
      const paint = ([lines, dots]: Path2D[], color: string, strength: number) => {
        context.strokeStyle = context.fillStyle = color;
        context.lineWidth = 0.6;
        context.globalAlpha = 0.16 * strength;
        context.stroke(lines);
        context.globalAlpha = Math.min(1, 0.85 * strength);
        context.fill(dots);
      };
      // Ahead of the sweep nothing is known yet.
      paint(paths.both, ink, 0.3);
      paint(paths.glsl, ink, 0.3);
      context.beginPath();
      context.rect(0, 0, share * width, height);
      context.clip();
      context.clearRect(0, 0, width, height);
      paint(paths.both, ink, 1);
      paint(paths.glsl, accent, 2);
    };

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || motionPaused.get();
    const advance = (now: number) => {
      started ||= now;
      const share = still ? 1 : Math.min(1, (now - started) / SWEEP);
      draw(share);
      if (share < 1) frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);

    const again = () => {
      if (started && performance.now() - started > SWEEP) draw(1);
    };
    const resizer = new ResizeObserver(again);
    resizer.observe(canvas);
    const themes = new MutationObserver(again);
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      cancelAnimationFrame(frame);
      resizer.disconnect();
      themes.disconnect();
    };
  }, [proof]);

  // The number asked about is ringed, and the way to it is drawn from everything it was computed from.
  useEffect(() => {
    const canvas = marksRef.current!;
    const context = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    if (pointed === null) return;
    context.scale(dpr, dpr);
    context.strokeStyle = getComputedStyle(canvas).color;
    const places = placesRef.current;
    const x = (place: Place) => EDGE + place.x * (width - 2 * EDGE);
    const y = (place: Place) => EDGE + place.y * (height - 2 * EDGE);
    const lines = new Path2D();
    for (const id of behind(proof.graph, [pointed])) {
      const place = places[id];
      for (const arg of proof.graph.nodes[id].args) {
        const from = places[arg];
        if (!place || !from || proof.graph.nodes[arg].op === 'const') continue;
        lines.moveTo(x(from), y(from));
        lines.lineTo(x(place), y(place));
      }
    }
    context.lineWidth = 0.8;
    context.globalAlpha = 0.55;
    context.stroke(lines);
    context.globalAlpha = 1;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(x(places[pointed]!), y(places[pointed]!), 6, 0, 2 * Math.PI);
    context.stroke();
  }, [pointed, proof]);

  const point = (event: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    let [nearest, distance] = [-1, 18];
    placesRef.current.forEach((place, id) => {
      if (!place) return;
      const away = Math.hypot(EDGE + place.x * (rect.width - 2 * EDGE) - (event.clientX - rect.left), EDGE + place.y * (rect.height - 2 * EDGE) - (event.clientY - rect.top));
      if (away < distance) [nearest, distance] = [id, away];
    });
    if (nearest >= 0) setPointed(nearest);
  };

  const node = pointed === null ? undefined : proof.graph.nodes[pointed];
  const end = pointed === null ? undefined : proof.origin.wgsl.get(pointed);
  const name = node && (node.op === 'const' ? String(node.value) : node.op === 'input' ? `the input “${node.name}”` : SIGNS[node.op] ?? node.op);
  const line = end === undefined ? null : { number: source.slice(0, end).split('\n').length, text: source.slice(source.lastIndexOf('\n', end - 1) + 1, end).trim() };
  const missing = pointed !== null && proof.sides[pointed] === 'glsl' ? ' · not computed by this WGSL' : '';
  const said = name && `${name}${line ? `, line ${line.number}` : ''}${missing}`;
  /** The numbers in the order they are computed in. */
  const ids = useMemo(() => [...behind(proof.graph, proof.roots.glsl)].sort((a, b) => a - b), [proof]);
  const sides = proof.sides.filter((side) => side === 'both' || side === 'glsl');
  const shared = sides.filter((side) => side === 'both').length;

  return (
    <figure>
      <div className="proving__picture" onPointerMove={point} onPointerDown={point}>
        <canvas ref={canvasRef} role="img" aria-label="A graph of every operation behind a particle’s new state, from its inputs to its result" />
        <canvas ref={marksRef} aria-hidden="true" />
      </div>
      <div className="control">
        <input type="range" min={0} max={ids.length - 1} value={pointed === null ? ids.length - 1 : ids.indexOf(pointed)} onChange={(event) => setPointed(ids[Number(event.target.value)])} aria-label="One of the numbers" aria-valuetext={said} style={{ '--progress': `${pointed === null ? 100 : (ids.indexOf(pointed) / (ids.length - 1)) * 100}%` } as React.CSSProperties} />
      </div>
      <figcaption className="t-meta">
        {name ? (
          <>{name}{line && <> · line {line.number}: <code>{line.text}</code></>}{missing}</>
        ) : (
          `${shared.toLocaleString('en-US')} of the ${sides.length.toLocaleString('en-US')} numbers that the GLSL goes through, from inputs on the left to the new particle on the right, are computed here too`
        )}
      </figcaption>
    </figure>
  );
}
