/**
 * # Is the line worth its picture?
 *
 * The page chooses a line from a few pixels. Here every pixel of a small picture is looked at, and the line has to differ among them. For
 * random programs there is a second way to know how often a loop ran: the JavaScript that was written beside the shader says so.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compileFragment, invocationFor, type Moment } from '../../src/lib/shader/fragment.ts';
import { interpret, type TraceNode } from '../../src/lib/shader/interpret.ts';
import type { Fragment } from '../../src/lib/shader/ir.ts';
import { complaintOf } from '../../src/lib/trace/bench.ts';
import { SAMPLES } from '../../src/lib/trace/samples.ts';
import { tellingLine, type Silence } from '../../src/lib/trace/telling.ts';
import { randomProgram } from '../support/programs.ts';
import { forAll, mulberry32 } from '../support/property.ts';

const momentOf = (width: number, height: number): Moment => ({ width, height, time: 2.5, frame: 3, pointer: { x: 9, y: 6 } });
const head = 'uniform vec2 u_resolution;\nout vec4 colour;\nvoid main() {\n  vec2 uv = gl_FragCoord.xy / u_resolution;\n';
const shader = (...lines: string[]) => compileFragment(`${head}${lines.join('\n')}\n}\n`);

/** At every pixel: how often a line ran, its last value, and the colour. */
function everywhere(fragment: Fragment, moment: Moment, line: TraceNode) {
  return Array.from({ length: moment.width * moment.height }, (_, i) => {
    const { trace, outputs } = interpret(fragment, invocationFor(fragment, moment, i % moment.width, Math.floor(i / moment.width)));
    const runs = trace.steps.filter((step) => trace.nodes[step].start === line.start);
    return { times: runs.length, value: runs.length ? [...trace.values[runs.at(-1)!]] : null, colour: [...Object.values(outputs)[0]] };
  });
}
const kinds = (list: readonly unknown[]) => new Set(list.map(String)).size;
const textOf = (fragment: Fragment, line: TraceNode | Silence) => (typeof line === 'string' ? line : fragment.source.slice(line.start, line.end));

test('on every sample the line that is chosen differs over the picture, and is not the colour again', () => {
  const moment = momentOf(24, 18);
  for (const { name, source } of SAMPLES) {
    const fragment = compileFragment(source);
    const line = tellingLine(fragment, moment, 'value');
    assert.notEqual(typeof line, 'string', name);
    const seen = everywhere(fragment, moment, line as TraceNode);
    const values = seen.map(({ value }) => String(value));
    const commonest = Math.max(...values.map((value) => values.filter((other) => other === value).length));
    assert.ok(kinds(values) > 8 && commonest < seen.length / 2, `${name}: ${textOf(fragment, line)}`);
    assert.ok(seen.some(({ value, colour }) => value && Math.abs(value[0] - colour[0]) > 0.01), name);

    const often = tellingLine(fragment, moment, 'times');
    if (typeof often === 'string') assert.ok(['Clouds', 'The field'].includes(name), `${name}: ${often}`);
    else assert.ok(kinds(everywhere(fragment, moment, often).map(({ times }) => times)) > 1, name);
  }
});

test('a line that runs alike everywhere is never offered as a picture of how often', () => {
  const moment = momentOf(20, 15);
  const often = (...lines: string[]) => {
    const fragment = shader(...lines);
    return textOf(fragment, tellingLine(fragment, moment, 'times'));
  };
  assert.equal(often('  colour = vec4(uv, 0.5, 1.0);'), 'once');
  assert.equal(often('  for (int i = 0; i < 5; i++) uv = sin(uv * 3.0);', '  colour = vec4(uv, 0.5, 1.0);'), 'alike');
  assert.match(often('  if (uv.x > 0.5) uv.y = 0.0;', '  colour = vec4(uv, 0.5, 1.0);'), /^uv\.y = 0\.0/);
  assert.match(often('  float s = 0.0;', '  int n = 0;', '  do { s += uv.x + 0.1; n++; } while (s < 1.0 && n < 20);', '  colour = vec4(s, uv, 1.0);'), /s \+= uv\.x/);
});

test('if every number is the same everywhere, or is the colour, there is no line to show', () => {
  const moment = momentOf(20, 15);
  const value = (fragment: Fragment) => textOf(fragment, tellingLine(fragment, moment, 'value'));
  assert.equal(value(compileFragment('out vec4 colour;\nvoid main() {\n  float a = 0.25;\n  colour = vec4(a, a * 2.0, a, 1.0);\n}\n')), 'alike');
  assert.equal(value(shader('  colour = vec4(uv, 0.5, 1.0);')), 'alike');
  assert.match(value(shader('  float far = length(uv);', '  vec3 shade = vec3(far, far * far, uv.x);', '  colour = vec4(shade, 1.0);')), /far = length/, 'a single number has a scale');
});

test('of random programs, a loop that turns more often at one pixel than at another is always found', () => {
  // So few pixels that all of them are followed.
  const moment = momentOf(4, 3);
  let [found, silent] = [0, 0];
  forAll((random) => Math.floor(random() * 2 ** 31), (seed) => {
    const pixels: Map<number, number>[] = [];
    const { source, run } = randomProgram(mulberry32(seed), (loop, times) => pixels.at(-1)!.set(loop, (pixels.at(-1)!.get(loop) ?? 0) + times));
    for (let i = 0; i < 12; i++) {
      pixels.push(new Map());
      run(i % 4, Math.floor(i / 4));
    }
    const fragment = compileFragment(source);
    const line = tellingLine(fragment, moment, 'times');
    const loops = [...new Set(pixels.flatMap((turns) => [...turns.keys()]))];
    if (loops.some((loop) => kinds(pixels.map((turns) => turns.get(loop) ?? 0)) > 1)) assert.notEqual(typeof line, 'string', source);
    if (line === 'once') assert.ok(pixels.every((turns) => [...turns.values()].every((times) => times <= 1)), source);
    if (typeof line === 'string') return void (silent += 1);
    found += 1;
    assert.ok(kinds(everywhere(fragment, moment, line).map(({ times }) => times)) > 1, source);
  }, { runs: 300 });
  assert.ok(found > 8 && silent > 5, `${found} found, ${silent} silent`);
});

test('the browser’s complaint is read to its end, also where it breaks the line', () => {
  const said = (log: string) => complaintOf(new Error(`The shader did not compile: \n${log}`));
  assert.equal(said("ERROR: 0:2: '\n' : invalid extension directive\nERROR: 0:3: '}' : syntax error\n\0"), 'This GPU’s own compiler refused line 2: invalid extension directive.');
  assert.equal(said("WARNING: 0:1: 'a' : odd\nERROR: 0:7: 'x' : undeclared identifier\n"), "This GPU’s own compiler refused line 7: 'x' : undeclared identifier.");
  assert.equal(said("ERROR: 0:4: 'assign' : cannot convert from\n  'float'\n to 'vec4'\nWARNING: 0:9: 'b' : odd\n"), "This GPU’s own compiler refused line 4: 'assign' : cannot convert from 'float' to 'vec4'.");
  assert.equal(said(''), 'This GPU’s own compiler refused it.');
});
