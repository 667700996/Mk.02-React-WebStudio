'use client';

import Link from 'next/link';
import { useFieldStats, useGuestFlow } from '@/lib/field/stats';

/**
 * A quiet, live footnote for the hero field: what is running, where, and at what cost.
 * Renders nothing until the field has reported — and nothing at all without one.
 */
export default function FieldCaption() {
  const field = useFieldStats();
  if (!field) return null;

  return (
    <p className="hero__readout t-meta" aria-hidden="true">
      <span>Field</span>
      <span>{field.particles.toLocaleString('en-US')} particles</span>
      <span>{field.api === 'webgpu' ? 'WebGPU compute' : 'WebGL2 transform feedback'}</span>
      <span>{field.thread === 'worker' ? 'off main thread' : 'main thread'}</span>
      {field.gpuMs !== null && <span>{field.gpuMs.toFixed(1)} ms GPU</span>}
      <span className="kbd-hint"><kbd>P</kbd></span>
    </p>
  );
}

/** The way to the debugger. It says so when the field runs a flow that somebody wrote, and takes it along. */
export function TraceLink() {
  const flow = useGuestFlow();
  return (
    <Link href={`/trace${flow ?? ''}`} prefetch={false} className="hero__trace">
      {flow ? 'This flow came with the link. Change it' : 'Trace a particle'}
    </Link>
  );
}
