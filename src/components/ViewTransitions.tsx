'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ComponentProps, MouseEvent, useCallback, useEffect } from 'react';

let finishPending: (() => void) | null = null;

const settle = () => {
  finishPending?.();
  finishPending = null;
};

/**
 * Bridges the View Transitions API and the App Router: the transition's update callback
 * stays open until the new route has committed, so shared elements morph between pages.
 */
export function useTransitionNavigate() {
  const router = useRouter();
  const pathname = usePathname();

  return useCallback(
    (href: string) => {
      const target = new URL(href, window.location.href);
      const samePage = target.pathname === pathname;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (samePage || reduced || !document.startViewTransition) {
        router.push(href);
        return;
      }

      document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            settle();
            finishPending = resolve;
            // Never hold the page hostage if navigation stalls.
            window.setTimeout(settle, 1200);
            router.push(href);
          }),
      );
    },
    [pathname, router],
  );
}

/** Resolves a pending transition once the next route has rendered. */
export function ViewTransitionBoundary() {
  const pathname = usePathname();
  useEffect(settle, [pathname]);
  return null;
}

export function TransitionLink({ href, onClick, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const navigate = useTransitionNavigate();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      props.target === '_blank'
    ) {
      return;
    }
    event.preventDefault();
    navigate(href);
  };

  return <Link href={href} onClick={handleClick} {...props} />;
}
