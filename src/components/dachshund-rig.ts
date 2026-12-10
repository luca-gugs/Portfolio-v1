/**
 * Drawing maths for the dog silhouette (a dachshund chihuahua mix).
 * Units are SVG units, the dog faces right and the ground is at y = 61.
 *
 * A pose is four foot targets plus a handful of body numbers. Legs are
 * jointed and solved with two-bone IK from the toe, so a foot that is on
 * the ground stays planted while the body moves over it.
 */

export type Pt = { x: number; y: number };
type Pts = readonly (readonly [number, number])[];

/** Where one foot is, relative to its resting spot under the body. */
export type Foot = {
  /** Toe forward (+) or backward (-) of the resting spot. */
  dx: number;
  /** Toe height off the ground. */
  lift: number;
  /** Angle of the paw in degrees: low = flat on the ground, 90 = hanging. */
  paw: number;
  /** Hind legs only: how far the hock leans back. 90 = flat on the ground. */
  tilt: number;
  /** Toe out to the dog's near side (+) or far side (-) of its usual line. */
  side?: number;
};

/** Where the body is, relative to standing. SVG units or degrees. */
export type Body = {
  /** Shift forward (+) or back (-). */
  x: number;
  /** Drop toward the ground (+) or rise (-). */
  y: number;
  /** Tip the front down (+) or up (-). */
  pitch: number;
  /** Bend the neck down (+) or up (-). */
  head: number;
  /** Lift the folded ear (+). */
  ear: number;
  /** Tail raised (+) or lowered (-) at its base. */
  tail: number;
  /** Extra bend along the tail, per joint. */
  tailCurl: number;
  /** Rolled over along its length: 0 upright, 180 flat on its back. */
  roll?: number;
  /**
   * Tips the head itself nose down (+) or up (-), on top of the neck bend.
   * Bending the neck down and nodding back up lays the head down level.
   */
  nod?: number;
  /** How far the mouth is open, in degrees at the hinge of the jaw. */
  jaw?: number;
};

/** Feet in the order near hind, near front, far hind, far front. */
export type Pose = { feet: readonly Foot[]; body: Body };

/** Path data for each part of the dog, ready to put on screen. */
export type Drawing = {
  legs: [string, string, string, string];
  tail: string;
  torso: string;
  head: string;
  /** Near ear, then far ear. The far one only shows while the dog turns. */
  ears: [string, string];
  /** Where a carried ball sits, just in front of the mouth. */
  mouth: Pt;
};

/** Ends exactly at the ground line, so the feet touch the bottom edge. */
export const VIEW_BOX = { x: 5.5, y: 4, width: 114, height: 57 };
/**
 * Middle of the view box, which is also midway between the hips and the
 * shoulders. The dog turns about this point.
 */
export const CENTER_X = VIEW_BOX.x + VIEW_BOX.width / 2;
export const GROUND = 61;

export const IS_HIND = [true, false, true, false] as const;
/** The far pair is drawn slightly ahead and higher so all four legs read. */
const FAR_OFFSET: Pt = { x: 2.6, y: -1.2 };

const HIP: Pt = { x: 38.5, y: 34.5 };
const SHOULDER: Pt = { x: 86.5, y: 37.5 };
/** How far the shoulders are ahead of the hips. */
export const TRUNK = SHOULDER.x - HIP.x;
const HIND_TOE_X = 37.5;
const FRONT_TOE_X = 85;
const PIVOT: Pt = { x: 58, y: 36 };
const TAIL_BASE: Pt = { x: 31, y: 31.2 };
/** Where the skin of the flank meets the belly, ahead of the hip. */
const FLANK: Pt = { x: 52, y: 42.2 };
/** The neck bends around this point. */
const NECK: Pt = { x: 84, y: 30 };
const EAR_ROOT: Pt = { x: 91, y: 10.5 };
/** Where the skull meets the neck. The head nods about this point. */
const SKULL: Pt = { x: 90, y: 15 };
/** Centre of a ball held in the mouth, before the neck bends. */
const CARRY: Pt = { x: 113.5, y: 20.5 };

const FRONT_PAW = 20;
const HIND_PAW = 19;
const REST_TILT = 8;

const rad = (deg: number) => (deg * Math.PI) / 180;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const n = (v: number) => v.toFixed(2);
const TAU = Math.PI * 2;

const turn = (p: Pt, around: Pt, deg: number): Pt => {
  const cos = Math.cos(rad(deg));
  const sin = Math.sin(rad(deg));
  const dx = p.x - around.x;
  const dy = p.y - around.y;
  return {
    x: around.x + dx * cos - dy * sin,
    y: around.y + dx * sin + dy * cos,
  };
};

// ---------------------------------------------------------------- poses

const foot = (dx: number, lift: number, paw: number, tilt = 0): Foot => ({
  dx,
  lift,
  paw,
  tilt,
});
const HIND_REST = foot(0, 0, HIND_PAW, REST_TILT);
const FRONT_REST = foot(0, 0, FRONT_PAW);
const STAND_FEET = [HIND_REST, FRONT_REST, HIND_REST, FRONT_REST];
const STAND_BODY: Body = {
  x: 0,
  y: 0,
  pitch: 0,
  head: 0,
  ear: 0,
  tail: 0,
  tailCurl: 0,
};

export const STAND: Pose = { feet: STAND_FEET, body: STAND_BODY };

/** Rump on the ground, hind legs folded under, front legs straight. */
export const SIT: Pose = {
  // The hind feet tuck forward and peek out under the belly.
  feet: [foot(32, 0, 8, 90), FRONT_REST, foot(34, 0, 8, 90), FRONT_REST],
  body: {
    x: 2.6,
    y: 12.6,
    pitch: -29,
    head: 20,
    ear: 0,
    tail: 22,
    tailCurl: -2.5,
  },
};

/** Belly on the ground, front legs stretched out ahead, head up. */
export const LIE: Pose = {
  feet: [
    foot(9, 0, 8, 90),
    foot(13.5, 0.2, 5),
    foot(10.5, 0, 8, 90),
    foot(15.5, 0.2, 5),
  ],
  body: {
    x: -4,
    y: 14.4,
    pitch: -5,
    head: 2,
    ear: 0,
    tail: -44,
    tailCurl: 1.5,
  },
};

/**
 * Asleep tucked up: chin flat on the front paws and the tail wrapped in.
 * The neck bends right down and the head nods back up, so it lies level.
 */
export const REST: Pose = {
  feet: [
    foot(9, 0, 8, 90),
    foot(15, 0.2, 5),
    foot(10.5, 0, 8, 90),
    foot(17, 0.2, 5),
  ],
  body: {
    x: -3,
    y: 14.6,
    pitch: -3,
    head: 105,
    nod: -98,
    ear: -6,
    tail: -160,
    tailCurl: -6,
  },
};

