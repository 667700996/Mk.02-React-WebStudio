/** The two threads of the page, driven by the orders the page gives and judged by the news they send. */

import assert from 'node:assert/strict';
import test from 'node:test';
import type { Ask } from '../../src/decide/asks.ts';
import type { News, Order } from '../../src/decide/decide.worker.ts';
import type { PlainNews, PlainOrder } from '../../src/decide/plain.worker.ts';
import { parseDimacs } from '../../src/decide/sat/formula.ts';

const ADDERS: Ask = { kind: 'sum', width: 8 };

/** Loads a worker into this thread. What it tells comes out in `heard`. */
async function employ<Out, In>(file: string) {
  const heard: Out[] = [];
  let wake = () => {};
  const thread = {
    setTimeout,
    clearTimeout,
    close() {},
    postMessage(news: Out) {
      heard.push(news);
      wake();
    },
    onmessage: null as ((event: { data: In }) => void) | null,
  };
  Object.assign(globalThis, { self: thread });
  await import(file);
  return {
    heard,
    order: (data: In) => thread.onmessage!({ data }),
    async until(done: (news: Out) => boolean): Promise<Out> {
      for (let from = 0; ; ) {
        for (; from < heard.length; from++) if (done(heard[from])) return heard[from];
        await new Promise<void>((resolve) => (wake = resolve));
      }
    },
  };
}

test('a question goes from its web to a proof, and every order is heard on the way', async () => {
  const { heard, order, until } = await employ<News, Order>('../../src/decide/decide.worker.ts');
  order({ kind: 'ask', turn: 1, ask: ADDERS, pace: 'paused' });
  const web = await until(({ kind }) => kind === 'web');
  assert.ok(web.kind === 'web' && web.names.length === web.variables.length);
  await until((news) => news.kind === 'places' && news.settled);
  assert.ok(!heard.some(({ kind }) => kind === 'thought'), 'nothing is thought while it is paused');
  for (let i = 0; i < 5; i++) order({ kind: 'step' });
  const steps = heard.flatMap((news) => (news.kind === 'thought' ? [news.counts.conflicts] : []));
  assert.deepEqual(steps, [1, 2, 3, 4, 5]);
  order({ kind: 'pace', pace: 'full' });
  const end = await until(({ kind }) => kind === 'conclusion');
  assert.ok(end.kind === 'conclusion' && end.conclusion.verdict === 'impossible' && end.conclusion.proven);
  const shares = heard.flatMap((news) => (news.kind === 'checking' ? [news.share] : []));
  assert.ok(shares.length > 3 && shares.every((share, i) => share <= 1 && (i === 0 || share >= shares[i - 1])), String(shares));
  assert.ok(shares.at(-1)! > 0.8);

  // Asked for in one breath, each file still comes as itself.
  order({ kind: 'print', file: 'question' });
  order({ kind: 'print', file: 'proof' });
  const files = heard.flatMap((news) => (news.kind === 'printed' ? [news] : []));
  assert.deepEqual(files.map(({ file }) => file), ['question', 'proof']);
  assert.match(files[0].text, /^c Asked at \/decide#ask=kind=sum&width=8\nc 1: What is always true\nc 2: Bit 0 of/);
  assert.equal(parseDimacs(files[0].text).clauses.length, web.clauses);
  assert.match(files[1].text, /\n0\n$/);

  order({ kind: 'ask', turn: 2, ask: { kind: 'text', text: '1 x 0' }, pace: 'full' });
  assert.deepEqual(heard.at(-1), { turn: 2, kind: 'refused', message: 'Line 1: “x” is not a whole number' });
});

test('the plain search stops when the page does, and goes on from there', async () => {
  const { heard, order, until } = await employ<PlainNews, PlainOrder>('../../src/decide/plain.worker.ts');
  order({ kind: 'ask', ask: ADDERS });
  order({ kind: 'pause', paused: true });
  const before = heard.length;
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(heard.length, before);
  order({ kind: 'pause', paused: false });
  assert.ok(heard.length === before + 1 && heard.at(-1)!.contradictions > (heard.at(-2)?.contradictions ?? 0));
  order({ kind: 'ask', ask: { kind: 'dominoes', side: 4, apart: true } });
  const end = await until(({ verdict }) => verdict !== 'unknown');
  assert.ok(end.verdict === 'impossible' && !end.stopped);
});
