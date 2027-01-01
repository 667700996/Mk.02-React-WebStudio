/**
 * What a chip claims, against the plainest judge there is: every state a small chip can get into, found one tick at a time by trying all
 * inputs. And the story of a value, which has to force that value whatever the rest does.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compile } from '../../src/silicon/language/build.ts';
import { AND, CHOOSE, DIFFERS, INPUT, latchesOf, REGISTER, trimmed, type Circuit } from '../../src/silicon/logic/circuit.ts';
import { createRun } from '../../src/silicon/logic/run.ts';
import { createSimulator } from '../../src/silicon/logic/simulate.ts';
import { createInquest } from '../../src/silicon/logic/why.ts';
import { certify } from '../../src/silicon/prove/certify.ts';
import { settle, type Finding } from '../../src/silicon/prove/claims.ts';
import { guessesFor } from '../../src/silicon/prove/guess.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

const chip = compile;

/** A machine of two registers of two bits, with one input of two bits, a random step and random claims. With `odds` it is assumed that something never happens which may well have to. */
const machineWith = (odds: number): Gen<string> => (r) => {
  const pick = <T>(list: readonly T[]) => gen.pick(list)(r);
  const word = (depth: number): string => (depth === 0 || r() < 0.2
    ? pick(['a', 'b', 'x', 'a', 'b', '0', '1', '2', '3'].slice(0, depth === 0 ? 3 : 9))
    : r() < 0.25 ? `(if ${asked()} { ${word(0)} } else { ${word(depth - 1)} })` : `(${word(0)} ${pick(['+', '-', '&', '|', '^'])} ${word(depth - 1)})`);
  const asked = () => `${pick(['a', 'b', 'x'])} ${pick(['==', '!=', '<', '>='])} ${pick(['1', '2', '3', 'a', 'b'])}`;
  const claim = () => `always ${pick(['a', 'b'])} ${pick(['!=', '<='])} ${pick(['1', '2', '3', 'b'])}${r() < 0.5 ? ` or ${asked()}` : ''};`;
  return `chip it(x: 2) -> (y: 2) {
    reg a: 2 = ${pick([0, 1, 2])}; reg b: 2 = ${pick([0, 1, 3])};
    if ${asked()} { a <- ${word(2)}; } else { b <- ${word(1)}; }
    if ${asked()} { b <- ${word(2)}; }
    ${r() < 0.4 ? `assume x != ${pick([0, 1, 2, 3])};` : ''} ${odds && r() < odds ? `assume ${asked()};` : ''}
    y = a; ${claim()} ${claim()}
  }`;
};

const machines = machineWith(0);
const caught = machineWith(0.5);

/** Every state that can be reached, and after how many ticks each claim can first be broken, or Infinity. */
function explore(circuit: Circuit): { first: number[]; stuck: number; states: number[][] } {
  const simulator = createSimulator(circuit);
  const latches = latchesOf(circuit);
  const first = circuit.claims.map(() => Infinity);
  const seen = new Map<string, number[]>();
  let states = [latches.map(({ start }) => Number(start))];
  /** The first tick that no run gets through, or Infinity if some go on for ever. */
  let stuck = Infinity;
  for (let ticks = 1; ticks <= 40; ticks++) {
    const next = new Map<string, number[]>();
    for (const state of states) {
      seen.set(String(state), state);
      for (let x = 0; x < 4; x++) {
        latches.forEach(({ node }, i) => (simulator.now[node] = -state[i]));
        if (circuit.inputs[0]) simulator.put(circuit.inputs[0], BigInt(x));
        simulator.settle();
        const holds = (wire: number) => (simulator.read(wire) & 1) === 1;
        if (circuit.claims.some(({ mode, wire }) => mode === 'assume' && !holds(wire))) continue;
        circuit.claims.forEach(({ mode, wire }, i) => {
          if (mode === 'always' && !holds(wire)) first[i] = Math.min(first[i], ticks);
        });
        const then = latches.map(({ next: wire }) => Number(holds(wire)));
        next.set(String(then), then);
      }
    }
    states = [...next.values()];
    if (!states.length) stuck = Math.min(stuck, ticks);
  }
  return { first, stuck, states: [...seen.values()] };
}
const byHand = (circuit: Circuit) => explore(circuit).first;