/** Standing with the head right down at the ground, to take the ball. */
export const PICKUP: Pose = {
  feet: STAND_FEET,
  body: { ...STAND_BODY, y: 0.6, pitch: 6, head: 72 },
};

/** Head lowered part of the way, to let go of the ball. */
export const DROP: Pose = {
  feet: STAND_FEET,
  body: { ...STAND_BODY, pitch: 3, head: 46 },
};

/** Lying down with the head lowered to something held between the paws. */
export const GNAW: Pose = {
  feet: LIE.feet,
  body: { ...LIE.body, head: 40, ear: -2 },
};

/**
 * Flat on its back with its legs in the air. The pose is set up as if
 * upright, with the legs reaching below the floor and the head held low,
 * and `roll` then turns the whole dog over.
 */
export const ROLLED: Pose = {
  feet: [
    foot(-4, -10, 50, 20),
    foot(5, -9, 70),
    foot(-1, -12, 40, 14),
    foot(8, -11, 60),
  ],
  body: {
    x: -2,
    y: 12.6,
    pitch: 0,
    head: 76,
    nod: -8,
    ear: 0,
    tail: -14,
    tailCurl: -2,
    roll: 180,
  },
};

/** Asleep on her back: the same, gone slack, with her legs flopped. */
export const SPRAWL: Pose = {
  feet: [
    foot(-6, -7, 60, 30),
    foot(3, -5, 85),
    foot(-2, -9, 50, 22),
    foot(6, -7, 75),
  ],
  body: {
    x: -2,
    y: 12.6,
    pitch: 0,
    head: 76,
    nod: -10,
    ear: 0,
    tail: -10,
    tailCurl: -1,
    roll: 180,
  },
};

/** Front end down and nose to the ground, ready to dig. */
export const DIG: Pose = {
  feet: [HIND_REST, foot(3, 0, FRONT_PAW), HIND_REST, foot(3, 0, FRONT_PAW)],
  body: {
    x: 2,
    y: 2.4,
    pitch: 11,
    head: 46,
    ear: 0,
    tail: 14,
    tailCurl: 2,
  },
};

/** A long stretch: chest to the floor, rump and tail in the air. */
export const STRETCH: Pose = {
  feet: [HIND_REST, foot(10, 0, 12), HIND_REST, foot(12, 0, 12)],
  body: {
    x: -3,
    y: 3.5,
    pitch: 16,
    head: -22,
    ear: 0,
    tail: 16,
    tailCurl: 3,
  },
};

/** A play bow: elbows down, rump and tail up, looking right at you. */
export const BOW: Pose = {
  feet: [HIND_REST, foot(11, 0, 10), HIND_REST, foot(13, 0, 10)],
  body: {
    x: -2,
    y: 4.6,
    pitch: 19,
    head: -34,
    ear: 4,
    tail: 30,
    tailCurl: 3,
  },
};

/** Sitting up on her haunches with her front paws tucked at her chest. */
export const BEG: Pose = {
  feet: [
    foot(24, 0, 8, 90),
    foot(-6, 27, 105),
    foot(26, 0, 8, 90),
    foot(-3, 29, 100),
  ],
  body: {
    x: -2,
    y: 4.2,
    pitch: -62,
    head: 52,
    ear: 0,
    tail: 56,
    tailCurl: -3.5,
  },
};

/** Sitting, with one front paw held up to be shaken. */
export const PAW: Pose = {
  feet: [SIT.feet[0]!, foot(10, 14, 48), SIT.feet[2]!, FRONT_REST],
  body: { ...SIT.body, x: 1.6, pitch: -30, head: 22 },
};

/** Up on her hind legs, front paws reaching for something overhead. */
export const REAR: Pose = {
  feet: [
    foot(12, 0, HIND_PAW, 40),
    foot(2, 26, 60),
    foot(14, 0, HIND_PAW, 40),
    foot(7, 31, 50),
  ],
  body: {
    x: -6,
    y: -1,
    pitch: -56,
    head: 30,
    ear: 0,
    tail: 22,
    tailCurl: 1,
  },
};

/** Lying flat with her hind legs stretched out behind her. */
export const SPLOOT: Pose = {
  feet: [
    foot(-27, 0.4, 174, 84),
    foot(13.5, 0.2, 5),
    foot(-24, 0.4, 174, 84),
    foot(15.5, 0.2, 5),
  ],
  body: { ...LIE.body, x: -1, y: 14.8, pitch: -3, tail: 6 },
};

/** Lying awake with her chin down on her paws. */
export const CHIN: Pose = {
  feet: REST.feet,
  body: { ...REST.body, tail: -44, tailCurl: 1.5 },
};

/** Nose to the ground, following a smell. */
export const SNIFF: Pose = {
  feet: STAND_FEET,
  body: { ...STAND_BODY, y: 0.8, pitch: 5, head: 66, nod: -6, tail: 8 },
};

/** Told off: low, ears back, tail tucked. */
export const COWER: Pose = {
  feet: STAND_FEET,
  body: {
    x: 0,
    y: 3,
    pitch: 3,
    head: 34,
    nod: -14,
    ear: -8,
    tail: -62,
    tailCurl: -3,
  },
};

/** Braced and leaning back, head low, to pull on something. */
export const TUG: Pose = {
  feet: [
    foot(4, 0, HIND_PAW, 10),
    foot(5, 0, 24),
    foot(2, 0, HIND_PAW, 10),
    foot(7, 0, 24),
  ],
  body: {
    x: -4,
    y: 3,
    pitch: 5,
    head: 48,
    nod: 6,
    ear: 0,
    tail: 4,
    tailCurl: 0,
  },
};

/** A pose part of the way from a to b. */
export const mix = (a: Pose, b: Pose, t: number): Pose => ({
  feet: a.feet.map((f, i) => {
    const g = b.feet[i]!;
    return {
      dx: lerp(f.dx, g.dx, t),
      lift: lerp(f.lift, g.lift, t),
      paw: lerp(f.paw, g.paw, t),
      tilt: lerp(f.tilt, g.tilt, t),
      side: lerp(f.side ?? 0, g.side ?? 0, t),
    };
  }),
  body: {
    x: lerp(a.body.x, b.body.x, t),
    y: lerp(a.body.y, b.body.y, t),
    pitch: lerp(a.body.pitch, b.body.pitch, t),
    head: lerp(a.body.head, b.body.head, t),
    ear: lerp(a.body.ear, b.body.ear, t),
    tail: lerp(a.body.tail, b.body.tail, t),
    tailCurl: lerp(a.body.tailCurl, b.body.tailCurl, t),
    roll: lerp(a.body.roll ?? 0, b.body.roll ?? 0, t),
    nod: lerp(a.body.nod ?? 0, b.body.nod ?? 0, t),
    jaw: lerp(a.body.jaw ?? 0, b.body.jaw ?? 0, t),
  },
});

// ---------------------------------------------------------------- gaits

