'use client';

import { useEffect, useState } from 'react';

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** The time in Korea, aligned to the minute boundary rather than drifting on a fixed interval. */
export default function LocalTime() {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    let timeout: number;
    const tick = () => {
      setTime(formatter.format(new Date()));
      timeout = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    };
    tick();
    return () => window.clearTimeout(timeout);
  }, []);

  return (
    <time suppressHydrationWarning aria-label={time ? `${time} in Korea` : undefined}>
      {time ?? '--:--'}
    </time>
  );
}
