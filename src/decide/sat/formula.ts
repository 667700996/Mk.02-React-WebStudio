/**
 * # Formulas in clauses
 *
 * A question with yes or no for an answer, put as a list of clauses: each names some conditions, one
 * of which has to hold. Any finite question can be put like that. A variable is a number from 0 up,
 * and a literal, which says that it is true or that it is not, is twice that number, plus one for
 * *not*. So the opposite of a literal is one bit away, and a literal can be the index of an array.
 */

export type Literal = number;
export type Clause = readonly Literal[];
/** How many variables there are, and what has to hold between them. */
export type Formula = { variables: number; clauses: Clause[] };

export const literal = (variable: number, positive = true): Literal => 2 * variable + (positive ? 0 : 1);
export const not = (l: Literal): Literal => l ^ 1;
export const variableOf = (l: Literal) => l >> 1;
export const isPositive = (l: Literal) => (l & 1) === 0;

/** Whether an assignment, one truth value for each variable, makes every clause true. */
export const satisfies = (formula: Formula, model: ArrayLike<boolean | number>) =>
  formula.clauses.every((clause) => clause.some((l) => Boolean(model[variableOf(l)]) === isPositive(l)));

/** As the literal stands in the DIMACS format: counted from 1, with a minus for *not*. */
export const spoken = (l: Literal) => (isPositive(l) ? variableOf(l) + 1 : -variableOf(l) - 1);
const heard = (value: number): Literal => literal(Math.abs(value) - 1, value > 0);

/** The format of every solver since 1993. */
export function printDimacs({ variables, clauses }: Formula, says: readonly string[] = []): string {
  const lines = clauses.map((clause) => `${clause.map(spoken).join(' ')}${clause.length ? ' ' : ''}0`);
  return [...says.map((line) => `c ${line}`), `p cnf ${variables} ${clauses.length}`, ...lines, ''].join('\n');
}

/** What is wrong with a text that is not a formula, and in which line. */
export class FormulaError extends Error {
  readonly line: number;
  constructor(message: string, line: number) {
    super(`Line ${line}: ${message}`);
    this.line = line;
  }
}

/** The largest number of variables a text may ask for: a slip of the keyboard must not fill the memory. */
const MOST = 1 << 22;

/** Reads DIMACS. Clauses may run over several lines, and the counts in the header are taken as advice. */
export function parseDimacs(text: string): Formula {
  const clauses: Literal[][] = [];
  let variables = 0;
  let open: Literal[] = [];
  let headed = false;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('c')) continue;
    if (line.startsWith('%')) break; // Some old collections end like this, with a stray 0 after it.
    if (line.startsWith('p')) {
      const header = /^p\s+cnf\s+(\d+)\s+(\d+)$/.exec(line);
      if (!header) throw new FormulaError('the header should read “p cnf”, the number of variables and that of clauses', i + 1);
      if (headed) throw new FormulaError('there is a header already', i + 1);
      if (Number(header[1]) > MOST) throw new FormulaError(`more than ${MOST} variables`, i + 1);
      variables = Number(header[1]);
      headed = true;
      continue;
    }
    for (const word of line.split(/\s+/)) {
      if (!/^[+-]?\d+$/.test(word)) throw new FormulaError(`“${word}” is not a whole number`, i + 1);
      const value = Number(word);
      if (Math.abs(value) > MOST) throw new FormulaError(`variable ${Math.abs(value)} is too large`, i + 1);
      if (value === 0) {
        clauses.push(open);
        open = [];
      } else {
        open.push(heard(value));
        variables = Math.max(variables, Math.abs(value));
      }
    }
  }
  if (open.length) clauses.push(open);
  return { variables, clauses };
}