export type Gait = {
  /** Distance a planted foot sweeps under the body. */
  sweep: number;
  /** Share of each stride a foot spends on the ground. */
  duty: number;
  /** Where in the stride each leg touches down. */
  phases: readonly [number, number, number, number];
  /** How high the front and hind feet lift. */
  lift: readonly [number, number];
  /** How far the front and hind paws curl mid-step, in degrees. */
  curl: readonly [number, number];
  /** How far ahead of the resting spot the front and hind feet work. */
  reach: readonly [number, number];
  /** Body motion at stride phase p. */
  body: (p: number) => Body;
};

/** Distance the body covers in one full stride, in SVG units. */
export const strideOf = (g: Gait) => g.sweep / g.duty;

/**
 * A four-beat walk, hind foot then same-side front. The head, ear and tail
 * mostly follow the slow once-per-stride rhythm, so nothing jitters.
 */
export const WALK: Gait = {
  sweep: 16,
  duty: 0.6,
  phases: [0, 0.25, 0.5, 0.75],
  lift: [3.1, 2.6],
  curl: [38, 24],
  reach: [0, 0],
  body: (p) => ({
    x: 0,
    y: 0.3 * Math.sin(2 * TAU * p + 0.6),
    pitch: 0.3 * Math.sin(2 * TAU * p + 2.2),
    head: 0.9 * Math.sin(TAU * p + 0.4) + 0.5 * Math.sin(2 * TAU * p - 1.2),
    ear: 2.5 * Math.sin(TAU * p - 0.6) + 1.5 * Math.sin(2 * TAU * p - 2.4),
    tail: 3 + 4 * Math.sin(TAU * p + 1),
    tailCurl: 1.5 * Math.sin(TAU * p - 0.4),
  }),
};

/**
 * A trot: the legs move in diagonal pairs, quick and springy. It is how
 * she gets about when she has somewhere to be but is not in a rush.
 */
export const TROT: Gait = {
  sweep: 15,
  duty: 0.5,
  phases: [0, 0.5, 0.5, 0],
  lift: [3.5, 3],
  curl: [46, 30],
  reach: [0.6, 0.6],
  body: (p) => ({
    x: 0,
    y: 0.5 * Math.cos(2 * TAU * (p - 0.1)),
    pitch: 0.45 * Math.sin(2 * TAU * p + 1.4),
    head: -3 + 0.8 * Math.sin(2 * TAU * p - 0.6),
    ear: 6 + 5 * Math.sin(2 * TAU * (p - 0.22)),
    tail: 10 + 3 * Math.sin(TAU * p + 1),
    tailCurl: 1 + 1.2 * Math.sin(TAU * p - 0.4),
  }),
};

/**
 * A bounding run: the hind pair pushes off together, then the front pair
 * lands. The body rocks with it, the ear flies back and the neck reaches.
 */
export const RUN: Gait = {
  sweep: 20,
  duty: 0.26,
  phases: [0, 0.5, 0.1, 0.6],
  lift: [5.5, 5],
  curl: [50, 36],
  reach: [2, 3],
  body: (p) => {
    const pitch = -6 * Math.cos(TAU * (p - 0.1));
    return {
      x: 0,
      y: 1.3 * Math.cos(2 * TAU * (p - 0.08)),
      pitch,
      head: 9 - 0.7 * pitch,
      ear: 18 + 9 * Math.sin(TAU * (p - 0.2)),
      tail: 5 + 7 * Math.sin(TAU * (p - 0.05)),
      tailCurl: -1 + 2 * Math.sin(TAU * (p - 0.25)),
    };
  },
};

/** One foot at stride phase p (0 = touchdown). */
export const gaitFoot = (g: Gait, p: number, hind: boolean): Foot => {
  const { sweep, duty } = g;
  const side = hind ? 1 : 0;
  const reach = g.reach[side]!;
  const flat = hind ? HIND_PAW : FRONT_PAW;
  // Late in the stance the heel peels up and the dog rolls onto its toes.
  const rolled = flat + (hind ? 33 : 40);
  if (p < duty) {
    const u = p / duty;
    return {
      dx: reach + sweep / 2 - sweep * u,
      lift: 0,
      paw: lerp(flat, rolled, smooth((u - 0.55) / 0.45)),
      tilt: hind ? lerp(5, 24, smooth(u)) : 0,
    };
  }
  // Swing: a Hermite curve whose end speeds match the planted foot, so
  // there is no snap at lift-off or touchdown.
  const s = (p - duty) / (1 - duty);
  const m = (-sweep * (1 - duty)) / duty;
  const s2 = s * s;
  const s3 = s2 * s;
  const dx =
    (2 * s3 - 3 * s2 + 1) * (-sweep / 2) +
    (s3 - 2 * s2 + s) * m +
    (-2 * s3 + 3 * s2) * (sweep / 2) +
    (s3 - s2) * m;
  // Every curve below starts and ends with no speed, so the paw and hock
  // ease in and out of the step instead of snapping.
  const arc = Math.pow(Math.sin(Math.PI * s), 2);
  return {
    dx: reach + dx,
    lift: g.lift[side]! * Math.pow(Math.sin(Math.PI * s), 1.5),
    paw: lerp(rolled, flat, smooth(s)) + g.curl[side]! * arc,
    tilt: hind ? lerp(24, 5, smooth(s)) + 16 * arc : 0,
  };
};

const wrap = (p: number) => ((p % 1) + 1) % 1;

/** The whole dog at stride phase p of a gait. */
export const gaitPose = (g: Gait, p: number): Pose => ({
  feet: g.phases.map((offset, i) => gaitFoot(g, wrap(p + offset), IS_HIND[i]!)),
  body: g.body(wrap(p)),
});

// -------------------------------------------------------------- drawing
//
// The dog is drawn from the side, but every part has a depth and a
// thickness. `yaw` turns the whole dog about its vertical axis: 0 faces
// right, 180 faces left, and at 90 you see it end-on, as wide as it is
// thick. That is what keeps it solid while it turns round.

/** Middle joint of a two-bone chain. bend = 1 folds backward, -1 forward. */
const solveJoint = (
  root: Pt,
  target: Pt,
  a: number,
  b: number,
  bend: number,
): Pt => {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const d = Math.min(
    Math.max(Math.hypot(dx, dy), Math.abs(a - b) + 0.01),
    a + b - 0.01,
  );
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  const angle =
    Math.atan2(dy, dx) + bend * Math.acos(Math.min(1, Math.max(-1, cos)));
  return { x: root.x + a * Math.cos(angle), y: root.y + a * Math.sin(angle) };
};

const circle = (c: Pt, radius: number) => {
  // Round once, so the chord is exactly the diameter and the arcs stay round.
  const r = Math.round(radius * 100) / 100;
  const across = n(2 * r);
  return `M${n(c.x - r)} ${n(
    c.y,
  )}a${r} ${r} 0 1 0 ${across} 0a${r} ${r} 0 1 0 -${across} 0Z`;
};

