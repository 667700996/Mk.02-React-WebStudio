/**
 * # Chips to begin with
 *
 * Each of them claims something that can go wrong. Some claims are not true, and the page has to find out which.
 */

export type Example = { name: string; /** What to look at, and what to change. */ about: string; text: string };

export const EXAMPLES: readonly Example[] = [
  {
    name: 'A lock',
    about: 'Ten keys, one after the other, are stirred into 32 bits. The lock opens if exactly the right number comes out. Nobody wrote down which keys do that. The chip claims that none do.',
    text: `// Every key is mixed into what the lock remembers.
chip lock(key: 4, press) -> (open) {
  let RIGHT = 0x5a3c91e7;
  reg mix: 32;
  reg count: 4;

  if press {
    count <- count + 1;
    mix <- ([mix[26:0], mix[31:27]] ^ wide(key, 32))
         + (mix >> 3) + 77;
  }
  open = count == 10 and mix == RIGHT;

  never open;
}
`,
  },
  {
    name: 'A queue',
    about: 'Four places in a circle, and two hands that go round. The usual mistake is at the moment when both hands meet: is the queue empty then, or full? Take “not full and” out, and see what the page finds.',
    text: `// What goes in first comes out first.
chip queue<W = 4, PLACES = 4>(put, take, data: W)
    -> (out: W, empty, full) {
  let A = log2(PLACES);
  memory place: PLACES of W;
  // One bit more than needed, to count the rounds.
  reg head: A + 1;
  reg tail: A + 1;

  empty = head == tail;
  full = head[A - 1:0] == tail[A - 1:0]
     and head[A] != tail[A];

  if not full and put {
    place[head[A - 1:0]] <- data;
    head <- head + 1;
  }
  if not empty and take { tail <- tail + 1; }
  out = place[tail[A - 1:0]];

  always head - tail <= PLACES;
  never empty and full;
}
`,
  },
  {
    name: 'Adders',
    about: 'One adder carries from bit to bit, as on paper. The other works out all carries in a tree and is done much sooner. They are different circuits, and the claim is that they never differ.',
    text: `// Puts itself into itself, half as wide each time.
chip carries<W>(make: W, pass: W) -> (c: W, g, p) {
  if W == 1 {
    c = make; g = make[0]; p = pass[0];
  } else {
    let H = W / 2;
    let low = carries<H>(make[H - 1:0], pass[H - 1:0]);
    let high = carries<W - H>(make[W - 1:H], pass[W - 1:H]);
    let on = repeat(W - H, low.g);
    wire run: W - H;
    for i in 0..W - H { run[i] = all(pass[H + i:H]); }
    c = [high.c | run & on, low.c];
    g = high.g or high.p and low.g;
    p = high.p and low.p;
  }
}

chip adders<W = 16>(a: W, b: W) -> (sum: W) {
  let on = carries<W>(a & b, a ^ b).c << 1;
  sum = a ^ b ^ on;
  always sum == a + b;
}
`,
  },
  {
    name: 'Lights',
    about: 'Two roads that cross. The side road gets its green only if a car is waiting there. The claims say what has to hold whatever the cars do. Leave a yellow light out, and see who has to brake.',
    text: `chip lights(car) -> (main: 2, side: 2) {
  let RED = 0; let YELLOW = 1; let GREEN = 2;
  reg phase: 2;
  reg time: 2;

  if time < 3 { time <- time + 1; }
  else if phase != 0 or car {
    phase <- phase + 1;
    time <- 0;
  }
  main = match phase { 0 => GREEN, 1 => YELLOW, _ => RED };
  side = match phase { 2 => GREEN, 3 => YELLOW, _ => RED };

  always main == RED or side == RED;
  // Nobody has to brake from green to red.
  never before(main) == GREEN and main == RED;
  never before(side) == GREEN and side == RED;
}
`,
  },
  {
    name: 'Turns',
    about: 'Four callers want the same thing. Whoever had it last is asked last. It is claimed that only one gets it, and that nobody who keeps asking waits for longer than three ticks.',
    text: `chip turns<N = 4>(ask: N) -> (go: N) {
  // One bit is set: at whom the asking begins.
  reg first: N = 1;
  let twice = [ask, ask];
  let one = twice & ~(twice - wide(first, 2 * N));
  go = one[2 * N - 1:N] | one[N - 1:0];
  if any(go) { first <- [go[N - 2:0], go[N - 1]]; }
  always any(first);

  for i in 0..N {
    for j in 0..i { never go[i] and go[j]; }
    always go[i] implies ask[i];
    reg waits: 3;
    waits <- if ask[i] and not go[i] { waits + 1 } else { 0 };
    always waits < N;
  }
}
`,
  },
  {
    name: 'A divider',
    about: 'It divides as on paper, one digit at each tick. The first claim is the one that matters: when it is done, the parts fit together again. The second says what holds after each digit on the way there.',
    text: `chip divider<W = 4>(start, a: W, b: W) -> (q: W, r: W, done) {
  reg by: W = 1;
  reg was: W;
  reg left: W;   // Digits of the number still to come.
  reg rest: W;
  reg quot: W;
  reg n: log2(W + 1);

  let next = [rest, left[W - 1]];
  let fits = next >= wide(by, W + 1);
  if start and b != 0 {
    was <- a; left <- a; by <- b;
    rest <- 0; quot <- 0; n <- W;
  } else if n != 0 {
    rest <- (if fits { next - wide(by, W + 1) } else { next })[W - 1:0];
    quot <- [quot[W - 2:0], fits];
    left <- left << 1;
    n <- n - 1;
  }
  q = quot; r = rest; done = n == 0;

  let L = 2 * W;
  let sofar = wide(quot, L) * wide(by, L) + wide(rest, L);
  always done implies sofar == wide(was, L) and rest < by;
  always rest < by and n <= W
     and [sofar[W - 1:0], left] >> (W - wide(n, L)) == wide(was, L);
}
`,
  },
];
