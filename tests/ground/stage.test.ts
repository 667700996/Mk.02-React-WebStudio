/**
 * The parts of the stage that need no GPU. Cameras are held against rotations done one after the other, the way back against the way
 * there, picking against a sort of everything, uploads against a plain set of rows, and the hand on the camera against what a reader
 * would notice: that it answers at once, never swings past, and arrives at the same place on a slow machine as on a fast one.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { flat, lensOf, orbit, project, unproject, type Matrix, type Point } from '../../src/ground/stage/camera.ts';
import { createDirty } from '../../src/ground/stage/dirty.ts';
import { mixColors, type Theme } from '../../src/ground/stage/light.ts';
import { boundsOf, nearest } from '../../src/ground/stage/pick.ts';
import { createStage } from '../../src/ground/stage/stage.ts';
import { createView, type View } from '../../src/ground/stage/view.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

const near = (actual: readonly number[], expected: readonly number[], within: number) =>
  actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) <= within, `${actual} is not ${expected}`));

const point = (reach: number): Gen<Point> => (r) => [0, 1, 2].map(() => (r() * 2 - 1) * reach) as Point;
const screen = gen.record({ width: gen.int(300, 2000), height: gen.int(300, 1200) });
const circling = gen.record({
  target: point(50),
  distance: gen.logFloat(1, 500),
  yaw: gen.float(-7, 7),
  pitch: gen.float(-1.5, 1.5),
  fov: gen.float(0.2, 1.8),
});

test('a camera puts points where a sheet of paper puts them', () => {
  const sheet = flat({ x: 10, y: 20, scale: 3 }, 800, 600);
  near(project(sheet, 800, 600, [12, 19, 5]).slice(0, 2), [406, 297], 1e-3);
  // Ten away and a right angle wide: at the target one unit takes 30 pixels, half as far away it takes 60.
  const circle = { target: [1, 2, 3] as Point, distance: 10, yaw: 0, pitch: 0, fov: Math.PI / 2 };
  const places: Array<[yaw: number, pitch: number, Point, number[]]> = [
    [0, 0, [1, 2, 3], [400, 300]],
    [0, 0, [2, 2, 3], [430, 300]],
    [0, 0, [1, 3, 8], [400, 360]],
    [Math.PI / 2, 0, [1, 2, 2], [430, 300]], // From the right side, what lies farther back is to the right.
    [0, Math.PI / 2, [1, 2, 4], [400, 330]], // From above, what is nearer to the reader is lower.
  ];
  for (const [yaw, pitch, at, expected] of places) {
    near(project(orbit({ ...circle, yaw, pitch }, 800, 600), 800, 600, at).slice(0, 2), expected, 1e-3);
  }
});

test('an orbit is the world turned about its target and seen through a pinhole', () => {
  forAll(gen.record({ pose: circling, size: screen, at: point(60) }), ({ pose, size: { width, height }, at }) => {
    const [x, y, z] = at.map((value, axis) => value - pose.target[axis]);
    const turned = (a: number, b: number, angle: number) =>
      [a * Math.cos(angle) - b * Math.sin(angle), a * Math.sin(angle) + b * Math.cos(angle)];
    const [across, back] = turned(x, z, pose.yaw);
    const [towards, down] = turned(back, y, pose.pitch);
    const distance = pose.distance - towards;
    const [right, below, depth] = project(orbit(pose, width, height), width, height, at);
    assert.equal(Math.abs(depth) < 1, distance > pose.distance * 0.02);
    if (Math.abs(depth) >= 1 || depth <= -0.5) return;
    const pixels = height / 2 / Math.tan(pose.fov / 2) / distance;
    const slack = 1e-4 * (width + Math.abs(right) + Math.abs(below)) * Math.max(1, 100 / distance);
    near([right, below], [width / 2 + across * pixels, height / 2 + down * pixels], slack);
  }, { runs: 2000 });
});

test('the way back from the screen ends at the point it came from', () => {
  const scenes = gen.record({ pose: circling, size: screen, at: point(1), scale: gen.logFloat(0.01, 100) });
  forAll(scenes, ({ pose, size: { width, height }, at, scale }) => {
    const reach = pose.distance * 0.4;
    const seen = at.map((value, axis) => pose.target[axis] + value * reach) as Point;
    const round = (camera: Matrix, from: Point) => unproject(camera, width, height, project(camera, width, height, from));
    near(round(orbit(pose, width, height), seen), seen, 2e-4 * (reach + 60));
    const sheet = flat({ x: pose.target[0], y: pose.target[1], scale }, width, height);
    near(round(sheet, seen), seen, 1e-3 * (reach + 60));
  }, { runs: 1000 });
});

test('the picked dot is the one that a sort of all of them puts first', () => {
  const dots = gen.array(gen.record({ at: point(100), radius: gen.float(0, 4) }), 1, 60);
  forAll(gen.record({ dots, pose: circling, size: screen, x: gen.float(0, 1), y: gen.float(0, 1), reach: gen.float(0, 60) }), (scene) => {
    const { width, height } = scene.size;
    const camera = orbit({ ...scene.pose, distance: 150 }, width, height);
    const shape = Float32Array.from(scene.dots.flatMap(({ at, radius }) => [...at, radius]));
    const [x, y] = [scene.x * width, scene.y * height];
    const [best] = scene.dots
      .map((_, i) => {
        const [a, b, c, radius] = shape.subarray(i * 4, i * 4 + 4);
        const [right, below, depth] = project(camera, width, height, [a, b, c]);
        // From the depth, which is 1 - 2 near / distance, back to the distance.
        const pixels = (radius * lensOf(camera, height) * (1 - depth)) / (2 * 0.02 * 150);
        return { i, away: Math.hypot(right - x, below - y), pixels, depth };
      })
      .filter(({ away, pixels, depth }) => Math.abs(depth) < 1 && away <= scene.reach + pixels)
      .sort((one, other) => one.away - other.away);
    assert.equal(nearest(shape, scene.dots.length, camera, width, height, x, y, scene.reach), best?.i ?? -1);
  }, { runs: 2000 });
});

test('of two dots at one place, the one before the other is picked, and none that is not shown', () => {
  const shape = Float32Array.from([0, 0, -5, 1, 0, 0, 5, 1, 0, 0, 30, 1, 0, 0, 19.8, 1]);
  const camera = orbit({ target: [0, 0, 0], distance: 20, yaw: 0, pitch: 0, fov: 1 }, 400, 400);
  assert.equal(nearest(shape, 4, camera, 400, 400, 200, 200), 1); // The third is behind the camera, the fourth too near.
  assert.equal(nearest(shape, 1, camera, 400, 400, 200, 200), 0);
  assert.deepEqual(boundsOf(shape, 2), { min: [-1, -1, -6], max: [1, 1, 6] });
});

test('uploads carry every changed row, and as few others as their number allows', () => {
  const marks = gen.array(gen.record({ first: gen.int(-5, 1000), count: gen.int(0, 40) }), 0, 12);
  const tables = gen.record({ marks, width: gen.int(1, 9), bridge: gen.int(0, 5), length: gen.int(1, 1000) });
  forAll(tables, ({ marks: list, width, bridge, length }) => {
    const dirty = createDirty(length, width, bridge);
    for (let round = 0; round < 2; round++) {
      const changed = new Set<number>();
      for (const { first, count } of list.filter((_, i) => i % 2 === round)) {
        dirty.mark(first, count);
        for (let i = first; i < first + count; i++) if (i >= 0 && i < length) changed.add(Math.floor(i / width));
      }
      const expected: Array<[number, number]> = [];
      for (const row of [...changed].sort((a, b) => a - b)) {
        const last = expected.at(-1);
        if (last && row - (last[0] + last[1]) <= bridge) last[1] = row + 1 - last[0];
        else expected.push([row, 1]);
      }
      const sent: Array<[number, number]> = [];
      dirty.drain((row, rows) => sent.push([row, rows]));
      assert.deepEqual(sent, expected);
    }
    dirty.drain(() => assert.fail('It was sent already.'));
  }, { runs: 1500 });
});

/** A canvas without a GPU, which remembers what each texture was given and how often something was drawn. */
function pretend() {
  const canvas = Object.assign(new EventTarget(), { width: 300, height: 150 });
  const seen = { draws: 0, uploads: 0, given: new Map<object, Float32Array>() };
  let bound: object = {};
  const known: Record<string, unknown> = {
    isContextLost: () => false,
    getParameter: (name: string) => (name === 'MAX_VIEWPORT_DIMS' ? [4096, 4096] : name === 'ACTIVE_UNIFORMS' ? 0 : 4096),
    bindTexture: (_: unknown, texture: object) => void (bound = texture),
    texStorage2D: (_: unknown, _levels: number, format: string, width: number, height: number) => {
      if (format === 'RGBA32F') seen.given.set(bound, new Float32Array(width * height * 4));
    },
    texSubImage2D: (...[, , x, y, width, height, , , data, from]: [0, 0, number, number, number, number, 0, 0, Float32Array, number]) => {
      seen.uploads += 1;
      seen.given.get(bound)!.set(data.subarray(from, from + width * height * 4), (y * 1024 + x) * 4);
    },
    drawArrays: () => void (seen.draws += 1),
    drawArraysInstanced: () => void (seen.draws += 1),
  };
  const gl = new Proxy(known, { get: (own, name: string) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) });
  return { canvas: Object.assign(canvas, { getContext: () => gl }) as unknown as HTMLCanvasElement, seen };
}

