/**
 * # Quality governor
 *
 * The field never asks the device what it can do; it watches what the device *does*.
 * Frame intervals are collected into a window, the display's own refresh interval is
 * learned from them (60, 90, 120 Hz — whatever the panel runs at), and quality moves one
 * tier at a time against that budget.
 *
 * Downgrades are quick, because a dropped frame is felt immediately. Upgrades are slow and
 * cautious, and a tier that has failed once is retried only after an exponentially growing
 * backoff — the same idea as TCP congestion control. The result converges instead of
 * oscillating: a device settles on the richest tier it can sustain, and stays there.
 *
 * Pure and clock-free: time is passed in, so the policy is testable frame by frame.
 */

export type Tier = {
  /** Particles simulated and drawn. */
  particles: number;
  /** Fraction of the device pixel ratio rendered at. */
  scale: number;
};

export const tiers: readonly Tier[] = [
  { particles: 4_096, scale: 0.5 },
  { particles: 8_192, scale: 0.75 },
  { particles: 16_384, scale: 1 },
  { particles: 32_768, scale: 1 },
  { particles: 65_536, scale: 1 },
];

export type GovernorOptions = {
  tierCount: number;
  initial: number;
  /** Frames per evaluation. */
  window?: number;
  /** p90 above refresh × this is an overrun. */
  overrun?: number;
  /** p90 below refresh × this is headroom. */
  headroom?: number;
  /** Consecutive overrun windows before stepping down. */
  overrunWindows?: number;
  /** Sustained headroom, in ms, before stepping up. */
  upgradeAfter?: number;
  /** Quiet period after any change, in ms. */
  cooldown?: number;
  /** First backoff for a tier that failed, in ms; doubles on each failure. */
  backoff?: number;
  maxBackoff?: number;
};

export type GovernorDecision = { tier: number; reason: 'overrun' | 'headroom' } | null;

/** One interval longer than this is a pause (background tab, breakpoint), not a slow frame. */
const PAUSE = 250;
/** This many of them back to back is no pause: the tier runs below 4 fps and has to go. */
const STALL_RUN = 3;

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];

export function createGovernor({
  tierCount,
  initial,
  window: size = 30,
  overrun = 1.45,
  headroom = 1.2,
  overrunWindows = 2,
  upgradeAfter = 3_000,
  cooldown = 1_000,
  backoff = 2_000,
  maxBackoff = 60_000,
}: GovernorOptions) {
  let tier = Math.max(0, Math.min(tierCount - 1, initial));
  let samples: number[] = [];
  // The display refresh interval, learned as the low percentile of everything seen so far.
  const history: number[] = [];
  let refresh = 1000 / 60;

  let overruns = 0;
  let stalls = 0;
  let headroomSince: number | null = null;
  let changedAt = -Infinity;
  const failedAt = new Array<number>(tierCount).fill(-Infinity);
  const penalty = new Array<number>(tierCount).fill(0);

  let lastGpu: number | null = null;

  const learnRefresh = (window: number[]) => {
    history.push(...window);
    if (history.length > 240) history.splice(0, history.length - 240);
    const sorted = [...history].sort((a, b) => a - b);
    const p10 = percentile(sorted, 0.1);
    const p90 = percentile(sorted, 0.9);
    // A rock-steady 33 ms is ambiguous. It is either a 30 Hz cap (battery saver, iOS Low Power
    // Mode) or an overloaded GPU missing every other vsync on a 60 Hz panel — intervals alone
    // cannot tell the two apart. GPU time can: only an idle GPU earns a 30 Hz budget.
    const steadyThirty = Math.abs(p10 - 1000 / 30) < 1.5 && p90 / p10 < 1.12;
    if (steadyThirty && lastGpu !== null && lastGpu < 8) {
      refresh = 1000 / 30;
      return;
    }
    // Otherwise the 10th percentile ignores the rare early callback but tracks the panel's true
    // cadence, capped at 60 Hz: a device that only manages 30 fps has not revealed a 30 Hz panel,
    // it has revealed that it is overloaded — and must not be allowed to move the goalposts.
    refresh = Math.max(1000 / 240, Math.min(1000 / 60, p10));
  };

  /** This tier could not hold its budget: remember, and lengthen its sentence. */
  const stepDown = (now: number): GovernorDecision => {
    failedAt[tier] = now;
    penalty[tier] = Math.min(maxBackoff, penalty[tier] ? penalty[tier] * 2 : backoff);
    overruns = 0;
    stalls = 0;
    changedAt = now;
    tier -= 1;
    return { tier, reason: 'overrun' };
  };

  return {
    get tier() {
      return tier;
    },
    get refresh() {
      return refresh;
    },

    /**
     * Feed one frame interval. `gpuMs`, when the GPU timer is available, vetoes upgrades
     * that would leave the GPU with too little headroom even if frames are still on time.
     */
    sample(interval: number, now: number, gpuMs: number | null = null): GovernorDecision {
      if (!(interval > 0) || interval > PAUSE) {
        // A pause is not evidence either way: start the window over.
        samples = [];
        headroomSince = null;
        // A run of them is. No window can fill at that pace, so the run itself is the verdict.
        stalls = interval > PAUSE ? stalls + 1 : 0;
        if (stalls < STALL_RUN || tier === 0 || now - changedAt < cooldown) return null;
        return stepDown(now);
      }
      stalls = 0;

      if (gpuMs !== null) lastGpu = gpuMs;
      samples.push(interval);
      if (samples.length < size) return null;

      const window = samples;
      samples = [];
      learnRefresh(window);
      const p90 = percentile([...window].sort((a, b) => a - b), 0.9);

      if (now - changedAt < cooldown) {
        headroomSince = null;
        return null;
      }

      if (p90 > refresh * overrun) {
        headroomSince = null;
        overruns += 1;
        if (overruns < overrunWindows || tier === 0) return null;
        return stepDown(now);
      }

      overruns = 0;
      const gpuBusy = gpuMs !== null && gpuMs > refresh * 0.5;
      if (p90 >= refresh * headroom || gpuBusy || tier === tierCount - 1) {
        headroomSince = null;
        return null;
      }

      headroomSince ??= now;
      const next = tier + 1;
      if (now - headroomSince < upgradeAfter || now - failedAt[next] < penalty[next]) return null;

      headroomSince = null;
      changedAt = now;
      tier = next;
      return { tier, reason: 'headroom' };
    },
  };
}

export type Governor = ReturnType<typeof createGovernor>;

/**
 * A first guess before any frame has been measured, from what little the platform reveals.
 * Conservative on phones and low-core machines; the governor corrects it within seconds.
 */
export function initialTier({ cores, memory, coarse }: { cores?: number; memory?: number; coarse: boolean }) {
  if (coarse || (memory !== undefined && memory <= 4) || (cores !== undefined && cores <= 4)) return 1;
  if (cores !== undefined && cores >= 10) return 3;
  return 2;
}
