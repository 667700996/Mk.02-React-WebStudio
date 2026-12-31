import { Fragment } from 'react';
import { count, type explain } from '@/lib/trace/annotate';

const Names = ({ of }: { of: string[] }) => of.map((name, i) => <Fragment key={name}>{i ? ', ' : ''}<code>{name}</code></Fragment>);

/** The answer to "why this value", as a sentence. */
export default function Because({ line, text, size, total, used, unused }: NonNullable<ReturnType<typeof explain>>) {
  return (
    <p>
      <strong>Line {line} is {text}</strong> because of {count(size)} of the {count(total)} values computed.
      It uses {used.length ? <Names of={used} /> : 'no input'}
      {unused.length > 0 && <>, and not <Names of={unused} /></>}.
    </p>
  );
}