test('the GPU has what the arrays have, after any changes, and again after it was lost', () => {
  const theme: Theme = { paper: [0, 0, 0], ink: [1, 1, 1], accent: [1, 0.3, 0] };
  const camera = flat({ x: 0, y: 0, scale: 1 }, 300, 150);
  const change = gen.record({ first: gen.int(0, 4900), count: gen.int(1, 99), value: gen.float(-9, 9), kind: gen.int(0, 5) });
  forAll(gen.record({ before: gen.array(change, 0, 9), meanwhile: gen.array(change, 0, 9) }), ({ before, meanwhile }) => {
    const { canvas, seen } = pretend();
    const told: string[] = [];
    const stage = createStage(canvas, { onLost: () => told.push('lost'), onRestored: () => told.push('restored') })!;
    const dots = stage.dots(5000);
    const links = stage.links(5000, dots);
    const apply = ({ first, count, value, kind }: ReturnType<typeof change>) => {
      const each = Float32Array.from({ length: count }, (_, i) => value + i);
      const same = new Float32Array(count).fill(value);
      const holds = (array: Float32Array, offset: number, values: Float32Array) =>
        assert.deepEqual(values.map((_, i) => array[(first + i) * 4 + offset]), values);
      if (kind === 0) {
        dots.move(first, count, each, value, each);
        [each, same, each].forEach((values, axis) => holds(dots.shape, axis, values));
      } else if (kind === 1) {
        dots.style(first, count, value, each, value);
        holds(dots.shape, 3, same);
        [each, same].forEach((values, i) => holds(dots.look, i, values));
      } else if (kind === 2) {
        links.join(first, count, each, value);
        [each, same].forEach((values, end) => holds(links.shape, end, values));
      } else if (kind === 3) {
        links.style(first, count, each, value, value, each);
        [each, same].forEach((values, i) => holds(links.look, i, values));
        [same, each].forEach((values, i) => holds(links.shape, i + 2, values));
      } else if (kind === 4) {
        dots.shape.fill(value, first * 4, (first + count) * 4);
        dots.touch(first, count);
      } else {
        links.flare(first, value, count);
        assert.deepEqual([...links.look.subarray(first * 4 + 2, first * 4 + 4)], [Math.fround(value), count]);
      }
    };
    const agree = () => {
      const drawn = seen.draws;
      assert.equal(stage.draw(0, camera, theme), seen.draws - drawn);
      const textures = [...seen.given.values()].slice(-4);
      [dots.shape, dots.look, links.shape, links.look].forEach((array, i) => {
        assert.ok(array.every((value, k) => Object.is(value, textures[i][k])), 'The GPU has something else.');
      });
    };
    agree();
    before.forEach(apply);
    dots.count = links.count = 5000;
    agree();
    const uploads = seen.uploads;
    agree();
    assert.equal(seen.uploads, uploads, 'Nothing had changed, and yet it was sent.');

    canvas.dispatchEvent(new Event('webglcontextlost'));
    assert.equal(stage.draw(0, camera, theme), 0);
    meanwhile.forEach(apply);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    agree();
    assert.equal(seen.given.size, 8);
    assert.deepEqual(told, ['lost', 'restored']);
    stage.dispose();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    assert.equal(told.length, 2);
  }, { runs: 60 });
});