/** Runs a film and says at which tick a claim is first broken, provided that nothing assumed is. */
function brokenAt(circuit: Circuit, claim: number, film: readonly (readonly bigint[])[]): number {
  const simulator = createSimulator(circuit);
  for (const [tick, inputs] of film.entries()) {
    circuit.inputs.forEach((input, i) => simulator.put(input, inputs[i]));
    simulator.settle();
    assert.ok(circuit.claims.every(({ mode, wire }) => mode === 'always' || simulator.read(wire) & 1), 'The film does what is ruled out.');
    if (!(simulator.read(circuit.claims[claim].wire) & 1)) return tick + 1;
    simulator.tick();
  }
  return Infinity;
}

test('a claim is proven if no state that can be reached breaks it, and otherwise broken by the shortest film', () => {
  const seen = { proven: 0, broken: 0, late: 0, deep: 0, stuck: 0 };
  const look = (text: string) => {
    const circuit = chip(text);
    const { first: truth, stuck } = explore(circuit);
    const verdicts = new Map<number, string>();
    let ends = Infinity;
    for (const finding of settle(circuit, { far: 50 })) {
      if (finding.kind === 'open') assert.fail(`Left open: ${finding.claims}`);
      if (finding.kind === 'stuck') ends = finding.tick;
      if (finding.kind === 'safe') assert.ok(truth.every((ticks) => ticks > finding.ticks));
      if (finding.kind === 'proven') {
        for (const claim of finding.claims) {
          assert.equal(truth[claim], Infinity, `Claim ${claim} is not true.`);
          verdicts.set(claim, 'proven');
        }
        if (finding.ticks > 1) seen.deep++;
      }
      if (finding.kind === 'broken') {
        assert.equal(finding.film.length, truth[finding.claim]);
        assert.equal(brokenAt(circuit, finding.claim, finding.film), truth[finding.claim]);
        verdicts.set(finding.claim, 'broken');
        if (finding.film.length > 2) seen.late++;
      }
    }
    if (ends < Infinity) seen.stuck++;
    else circuit.claims.forEach(({ mode }, i) => assert.equal(verdicts.has(i), mode === 'always'));
    // Once every claim is broken nobody asks any more.
    if (ends < Infinity || !circuit.claims.every(({ mode }, i) => mode === 'assume' || verdicts.get(i) === 'broken')) assert.equal(ends, stuck);
    for (const verdict of verdicts.values()) seen[verdict as 'proven' | 'broken']++;
  };
  forAll(machines, look, { runs: 250 });
  forAll(caught, look, { runs: 150 });
  assert.ok(seen.proven > 50 && seen.broken > 50 && seen.late > 5 && seen.deep > 0 && seen.stuck > 5, JSON.stringify(seen));
});

test('what is asked once more is never confirmed if it is not true, however long it is looked at', () => {
  let confirmed = 0;
  forAll(gen.record({ text: caught, ticks: gen.int(1, 4) }), ({ text, ticks }) => {
    const circuit = chip(text);
    byHand(circuit).forEach((first, i) => {
      const { mode, wire } = circuit.claims[i];
      const steps = mode === 'always' ? certify(circuit, [[wire]], [], ticks, 1e5) : null;
      if (first < Infinity || mode === 'assume') assert.equal(steps, null, `Claim ${i} fails after ${first} ticks.`);
      else if (steps !== null) confirmed++;
    });
  }, { runs: 200 });
  assert.ok(confirmed > 50, String(confirmed));
});

test('what is known to hold may be leaned on, and what is not has to be proven as well', () => {
  const circuit = chip('chip it(go) -> (z) { reg s: 2; reg t: 2; if go { s <- s + 1; t <- t + 1; } z = s[0]; always s == t; always s[0] == t[0] or go; }');
  const [same, weaker] = circuit.claims.map(({ wire }) => [wire]);
  // Alone it says nothing of a tick at which “go” hid that the two were apart already.
  assert.equal(certify(circuit, [weaker], [], 1, 1e5), null);
  assert.ok(certify(circuit, [weaker], [same], 1, 1e5) !== null);
});