/**
 * A tapered limb segment: two circles joined along their sides. Limbs are
 * round, so turned end-on they get shorter but keep their thickness.
 */
const segment = (p0: Pt, r0: number, p1: Pt, r1: number) => {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return (
    `M${n(p0.x + nx * r0)} ${n(p0.y + ny * r0)}` +
    `L${n(p1.x + nx * r1)} ${n(p1.y + ny * r1)}` +
    `L${n(p1.x - nx * r1)} ${n(p1.y - ny * r1)}` +
    `L${n(p0.x - nx * r0)} ${n(p0.y - ny * r0)}Z` +
    circle(p0, r0) +
    circle(p1, r1)
  );
};

/**
 * Places a point of a leg on screen. `along` is how far down the leg it is,
 * 0 at the body and 1 at the toe, which is how far it follows a foot that
 * is set out to one side.
 */
type Put = (p: Pt, along?: number) => Pt;

const frontLeg = (
  shoulder: Pt,
  groundY: number,
  toeX: number,
  f: Foot,
  put: Put,
) => {
  const toe = { x: toeX + f.dx, y: groundY - 2.1 - f.lift };
  const a = rad(f.paw);
  const wrist = { x: toe.x - 3 * Math.cos(a), y: toe.y - 3 * Math.sin(a) };
  // The shoulder blade slides a little with the leg.
  const root = { x: shoulder.x + 0.15 * f.dx, y: shoulder.y };
  const elbow = solveJoint(root, wrist, 10.2, 12.3, 1);
  return (
    segment(put(root), 3.6, put(elbow, 0.4), 3.6) +
    segment(put(elbow, 0.4), 3.5, put(wrist, 0.9), 2.6) +
    segment(put(wrist, 0.9), 2.6, put(toe, 1), 2.1)
  );
};

const hindLeg = (
  root: Pt,
  /** Where the flank is on screen. */
  flank: Pt,
  groundY: number,
  toeX: number,
  f: Foot,
  put: Put,
) => {
  const toe = { x: toeX + f.dx, y: groundY - 2 - f.lift };
  const a = rad(f.paw);
  const pastern = {
    x: toe.x - 2.9 * Math.cos(a),
    y: toe.y - 2.9 * Math.sin(a),
  };
  const t = rad(f.tilt);
  const hock = {
    x: pastern.x - 7 * Math.sin(t),
    y: pastern.y - 7 * Math.cos(t),
  };
  const knee = solveJoint(root, hock, 10.4, 11.4, -1);
  return (
    segment(put(root), 6.4, put(knee, 0.35), 4.2) +
    // Skin between the knee and the belly, so the knee is not a bare knob.
    segment(put(knee, 0.35), 4.2, flank, 3.6) +
    segment(put(knee, 0.35), 4.1, put(hock, 0.75), 2.6) +
    segment(put(hock, 0.75), 2.6, put(pastern, 0.95), 2.4) +
    segment(put(pastern, 0.95), 2.4, put(toe, 1), 2)
  );
};

/** A chain of tapered segments, so the tail can bend along its length. */
const tailPath = (lift: number, curl: number, put: (p: Pt) => Pt) => {
  const joints = 7;
  let p = TAIL_BASE;
  // Carried almost straight out behind, curving up slightly toward the tip.
  let angle = 185 + lift;
  let d = "";
  for (let i = 0; i < joints; i++) {
    const a = rad(angle);
    const next = { x: p.x + 3.7 * Math.cos(a), y: p.y + 3.7 * Math.sin(a) };
    d += segment(
      put(p),
      lerp(3.4, 1.3, i / joints),
      put(next),
      lerp(3.4, 1.3, (i + 1) / joints),
    );
    p = next;
    angle += 3.5 + curl;
  }
  return d;
};

/** Closed smooth curve through the given points (Catmull-Rom as beziers). */
const outline = (pts: readonly Pt[]) => {
  const at = (i: number) => pts[(i + pts.length) % pts.length]!;
  let d = `M${n(at(0).x)} ${n(at(0).y)}`;
  for (let i = 0; i < pts.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d +=
      `C${n(p1.x + (p2.x - p0.x) / 6)} ${n(p1.y + (p2.y - p0.y) / 6)}` +
      ` ${n(p2.x - (p3.x - p1.x) / 6)} ${n(p2.y - (p3.y - p1.y) / 6)}` +
      ` ${n(p2.x)} ${n(p2.y)}`;
  }
  return `${d}Z`;
};

/**
 * A point of an outline, with how thick the part is there (`half`, to
 * either side), how far the part sits from the middle of the dog, how far
 * along the body it is (0 at the hips, 1 from the shoulders forward), and
 * how it has been turned: `len` is where the point was along the part
 * before turning, and `cos` is how far across the screen a step along the
 * part now goes (1 from the side, 0 end-on, -1 facing the other way).
 */
type Slice = Pt & {
  half: number;
  away: number;
  fore: number;
  cos: number;
  len: number;
};

/** Many points along the smooth closed curve through the given ones. */
const trace = (pts: readonly Slice[]): Slice[] => {
  const at = (i: number) => pts[(i + pts.length) % pts.length]!;
  const curve = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t);
  const along: Slice[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 5; k++) {
      const t = k / 5;
      along.push({
        x: curve(p0.x, p1.x, p2.x, p3.x, t),
        y: curve(p0.y, p1.y, p2.y, p3.y, t),
        half: lerp(p1.half, p2.half, t),
        away: lerp(p1.away, p2.away, t),
        fore: lerp(p1.fore, p2.fore, t),
        cos: lerp(p1.cos, p2.cos, t),
        len: lerp(p1.len, p2.len, t),
      });
    }
  }
  return along;
};

const ring = (out: readonly Pt[], back: Pt[]) =>
  [...out, ...back.reverse()]
    .map((p, i) => `${i ? "L" : "M"}${n(p.x)} ${n(p.y)}`)
    .join("") + "Z";

/**
 * A slice across a round part: where it is on screen, its top and bottom,
 * and half its width as seen from here.
 */
type Hoop = { x: number; top: number; bottom: number; half: number };

/**
 * The same smooth outline, for a part that is turned part of the way round
 * and so shows some of its thickness. Works row by row: each row runs from
 * the leftmost to the rightmost thing at that height.
 *
 * A part is round in section, not a box: each end of a slice across it is
 * taken as a circle as wide as the part is thick there. Turning a circle
 * does not change its outline, which is what keeps a neck the same width
 * as it twists, the way a round neck is, and gives a muzzle a round end.
 *
 * A part can also give slices across itself as `hoops`, and each bulges
 * out by as much of its width as there is at that height.
 */