test('one measure of ink on paper is the colour of the ink, and light on a dark page is its own', () => {
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const color = gen.record({ red: gen.float(0.25, 0.8), green: gen.float(0.25, 0.8), blue: gen.float(0.25, 0.8) });
  forAll(gen.record({ ink: color, accent: color }), ({ ink, accent }) => {
    const empty = () => new Float32Array(3);
    const mixed = (theme: Theme) => mixColors(theme, { paper: empty(), ink: empty(), accent: empty(), shines: false });
    const [dark, bright] = [[0, 0.01, 0.02], [0.98, 0.97, 0.96]] as const;
    const inks = [ink, accent].map(({ red, green, blue }) => [red, green, blue] as const);
    const page = mixed({ paper: bright, ink: inks[0], accent: inks[1] });
    const lit = mixed({ paper: dark, ink: inks[0], accent: inks[1] });
    assert.deepEqual([page.shines, lit.shines], [false, true]);
    [page.ink, page.accent].forEach((density, which) => {
      near([...density].map((value, i) => page.paper[i] * Math.exp(-value)), inks[which].map(linear), 1e-5);
    });
    near([...lit.ink, ...lit.accent], inks.flat().map(linear), 1e-6);
  });
});

const poseOf = ({ pose }: View) => [pose.x, pose.y, pose.z, Math.log(pose.scale) * 100, pose.yaw * 100, pose.pitch * 100];