test('whatever is always so among the bits that a claim depends on is among the guesses, and little else', () => {
  let [right, wrong] = [0, 0];
  forAll(machines, (text) => {
    const circuit = trimmed({ ...chip(text), outputs: [] });
    const { states } = explore(circuit);
    const place = new Map(latchesOf(circuit).map(({ node }, i) => [node, i]));
    const holds = (wire: number, state: number[]) => (state[place.get(wire >> 1)!] ^ (wire & 1)) === 1;
    const guesses = guessesFor(circuit);
    const said = new Set(guesses.map(String));
    const alone = new Set(guesses.flatMap(([one, other]) => (one === other ? [one] : [])));
    for (const [one, other] of guesses) {
      if (states.every((state) => holds(one, state) || holds(other, state))) right++;
      else wrong++;
    }
    const wires = [...place.keys()].flatMap((node) => [2 * node, 2 * node + 1]);
    wires.forEach((one, i) => wires.slice(i).forEach((other) => {
      if (other === (one ^ 1) || !states.every((state) => holds(one, state) || holds(other, state))) return;
      assert.ok(said.has(String([one, other])) || (one !== other && (alone.has(one) || alone.has(other))), `${one}, ${other} was overlooked.`);
    }));
    for (const [one, other] of guesses) assert.ok(one === other || !(alone.has(one) || alone.has(other)), 'It says the same twice.');
  }, { runs: 200 });
  assert.ok(right > 20 * wrong, `${right} right and ${wrong} wrong`);
});

test('with little time for each question fewer claims are settled, but none wrongly', () => {
  let open = 0;
  forAll(gen.record({ text: machines, conflicts: gen.int(1, 6) }), ({ text, conflicts }) => {
    const circuit = chip(text);
    const truth = byHand(circuit);
    const settled = new Set<number>();
    for (const finding of settle(circuit, { conflicts, far: 50 })) {
      if (finding.kind === 'proven') for (const claim of finding.claims) assert.equal(truth[claim], Infinity);
      if (finding.kind === 'broken') assert.equal(brokenAt(circuit, finding.claim, finding.film), truth[finding.claim]);
      if (finding.kind === 'open') for (const claim of finding.claims) assert.ok(truth[claim] > finding.ticks);
      if (finding.kind === 'open') open++;
      if (finding.kind === 'safe') assert.ok(truth.every((ticks) => ticks > finding.ticks));
      if (finding.kind === 'stuck') return;
      for (const claim of finding.kind === 'broken' ? [finding.claim] : finding.kind === 'safe' ? [] : finding.claims) settled.add(claim);
    }
    assert.equal(settled.size, circuit.claims.filter(({ mode }) => mode === 'always').length);
  });
  assert.ok(open > 3, String(open));
});

const findings = (text: string, budget?: Parameters<typeof settle>[1]) => [...settle(chip(text), budget)];
const last = (list: Finding[]) => list.at(-1)!;

test('a claim that does not follow from itself is proven with the help of what was guessed', () => {
  // That the three never add up to more than one follows only if it is known that no two are ever set together.
  const proven = last(findings(`chip it(go) -> (z) {
    reg s: 3 = 1; reg t: 3 = 1;
    if go { s <- [s[1:0], s[2]]; t <- [t[1:0], t[2]]; }
    z = s[0]; always s == t;
    always not (s[0] and t[1]);
  }`));
  assert.ok(proven.kind === 'proven' && proven.helpers > 0 && proven.steps > 0, JSON.stringify(proven));
});

test('wrong guesses are weeded out by the hundred, and the claims are proven beside them', () => {
  // Hardly any place of the memory is ever written to while the chip is watched, so almost everything seems to be so.
  const text = `chip it(w, i: 8, d: 4) -> (o: 4) { memory m: 256 of 4; if w { m[i] <- d; } o = m[i];
    reg a: 2 = 1; reg b: 2 = 1; if w { a <- [a[0], a[1]]; b <- [b[0], b[1]]; }
    always before(w) and i == before(i) implies o == before(d); always not (a[0] and b[1]); }`;
  assert.ok(guessesFor(chip(text)).length > 300);
  const found = findings(text);
  assert.deepEqual(found.flatMap((one) => (one.kind === 'proven' ? [...one.claims] : [])).sort(), [0, 1], JSON.stringify(found.at(-1)));
});

