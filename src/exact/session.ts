/**
 * # A share of the work
 *
 * What one thread does for a picture, cut into slices of a few milliseconds, so that a new question never waits for the old one. It draws
 * its squares first, then some rows in the way that is usual. Then it goes through all that it has said once more, with the slow machine
 * and nothing but the evidence. A pixel that somebody points at comes first.
 */

import { accountOf, type Account } from './plot/account.ts';
import { createChecker } from './plot/check.ts';
import type { Frame } from './plot/machine.ts';
import { machinesFor, picture, type Share } from './plot/picture.ts';
import { OPEN, type Block } from './plot/settle.ts';
import { taped, type Tape } from './plot/tape.ts';
import { mistakes, usualRows } from './plot/usual.ts';
import { createWholes } from './plot/wholes.ts';

/** Every order belongs to a turn, and so does every answer. What comes from an old turn is of no use any more. */
export type Order =
  | { kind: 'draw'; turn: number; /** A formula that can be read. */ text: string; frame: Frame; share: Share }
  | { kind: 'ask'; turn: number; x: number; y: number }
  /** Holds what the usual way draws against the verdicts for all pixels. */
  | { kind: 'compare'; turn: number; verdicts: Uint8Array; usual: Uint8Array };

export type News = { turn: number } & (
  /** Four numbers for each block: left, top, size and verdict. */
  | { kind: 'blocks'; blocks: Int32Array }
  | { kind: 'drawn'; /** Blocks of which the evidence is still to be gone through. */ proofs: number; milliseconds: number }
  | { kind: 'checked'; count: number; refused: number }
  | { kind: 'account'; account: Account }
  | { kind: 'usual'; row: number; drawn: Uint8Array }
  /** All of its rows are there. */
  | { kind: 'usually' }
  | { kind: 'compared'; wrong: Uint8Array; extra: number; missed: number }
);

/** Bits to spare for a second look: more than any that drew has. */
const SPARE = 200;

export function createSession(tell: (news: News) => void, now: () => number) {
  let turn = 0;
  let tape: Tape | null = null;
  let frame: Frame;
  let drawing: Generator<Block | null> | null = null;
  /** Rows that this thread draws the usual way, once it is done with the proven ones. */
  let usual: Generator<Uint8Array> | null = null;
  let row = 0;
  let spent = 0;
  /** The proof of a pixel that somebody asked for. */
  let account: Generator<Account | null, Account> | null = null;
  let unchecked: Block[] = [];
  let check: (block: Block) => boolean;

  function begin(order: Extract<Order, { kind: 'draw' }>) {
    [turn, frame, spent, unchecked, account] = [order.turn, order.frame, 0, [], null];
    tape = taped(order.text);
    drawing = picture(frame, machinesFor(tape, frame), order.share);
    const [first, last] = [0, 1].map((next) => Math.floor((frame.height * (order.share.index + next)) / order.share.of));
    [usual, row] = [usualRows(taped(order.text, true), frame, first, last), first];
    check = createChecker(createWholes(tape, frame, SPARE));
  }

  function explain(until: number) {
    while (account && now() < until) {
      const { value, done } = account.next();
      if (value) tell({ kind: 'account', turn, account: value });
      if (done) account = null;
    }
  }

  function draw(until: number) {
    const found: number[] = [];
    const began = now();
    let isDone = false;
    while (!isDone && now() < until) {
      const { value, done } = drawing!.next();
      if (done) isDone = true;
      else if (value) {
        found.push(value.x, value.y, value.size, value.verdict);
        if (value.verdict !== OPEN) unchecked.push(value);
      }
    }
    spent += now() - began;
    if (found.length) tell({ kind: 'blocks', turn, blocks: Int32Array.from(found) });
    if (!isDone) return;
    drawing = null;
    tell({ kind: 'drawn', turn, proofs: unchecked.length, milliseconds: spent });
  }

  function drawUsually(until: number) {
    const rows: Uint8Array[] = [];
    while (usual && now() < until) {
      const { value, done } = usual.next();
      if (done) usual = null;
      else rows.push(value);
    }
    if (rows.length) {
      const drawn = new Uint8Array(rows.length * frame.width);
      rows.forEach((one, i) => drawn.set(one, i * frame.width));
      tell({ kind: 'usual', turn, row, drawn });
      row += rows.length;
    }
    if (!usual) tell({ kind: 'usually', turn });
  }

  function goThrough(until: number) {
    let [count, refused] = [0, 0];
    while (unchecked.length && now() < until) {
      if (!check(unchecked.pop()!)) refused += 1;
      count += 1;
    }
    tell({ kind: 'checked', turn, count, refused });
  }

  return {
    take(order: Order) {
      if (order.kind === 'draw') return begin(order);
      if (!tape || order.turn !== turn) return;
      if (order.kind === 'ask') account = accountOf(tape, frame, order.x, order.y);
      else tell({ kind: 'compared', turn, ...mistakes(order.usual, order.verdicts, frame.width, frame.height) });
    },
    /** Works for so many milliseconds. False if there was nothing to do. */
    work(milliseconds: number): boolean {
      if (account) explain(now() + milliseconds);
      else if (drawing) draw(now() + milliseconds);
      else if (usual) drawUsually(now() + milliseconds);
      else if (unchecked.length) goThrough(now() + milliseconds);
      else return false;
      return true;
    },
  };
}
