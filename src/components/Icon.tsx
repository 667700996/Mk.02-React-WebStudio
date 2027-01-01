import type { SVGProps } from 'react';

const paths = {
  'arrow-right': <path d="M3 8h10M9 4l4 4-4 4" />,
  'arrow-left': <path d="M13 8H3M7 4 3 8l4 4" />,
  'arrow-down': <path d="M8 3v10M4 9l4 4 4-4" />,
  'arrow-up-right': <path d="M5 11 11 5M5.5 5H11v5.5" />,
  search: (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" />
    </>
  ),
  copy: (
    <>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 3.5v-.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h.5" />
    </>
  ),
  check: <path d="m3.5 8.5 3 3 6-7" />,
  sun: (
    <>
      <circle cx="8" cy="8" r="2.75" />
      <path d="M8 1.5v1.25M8 13.25v1.25M1.5 8h1.25M13.25 8h1.25M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9" />
    </>
  ),
  moon: <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5Z" />,
  monitor: (
    <>
      <rect x="2" y="3" width="12" height="8" rx="1.25" />
      <path d="M6 14h4M8 11v3" />
    </>
  ),
  document: <path d="M4 2.5h5l3 3v8H4zM9 2.5v3h3M6 8.5h4M6 11h4" />,
  mail: (
    <>
      <rect x="2" y="3.5" width="12" height="9" rx="1.25" />
      <path d="m2.5 4.5 5.5 4 5.5-4" />
    </>
  ),
  grid: <path d="M2.5 2.5h11v11h-11zM6.17 2.5v11M9.83 2.5v11" />,
  pulse: <path d="M1.5 8.5h3l1.5-4 3 8 1.5-4h4" />,
  pause: <path d="M5.5 3.5v9M10.5 3.5v9" />,
  play: <path d="M5 3.5 12 8l-7 4.5z" />,
  plus: <path d="M8 3.5v9M3.5 8h9" />,
  minus: <path d="M3.5 8h9" />,
  enter: <path d="M13 3.5v4a2 2 0 0 1-2 2H3M6 6.5l-3 3 3 3" />,
} as const;

export type IconName = keyof typeof paths;

export default function Icon({ name, className, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`icon icon-${name}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