test('a claim out of reach is left open, not called proven', () => {
  // It breaks after 41 ticks, and the look ahead ends long before.
  const text = 'chip it() -> (z: 8) { reg c: 8; c <- c + 1; z = c; always c != 40; }';
  assert.deepEqual(last(findings(text, { ticks: 6 })), { kind: 'open', claims: [0], ticks: 6 });
  const far = last(findings(text, { ticks: 50 }));
  assert.ok(far.kind === 'broken' && far.film.length === 41, far.kind);
  // As long as looking on is easy, it is not only the usual number of ticks.
  const farther = last(findings('chip it() -> (z) { reg c: 9; c <- c + 1; z = c[0]; never c == 300; }'));
  assert.ok(farther.kind === 'broken' && farther.film.length === 301, farther.kind);
  // The claim holds, but there comes a tick that nothing gets through, and that is said as well.
  const ends = findings('chip it() -> (z) { reg c: 6; c <- c + 1; z = c[0]; assume c != 40; always c < 40; }');
  assert.deepEqual([ends.find(({ kind }) => kind === 'proven')?.kind, last(ends)], ['proven', { kind: 'stuck', tick: 41 }]);
});

test('of two reasons that would each do, the one with the shorter story is told', () => {
  const told = (text: string, inputs: bigint[]) => {
    const circuit = chip(text);
    const run = createRun(circuit, [inputs, inputs, inputs]);
    return run.why(2, circuit.outputs[0].bits).story;
  };
  const counting = 'reg n: 4 = 8; n <- n + 1;';
  // The input alone settles it, and so does the counter, but behind that lie three ticks.
  for (const both of ['a and n[2]', 'n[2] and a']) {
    const story = told(`chip it(a) -> (z) { ${counting} z = ${both}; }`, [0n]);
    assert.ok(story.length <= 2 && story.every(({ tick }) => tick === 2), JSON.stringify(story));
  }
  // Both sides of the choice are high, so it does not matter what the counter chose.
  const story = told(`chip it(a, b) -> (z) { ${counting} z = if n[1] { a } else { b }; }`, [1n, 1n]);
  assert.ok(story.every(({ tick }) => tick === 2) && story.length === 3, JSON.stringify(story));
});

test('the story of a value forces it, whatever everything outside the story does', () => {
  let smaller = 0;
  forAll(gen.record({ text: machines, xs: gen.array(gen.int(0, 3), 2, 7), pick: gen.float(0, 1), noise: gen.int(0, 2 ** 30) }), ({ text, xs, pick, noise }) => {
    const circuit = chip(text);
    const { nodes } = circuit;
    const simulator = createSimulator(circuit);
    const history = xs.map((x) => {
      if (circuit.inputs[0]) simulator.put(circuit.inputs[0], BigInt(x));
      simulator.settle();
      const now = Uint8Array.from(simulator.now, (lanes) => lanes & 1);
      simulator.tick();
      return now;
    });
    const wire = 2 * (1 + Math.floor(pick * (nodes.count - 1.001)));
    const tick = xs.length - 1;
    const story = createInquest(circuit).explain(history, tick, [wire]);
    const inStory = new Map(story.map((cause) => [`${cause.tick},${cause.node}`, cause]));
    assert.equal(inStory.size, story.length, 'Something is told twice.');
    // Each value of the story is worked out again from the causes it names. All other wires get noise.
    const before = new Map(latchesOf(circuit).map(({ node, next }) => [node, next]));
    let state = noise;
    const junk = () => (state = (Math.imul(state, 1103515245) + 12345) >>> 0) >>> 31;
    const values = new Map<string, number>();
    for (const cause of [...story].reverse()) {
      const { node, tick: at, from } = cause;
      const read = (feed: number, when = at) => {
        const named = from.some((other) => other.node === feed >> 1 && other.tick === when);
        return (named && feed >> 1 > 0 ? values.get(`${when},${feed >> 1}`)! : feed >> 1 === 0 ? 1 : junk()) ^ (feed & 1);
      };
      const [a, b, c] = [nodes.a[node], nodes.b[node], nodes.c[node]];
      const kind = nodes.kind[node];
      const value = kind === AND ? read(a) & read(b)
        : kind === DIFFERS ? read(a) ^ read(b)
          : kind === CHOOSE ? (read(a) ? read(b) : read(c))
            : kind === REGISTER && at > 0 ? read(before.get(node)!, at - 1)
              : history[at][node];
      assert.ok(kind !== INPUT || !from.length);
      assert.equal(value, history[at][node], `Node ${node} at tick ${at} is not forced.`);
      values.set(`${at},${node}`, value);
    }
    assert.equal(values.get(`${tick},${wire >> 1}`), history[tick][wire >> 1]);
    if (story.length < nodes.count / 2) smaller++;
  }, { runs: 300 });
  assert.ok(smaller > 100, String(smaller));
});