const thicken = (pts: readonly Slice[], hoops: readonly Hoop[] = []) => {
  const along = trace(pts);
  let top = Infinity;
  let bottom = -Infinity;
  for (const p of along) {
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  const left: Pt[] = [];
  const right: Pt[] = [];
  const rows = Math.max(2, Math.ceil((bottom - top) / 0.5));
  for (let r = 0; r <= rows; r++) {
    const y = lerp(top + 0.05, bottom - 0.05, r / rows);
    // Where the flat outline starts and ends at this height, with how
    // thick the part is and how it is turned at either end.
    let near = Infinity;
    let far = -Infinity;
    let nearHalf = 0;
    let farHalf = 0;
    let nearCos = 1;
    let farCos = 1;
    let nearLen = 0;
    let farLen = 0;
    for (let i = 0; i < along.length; i++) {
      const a = along[i]!;
      const b = along[(i + 1) % along.length]!;
      if (a.y <= y === b.y <= y) continue;
      const t = (y - a.y) / (b.y - a.y);
      const x = lerp(a.x, b.x, t);
      if (x < near) {
        near = x;
        nearHalf = lerp(a.half, b.half, t);
        nearCos = lerp(a.cos, b.cos, t);
        nearLen = lerp(a.len, b.len, t);
      }
      if (x > far) {
        far = x;
        farHalf = lerp(a.half, b.half, t);
        farCos = lerp(a.cos, b.cos, t);
        farLen = lerp(a.len, b.len, t);
      }
    }
    let lo = Infinity;
    let hi = -Infinity;
    if (near <= far) {
      // A circle at each end, no wider than the slice is long. Its middle
      // sits in from the end, toward the other end of the part, so turning
      // brings it out past the end, and end-on shows the whole of it.
      const long = Math.abs(farLen - nearLen) / 2;
      const inward = farLen >= nearLen ? 1 : -1;
      const a = Math.min(nearHalf, long);
      const b = Math.min(farHalf, long);
      const nearMiddle = near + inward * a * nearCos;
      const farMiddle = far - inward * b * farCos;
      lo = Math.min(nearMiddle - a, farMiddle - b);
      hi = Math.max(nearMiddle + a, farMiddle + b);
    }
    for (const hoop of hoops) {
      if (y < hoop.top || y > hoop.bottom) continue;
      const tall = (hoop.bottom - hoop.top) / 2;
      const up = tall > 0 ? (y - (hoop.top + hoop.bottom) / 2) / tall : 0;
      const reach = hoop.half * Math.sqrt(Math.max(0, 1 - up * up));
      lo = Math.min(lo, hoop.x - reach);
      hi = Math.max(hi, hoop.x + reach);
    }
    if (lo > hi) continue;
    left.push({ x: lo, y });
    right.push({ x: hi, y });
  }
  // Rows are cut straight across, so a nearly level edge can leave one
  // row sticking out past both its neighbours, or falling short of both.
  // First no row may reach further than both rows beside it, then a row
  // that falls short of both is let out to the nearer of them. That takes
  // spikes and nicks off and leaves a slope exactly as it was. The top and
  // bottom rows are left alone, so the ends stay rounded.
  const beside = (side: Pt[], i: number) => [
    side[i - 1]?.x ?? side[i + 1]?.x ?? side[i]!.x,
    side[i + 1]?.x ?? side[i - 1]?.x ?? side[i]!.x,
  ];
  const tidy = (side: Pt[], out: (...v: number[]) => number) => {
    const back = out === Math.min ? Math.max : Math.min;
    const trimmed = side.map((p, i) => ({
      x: back(p.x, out(...beside(side, i))),
      y: p.y,
    }));
    return trimmed.map((p, i) => ({
      x:
        i === 0 || i === trimmed.length - 1
          ? p.x
          : out(p.x, back(...beside(trimmed, i))),
      y: p.y,
    }));
  };
  return ring(tidy(left, Math.min), tidy(right, Math.max));
};

/** How a rolled-over dog is seen: see `tipper`. */
type Tip = {
  girth: (tall: number, wide: number, fore: number) => number;
  at: (y: number, away: number, fore: number) => number;
};

/**
 * An outline for a part that is rolled part of the way over. A body is
 * round, so rolling it about its length barely changes its outline. This
 * works column by column: each column keeps its middle, swung about the
 * roll axis, and gets a height somewhere between how tall the part is and
 * how wide. `half` is the width here and `y` is the height before rolling.
 */
const barrel = (pts: readonly Slice[], tip: Tip) => {
  const along = trace(pts);
  let left = Infinity;
  let right = -Infinity;
  for (const p of along) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
  }
  const over: Pt[] = [];
  const under: Pt[] = [];
  const columns = Math.max(2, Math.ceil((right - left) / 0.9));
  for (let c = 0; c <= columns; c++) {
    const x = lerp(left + 0.05, right - 0.05, c / columns);
    let lo = Infinity;
    let hi = -Infinity;
    let wide = 0;
    let away = 0;
    let fore = 0;
    let hits = 0;
    for (let i = 0; i < along.length; i++) {
      const a = along[i]!;
      const b = along[(i + 1) % along.length]!;
      if (a.x <= x === b.x <= x) continue;
      const t = (x - a.x) / (b.x - a.x);
      const y = lerp(a.y, b.y, t);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
      wide += lerp(a.half, b.half, t);
      away += lerp(a.away, b.away, t);
      fore += lerp(a.fore, b.fore, t);
      hits += 1;
    }
    if (!hits) continue;
    const tall = (hi - lo) / 2;
    // The ends are rounded off: nowhere much wider than it is tall.
    const across = Math.min(wide / hits, tall * 1.2 + 0.4);
    const middle = tip.at((lo + hi) / 2, away / hits, fore / hits);
    const half = tip.girth(tall, across, fore / hits);
    over.push({ x, y: middle - half });
    under.push({ x, y: middle + half });
  }
  return ring(over, under);
};

// Each outline runs clockwise from the back of the shape.
// prettier-ignore
/** Long, level back with a deep barrel chest and a full belly. */
const TORSO_POINTS: Pts = [
  [29.5, 29.5], [35, 27], [47, 26.2], [61, 26.4], [72, 26.2], [80, 25.4],
  [86.5, 27.2], [91, 31.5], [92, 36.5], [90, 41.5], [86, 46], [80, 48.4],
  [71, 48.5], [62, 47.6], [54, 46.4], [47, 45.4], [40, 44.6], [33.5, 42.6],
  [28.6, 38.5], [26.9, 34], [27.6, 31],
];
// prettier-ignore
/**
 * Thick neck, rounded skull, a clear stop and a medium, blunt muzzle. The
 * outline runs in along the lips to the corner of the mouth and out again,
 * so the mouth can open. Shut, the two lips lie over one another.
 */
