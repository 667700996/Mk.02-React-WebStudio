/**
 * # A map of a program
 *
 * Every module is a dot, and every import a line that runs from left to right. So whatever a module needs lies to the left of it: on the left
 * edge stand those that need nothing, and who walks to the right meets nothing that has not been passed before. Modules that belong to
 * one system share a band.
 *
 * How far to the right a module stands is chosen so that all lines together are as short as they can be. Inside a band the modules are put
 * in an order in which each is near to what it is connected with.
 */

import { arcsToTurn } from '../ground/layout/cycles.ts';
import { ranksOf } from '../ground/layout/simplex.ts';

export type MapOfModules = {
  x: Float32Array;
  y: Float32Array;
  width: number;
  height: number;
  /** Where each band begins and ends. */
  bands: { from: number; to: number }[];
};

/** The distance of two neighbours, the free space between two steps to the right, and the one between two bands. */
const PITCH = 13;
const STEP = 15;
const SPACE = 30;
/** So many modules of one step stand over each other before a second column is opened. */
const PILE = 6;
/** How often the order inside the bands is gone over. */
const ROUNDS = 24;

/** `arcs` holds two numbers for every import: the module that is needed, and the one that needs it. `band` is the system of each. */
export function mapOf(count: number, arcs: ArrayLike<number>, band: ArrayLike<number>, bandCount: number): MapOfModules {
  const needed = Int32Array.from({ length: arcs.length >> 1 }, (_, arc) => arcs[2 * arc]);
  const needing = Int32Array.from({ length: arcs.length >> 1 }, (_, arc) => arcs[2 * arc + 1]);
  // Types may need each other in a circle. One line of each such circle runs back.
  const turned = arcsToTurn(count, needed, needing);
  const rank = ranksOf(count, needed.map((node, arc) => (turned[arc] ? needing[arc] : node)), needing.map((node, arc) => (turned[arc] ? needed[arc] : node)), new Float64Array(needed.length).fill(1));

  const steps = Math.max(0, ...rank) + 1;
  const cells: number[][][] = Array.from({ length: bandCount }, () => Array.from({ length: steps }, () => []));
  for (let node = 0; node < count; node++) cells[band[node]][rank[node]].push(node);

  const neighbours: number[][] = Array.from({ length: count }, () => []);
  needed.forEach((node, arc) => {
    neighbours[node].push(needing[arc]);
    neighbours[needing[arc]].push(node);
  });

  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const columnsAt = Array.from({ length: steps }, (_, step) => Math.max(1, ...cells.map((row) => Math.ceil(row[step].length / PILE))));
  const left = [0];
  for (const columns of columnsAt) left.push(left.at(-1)! + (columns - 1) * PITCH + STEP);

  const bands: MapOfModules['bands'] = [];
  for (const row of cells) {
    const from = bands.length ? bands.at(-1)!.to + SPACE : 0;
    bands.push({ from, to: from + (Math.min(PILE, Math.max(1, ...row.map((cell) => cell.length))) - 1) * PITCH });
  }

  /** Puts the modules of a cell where their order says, around the middle of the band. */
  function place(cell: readonly number[], { from, to }: { from: number; to: number }, step: number) {
    const columns = Math.ceil(cell.length / PILE);
    const begin = left[step] + ((columnsAt[step] - columns) * PITCH) / 2;
    cell.forEach((node, i) => {
      const row = Math.floor(i / columns);
      const rows = Math.ceil(cell.length / columns);
      // The last row may be short. It stands in the middle as well.
      const inRow = row < rows - 1 ? columns : cell.length - row * columns;
      x[node] = begin + ((i % columns) + (columns - inRow) / 2) * PITCH;
      y[node] = (from + to) / 2 + (row - (rows - 1) / 2) * PITCH;
    });
  }
  const eachCell = (run: (cell: number[], at: { from: number; to: number }, step: number) => void) =>
    cells.forEach((row, i) => row.forEach((cell, step) => cell.length && run(cell, bands[i], step)));

  eachCell(place);
  for (let round = 0; round < ROUNDS; round++) {
    eachCell((cell, at, step) => {
      const wish = new Map(cell.map((node) => [node, neighbours[node].reduce((sum, other) => sum + y[other], y[node]) / (neighbours[node].length + 1)]));
      cell.sort((a, b) => wish.get(a)! - wish.get(b)! || a - b);
      place(cell, at, step);
    });
  }
  return { x, y, width: left.at(-1)! - STEP, height: bands.length ? bands.at(-1)!.to : 0, bands };
}
