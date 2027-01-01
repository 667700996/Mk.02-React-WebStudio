/**
 * # Formulas to begin with
 *
 * Each of them is drawn wrongly by programs that only compare signs, or shows something that a picture of points cannot say.
 */

import { fraction, readDecimal, type Fraction } from './numbers/fraction.ts';

export type Example = {
  name: string;
  about: string;
  text: string;
  /** The middle of the window, and how much of the plane is to be seen at least in each direction. */
  view: { x: Fraction; y: Fraction; span: Fraction };
};

const view = (x: string, y: string, span: string) => {
  const [middleX, middleY] = [x, y].map((text) => (text.startsWith('-') ? fraction(-readDecimal(text.slice(1)).over, readDecimal(text.slice(1)).under) : readDecimal(text)));
  return { x: middleX, y: middleY, span: readDecimal(span) };
};
/** For a formula that somebody writes. */
export const HOME = view('0', '0', '10');

export const EXAMPLES: readonly Example[] = [
  { name: 'Interference', text: 'exp(sin(x) + cos(y)) = sin(exp(x + y))', view: view('1.6', '1.2', '9'), about: 'Towards the upper right the lines come closer and closer, until many of them run through every pixel. Where there are too many to draw it can still be proven that there is one. If a few pixels stay open, it is where lines all but touch.' },
  { name: 'A pole', text: 'y = tan(x)', view: HOME, about: 'The tangent goes up without end and comes back from below. Most programs join the two, for they see a plus beside a minus. Here the gap stays, as in truth there is nothing.' },
  { name: 'Thin as a hair', text: '(x² + y² − 9)² = 0.00001', view: view('0', '0', '8'), about: 'Two circles, a thousandth apart. Whoever asks only at the corners of the pixels finds no change of sign and draws almost nothing.' },
  { name: 'A field', text: 'sin(x²) + sin(y²) < 1/x', view: view('0', '0', '14'), about: 'Here a whole region is asked for. Large squares are proven true or false at one stroke, and only along the edges does it take single pixels.' },
  { name: 'A weave', text: 'sin(x·y) = cos(x) + y/x', view: view('0', '0', '20'), about: 'At x = 0 it has no value, so no line may cross there. Come closer to the middle and see what the picture leaves out.' },
  { name: 'Without end', text: 'y = x·sin(1/x)', view: view('0', '0', '0.8'), about: 'Towards the middle it goes up and down infinitely often. However close you come, the picture stays proven. In the middle itself there is no point.' },
  { name: 'The same twice', text: 'sin(x + y)·sin(x − y) = sin²(x) − sin²(y)', view: HOME, about: 'Both sides are the same everywhere, and so the whole plane belongs to the picture. A processor rounds each side in its own way and leaves holes wherever it comes to the same sign four times. Algebra shows the whole at once.' },
  { name: 'Two powers', text: 'x^y = y^x', view: view('2.7', '2.7', '6'), about: 'A straight line and a curve that cross at e. The line is where x and y are the same, and there the two sides are the same number and not only close to it.' },
  { name: 'Four ovals', text: '(x² + 4y² − 4)(4x² + y² − 4) = −1/2', view: view('0', '0', '4.6'), about: 'Two ellipses that have come apart at their crossings. A curve of the fourth degree can have four closed pieces and no more. Below, all of its turns are named.' },
  { name: 'Nine points', text: 'x³ = x + y/10 and y³ = y + x/10', view: view('0', '0', '2.8'), about: 'Two curves at once, and only where both hold there is something to see. A crossing is proven by a walk around it. That these nine are all there are follows from algebra.' },
  { name: 'One point', text: 'x² + y² = 0', view: view('0', '0', '0.1'), about: 'It holds at one point of the plane. It lies where four pixels meet, and each of the four has it.' },
];