const HEAD_POINTS: Pts = [
  [72, 30], [76.5, 26.1], [79.4, 24], [81.6, 21.4], [84, 18], [87, 14],
  [90, 10.6], [94, 8.8], [98, 8.6], [101.3, 10.2], [103, 12.8], [106, 14.2],
  [109.4, 15], [111.6, 15.6], [112.9, 16.8], [113.1, 18.1],
  [112.5, 18.9], [103.4, 19.7], [112.3, 18.5],
  [111.6, 20], [109, 20.9],
  [106, 21.8], [102.8, 23.2], [99.5, 25.6], [97, 29.5], [95.2, 34], [93.6, 38],
  [91.6, 41.4], [88.5, 43.5], [83, 42], [78, 36],
];
/** The corner of the mouth, where the lower jaw hinges. */
const JAW: Pt = { x: 103.4, y: 19.7 };
/**
 * How much of the opening of the jaw each head point takes: all of it
 * along the lower lip and chin, some where the skin of the throat pulls.
 */
const HEAD_JAW = HEAD_POINTS.map((_, i) =>
  i >= 18 && i <= 21 ? 1 : i === 22 ? 0.4 : 0,
);
// prettier-ignore
/** A folded ear: lifts a little at the base, then lies back along the neck. */
const EAR_POINTS: Pts = [
  [93.4, 9.6], [90.8, 9], [88.2, 10.4], [85.6, 12.8], [83.4, 15.6], [81.4, 18.6],
  [80.6, 20.2], [82.4, 20.6], [85.4, 18.8], [88.4, 16], [91, 13],
];

/**
 * How much of the neck bend each head point takes: none at the shoulders,
 * all of it from the skull forward. This lets the neck curve smoothly.
 */
const HEAD_BEND = HEAD_POINTS.map(([x, y]) =>
  smooth(((x - 82) * 14 + (y - 31) * -18) / 520 / 0.8),
);
/** How much of a nod each head point takes: only the skull and muzzle. */
const HEAD_NOD = HEAD_BEND.map((share) => smooth((share - 0.6) / 0.4));

/**
 * Lays a point of the head where the nod and the neck bend put it, and
 * drops it with the lower jaw by as much as it belongs to it (`jaw`).
 */
const poseHead = (p: Pt, body: Body, bend = 1, nod = 1, jaw = 0): Pt => {
  const open = jaw && body.jaw ? turn(p, JAW, body.jaw * jaw) : p;
  return turn(turn(open, SKULL, (body.nod ?? 0) * nod), NECK, body.head * bend);
};

// How thick each part is, front to back of the screen.
/** Half the width of the body, side to side. */
const TORSO_WIDE = 8.6;
/** A broad skull narrowing to the muzzle, side to side. */
const HEAD_WIDE = HEAD_POINTS.map(([x, y]) =>
  x < 97
    ? // The neck below the skull is the narrower of the two.
      lerp(8.6, 6.8, smooth((x - 88) / 9)) * lerp(1, 0.7, smooth((y - 21) / 10))
    : lerp(6.8, 2.9, smooth((x - 100) / 11)),
);
/**
 * The same seen end-on, where the top of the skull is domed. Where the
 * neck runs back along the withers and down into the chest it has no
 * thickness of its own: there the body's roundness is the trunk's.
 */
const HEAD_HALF = HEAD_POINTS.map(
  ([x, y], i) =>
    HEAD_WIDE[i]! *
    lerp(0.34, 1, smooth((y - 8.6) / 7)) *
    smooth((x - 74) / 5) *
    (1 - smooth((y - 34) / 6)),
);
const EAR_HALF = 1.5;
/** How much of its depth an ear keeps as the head rolls over. */
const EAR_TUCK = 0.5;
/**
 * How far the ear sits from the middle of the skull, seen from the front.
 * It starts close in, up on the dome, and hangs outward.
 */
const earDepth = (y: number) => lerp(3.4, 7.8, smooth((y - 9) / 9));
/**
 * The same while the head is only part of the way round. The flap is
 * loose, so it hangs down against the neck and does not swing out as far
 * as a stiff one would.
 */
const earHang = (y: number) => lerp(3.4, 3.1, smooth((y - 9) / 9));
/** The flap thins toward its tip, which keeps the tip rounded. */
const earHalf = (y: number) => EAR_HALF * lerp(1, 0.2, smooth((y - 16) / 4.6));
/** How far each leg sits from the middle of the body, near side first. */
const LEG_DEPTH = [5.5, 4.6, -5.5, -4.6];

/** Hips, shoulders and the mouth ride on the body. */
const rider =
  (body: Body) =>
  (p: Pt): Pt => {
    const q = turn(p, PIVOT, body.pitch);
    return { x: q.x + body.x, y: q.y + body.y };
  };

/** The line along the middle of the body that it rolls over about. */
const SPINE: Pt = { x: PIVOT.x, y: 37 };
/** Half the height of the trunk from back to belly, and half its width. */
const TRUNK_TALL = 11.6;
const TRUNK_WIDE = 10;

/**
 * How far into a roll the hips start to follow the shoulders, as a share
 * of the whole roll.
 */
const TWIST = 0.24;
/** How far along the body a point is: 0 at the hips, 1 at the shoulders. */
const foreOf = (x: number) => smooth((x - HIP.x) / (SHOULDER.x - HIP.x));

/**
 * How things look once the dog is rolled over. Rolling turns the dog about
 * its own length, so things on the near side swing up or down. She goes
 * over shoulders first and her hips follow, so her spine twists on the
 * way: `fore` says where along the body something is, 0 at the hips and 1
 * from the shoulders forward. Because the two ends are never on their side
 * at the same moment, there are always legs to be seen.
 */
const tipper = (body: Body) => {
  const over = (body.roll ?? 0) / 180;
  // Each end goes over quickly through the middle, where it is on its
  // side and there is least of it to see, and eases in and out.
  const ease = (t: number) => smooth(smooth(t));
  const front = Math.PI * ease(over / (1 - TWIST));
  const rear = Math.PI * ease((over - TWIST) / (1 - TWIST));
  const axis = rider(body)(SPINE).y;
  const part = (roll: number) => {
    const cos = Math.cos(roll);
    const sin = Math.sin(roll);
    // The legs swing over ahead of the body, so they are out of sight for
    // only a moment and are soon waving about on top.
    const legs = roll + rad(32) * sin;
    // On its side the trunk is a little lower than it is upright, so the
    // dog sinks by the difference and stays resting on the ground.
    const sink = TRUNK_TALL - Math.hypot(TRUNK_TALL * cos, TRUNK_WIDE * sin);
    return { cos, sin, legCos: Math.cos(legs), legSin: Math.sin(legs), sink };
  };
  const ends = [part(rear), part(front)] as const;
  const at = (fore: number) =>
    fore <= 0 ? ends[0] : fore >= 1 ? ends[1] : part(lerp(rear, front, fore));
  return {
    tipped: ends.some((end) => Math.abs(end.sin) > 0.002),
    /** Half the height of a round part that is `tall` upright and `wide`. */
    girth: (tall: number, wide: number, fore: number) => {
      const { cos, sin } = at(fore);
      return Math.hypot(tall * cos, wide * sin);
    },
    at: (y: number, away: number, fore: number) => {
      const { cos, sin, sink } = at(fore);
      return axis + (y - axis) * cos + away * sin + sink;
    },
    leg: (y: number, away: number, fore: number) => {
      const { legCos, legSin, sink } = at(fore);
      return axis + (y - axis) * legCos + away * legSin + sink;
    },
  };
};

