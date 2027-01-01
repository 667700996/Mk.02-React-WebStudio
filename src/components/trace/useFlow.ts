import { useState } from 'react';
import type { Drafts } from '@/components/trace/LawEditor';
import type { Field } from '@/components/trace/useSession';
import type { Law } from '@/lib/trace/law';
import type { Language } from '@/lib/trace/twin';

/** The flow in force, if it is not the site's own, and what is being written. `onLaw`: another one has come into force. */
export function useFlow({ sessionRef }: Field, onLaw: (law: Law) => void) {
  const [law, setLaw] = useState<Law | null>(null);
  const [drafts] = useState<Drafts>({});
  /** The editor begins anew when something is written into it from outside. */
  const [writings, setWritings] = useState(0);
  return {
    law, drafts, writings,
    async enact(next: Law) {
      if (!(await sessionRef.current?.enact(next))) return false;
      setLaw(next);
      onLaw(next);
      return true;
    },
    write(language: Language, body: string) {
      drafts[language] = body;
      setWritings((times) => times + 1);
    },
  };
}
