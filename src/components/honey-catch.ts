import { IS_HIND, STAND, smooth, type Pose } from "./dachshund-rig";

/* ─────────────────────────────────────────────────────────
 * One leap, in seconds relative to the interception.
 *
 * -0.34   load the hind legs
 * -0.21   forepaws lift, hind feet planted
 * -0.15   push off, ears trail
 * -0.08   jaws open
 *  0.00   meet the descending ball
 *  0.15   forefeet touch down, shoulders absorb the impact
 *  0.21   back paws land
 *  0.50   settle back onto all fours
 * ───────────────────────────────────────────────────────── */
export const CATCH = {
  lead: 0.34,
  flight: 0.15,
  settle: 0.5,
  toss: 0.54,
  height: 12,
};

export const leap = (base: Pose, t: number) => {
  const { lead, flight, settle, height } = CATCH;
  const load =
    smooth((t + lead) / 0.12) * smooth((-t - flight + 0.025) / 0.095);
  const up = Math.max(0, 1 - (t / flight) ** 2);
  const land = smooth((t - flight + 0.02) / 0.09) * smooth((settle - t) / 0.28);
  const reach =
    smooth((t + flight + 0.065) / 0.19) * smooth((flight - t) / 0.15);
  const open = smooth((t + 0.13) / 0.09) * smooth((0.07 - t) / 0.08);
  const b = base.body;
  const pose: Pose = {
    body: {
      ...b,
      x: b.x - 2 * load + 3 * reach + 1.5 * land,
      y: b.y + 4 * load + 3.2 * land,
      pitch: b.pitch + 2 * load - 10 * reach + 4 * land,
      head: b.head - 3 * load - 16 * reach + 7 * land,
      nod: (b.nod ?? 0) - 14 * reach,
      jaw: 32 * open,
      ear: b.ear + 10 * up - 4 * land,
      tail: b.tail + 10 * load - 7 * up + 10 * land,
    },
    feet: base.feet.map((foot, i) => {
      const hind = IS_HIND[i];
      // The far paw follows a fraction later. Both pairs extend to
      // take the weight before the other end of the body catches up.
      const lag = i >= 2 ? 0.018 : 0;
      const off = -flight - (hind ? 0 : 0.06) + lag;
      const down = flight + (hind ? 0.06 : 0) + lag;
      const tuck = smooth((t - off) / 0.13) * smooth((down - t) / 0.13);
      return {
        ...foot,
        dx: foot.dx + tuck * (hind ? -4 : i === 1 ? -1 : 5),
        lift: foot.lift + tuck * (hind ? 3 : 7),
        paw: foot.paw + tuck * (hind ? 30 : 46),
      };
    }),
  };
  return { pose, lift: height * up };
};

export const AT_CATCH = leap(STAND, 0).pose.body;
