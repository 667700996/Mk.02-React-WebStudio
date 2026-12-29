'use client';

import { useRef, useState } from 'react';
import type { Language } from '@/lib/trace/twin';

/** Runs one particle through the shaders on this page and writes what each line computed at its end. */
export default function LiveValues({ language }: { language: Language }) {
  const [message, setMessage] = useState('');
  const written = useRef<HTMLElement[]>([]);

  const run = async () => {
    const { runOnce, valuesFor } = await import('@/lib/trace/onPage');
    const rows = [...document.querySelectorAll<HTMLElement>('.literate__code .line')];
    for (const note of written.current) note.remove();
    written.current = [];

    const { particle, traces } = runOnce(language, Math.random);
    const values = valuesFor(traces, rows.map((row) => row.textContent ?? ''));
    for (const [line, text] of values) {
      const note = document.createElement('samp');
      note.textContent = text;
      rows[line].append(note);
      written.current.push(note);
    }
    const computed = traces.reduce((sum, trace) => sum + trace.nodes.length, 0);
    setMessage(`A particle at (${particle[0].toFixed(3)}, ${particle[1].toFixed(3)}): ${computed.toLocaleString('en-US')} values computed, the last of each line written beside it.`);
  };

  return (
    <div className="live">
      <button type="button" className="button" onClick={() => void run()}>
        {message ? 'Run another particle' : 'Run one particle'}
      </button>
      <p className="t-body" role="status">{message || 'The shaders on this page run in your browser, and each line shows its value.'}</p>
    </div>
  );
}
