import { useEffect, useReducer } from 'react';
import { learn, type Inquiry, type News, type RuleNews } from '@/compile/inquiry';

/** Milliseconds without a key before a text is looked at. */
const SETTLE = 350;

/** Milliseconds after which it is said that a text is still being read. */
const PATIENCE = 700;

/** Asks a thread of its own once nobody writes any more. Returns how to call it off. */
function askLater<Question, Answer>(start: () => Worker, question: Question, tell: (answer: Answer) => void, onFailure: () => void) {
  let thread: Worker | null = null;
  const timer = setTimeout(() => {
    thread = start();
    thread.onmessage = ({ data }: MessageEvent<Answer>) => tell(data);
    thread.onerror = (event) => {
      event.preventDefault();
      onFailure();
    };
    thread.postMessage(question);
  }, SETTLE);
  return () => {
    clearTimeout(timer);
    thread?.terminate();
  };
}

/**
 * Looks into a function in one thread and into a rule in another. Only a rule that is `used` has to do with the function. What the page
 * was built with is known already.
 */
export function useInquiry(text: string, rule: string, used: boolean, first: Inquiry): Inquiry {
  const [inquiry, tell] = useReducer(learn, first);
  const own = used && rule.trim() ? rule : null;

  useEffect(() => {
    if (text === first.program!.text && !own) return tell({ kind: 'known', inquiry: first });
    const slow = setTimeout(() => tell({ kind: 'slow' }), SETTLE + PATIENCE);
    const callOff = askLater(
      () => new Worker(new URL('../../compile/compile.worker.ts', import.meta.url), { type: 'module' }),
      [text, own],
      (news: News) => {
        clearTimeout(slow);
        tell(news);
      },
      () => {
        clearTimeout(slow);
        tell({ kind: 'failed' });
      },
    );
    return () => {
      clearTimeout(slow);
      callOff();
    };
  }, [text, own, first]);

  useEffect(() => {
    if (!rule.trim()) return tell({ kind: 'no rule' });
    return askLater(
      () => new Worker(new URL('../../compile/rule.worker.ts', import.meta.url), { type: 'module' }),
      rule,
      (news: RuleNews) => tell(news),
      () => tell({ kind: 'no rule' }),
    );
  }, [rule]);

  return inquiry;
}