/**
 * Which way the dog is facing, in degrees: 0 faces right, 180 faces left,
 * and at 90 you see it end-on. The two ends of the body can face different
 * ways, which bends the spine, and that is how it turns round: the front
 * comes about first and the back follows.
 */
export type View = {
  /** Which way the hindquarters and the forequarters face. */
  rear: number;
  front: number;
  /** How much further the head is turned than the forequarters. */
  lead: number;
  /** How far the tail trails behind the hindquarters. */
  lag: number;
};

/** Standing straight, facing right (1) or left (-1). */
export const straight = (dir: number): View => {
  const yaw = dir === 1 ? 0 : 180;
  return { rear: yaw, front: yaw, lead: 0, lag: 0 };
};

/** Length of the middle of the back that takes the bend, either side. */
const BEND = 16;

/**
 * How the spine lies for a view. `at` gives where a point along the body
 * ends up, across the screen (x) and toward the viewer (z), measured from
 * the middle of the dog. `yawAt` gives which way the body faces there.
 */
export const spineOf = (view: View) => {
  const { rear, front } = view;
  const yawAt = (x: number) =>
    rear === front
      ? rear
      : lerp(rear, front, smooth((x - (CENTER_X - BEND)) / (2 * BEND)));
  if (rear === front) {
    const cos = Math.cos(rad(rear));
    const sin = Math.sin(rad(rear));
    return {
      yawAt,
      at: (x: number): { x: number; z: number } => ({
        x: (x - CENTER_X) * cos,
        z: (x - CENTER_X) * sin,
      }),
    };
  }
  // Walk out from the middle in small steps, turning as the spine turns.
  const steps = 16;
  const size = BEND / steps;
  const walk = (dir: number) => {
    const pts = [{ x: 0, z: 0 }];
    for (let i = 0; i < steps; i++) {
      const a = rad(yawAt(CENTER_X + dir * (i + 0.5) * size));
      const last = pts[i]!;
      pts.push({
        x: last.x + dir * size * Math.cos(a),
        z: last.z + dir * size * Math.sin(a),
      });
    }
    return pts;
  };
  const ahead = walk(1);
  const behind = walk(-1);
  return {
    yawAt,
    at: (x: number): { x: number; z: number } => {
      const d = x - CENTER_X;
      const dir = d < 0 ? -1 : 1;
      const pts = dir < 0 ? behind : ahead;
      const along = Math.abs(d) / size;
      if (along >= steps) {
        // Past the bend the body is straight again.
        const a = rad(dir < 0 ? rear : front);
        const end = pts[steps]!;
        const over = dir * (Math.abs(d) - BEND);
        return { x: end.x + over * Math.cos(a), z: end.z + over * Math.sin(a) };
      }
      const i = Math.floor(along);
      const p0 = pts[i]!;
      const p1 = pts[i + 1]!;
      return {
        x: lerp(p0.x, p1.x, along - i),
        z: lerp(p0.z, p1.z, along - i),
      };
    },
  };
};

/** A spot on the ground, in drawing units from the middle of the dog. */
export type Spot = { x: number; z: number };

/** Where each leg hangs from, and where its toe rests relative to that. */
const LEG_SET = IS_HIND.map((hind, i) => {
  const joint = hind ? HIP.x : SHOULDER.x;
  const toe = (hind ? HIND_TOE_X : FRONT_TOE_X) + (i >= 2 ? FAR_OFFSET.x : 0);
  return { joint, toe: toe - joint, depth: LEG_DEPTH[i]! };
});

/** The spot on the ground under a toe, for a view and a foot setting. */
export const toeSpot = (leg: number, dx: number, side: number, view: View) => {
  const { joint, toe, depth } = LEG_SET[leg]!;
  const spine = spineOf(view);
  const root = spine.at(joint);
  const a = rad(spine.yawAt(joint));
  const along = toe + dx;
  const across = depth + side;
  return {
    x: root.x + along * Math.cos(a) + across * Math.sin(a),
    z: root.z + along * Math.sin(a) - across * Math.cos(a),
  };
};

/** The foot setting that keeps a toe on a given spot, for a view. */
export const toeSet = (leg: number, spot: Spot, view: View) => {
  const { joint, toe, depth } = LEG_SET[leg]!;
  const spine = spineOf(view);
  const root = spine.at(joint);
  const a = rad(spine.yawAt(joint));
  const x = spot.x - root.x;
  const z = spot.z - root.z;
  return {
    dx: x * Math.cos(a) + z * Math.sin(a) - toe,
    side: x * Math.sin(a) - z * Math.cos(a) - depth,
  };
};

/**
 * Where parts of the head land on screen. The head can turn further than
 * the forequarters (`lead`), which is how the dog looks where it is going.
 * `y` is the height before any roll.
 */
const headView = (body: Body, view: View) => {
  const neck = rider(body)(NECK);
  const neckX = CENTER_X + spineOf(view).at(neck.x).x;
  return (p: Pt, share: number, away: number) => {
    const a = rad(view.front + view.lead * share);
    return {
      x: neckX + (p.x - neck.x) * Math.cos(a) + away * Math.sin(a),
      y: p.y,
      away,
      /** How much of the part's thickness shows side to side. */
      side: Math.abs(Math.sin(a)),
      cos: Math.cos(a),
    };
  };
};

const RIGHT = straight(1);

/** Where a carried ball sits for a given body position and view. */
export const mouthOf = (body: Body, view: View = RIGHT): Pt => {
  const p = rider(body)(poseHead(CARRY, body));
  const seen = headView(body, view)(p, 1, 0);
  return { x: seen.x, y: tipper(body).at(seen.y, 0, 1) };
};

/** A point of a flat part, before the roll is applied to its height. */
type Flat = Pt & {
  /** Depth from the middle of the dog. */
  away: number;
  /** How far along the body: 0 at the hips, 1 from the shoulders forward. */
  fore: number;
  /** Where it is along the part, before any turning. */
  len: number;
  /** How far across the screen a step along the part goes: see `Slice`. */
  cos: number;
  /** Half its thickness as seen end-on, and half its width across. */
  depth: number;
  wide: number;
  side: number;
};