/** A hand that does one thing after another, with some time between them. */
const deed = gen.record({
  kind: gen.pick(['wheel', 'throw', 'pinch', 'fit'] as const),
  x: gen.float(0, 900),
  y: gen.float(0, 600),
  by: gen.float(-1, 1),
  wait: gen.float(0, 0.5),
});
const deeds = gen.array(deed, 1, 6);

function act(view: View, { kind, x, y, by }: ReturnType<typeof deed>, time: number) {
  if (kind === 'wheel') view.wheel(by * 400, x, y);
  else if (kind === 'pinch') view.pinch(Math.exp(by), x, y);
  else if (kind === 'fit') view.fit({ min: [x - 50, y - 50, -20], max: [x + 80 + by * 50, y + 60, 20] });
  else {
    view.grab(time, x, y);
    for (let i = 1; i <= 4; i++) view.move(time + i * 0.01, x + by * i * 7, y - by * i * 4);
    view.release(time + 0.04);
  }
}

test('a slow machine follows the same path as a fast one', () => {
  for (const kind of ['flat', 'orbit'] as const) {
    forAll(gen.record({ deeds, steps: gen.int(2, 40) }), ({ deeds: list, steps }) => {
      const [slow, fast] = [createView({ kind }), createView({ kind })];
      for (const view of [slow, fast]) view.resize(900, 600);
      list.forEach((deed, i) => {
        for (const view of [slow, fast]) act(view, deed, i);
        slow.step(deed.wait);
        for (let step = 0; step < steps; step++) fast.step(deed.wait / steps);
        near(poseOf(fast), poseOf(slow), 0.02 / Math.min(1, slow.pose.scale));
      });
      while (fast.step(1 / 60));
      slow.settle();
      near(poseOf(fast), poseOf(slow), 1e-9);
    }, { runs: 150 });
  }
});

