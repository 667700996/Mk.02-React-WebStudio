import { useId } from 'react';
import CodeField from '@/components/code/CodeField';
import { rulingOf } from '@/compile/answer';
import { RULES, TYPES } from '@/compile/examples';
import type { Trial } from '@/compile/inquiry';
import { tokensOf } from '@/compile/language/syntax';

type RuleFieldProps = {
  rule: string;
  used: boolean;
  trial: Trial | null;
  /** Whether it is used and found no place. */
  idle: boolean;
  onWrite: (rule: string) => void;
  onUse: (used: boolean) => void;
};

/** Characters. A longer rule cannot be followed by anyone. */
const LONGEST = 200;
const NOTHING_LIT: readonly never[] = [];

/** A rule of the visitor, and what is found about it for each type of number. */
export default function RuleField({ rule, used, trial, idle, onWrite, onUse }: RuleFieldProps) {
  const id = useId();
  const current = trial?.text === rule ? trial : null;
  const wrong = current?.refusal ?? null;
  return (
    <section className="rule" aria-labelledby={`${id}-title`}>
      <h2 className="t-h3" id={`${id}-title`}>Is your rule true?</h2>
      <p className="t-body" id={`${id}-about`}>Say what to look for and what to put there instead. Small letters stand for anything, capitals for a number that is known.</p>
      <CodeField
        label="A rule of your own"
        text={rule}
        tokensOf={tokensOf}
        lit={NOTHING_LIT}
        wrong={wrong}
        describedBy={`${id}-about ${id}-wrong`}
        longest={LONGEST}
        onChange={(text) => onWrite(text.replace(/\n/g, ' '))}
      />
      <p className="t-meta rule__wrong" id={`${id}-wrong`} role="status">{wrong ? wrong.complaint : idle ? 'It fits nowhere in this function.' : ''}</p>
      <ul className="rulings" aria-label="What is found for each type" data-idle={current?.names ? undefined : true}>
        {TYPES.map((type) => {
          const { kind, words } = current?.names ? rulingOf(current, type) : { kind: 'asked', words: '' };
          return <li key={type} data-verdict={kind}><code>{type}</code> <span>{words}</span></li>;
        })}
      </ul>
      <label className="rule__use">
        <input type="checkbox" checked={used} onChange={({ target }) => onUse(target.checked)} />
        <span>Use it on the function, right or wrong</span>
      </label>
      <details className="rule__more">
        <summary>Rules to try</summary>
        <ul>
          {RULES.map((each) => (
            <li key={each}><button type="button" aria-pressed={each === rule} onClick={() => onWrite(each)}><code>{each.replace('=>', '→')}</code></button></li>
          ))}
        </ul>
      </details>
    </section>
  );
}