/** Turns a pose into path data for a view of the dog. */
export const draw = ({ feet, body }: Pose, view: View = RIGHT): Drawing => {
  const ride = rider(body);
  const tip = tipper(body);
  const spine = spineOf(view);
  const sideOn = (yaw: number) => Math.abs(Math.sin(rad(yaw))) < 0.002;
  // A head turn too small to see does not count. The head eases back to
  // straight and never quite gets there, so `lead` is rarely exactly zero.
  const turned =
    !sideOn(view.rear) || !sideOn(view.front) || Math.abs(view.lead) > 0.1;
  /** A point on the body, at some depth, as it lands on screen. */
  const onBody = (p: Pt, depth: number): Pt => ({
    x: CENTER_X + spine.at(p.x).x + depth * Math.sin(rad(spine.yawAt(p.x))),
    y: tip.leg(p.y, depth, foreOf(p.x - body.x)),
  });

  const legs = feet.map((f, i) => {
    const far = i >= 2;
    const hind = IS_HIND[i];
    const shift = (pt: Pt) =>
      far ? { x: pt.x + FAR_OFFSET.x, y: pt.y + FAR_OFFSET.y } : pt;
    const joint = ride(hind ? HIP : SHOULDER);
    const root = shift(joint);
    const groundY = far ? GROUND + FAR_OFFSET.y : GROUND;
    const toeX = (hind ? HIND_TOE_X : FRONT_TOE_X) + (far ? FAR_OFFSET.x : 0);
    // A leg hangs from its end of the body and faces the way that end does.
    const yaw = rad(spine.yawAt(joint.x));
    const jointX = CENTER_X + spine.at(joint.x).x;
    const put: Put = (p, along = 0) => {
      const depth = LEG_DEPTH[i]! + (f.side ?? 0) * along;
      return {
        x: jointX + (p.x - joint.x) * Math.cos(yaw) + depth * Math.sin(yaw),
        // A leg goes over with its own end of the body.
        y: tip.leg(p.y, depth, hind ? 0 : 1),
      };
    };
    return hind
      ? hindLeg(
          root,
          onBody(shift(ride(FLANK)), LEG_DEPTH[i]!),
          groundY,
          toeX,
          f,
          put,
        )
      : frontLeg(root, groundY, toeX, f, put);
  }) as Drawing["legs"];

  // Going over, parts are drawn rounded, and that comes first: a part
  // drawn as turned is flat from top to bottom, so it would thin away to
  // nothing halfway through a roll. Otherwise flat parts show their
  // thickness side to side when the dog is turned, and square on the
  // plain outline will do.
  const shape = (pts: Flat[], hoops: readonly Hoop[] = []) =>
    tip.tipped
      ? barrel(
          pts.map((p) => ({
            x: p.x,
            y: p.y,
            half: p.wide,
            away: p.away,
            fore: p.fore,
            cos: 1,
            len: p.len,
          })),
          tip,
        )
      : turned
        ? thicken(
            pts.map((p) => ({
              x: p.x,
              y: tip.at(p.y, p.away, p.fore),
              half: p.depth,
              away: 0,
              fore: p.fore,
              cos: p.cos,
              len: p.len,
            })),
            hoops,
          )
        : outline(pts.map((p) => ({ x: p.x, y: tip.at(p.y, p.away, p.fore) })));

  const torso = TORSO_POINTS.map(([x, y]) => {
    const p = ride({ x, y });
    return {
      x: CENTER_X + spine.at(p.x).x,
      y: p.y,
      away: 0,
      fore: foreOf(x),
      len: p.x,
      cos: Math.cos(rad(spine.yawAt(p.x))),
      // Its thickness comes from `hoops` below, not from its outline.
      depth: 0,
      wide: TRUNK_WIDE,
      side: Math.abs(Math.sin(rad(spine.yawAt(p.x)))),
    };
  });

  // The trunk is round in section from rump to chest, so turned it shows
  // a rounded end and never a flat one. These are its slices.
  const hoops = (): Hoop[] => {
    const along = trace(
      TORSO_POINTS.map(([x, y]) => ({
        ...ride({ x, y }),
        half: 0,
        away: 0,
        fore: 0,
        cos: 1,
        len: x,
      })),
    );
    let left = Infinity;
    let right = -Infinity;
    for (const p of along) {
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
    }
    const slices: Hoop[] = [];
    const count = Math.ceil((right - left) / 1.1);
    for (let k = 0; k <= count; k++) {
      const x = lerp(left + 0.2, right - 0.2, k / count);
      let top = Infinity;
      let bottom = -Infinity;
      for (let i = 0; i < along.length; i++) {
        const a = along[i]!;
        const b = along[(i + 1) % along.length]!;
        if (a.x <= x === b.x <= x) continue;
        const y = lerp(a.y, b.y, (x - a.x) / (b.x - a.x));
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      if (top > bottom) continue;
      const fore = foreOf(x - body.x);
      const high = tip.at(top, 0, fore);
      const low = tip.at(bottom, 0, fore);
      // It narrows toward either end, like the end of a loaf.
      const wide = TORSO_WIDE * Math.min(1, Math.pow((bottom - top) / 14, 0.6));
      slices.push({
        x: CENTER_X + spine.at(x).x,
        top: Math.min(high, low),
        bottom: Math.max(high, low),
        half: wide * Math.abs(Math.sin(rad(spine.yawAt(x)))),
      });
    }
    return slices;
  };

  const seen = headView(body, view);
  const head = HEAD_POINTS.map(([x, y], i) => {
    const share = HEAD_BEND[i]!;
    const bent = ride(
      poseHead({ x, y }, body, share, HEAD_NOD[i], HEAD_JAW[i]),
    );
    return {
      ...seen(bent, share, 0),
      fore: 1,
      len: bent.x,
      depth: HEAD_HALF[i]!,
      wide: HEAD_WIDE[i]!,
    };
  });
  // How nearly end-on the head is: 0 from the side, 1 from the front.
  const facing = Math.abs(Math.sin(rad(view.front + view.lead)));
  const ear = (side: number) =>
    EAR_POINTS.map(([x, y]) => {
      const flopped = turn({ x, y }, EAR_ROOT, body.ear);
      const bent = ride(poseHead(flopped, body));
      const out = lerp(earHang(y), earDepth(y), smooth((facing - 0.8) / 0.18));
      return {
        ...seen(bent, 1, side * out),
        // Going over, the ears lie in close against the skull, so they
        // stay part of the head's outline and never float free of it.
        away: side * earDepth(y) * EAR_TUCK,
        fore: 1,
        len: bent.x,
        depth: earHalf(y),
        wide: EAR_HALF,
      };
    });

  // The tail swings from the rump, and can trail behind a turn.
  const tailRoot = ride(TAIL_BASE);
  const tailX = CENTER_X + spine.at(tailRoot.x).x;
  const tailCos = Math.cos(rad(view.rear - view.lag));
  const tailPut = (p: Pt): Pt => {
    const q = ride(p);
    return { x: tailX + (q.x - tailRoot.x) * tailCos, y: tip.at(q.y, 0, 0) };
  };

  return {
    legs,
    tail: tailPath(body.tail, body.tailCurl, tailPut),
    torso: shape(torso, turned && !tip.tipped ? hoops() : []),
    head: shape(head),
    // Square on, the far ear is hidden exactly behind the near one.
    ears: [shape(ear(1)), turned || tip.tipped ? shape(ear(-1)) : ""],
    mouth: mouthOf(body, view),
  };
};