test('a zoom keeps the point under the pointer where it is, and never swings past its end', () => {
  const turning = gen.array(gen.float(20, 200), 1, 4);
  const zooms = gen.record({ x: gen.float(0, 900), y: gen.float(0, 600), turns: turning, way: gen.pick([-1, 1]) });
  forAll(zooms, ({ x, y, turns, way }) => {
    const view = createView({ kind: 'flat' });
    view.resize(900, 600);
    const under = () => [view.pose.x + (x - 450) / view.pose.scale, view.pose.y + (y - 300) / view.pose.scale];
    const [before, start] = [under(), view.pose.scale];
    const end = start * Math.exp(-way * 0.0018 * turns.reduce((sum, turn) => sum + turn, 0));
    let last = view.pose.scale;
    for (const turn of turns) {
      view.wheel(way * turn, x, y);
      for (let i = 0; i < 5; i++) {
        view.step(0.013);
        near(under(), before, 1e-6);
        assert.ok((view.pose.scale - last) * way <= 0 && (view.pose.scale - end) * way >= -1e-9, 'It turned back or went past.');
        last = view.pose.scale;
      }
    }
    view.settle();
    near([view.pose.scale], [end], 1e-9 * end);
  });
});

test('what is held follows the hand exactly, and glides on at its speed when it is let go', () => {
  const view = createView({ kind: 'flat' });
  view.resize(900, 600);
  view.grab(0, 100, 100);
  for (let i = 1; i <= 100; i++) {
    view.move(i / 100, 100 + i * 3, 100 - i);
    assert.equal(view.step(1 / 100), false);
    near([view.pose.x, view.pose.y], [-i * 3, i], 1e-9);
  }
  // Three hundred pixels a second to the right, a hundred up.
  view.release(1);
  let [x, y] = [view.pose.x, view.pose.y];
  const from = [x, y];
  view.step(1e-4);
  near([(view.pose.x - x) / 1e-4, (view.pose.y - y) / 1e-4], [-300, 100], 0.5);
  while (view.step(1 / 60)) {
    assert.ok(view.pose.x <= x && view.pose.y >= y, 'It turned back.');
    [x, y] = [view.pose.x, view.pose.y];
  }
  near([view.pose.x - from[0], view.pose.y - from[1]], [-300 / 11, 100 / 11], 1e-6);
  // A hand that rests before it lets go throws nothing.
  view.grab(2, 0, 0);
  view.move(2.01, 9, 0);
  view.release(4);
  assert.equal(view.step(0.01), false);
});

test('to take hold of another point of the sheet moves nothing', () => {
  forAll(gen.record({ deeds, x: gen.float(0, 900), y: gen.float(0, 600) }), ({ deeds: list, x, y }) => {
    const [plain, held] = [createView({ kind: 'flat' }), createView({ kind: 'flat' })];
    for (const view of [plain, held]) {
      view.resize(900, 600);
      list.forEach((deed, i) => {
        act(view, deed, i);
        view.step(0.05);
      });
    }
    held.wheel(0, x, y);
    // At first both go on alike. Later the way differs, as a zoom about another point does, but not the end.
    for (const view of [plain, held]) view.step(1e-4);
    near(poseOf(held), poseOf(plain), 0.02 / Math.min(1, plain.pose.scale));
    for (const view of [plain, held]) view.settle();
    near(poseOf(held), poseOf(plain), 1e-6 / Math.min(1, plain.pose.scale));
  });
});

