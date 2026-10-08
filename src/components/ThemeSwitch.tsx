'use client';

import { KeyboardEvent } from 'react';
import Icon, { type IconName } from '@/components/Icon';
import { setTheme, useThemePreference, type ThemePreference } from '@/lib/theme';

const options: Array<{ value: ThemePreference; label: string; icon: IconName }> = [
  { value: 'system', label: 'Match system', icon: 'monitor' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
];

export default function ThemeSwitch() {
  const current = useThemePreference();

  // Radio-group keyboard model: arrows move and select, Tab leaves the group.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === current);
    const next = options[(index + step + options.length) % options.length];
    setTheme(next.value);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
  };

  return (
    <div className="theme-switch" role="radiogroup" aria-label="Colour theme" onKeyDown={onKeyDown}>
      {options.map((option) => {
        const checked = option.value === current;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.label}
            title={option.label}
            tabIndex={checked ? 0 : -1}
            data-value={option.value}
            onClick={() => setTheme(option.value)}
          >
            <Icon name={option.icon} />
          </button>
        );
      })}
    </div>
  );
}
