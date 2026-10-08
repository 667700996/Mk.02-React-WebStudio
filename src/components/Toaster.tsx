'use client';

import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';

const EVENT = 'app:toast';

/** Fire-and-forget confirmation; announced politely to assistive tech. */
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: message }));
}

export default function Toaster() {
  const [message, setMessage] = useState<{ text: string; key: number } | null>(null);

  useEffect(() => {
    let timeout: number;
    const onToast = (event: Event) => {
      window.clearTimeout(timeout);
      setMessage({ text: (event as CustomEvent<string>).detail, key: Date.now() });
      timeout = window.setTimeout(() => setMessage(null), 2200);
    };

    window.addEventListener(EVENT, onToast);
    return () => {
      window.removeEventListener(EVENT, onToast);
      window.clearTimeout(timeout);
    };
  }, []);

  return (
    <div role="status" aria-live="polite">
      {message && (
        <div key={message.key} className="toast">
          <Icon name="check" />
          {message.text}
        </div>
      )}
    </div>
  );
}