test('a hand stops whatever moves, at once and where it is', () => {
  for (const kind of ['flat', 'orbit'] as const) {
    forAll(deeds, (list) => {
      const view = createView({ kind });
      view.resize(900, 600);
      list.forEach((deed, i) => {
        act(view, deed, i);
        view.step(deed.wait / 4);
      });
      const there = poseOf(view);
      view.grab(9, 5, 5);
      assert.equal(view.step(0.3), false);
      near(poseOf(view), there, 1e-9);
      view.settle();
      near(poseOf(view), there, 1e-9);
    });
  }
});

test('a box that was asked for is all in view, whatever way it is looked at', () => {
  const boxes = gen.record({ one: point(300), other: point(300), size: screen, by: gen.float(-3, 3) });
  forAll(boxes, ({ one, other, size: { width, height }, by }) => {
    const min = one.map((value, axis) => Math.min(value, other[axis])) as Point;
    const max = one.map((value, axis) => Math.max(value, other[axis]) + 1) as Point;
    for (const kind of ['flat', 'orbit'] as const) {
      const view = createView({ kind });
      view.resize(width, height);
      view.grab(0, 0, 0);
      view.move(0.1, by * 200, by * 90);
      const [x, y, scale] = [view.pose.x, view.pose.y, view.pose.scale];
      view.fit({ min, max }, 20);
      view.step(0.1);
      const between = { ...view.pose };
      view.settle();
      // The way there is one zoom, about the only point of the screen that shows the same before and after.
      const spread = 1 / scale - 1 / view.pose.scale;
      const [across, down] = [(view.pose.x - x) / spread, (view.pose.y - y) / spread];
      if (kind === 'flat' && Math.hypot(across, down) < 5000) {
        near([between.x + across / between.scale, between.y + down / between.scale], [x + across / scale, y + down / scale], 1e-3);
      }
      const corners = Array.from({ length: 8 }, (_, i) =>
        project(view.camera(), width, height, [0, 1, 2].map((axis) => ((i >> axis) & 1 ? max : min)[axis]) as Point));
      const room = Math.min(...corners.flatMap(([x, y]) => [x, y, width - x, height - y]));
      assert.ok(room > 19.5, `${kind}: only ${room} pixels are left.`);
      if (kind === 'flat') assert.ok(room < 20.5, 'It could have been larger.');
    }
  });
});

test('an orbit turns with the hand, moves its target with it when it pans, and never tips over', () => {
  const way = gen.float(-250, 250);
  const drags = gen.record({ across: way, down: way, yaw: way, pitch: way });
  forAll(drags, ({ across, down, yaw, pitch }) => {
    const view = createView({ kind: 'orbit' });
    view.resize(900, 600);
    view.fit({ min: [-10, -10, -10], max: [10, 10, 10] });
    view.settle();
    view.grab(0, 0, 0);
    view.move(1, yaw, pitch);
    const before: Point = [view.pose.x, view.pose.y, view.pose.z];
    near(project(view.camera(), 900, 600, before).slice(0, 2), [450, 300], 1e-2);
    view.move(2, yaw + across, pitch + down, true);
    near(project(view.camera(), 900, 600, before).slice(0, 2), [450 + across, 300 + down], 1e-2);
    view.move(3, 0, 1e5);
    view.release(3);
    while (view.step(0.1)) assert.ok(view.pose.pitch <= 1.5);
    // What the reader drags is the front of the thing: it goes the way the hand goes.
    const other = createView({ kind: 'orbit' });
    other.resize(900, 600);
    const front: Point = [0, 0, 0.5];
    other.grab(0, 0, 0);
    other.move(1, 20, 20);
    const [x, y] = project(other.camera(), 900, 600, front);
    assert.ok(x > 450 && y > 300);
  });
});
