/** 1, 1, 2, 1, 1, 2, 4, … : the best order of patience when nothing is known, up to a constant factor. After Luby, Sinclair and Zuckerman. */
export function* reluctant(): Generator<number> {
  for (let u = 1, v = 1; ; [u, v] = (u & -u) === v ? [u + 1, 1] : [u, 2 * v]) yield v;
}
