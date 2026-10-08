'use client';

import { useEffect, useState } from 'react';
import { useThemePreference } from '@/lib/theme';

const tokens = [
  { name: '--bg', role: 'Canvas' },
  { name: '--bg-sunken', role: 'Surface' },
  { name: '--fg', role: 'Ink' },
  { name: '--fg-2', role: 'Body' },
  { name: '--fg-3', role: 'Meta' },
  { name: '--line-strong', role: 'Rule' },
  { name: '--accent', role: 'Signal' },
] as const;

/** Reads the resolved token values, so the table always reflects the active theme. */
export default function TokenSwatches() {
  const preference = useThemePreference();
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const read = () => {
      const styles = getComputedStyle(document.documentElement);
      setValues(Object.fromEntries(tokens.map((token) => [token.name, styles.getPropertyValue(token.name).trim()])));
    };
    read();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', read);
    return () => media.removeEventListener('change', read);
  }, [preference]);

  return (
    <ul className="swatches">
      {tokens.map((token) => (
        <li key={token.name}>
          <span className="swatches__chip" style={{ background: `var(${token.name})` }} />
          <span className="swatches__role">{token.role}</span>
          <code className="t-meta">{token.name}</code>
          <span className="t-meta swatches__value">{values[token.name] || '…'}</span>
        </li>
      ))}
    </ul>
  );
}
