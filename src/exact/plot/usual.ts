/**
 * # The usual way
 *
 * How a picture of a formula is commonly made: work it out at the corners of every pixel, and draw the pixel if not all of them have the
 * same sign. It is quick, and it knows nothing of what happens between the corners. So it draws lines where there are none, along every
 * pole and every jump, and leaves out what is thinner than a pixel.
 */

import { ABOVE, AT, BELOW } from '../formula/parse.ts';
import type { Frame } from './machine.ts';
import { ALL, NOTHING, PART } from './settle.ts';
import type { Question, Tape } from './tape.ts';

/** The value of every term that is asked about at one point, with the processor's own functions. */
export function createSampler({ steps, a, b, numbers, bare, asked }: Tape) {
  const values = new Float64Array(bare);
  const constants = numbers.map((value) => (value ? Number(value.over) / Number(value.under) : 0));
  return (x: number, y: number): readonly number[] => {
    for (let i = 0; i < bare; i++) {
      const [p, q, n] = [values[a[i]], values[b[i]], constants[i]];
      switch (steps[i]) {
        case 'number': values[i] = n; break;
        case 'pi': values[i] = Math.PI; break;
        case 'x': values[i] = x; break;
        case 'y': values[i] = y; break;
        case 'add': values[i] = p + q; break;
        case 'subtract': values[i] = p - q; break;
        case 'multiply': values[i] = p * q; break;
        case 'divide': values[i] = p / q; break;
        case 'power': values[i] = p ** n; break;
        case 'root': values[i] = n % 2 && p < 0 ? -((-p) ** (1 / n)) : p ** (1 / n); break;
        case 'exp': values[i] = Math.exp(p); break;
        case 'log': values[i] = Math.log(p); break;
        case 'sin': values[i] = Math.sin(p); break;
        case 'cos': values[i] = Math.cos(p); break;
        case 'atan': values[i] = Math.atan(p); break;
        case 'abs': values[i] = Math.abs(p); break;
        case 'floor': values[i] = Math.floor(p); break;
        case 'sign': values[i] = Math.sign(p); break;
        case 'min': values[i] = Math.min(p, q); break;
        case 'max': values[i] = Math.max(p, q);
      }
    }
    return asked.map(({ at }) => values[at]);
  };
}

/** Draws row after row, with a one for every pixel that the usual way fills. */
export function* usualRows(tape: Tape, { digits, power, column, row, width }: Frame, from: number, to: number): Generator<Uint8Array> {
  const step = digits * 2 ** power;
  const sample = createSampler(tape);
  const terms = tape.asked.length;
  const line = (y: number) => {
    const signs = new Uint8Array((width + 1) * terms);
    for (let x = 0; x <= width; x++) {
      const values = sample((Number(column) + x) * step, (Number(row) - y) * step);
      for (let term = 0; term < terms; term++) signs[x * terms + term] = values[term] < 0 ? BELOW : values[term] > 0 ? ABOVE : values[term] === 0 ? AT : 0;
    }
    return signs;
  };
  let [above, under] = [line(from), new Uint8Array(0)];
  let x = 0;
  const holds = (question: Question): boolean => {
    if (question.kind !== 'term') return question.kind === 'and' ? question.parts.every(holds) : question.parts.some(holds);
    const [left, right] = [x * terms + question.of, (x + 1) * terms + question.of];
    // An inequality is asked at one point of the pixel, an equation by the signs around it.
    if (question.signs !== AT) return !!(above[left] & question.signs);
    const around = above[left] | above[right] | under[left] | under[right];
    return !!(around & AT) || (around & (BELOW | ABOVE)) === (BELOW | ABOVE);
  };
  for (let y = from; y < to; y++) {
    under = line(y + 1);
    const drawn = new Uint8Array(width);
    for (x = 0; x < width; x++) drawn[x] = holds(tape.question) ? 1 : 0;
    yield drawn;
    above = under;
  }
}

/** What the usual picture has too much, and what it lacks. */
const EXTRA = 1;
const MISSED = 2;

/**
 * Where the usual picture is wrong by more than a pixel: it draws one though there is nothing in it or right beside it, or leaves out one
 * that has to be drawn, and draws none beside it either.
 */
export function mistakes(usual: Uint8Array, verdicts: Uint8Array, width: number, height: number): { wrong: Uint8Array; extra: number; missed: number } {
  const wrong = new Uint8Array(width * height);
  const near = (x: number, y: number, is: (at: number) => boolean) => {
    for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v++) {
      for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u++) if (is(v * width + u)) return true;
    }
    return false;
  };
  let [extra, missed] = [0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      if (usual[at] && verdicts[at] === NOTHING && !near(x, y, (i) => verdicts[i] !== NOTHING)) {
        wrong[at] = EXTRA;
        extra += 1;
      } else if (!usual[at] && (verdicts[at] === PART || verdicts[at] === ALL) && !near(x, y, (i) => usual[i] === 1)) {
        wrong[at] = MISSED;
        missed += 1;
      }
    }
  }
  return { wrong, extra, missed };
}
