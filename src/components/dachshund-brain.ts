/**
 * What the dog does: walking in, obeying commands, chasing the ball, and
 * amusing itself when left alone. No drawing and no DOM in here, so it can
 * be stepped and tested on its own.
 *
 * Distances are screen px along the bottom edge. Heights are px above it.
 */

import {
  CENTER_X,
  DIG,
  DROP,
  GNAW,
  GROUND,
  IS_HIND,
  LIE,
  PICKUP,
  REST,
  ROLLED,
  RUN,
  SIT,
  SPRAWL,
  STAND,
  STRETCH,
  TRUNK,
  VIEW_BOX,
  WALK,
  gaitFoot,
  gaitPose,
  lerp,
  mix,
  mouthOf,
  smooth,
  spineOf,
  straight,
  strideOf,
  toeSet,
  toeSpot,
  type Gait,
  type Pose,
  type Spot,
  type View,
} from "./dachshund-rig";

export type Command =
  | "sit"
  | "down"
  | "stand"
  | "stay"
  | "free"
  | "come"
  | "fetch"
  | "drop"
  | "good"
  | "roll"
  | "dig"
  | "sleep";

/** Everything the page needs to draw one moment. */
export type Frame = {
  visible: boolean;
  /** Screen x of the middle of the dog. */
  x: number;
  /** Which way each end of the dog is facing. */
  view: View;
  pose: Pose;
  ball: {
    visible: boolean;
    x: number;
    y: number;
    /** Lying around, being chewed or in your hand, so it can be grabbed. */
    loose: boolean;
  };
  /** Where the z's rise from while it sleeps. Null when it is awake. */
  sleeping: { x: number; y: number } | null;
  /** Bits of dirt in the air while it digs. */
  specks: { x: number; y: number }[];
  /** Nothing is moving. Drawing can stop until `wakeIn` seconds or input. */
  idle: boolean;
  wakeIn: number;
};

/** "rest" is asleep tucked up, "sprawl" is asleep on her back. */
type Posture = "stand" | "sit" | "lie" | "rest" | "sprawl";
const sleeps = (p: Posture) => p === "rest" || p === "sprawl";
/** Things it does on the spot, layered over a pose. */
type Act = "chew" | "wiggle" | "dig" | "glance" | "shake";

type Step =
  | { kind: "posture"; posture: Posture; begun?: boolean }
  | { kind: "pose"; pose: Pose; time: number; begun?: boolean }
  | {
      kind: "go";
      to: number | (() => number);
      speed: number;
      /** Trips longer than this many px are run, not walked. */
      runFrom: number;
      goal?: number;
    }
  | { kind: "chase" }
  | { kind: "take" }
  | { kind: "letGo"; gently?: boolean }
  | { kind: "watch" }
  | { kind: "wait"; time: number }
  | { kind: "wag"; time: number }
  | { kind: "act"; act: Act; time: number; t?: number };

const POSES: Record<Posture, Pose> = {
  stand: STAND,
  sit: SIT,
  lie: LIE,
  rest: REST,
  sprawl: SPRAWL,
};

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

export const BALL_RADIUS = 3.5;
/** Entrance stroll, a brisker walk for short trips, and a flat-out run. */
const STROLL = 34;
const BRISK = 50;
const SPRINT = 195;
/** Closest the middle of the dog gets to the edge of the screen. */
const EDGE = 34;
const GRAVITY = 1900;
/** Seconds she keeps looking at the pointer once it has stopped moving. */
const GAZE_FOR = 6;
/**
 * How far behind her head the pointer can get, in px, before she lets it
 * go rather than twist round after it, and how close it has to come back
 * before she takes it up again.
 */
const GAZE_BEHIND = 55;
const GAZE_AGAIN = 30;
/**
 * How she comes round when she turns. She turns about a point some way
 * along her body (`pivot`, in drawing units ahead of her hips), and that
 * point keeps moving forward as she goes (`forward`), so every part of her
 * travels in an arc.
 */
type Shape = { pivot: number; forward: number };
/** From a stand: she steps off and walks a small loop back on herself. */
const FROM_A_STAND: Shape = { pivot: 20, forward: 54 };
/** No room ahead: her front end steps round over her hind feet. */
const ON_THE_SPOT: Shape = { pivot: 16, forward: 20 };
/** The same over her front feet, for when there is no room behind either. */
const ON_THE_FOREHAND: Shape = { pivot: TRUNK - 16, forward: 20 };
/** Already walking: she keeps walking, and curves round. */
const ON_THE_MOVE: Shape = { pivot: TRUNK / 2, forward: 68 };
/** Running: a wider sweep, as she cannot stop dead. */
const ON_THE_RUN: Shape = { pivot: TRUNK / 2, forward: 130 };
/**
 * How fast her feet go round a turn, in px/s: at the least, when she is
 * after the ball, and at a run. Otherwise a little quicker than her walk,
 * so her feet keep about the rhythm they walk at.
 */
const TURN_SPEED = 48;
const TURN_IN_A_HURRY = 85;
const TURN_AT_A_RUN = 125;

/** Legs move a beat apart during a change of pose, not all at once. */
const LEG_ORDER = [0, 3, 2, 1];

/** Seconds to get from one posture to another. */
const postureTime = (from: Posture, to: Posture) => {
  if (to === "rest") return 1.3;
  // Onto her back and off it again is a roll.
  if (to === "sprawl") return 1;
  if (from === "sprawl") return 0.9;
  if (from === "rest" && to === "lie") return 0.5;
  const pair = [from, to];
  if (pair.includes("lie") || pair.includes("rest"))
    return pair.includes("sit") ? 0.6 : 0.75;
  return 0.5;
};

/** Words the dog knows, with spaces removed. Longest match wins. */
const WORDS: Record<string, Command> = {
  sit: "sit",
  down: "down",
  liedown: "down",
  laydown: "down",
  stand: "stand",
  standup: "stand",
  up: "stand",
  stay: "stay",
  wait: "stay",
  ok: "free",
  okay: "free",
  free: "free",
  go: "free",
  come: "come",
  comehere: "come",
  here: "come",
  fetch: "fetch",
  getit: "fetch",
  gogetit: "fetch",
  drop: "drop",
  dropit: "drop",
  good: "good",
  goodboy: "good",
  goodgirl: "good",
  gooddog: "good",
  roll: "roll",
  rollover: "roll",
  dig: "dig",
  sleep: "sleep",
  nap: "sleep",
};

/** How the words are offered back as you type, most useful first. */
export const PHRASES = [
  "sit",
  "stay",
  "stand",
  "down",
  "come",
  "fetch",
  "drop it",
  "roll over",
  "dig",
  "nap",
  "ok",
  "good dog",
  "good boy",
  "good girl",
  "lie down",
  "go get it",
  "sleep",
  "up",
  "wait",
  "here",
];

const squash = (typed: string) => typed.toLowerCase().replace(/[^a-z]/g, "");

/** The command at the end of what was typed, if there is one. */
export const hearCommand = (typed: string): Command | null => {
  const heard = squash(typed);
  let best = "";
  for (const word of Object.keys(WORDS)) {
    if (heard.endsWith(word) && word.length > best.length) best = word;
  }
  return best ? WORDS[best]! : null;
};

/**
 * The command, if what was typed is exactly one and could not be the start
 * of a longer one. "sit" is. "go" is not, because of "good dog".
 */
export const hearAtOnce = (typed: string): Command | null => {
  const heard = squash(typed);
  if (!(heard in WORDS)) return null;
  const longer = Object.keys(WORDS).some(
    (word) => word !== heard && word.startsWith(heard),
  );
  return longer ? null : WORDS[heard]!;
};

/** The rest of the phrase being typed, to show faintly after it. */
export const finishPhrase = (typed: string): string => {
  const start = typed.toLowerCase().replace(/\s+/g, " ").trimStart();
  if (!start) return "";
  const phrase = PHRASES.find((p) => p.startsWith(start) && p !== start);
  return phrase ? phrase.slice(start.length) : "";
};

export const createDog = (scale: number) => {
  const px = (units: number) => units * scale;
  const span = px(VIEW_BOX.width);
  /** How far ahead of its middle the dog's mouth is in a pose. */
  const mouthAhead = (pose: Pose) => px(mouthOf(pose.body).x - CENTER_X);
  const PICKUP_REACH = mouthAhead(PICKUP);
  const CARRY_REACH = mouthAhead(STAND);

  let clock = 0;
  let width = 1000;
  let visible = false;
  /** Reduced motion: it keeps still unless asked to do something. */
  let calm = false;

  let x = 0;
  let facing = 1;
  /**
   * Turning round. She walks round a curve, and each foot stays planted on
   * its spot of ground until its turn comes to step.
   */
  let turn: {
    to: number;
    /** Screen x of the middle of the dog when the turn began. */
    originX: number;
    curve: Curve;
    /** How far round the curve her feet have carried her. */
    c: number;
    /** Seconds since it began. */
    since: number;
    /** From a stand she looks round first, and then her feet follow. */
    looks: boolean;
    /** She has come round, and is walking off the last of the turn. */
    round: boolean;
    feet: Tread[];
    /** Where she is off to once she is round, if anywhere, and how fast. */
    goal: number | null;
    walk: number;
    top: number;
  } | null = null;
  /** How much of a walk showed in the last moment of a turn. */
  let turnW = 0;
  let view: View = straight(1);
  /** The head whipping from side to side as it shakes something. */
  let shaking = 0;
  /** Waiting for the ball to land before running in. */
  let waiting = false;

  let posture: Posture = "stand";
  /** The pose before tail wags and other small extras are layered on. */
  let pose: Pose = STAND;
  let blend = { from: STAND, to: STAND, t: 1, time: 1, bow: 0, upright: true };

  let gait: Gait = WALK;
  let phase = 0;
  let speed = 0;
  let moveDir = 1;
  /** How much of the gait shows: 0 standing, 1 fully walking or running. */
  let gaitW = 0;

  let plan: Step[] = [];
  /** The plan is its own idea, not something it was told to do. */
  let ownIdea = false;
  let staying = false;
  let wantsFetch = false;
  let acting: { act: Act; t: number; left: number } | null = null;
  /** Chewing the ball: it can be taken out of its mouth. */
  let gnawing = false;

  const ball = {
    state: "hidden" as "hidden" | "loose" | "dragged" | "carried",
    x: 0,
    y: BALL_RADIUS,
    vx: 0,
    vy: 0,
    still: true,
  };
  /** Where the ball was thrown from, so it can be brought back there. */
  let throwX = 0;
  let pointerX: number | null = null;
  let pointerY = 0;
  /** The pointer has moved since the last step, and when it last did. */
  let pointerFresh = false;
  let pointerMovedAt = -Infinity;
  /**
   * Her head following the pointer: how far it is turned back toward you
   * (`lead`) and tipped up or down (`head`), now and where it is heading.
   */
  const gaze = { lead: 0, head: 0 };
  let gazeTo = { lead: 0, head: 0 };
  /** The pointer has gone too far behind her to follow. */
  let lostBehind = false;

  let specks: { x: number; y: number; vx: number; vy: number }[] = [];
  let speckDue = 0;

  let wagUntil = 0;
  let wagAmp = 0;
  let perkUntil = 0;
  let perkAmp = 0;
  /** Head turned toward you: a glance, or a puzzled look. */
  let tiltUntil = 0;
  let tiltAmp = 0;
  let look = 0;
  let lookTarget = 0;
  let nextWag = 0;
  /** When it will next find itself something to do. */
  let nextIdea = 0;
  let lastIdea = "";
  let napUntil = 0;
  /** A paw twitching in her sleep. */
  let twitch: { t: number; leg: number } | null = null;
  let nextTwitch = 0;

  // ------------------------------------------------------------ poses

  const blending = () => blend.t < 1;

  const blendTo = (to: Pose, time: number, bow = 0) => {
    blend = { from: pose, to, t: 0, time, bow, upright: posture === "stand" };
  };

  const blended = (dt: number): Pose => {
    blend.t = Math.min(1, blend.t + dt / blend.time);
    const e = smooth(blend.t);
    const body = mix(blend.from, blend.to, e).body;
    const feet = blend.from.feet.map((f, i) => {
      const g = blend.to.feet[i]!;
      const ei = smooth(blend.t * 1.45 - LEG_ORDER[i]! * 0.15);
      // A foot that has somewhere to go picks itself up to get there.
      const hop =
        Math.pow(Math.sin(Math.PI * ei), 2) *
        Math.min(2, Math.abs(g.dx - f.dx) * 0.22);
      return {
        dx: lerp(f.dx, g.dx, ei),
        side: lerp(f.side ?? 0, g.side ?? 0, ei),
        lift: lerp(f.lift, g.lift, ei) + hop,
        paw: lerp(f.paw, g.paw, ei) + hop * 10,
        tilt: lerp(f.tilt, g.tilt, ei),
      };
    });
    // Going down the front dips first; getting up it rises first.
    const pitch = body.pitch + blend.bow * Math.sin(Math.PI * e);
    return { feet, body: { ...body, pitch } };
  };

  const setPosture = (to: Posture) => {
    const lying = (p: Posture) => p === "lie" || sleeps(p);
    const bow =
      lying(to) && !lying(posture) ? 5 : lying(posture) && !lying(to) ? -5 : 0;
    blendTo(POSES[to], postureTime(posture, to), bow);
    posture = to;
  };

  // --------------------------------------------------------- movement

  const relax = (dt: number) => {
    // Coming round, her feet are busy: that sets its own pace.
    if (turn) return;
    speed = 0;
    gaitW = Math.max(0, gaitW - dt / 0.18);
  };

  /** Comes to a halt and plants its feet. */
  const stop = () => {
    if (gaitW > 0 || speed > 0) {
      speed = 0;
      gaitW = 0;
      posture = "stand";
      blendTo(STAND, 0.32);
    }
  };

  /** Gets to its feet. True once it is ready to move off. */
  const standUp = () => {
    if (gaitW > 0) return true;
    if (blend.to !== STAND) setPosture("stand");
    return !blending() || blend.upright;
  };

  /** Which way each part faces, a fraction `t` of the way through a turn. */
  const turning = (from: number, t: number): View => {
    // Either way it comes round toward you, through facing you at 90.
    const way = from === 1 ? 1 : -1;
    const start = from === 1 ? 0 : 180;
    const swing = (u: number) => {
      const c = clamp(u, 0, 1);
      return start + way * 180 * c * c * c * (c * (c * 6 - 15) + 10);
    };
    const bump = (u: number) => Math.sin(Math.PI * clamp(u, 0, 1));
    return {
      // The front end comes about first and the back end follows it.
      front: swing(t / 0.78),
      rear: swing((t - 0.22) / 0.78),
      // The head looks where it is going, and the tail trails behind.
      lead: way * 50 * bump(Math.pow(clamp(t / 0.62, 0, 1), 0.75)),
      lag: way * 18 * bump((t - 0.2) / 0.8),
    };
  };

  /**
   * The curve she walks round to face the other way: where the middle of
   * her is, and which way each part of her faces, for how far her feet
   * have carried her (`c`, in drawing units, from where the turn began).
   * Before the curve she is walking up to it, and after it walking away.
   */
  const curveOf = (from: number, shape: Shape) => {
    const way = from === 1 ? 1 : -1;
    const hipX = CENTER_X - TRUNK / 2;
    const pivotX = hipX + shape.pivot;
    const N = 80;
    const marks: { c: number; x: number; z: number }[] = [];
    const ends = (t: number, pivot: Spot) => {
      const spine = spineOf(turning(from, t));
      const p = spine.at(pivotX);
      const middle = { x: pivot.x - p.x, z: pivot.z - p.z };
      const hips = spine.at(hipX);
      const shoulders = spine.at(hipX + TRUNK);
      return {
        middle,
        heading: (spine.yawAt(pivotX) * Math.PI) / 180,
        hips: { x: middle.x + hips.x, z: middle.z + hips.z },
        shoulders: { x: middle.x + shoulders.x, z: middle.z + shoulders.z },
      };
    };
    // The point she turns about starts where it is and creeps forward.
    let pivot = spineOf(turning(from, 0)).at(pivotX);
    let last = ends(0, pivot);
    let c = 0;
    marks.push({ c, x: last.middle.x, z: last.middle.z });
    for (let k = 1; k <= N; k++) {
      const next = ends(k / N, pivot);
      const heading = (last.heading + next.heading) / 2;
      pivot = {
        x: pivot.x + (Math.cos(heading) * shape.forward) / N,
        z: pivot.z + (Math.sin(heading) * shape.forward) / N,
      };
      const now = ends(k / N, pivot);
      // Her feet go as far as whichever end of her has further to go.
      c += Math.max(
        Math.hypot(now.hips.x - last.hips.x, now.hips.z - last.hips.z),
        Math.hypot(
          now.shoulders.x - last.shoulders.x,
          now.shoulders.z - last.shoulders.z,
        ),
      );
      marks.push({ c, x: now.middle.x, z: now.middle.z });
      last = now;
    }
    const end = marks[N]!;
    const at = (c: number) => {
      if (c <= 0) return { x: way * c, z: 0, view: turning(from, 0) };
      if (c >= end.c)
        return {
          x: end.x - way * (c - end.c),
          z: end.z,
          view: turning(from, 1),
        };
      let lo = 0;
      let hi = N;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (marks[mid]!.c <= c) lo = mid;
        else hi = mid;
      }
      const a = marks[lo]!;
      const b = marks[hi]!;
      const f = (c - a.c) / (b.c - a.c || 1);
      return {
        x: lerp(a.x, b.x, f),
        z: lerp(a.z, b.z, f),
        view: turning(from, (lo + f) / N),
      };
    };
    return { length: end.c, at };
  };
  type Curve = ReturnType<typeof curveOf>;

  /** A foot on the ground, or on its way to where it will next come down. */
  type Tread = {
    at: Spot;
    step: { from: Spot; to: Spot; since: number } | null;
    /** Where it was in its stride at the last look. */
    q: number;
    /** Caught in the air as the turn began: how high, while it comes down. */
    up: number;
    /** It has come down since she got round, so it is back in step. */
    home: boolean;
  };
  const wrap = (p: number) => ((p % 1) + 1) % 1;
  const hop = (a: Spot, b: Spot, t: number): Spot => ({
    x: lerp(a.x, b.x, t),
    z: lerp(a.z, b.z, t),
  });

  /**
   * Where a foot comes down if it lands when she has got `c` round the
   * curve: under where it will hang halfway through its time on the
   * ground, so each foot steps along its own arc.
   */
  const landing = (curve: Curve, leg: number, c: number): Spot => {
    const ahead = c + (gait.duty * strideOf(gait)) / 2;
    const body = curve.at(ahead);
    const reach = gait.reach[IS_HIND[leg] ? 1 : 0]!;
    const under = toeSpot(leg, reach, 0, body.view);
    return { x: body.x + under.x, z: body.z + under.z };
  };

  /**
   * Plants her feet where they are standing, ready to step along a curve
   * from here. A foot due to be in the air sets off for where it will next
   * come down. If she is already `moving` it keeps the swing it is in.
   */
  const treads = (curve: Curve, moving: boolean): Tread[] => {
    const stride = strideOf(gait);
    const now = straight(facing);
    return pose.feet.map((f, i) => {
      const at = toeSpot(i, f.dx, f.side ?? 0, now);
      const q = wrap(phase + gait.phases[i]!);
      const tread: Tread = { at, step: null, q, home: false, up: f.lift };
      if (q >= gait.duty) {
        const down = landing(curve, i, (1 - q) * stride);
        // `from` is where that swing would have had to start for the foot
        // to be here now.
        const e = Math.min(0.97, smooth((q - gait.duty) / (1 - gait.duty)));
        tread.step = moving
          ? {
              from: {
                x: (at.x - down.x * e) / (1 - e),
                z: (at.z - down.z * e) / (1 - e),
              },
              to: down,
              since: gait.duty,
            }
          : { from: at, to: down, since: q };
      }
      return tread;
    });
  };

  /** Walking straight on: the curve that is no curve at all. */
  const lineOf = (dir: number): Curve => ({
    length: 0,
    at: (c) => ({ x: dir * c, z: 0, view: straight(dir) }),
  });

  /**
   * Sets off, or changes pace, in whatever gait and at whatever point in
   * its stride have just been set. Feet on the ground stay where they are
   * until their turn to step, so nothing slides. It runs on the same
   * machinery as a turn, with a straight line for the curve.
   */
  const strideOff = (goal: number, walk: number) => {
    // Her body eases out of the pose it is in as the new stride comes in.
    blendTo(STAND, 0.2);
    gaitW = 0;
    moveDir = facing;
    const curve = lineOf(facing);
    turn = {
      to: facing,
      originX: x,
      curve,
      c: 0,
      since: 0,
      looks: false,
      round: false,
      goal,
      walk,
      top: walk,
      feet: treads(curve, false),
    };
  };

  /**
   * Starts turning round to face the other way. With a `goal` she walks
   * on toward it once she is round; without one she comes to a stand.
   */
  const turnTo = (
    to: number,
    goal: number | null = null,
    walk = BRISK,
    hurry = false,
  ) => {
    if (turn !== null || to === facing) return;
    const from = facing;
    const moving = gaitW > 0.5 && speed > 8 && moveDir === facing;
    const ahead = from === 1 ? width - x : x;
    const behind = from === 1 ? x : width - x;
    const shape = moving
      ? gait === RUN
        ? ON_THE_RUN
        : ON_THE_MOVE
      : ahead > 68
        ? FROM_A_STAND
        : behind > 52
          ? ON_THE_SPOT
          : ON_THE_FOREHAND;
    if (!moving) {
      // From a stand, the front foot on the inside of the turn leads off.
      speed = 0;
      gait = WALK;
      gaitW = 0;
      phase = wrap(WALK.duty - WALK.phases[from === 1 ? 3 : 1]);
      blendTo(STAND, 0.2);
    }
    const curve = curveOf(from, shape);
    turn = {
      to,
      originX: x,
      curve,
      c: 0,
      since: 0,
      looks: !moving,
      round: false,
      goal,
      walk,
      top:
        moving && gait === RUN
          ? TURN_AT_A_RUN
          : Math.max(TURN_SPEED, walk * 1.25, hurry ? TURN_IN_A_HURRY : 0),
      feet: treads(curve, moving),
    };
  };

  /** Moves the turn on, and gives the walking pose for this moment of it. */
  const turnStep = (dt: number): Pose | null => {
    if (!turn) return null;
    const t = turn;
    const stride = strideOf(gait);
    const { duty } = gait;

    // How fast: round the curve at a steady clip, easing down at the end
    // of it if she has nowhere to go, and then as she nears where she is
    // going.
    let top = t.top;
    const away = t.goal === null ? 0 : (t.goal - x) * t.to;
    const running = gait === RUN;
    if (t.round)
      top =
        (running ? SPRINT : t.walk) *
        Math.max(0.15, Math.sqrt(clamp(away / (running ? 56 : 24), 0, 1)));
    else if (t.goal === null)
      top *= Math.max(
        0.35,
        Math.sqrt(clamp(px(t.curve.length - t.c) / 16, 0, 1)),
      );
    t.since += dt;
    // From a stand her head comes round a moment before her feet move.
    if (t.looks && t.since < 0.09) top = 0;
    speed += clamp(top - speed, -520 * dt, (running ? 620 : 260) * dt);
    const move = (speed * dt) / scale;
    t.c += move;
    phase += move / stride;
    gaitW = Math.min(1, gaitW + dt / 0.2);
    turnW = gaitW;

    const body = t.curve.at(t.c);
    view = body.view;
    if (t.looks) {
      // The look that starts it, giving way to the turn of her head that
      // the curve itself brings.
      const way = t.to === 1 ? -1 : 1;
      const look = 64 * smooth(t.since / 0.2) * (1 - smooth(t.since / 0.75));
      if (Math.abs(view.lead) < look) view = { ...view, lead: way * look };
    }
    x = t.originX + px(body.x);
    if (!t.round && t.c >= t.curve.length) {
      t.round = true;
      facing = t.to;
      moveDir = t.to;
    }

    const feet = t.feet.map((foot, i) => {
      const hind = IS_HIND[i]!;
      const q = wrap(phase + gait.phases[i]!);
      if (foot.step && q < foot.q) {
        // Down again.
        foot.at = foot.step.to;
        foot.step = null;
        foot.home = t.round;
      }
      if (!foot.step && q >= duty)
        foot.step = {
          from: foot.at,
          to: landing(t.curve, i, t.c + (1 - q) * stride),
          since: duty,
        };
      foot.q = q;
      let shape = gaitFoot(gait, q, hind);
      if (foot.step) {
        const s = (q - foot.step.since) / (1 - foot.step.since);
        foot.at = hop(foot.step.from, foot.step.to, smooth(s));
        shape = gaitFoot(gait, duty + s * (1 - duty), hind);
      }
      const set = toeSet(
        i,
        { x: foot.at.x - body.x, z: foot.at.z - body.z },
        view,
      );
      foot.up = Math.max(0, foot.up - 34 * dt);
      return {
        dx: set.dx,
        side: set.side,
        lift: Math.max(shape.lift, foot.up),
        paw: shape.paw,
        tilt: shape.tilt,
      };
    });

    // She drops a little and reaches with her head as she comes round.
    const stridden = gait.body(wrap(phase));
    const lean =
      t.curve.length > 0
        ? Math.sin(Math.PI * clamp(t.c / t.curve.length, 0, 1))
        : 0;
    const made: Pose = {
      feet,
      body: {
        ...stridden,
        y: stridden.y + 1.1 * lean,
        head: stridden.head + 5 * lean,
        ear: stridden.ear + 7 * lean,
        tail: stridden.tail - 9 * lean,
      },
    };

    if (t.round) {
      const there = t.goal === null || away < 0.4;
      if (there) {
        // Nowhere further to go: she comes to a stand, and any foot not
        // quite home shuffles in as she settles.
        turn = null;
        speed = 0;
        gaitW = 0;
        posture = "stand";
        pose = made;
        blendTo(STAND, 0.3);
        turnW = 1;
      } else if (t.feet.every((foot) => foot.home)) {
        // Every foot is back in step, so she just keeps walking.
        turn = null;
      }
    }
    return made;
  };

  /** Heads for a spot. True once the middle of the dog is on it. */
  const moveToward = (
    goal: number,
    walkSpeed: number,
    runFrom: number,
    maxBack: number,
    dt: number,
    hurry = false,
  ) => {
    if (turn) {
      // Busy coming round. This is where she is off to afterwards.
      turn.goal = goal;
      turn.walk = walkSpeed;
      return false;
    }
    const dist = goal - x;
    const away = Math.abs(dist);
    if (away < 0.4) return true;
    const dir = dist > 0 ? 1 : -1;
    const stride = px(strideOf(gait));

    if (speed > 0 && moveDir !== dir) {
      const ahead = moveDir === 1 ? width - x : x;
      const sweep = gait === RUN ? 92 : 68;
      if (moveDir === facing && away > maxBack && ahead > sweep) {
        // Going the wrong way: she keeps going, and curves round.
        turnTo(dir, goal, walkSpeed, hurry);
        return false;
      }
      // No room for that, or backing up: brake first.
      speed = Math.max(0, speed - 1200 * dt);
      x += moveDir * speed * dt;
      phase += ((moveDir === facing ? 1 : -1) * speed * dt) / stride;
      return false;
    }
    const backing = dir !== facing;
    if (backing && away > maxBack) {
      // Too far to shuffle backwards, so turn round.
      turnTo(dir, goal, walkSpeed, hurry);
      return false;
    }
    if (speed === 0 && gaitW === 0) {
      gait = !backing && away > runFrom ? RUN : WALK;
      phase = 0;
      if (!backing) {
        // Sets off on planted feet. Backing up is only ever a shuffle.
        strideOff(goal, walkSpeed);
        return false;
      }
    } else if (gait === WALK && !backing && away > runFrom * 1.5) {
      // Far to go: break into a run.
      gait = RUN;
      phase = 0;
      strideOff(goal, walkSpeed);
      return false;
    }
    moveDir = dir;
    const running = gait === RUN;
    const top = running ? SPRINT : backing ? 22 : walkSpeed;
    // Slow down steadily over the last stretch. The legs follow distance,
    // so the steps slow with it.
    const room = running ? 56 : 24;
    const want = top * Math.max(0.15, Math.sqrt(Math.min(1, away / room)));
    speed = Math.min(want, speed + (running ? 620 : 160) * dt);
    const move = Math.min(away, speed * dt);
    x += dir * move;
    phase += ((backing ? -1 : 1) * move) / px(strideOf(gait));
    gaitW = Math.min(1, gaitW + dt / 0.22);
    return away - move < 0.4;
  };

  // ------------------------------------------------------------- ball

  const mouthPoint = (body = pose.body) => {
    const m = mouthOf(body, view);
    return { x: x + px(m.x - CENTER_X), y: px(GROUND - m.y) };
  };

  const moveBall = (dt: number) => {
    if (ball.state !== "loose" || ball.still) return;
    ball.vy -= GRAVITY * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const right = width - BALL_RADIUS;
    if (ball.x < BALL_RADIUS) {
      ball.x = BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.6;
    } else if (ball.x > right) {
      ball.x = right;
      ball.vx = -Math.abs(ball.vx) * 0.6;
    }
    if (ball.y <= BALL_RADIUS) {
      ball.y = BALL_RADIUS;
      if (waiting) arrive();
      if (ball.vy < -90) {
        // Enough fall left in it to bounce.
        ball.vy = -ball.vy * 0.55;
        ball.vx *= 0.85;
      } else {
        // Rolling: slow to a stop.
        ball.vy = 0;
        ball.vx *= Math.exp(-2.4 * dt);
        if (Math.abs(ball.vx) < 5) {
          ball.vx = 0;
          ball.still = true;
        }
      }
    }
  };

  const lookAtBall = () => {
    const m = mouthPoint();
    const rise = Math.atan2(ball.y - m.y, Math.abs(ball.x - x) + 24);
    lookTarget = clamp((-(rise * 180) / Math.PI) * 0.55, -24, 8);
  };

  const moveSpecks = (dt: number) => {
    for (const s of specks) {
      s.vy -= GRAVITY * 0.5 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    specks = specks.filter((s) => s.y > 0);
  };

  // ------------------------------------------------------------- plan

  /** Goes to the ball and picks it up. */
  const pickUpSteps = (): Step[] => [
    { kind: "chase" },
    { kind: "pose", pose: PICKUP, time: 0.2 },
    { kind: "take" },
    { kind: "pose", pose: STAND, time: 0.22 },
  ];

  const fetchSteps = (): Step[] => [
    ...pickUpSteps(),
    // Bring it back to where it was thrown from.
    {
      kind: "go",
      to: () => throwX - (throwX >= x ? 1 : -1) * CARRY_REACH,
      speed: BRISK,
      runFrom: 60,
    },
    { kind: "pose", pose: DROP, time: 0.25 },
    { kind: "letGo" },
    { kind: "wait", time: 0.15 },
    { kind: "posture", posture: "sit" },
    { kind: "wag", time: 3 },
  ];

  const dropFirst = (steps: Step[]): Step[] =>
    ball.state === "carried"
      ? [{ kind: "pose", pose: DROP, time: 0.22 }, { kind: "letGo" }, ...steps]
      : steps;

  // Things it does off its own bat, and when told to.
  const rollSteps = (): Step[] => [
    { kind: "posture", posture: "lie" },
    { kind: "pose", pose: ROLLED, time: 0.7 },
    { kind: "act", act: "wiggle", time: between(2.6, 4.4) },
    { kind: "pose", pose: LIE, time: 0.7 },
  ];
  const digSteps = (): Step[] => [
    { kind: "posture", posture: "stand" },
    { kind: "pose", pose: DIG, time: 0.35 },
    { kind: "act", act: "dig", time: between(2.4, 3.8) },
    { kind: "pose", pose: STAND, time: 0.4 },
    { kind: "wag", time: 1.5 },
  ];
  const napSteps = (seconds: number): Step[] => {
    napUntil = clock + seconds;
    nextTwitch = clock + between(5, 9);
    // Tucked up with her chin on her paws, or flat on her back.
    const how: Posture = Math.random() < 0.4 ? "sprawl" : "rest";
    return [
      { kind: "posture", posture: "lie" },
      { kind: "posture", posture: how },
    ];
  };
  const chewSteps = (): Step[] => [
    ...(ball.state === "carried" ? [] : pickUpSteps()),
    { kind: "posture", posture: "lie" },
    { kind: "pose", pose: GNAW, time: 0.4 },
    { kind: "act", act: "chew", time: between(5, 9) },
    { kind: "letGo", gently: true },
    { kind: "pose", pose: LIE, time: 0.4 },
  ];
  const stretchSteps = (): Step[] => [
    { kind: "posture", posture: "stand" },
    { kind: "pose", pose: STRETCH, time: 0.5 },
    { kind: "wait", time: 1.1 },
    { kind: "pose", pose: STAND, time: 0.45 },
  ];
  const wanderSteps = (): Step[] => {
    const reach = between(60, 200) * (Math.random() < 0.5 ? -1 : 1);
    // Away from the edge if that way is blocked.
    const to = x + reach;
    const goal = to < EDGE + 20 || to > width - EDGE - 20 ? x - reach : to;
    return [{ kind: "go", to: goal, speed: STROLL, runFrom: Infinity }];
  };

  const setPlan = (given: Step[], own = false) => {
    // From flat on her back she rolls onto her front before anything else.
    const lead = given[0];
    const rollsFirst =
      posture === "sprawl" &&
      given.length > 0 &&
      !(lead?.kind === "posture" && lead.posture === "lie");
    const steps: Step[] = rollsFirst
      ? [{ kind: "posture", posture: "lie" }, ...given]
      : given;
    twitch = null;
    // Part of the way round a turn, she finishes it and stops there.
    if (turn) turn.goal = null;
    const first = steps[0]?.kind;
    if (first !== "go" && first !== "chase") stop();
    acting = null;
    gnawing = false;
    // Never leave it stuck halfway through something, such as on its back
    // or with its nose on the floor. Put it back in its last posture.
    if (!Object.values(POSES).includes(blend.to))
      blendTo(POSES[posture], posture === "stand" ? 0.25 : 0.5);
    plan = steps;
    ownIdea = own;
    nextIdea = clock + (own ? between(7, 15) : between(16, 26));
  };

  /** Runs one step. True once it is finished. */
  const run = (s: Step, dt: number): boolean => {
    switch (s.kind) {
      case "posture":
        if (!s.begun) {
          s.begun = true;
          if (blend.to !== POSES[s.posture]) setPosture(s.posture);
          posture = s.posture;
        }
        return !blending();
      case "pose":
        if (!s.begun) {
          s.begun = true;
          blendTo(s.pose, s.time);
        }
        return !blending();
      case "wait":
        s.time -= dt;
        return s.time <= 0;
      case "wag":
        wagUntil = clock + s.time;
        return true;
      case "act": {
        s.t = (s.t ?? 0) + dt;
        if (s.t >= s.time) {
          acting = null;
          gnawing = false;
          return true;
        }
        acting = { act: s.act, t: s.t, left: s.time - s.t };
        if (s.act === "chew") gnawing = true;
        if (s.act === "glance") tiltUntil = clock + 0.15;
        if (s.act === "dig" && clock >= speckDue && specks.length < 8) {
          // Dirt flies out behind it.
          speckDue = clock + between(0.1, 0.2);
          specks.push({
            x: x + facing * px(22),
            y: 2,
            vx: -facing * between(50, 140),
            vy: between(110, 240),
          });
        }
        return false;
      }
      case "go":
        if (!standUp()) return false;
        s.goal ??= clamp(
          typeof s.to === "function" ? s.to() : s.to,
          EDGE,
          width - EDGE,
        );
        if (!moveToward(s.goal, s.speed, s.runFrom, 14, dt)) return false;
        stop();
        return true;
      case "chase": {
        if (ball.state !== "loose") return false;
        if (!standUp()) return false;
        lookAtBall();
        const side = Math.abs(ball.x - x) < 8 ? facing : ball.x > x ? 1 : -1;
        const goal = clamp(ball.x - side * PICKUP_REACH, EDGE, width - EDGE);
        const settled =
          ball.y < 16 && Math.abs(ball.vx) < 90 && Math.abs(ball.vy) < 200;
        if (Math.abs(goal - x) < 2.5 && !turn) {
          if (facing !== side) {
            turnTo(side);
            return false;
          }
          if (!settled) {
            // Under a ball that is still bouncing: wait for it.
            relax(dt);
            wagUntil = clock + 0.3;
            return false;
          }
          stop();
          return true;
        }
        // After the ball it runs for anything more than a few steps.
        moveToward(goal, BRISK, 50, 44, dt, true);
        return false;
      }
      case "take": {
        const m = mouthPoint();
        if (
          ball.state !== "loose" ||
          Math.hypot(ball.x - m.x, ball.y - m.y) > 14
        ) {
          // It rolled off at the last moment. Go after it again.
          plan = [...pickUpSteps(), ...plan.slice(plan.indexOf(s) + 2)];
          blendTo(STAND, 0.2);
          return false;
        }
        ball.state = "carried";
        return true;
      }
      case "letGo": {
        const m = mouthPoint();
        ball.state = "loose";
        // Its nose can be past the edge of the screen. The ball never is.
        ball.x = clamp(m.x, BALL_RADIUS, width - BALL_RADIUS);
        ball.y = s.gently ? BALL_RADIUS : Math.max(BALL_RADIUS, m.y);
        ball.vx = s.gently ? 0 : facing * 42;
        ball.vy = 0;
        ball.still = !!s.gently;
        return true;
      }
      case "watch": {
        if (ball.state !== "dragged") return true;
        if (!staying && !standUp()) return false;
        relax(dt);
        wagUntil = clock + 0.3;
        lookAtBall();
        const dx = ball.x - x;
        if (!staying && Math.abs(dx) > 26) turnTo(dx > 0 ? 1 : -1);
        return false;
      }
    }
  };

  const follow = (dt: number) => {
    for (let i = 0; i < 8; i++) {
      const s = plan[0];
      if (!s) return;
      // Whatever is next waits until she has finished turning round.
      if (turn && s.kind !== "go" && s.kind !== "chase" && s.kind !== "watch")
        return;
      const done = run(s, dt);
      if (plan[0] !== s) continue;
      if (!done) return;
      plan.shift();
      if (plan.length === 0) {
        nextWag = clock + 1;
        // Told to do something, it holds it a while. Left standing about,
        // it soon finds somewhere to settle.
        nextIdea =
          clock +
          (!ownIdea
            ? between(16, 26)
            : posture === "stand"
              ? between(2.5, 6)
              : between(7, 15));
      }
    }
  };

  /** Picks something to do, the way a dog left alone will. */
  const haveAnIdea = () => {
    const lying = posture === "lie";
    const ballAbout = ball.state === "loose" && ball.still;
    const glance = (): Step[] => [{ kind: "act", act: "glance", time: 2.4 }];
    const settle = (to: Posture) => (): Step[] => [
      { kind: "posture", posture: to },
    ];
    const ideas: [string, number, () => Step[]][] = lying
      ? [
          ["chew", ballAbout ? 4 : 0, chewSteps],
          ["roll", 3, rollSteps],
          ["nap", 2.5, () => napSteps(between(35, 75))],
          ["glance", 1.5, glance],
          ["wander", 1.5, wanderSteps],
          ["dig", 0.8, digSteps],
        ]
      : [
          ["lie", 3, settle("lie")],
          ["sit", posture === "stand" ? 2.5 : 0, settle("sit")],
          ["chew", ballAbout ? 3.5 : 0, chewSteps],
          ["wander", 2, wanderSteps],
          ["dig", 1.5, digSteps],
          ["stretch", 1, stretchSteps],
          ["glance", 1, glance],
        ];
    // Not the same thing twice running.
    const fresh = ideas.filter(([name, weight]) => weight && name !== lastIdea);
    let roll = Math.random() * fresh.reduce((sum, idea) => sum + idea[1], 0);
    const idea = fresh.find((i) => (roll -= i[1]) < 0) ?? fresh[0];
    if (!idea) return;
    lastIdea = idea[0];
    setPlan(idea[2](), true);
  };

  /** What it gets up to when nobody has asked for anything. */
  const potter = (dt: number) => {
    if (turn) return;
    relax(dt);
    x = clamp(x, EDGE, Math.max(EDGE, width - EDGE));
    if (calm) return;
    if (sleeps(posture)) {
      // Wakes up, and has a stretch.
      if (clock > napUntil)
        setPlan([{ kind: "posture", posture: "lie" }, ...stretchSteps()], true);
      else if (posture === "sprawl" && !twitch && clock > nextTwitch) {
        // On her back, now and then a paw twitches, only just.
        twitch = { t: 0, leg: Math.floor(Math.random() * 4) };
        nextTwitch = clock + between(2.5, 6.5);
      }
      return;
    }
    if (clock > nextWag) {
      wagUntil = clock + between(1.3, 2.4);
      nextWag = clock + between(4.5, 9.5);
    }
    if (!staying && ball.state !== "dragged" && clock > nextIdea) haveAnIdea();
  };

  const home = () => Math.round(Math.min(width * 0.18, 220)) + span / 2;

  /** The ball has landed: it runs in, grabs it and shows it off. */
  const arrive = () => {
    waiting = false;
    visible = true;
    facing = 1;
    x = -span / 2 - 6;
    setPlan(
      [
        ...pickUpSteps(),
        { kind: "act", act: "shake", time: 1.3 },
        { kind: "pose", pose: DROP, time: 0.25 },
        { kind: "letGo" },
        { kind: "wait", time: 0.2 },
        { kind: "pose", pose: STAND, time: 0.3 },
        // Then a look round at whoever is watching.
        { kind: "act", act: "glance", time: 2.6 },
        { kind: "wag", time: 1.6 },
        { kind: "posture", posture: "lie" },
      ],
      true,
    );
  };

  /**
   * Starts things off. The ball drops from `drop` and the dog runs in when
   * it lands. `still` skips all that: the ball is already on the floor and
   * the dog is lying beside it.
   */
  const enter = (
    viewWidth: number,
    still: boolean,
    drop: { x: number; y: number },
  ) => {
    if (visible || waiting) return;
    calm = still;
    width = viewWidth;
    ball.state = "loose";
    ball.x = clamp(drop.x, BALL_RADIUS, width - BALL_RADIUS);
    ball.vx = 0;
    ball.vy = 0;
    if (still) {
      ball.y = BALL_RADIUS;
      ball.still = true;
      visible = true;
      facing = 1;
      x = clamp(ball.x - CARRY_REACH - 10, EDGE, Math.max(EDGE, width - EDGE));
      posture = "lie";
      pose = LIE;
      blend = { from: LIE, to: LIE, t: 1, time: 1, bow: 0, upright: false };
      return;
    }
    ball.y = Math.max(BALL_RADIUS, drop.y);
    ball.still = false;
    waiting = true;
  };

  const command = (c: Command, viewWidth: number) => {
    if (!visible) return;
    width = viewWidth;
    perkUntil = clock + 0.5;
    const ballAway =
      ball.state === "loose" && Math.abs(ball.x - mouthPoint().x) > 30;
    switch (c) {
      case "sit":
        setPlan(dropFirst([{ kind: "posture", posture: "sit" }]));
        break;
      case "down":
        setPlan(dropFirst([{ kind: "posture", posture: "lie" }]));
        break;
      case "stand":
        setPlan(dropFirst([{ kind: "posture", posture: "stand" }]));
        break;
      case "stay":
        staying = true;
        setPlan(sleeps(posture) ? [{ kind: "posture", posture: "lie" }] : []);
        break;
      case "free":
        staying = false;
        if (wantsFetch && ballAway) setPlan(fetchSteps());
        else {
          wagUntil = clock + 1.5;
          if (sleeps(posture)) setPlan([{ kind: "posture", posture: "lie" }]);
          else nextIdea = clock + between(3, 7);
        }
        wantsFetch = false;
        break;
      case "come": {
        staying = false;
        wantsFetch = false;
        const to = pointerX ?? home();
        setPlan([
          {
            kind: "go",
            to: () => to - (to >= x ? 1 : -1) * CARRY_REACH * 0.8,
            speed: BRISK,
            runFrom: 60,
          },
          ...dropFirst([]),
          { kind: "posture", posture: "sit" },
          { kind: "wag", time: 2 },
        ]);
        break;
      }
      case "fetch":
        staying = false;
        wantsFetch = false;
        if (ball.state === "loose") {
          throwX = clamp(pointerX ?? mouthPoint().x, EDGE, width - EDGE);
          setPlan(fetchSteps());
        }
        break;
      case "drop":
        if (ball.state === "carried")
          setPlan(
            dropFirst([
              {
                kind: "posture",
                posture: sleeps(posture) ? "lie" : posture,
              },
            ]),
          );
        break;
      case "good":
        wagUntil = clock + 2.6;
        if (sleeps(posture)) setPlan([{ kind: "posture", posture: "lie" }]);
        break;
      case "roll":
        setPlan(dropFirst(rollSteps()));
        break;
      case "dig":
        setPlan(dropFirst(digSteps()));
        break;
      case "sleep":
        setPlan(dropFirst(napSteps(between(60, 120))));
        break;
    }
  };

  /** A click or tap on the dog: it moves to its next posture. */
  const tap = () => {
    if (!visible) return;
    perkUntil = clock + 0.5;
    wagUntil = clock + 1.4;
    if (staying) {
      // With no keyboard, a tap is also how it is let off a stay.
      command("free", width);
      return;
    }
    // Something it was told to do is not interrupted by a pat.
    const busy = !ownIdea && plan.some((s) => s.kind !== "posture");
    if (busy) return;
    const next =
      posture === "stand" ? "lie" : posture === "sit" ? "stand" : "sit";
    setPlan(dropFirst([{ kind: "posture", posture: next }]));
  };

  const grab = () => {
    if (ball.state !== "loose" && !gnawing) return false;
    ball.state = "dragged";
    ball.still = false;
    ball.vx = 0;
    ball.vy = 0;
    perkUntil = clock + 0.5;
    setPlan([{ kind: "watch" }]);
    return true;
  };

  const drag = (toX: number, toY: number) => {
    if (ball.state !== "dragged") return;
    ball.x = clamp(toX, BALL_RADIUS, width - BALL_RADIUS);
    ball.y = Math.max(BALL_RADIUS, toY);
  };

  const release = (vx: number, vy: number) => {
    if (ball.state !== "dragged") return;
    ball.state = "loose";
    ball.vx = clamp(vx, -2800, 2800);
    ball.vy = clamp(vy, -2800, 2800);
    ball.still = false;
    throwX = clamp(ball.x, EDGE, width - EDGE);
    if (staying) {
      // Told to stay: it watches the ball go, and waits to be let off.
      wantsFetch = true;
      wagUntil = clock + 2;
      setPlan([]);
    } else setPlan(fetchSteps());
  };

  /** The small on-the-spot movements of whatever it is busy with. */
  const perform = (base: Pose): Pose => {
    if (!acting) return base;
    const { act, t, left } = acting;
    // Ease in and out of it.
    const e = smooth(t / 0.3) * smooth(left / 0.3);
    const body = { ...base.body };
    let feet = base.feet;
    if (act === "chew") {
      body.head +=
        e * (3.5 * Math.sin(TAU * 3.4 * t) + 2 * Math.sin(TAU * 0.7 * t));
      body.ear += e * 2 * Math.sin(TAU * 3.4 * t + 1);
      body.tail += e * 5 * Math.sin(TAU * 0.9 * t);
    } else if (act === "wiggle") {
      body.pitch += e * 3.2 * Math.sin(TAU * 1.5 * t);
      body.head += e * 7 * Math.sin(TAU * 1.1 * t + 0.5);
      body.tail += e * 16 * Math.sin(TAU * 3.6 * t);
      feet = feet.map((f, i) => {
        const kick = TAU * 2.1 * t + i * 1.9;
        return {
          ...f,
          dx: f.dx + e * 3.2 * Math.sin(kick),
          lift: f.lift + e * 1.6 * Math.sin(kick + 1.2),
        };
      });
    } else if (act === "shake") {
      // The ball in its teeth, head whipping from side to side.
      const whip = Math.sin(TAU * 6.2 * t);
      shaking = e * 46 * whip;
      body.head += e * 6;
      body.nod = (body.nod ?? 0) + e * 5 * Math.sin(TAU * 3.1 * t);
      body.ear += e * (8 + 13 * Math.abs(whip));
      body.x += e * 0.7 * whip;
      body.tail += e * 12 * Math.sin(TAU * 5 * t);
    } else if (act === "dig") {
      body.head += e * 3 * Math.sin(TAU * 2.3 * t);
      body.x += e * 0.5 * Math.sin(TAU * 4.6 * t);
      body.tail += e * 10 * Math.sin(TAU * 5 * t);
      feet = feet.map((f, i) => {
        if (i !== 1 && i !== 3) return f;
        // The front paws take turns: reach forward in the air, scrape back.
        const stroke = TAU * 4.6 * t + (i === 3 ? Math.PI : 0);
        const reach = Math.max(0, Math.cos(stroke));
        return {
          ...f,
          dx: f.dx + e * 7 * Math.sin(stroke),
          lift: f.lift + e * 2.6 * reach,
          paw: f.paw + e * 22 * reach,
        };
      });
    }
    return { feet, body };
  };

  const step = (elapsed: number, viewWidth: number): Frame => {
    // The clock keeps real time, so things planned for later still happen
    // after a pause. Movement uses a capped step so nothing jumps.
    clock += elapsed;
    width = viewWidth;
    const dt = Math.min(elapsed, 0.05);
    lookTarget = 0;
    const pointerMoved = pointerFresh;
    if (pointerFresh) pointerMovedAt = clock;
    pointerFresh = false;

    if (ball.state === "loose" || ball.state === "dragged")
      ball.x = clamp(
        ball.x,
        BALL_RADIUS,
        Math.max(BALL_RADIUS, width - BALL_RADIUS),
      );
    moveBall(dt);
    moveSpecks(dt);
    if (visible) {
      follow(dt);
      if (plan.length === 0) potter(dt);
      if (staying && ball.state === "loose" && !ball.still) lookAtBall();
    }

    const settled = blended(dt);
    const turned = turnStep(dt);
    if (turned)
      // Her feet are where they are planted. The rest eases into a walk.
      pose = {
        feet: turned.feet.map((f, i) => ({
          ...f,
          paw: lerp(settled.feet[i]!.paw, f.paw, turnW),
          tilt: lerp(settled.feet[i]!.tilt, f.tilt, turnW),
        })),
        body: mix(settled, turned, turnW).body,
      };
    else
      pose = gaitW > 0 ? mix(settled, gaitPose(gait, phase), gaitW) : settled;

    // Small extras on top: a wagging tail, pricked ears, a look at the ball.
    const ease = (now: number, on: boolean, rate: number) =>
      now + ((on ? 1 : 0) - now) * Math.min(1, dt * rate);
    wagAmp = ease(wagAmp, clock < wagUntil && gaitW < 0.5, 6);
    perkAmp = ease(perkAmp, clock < perkUntil, 10);
    tiltAmp = ease(tiltAmp, clock < tiltUntil && !turn, 7);
    look += (lookTarget - look) * Math.min(1, dt * 8);
    const beat = TAU * 4.5 * clock;
    const wag = wagAmp * (posture === "lie" || sleeps(posture) ? 0.55 : 1);
    shaking = 0;
    let acted = perform(pose);

    // Awake with nothing to do, she watches the pointer as it moves about:
    // head up or down toward it, and turned a little your way when it is
    // above her. Once it is well behind her she lets it go.
    const watching =
      visible &&
      !calm &&
      plan.length === 0 &&
      !turn &&
      gaitW === 0 &&
      !sleeps(posture) &&
      ball.state !== "dragged" &&
      pointerX !== null &&
      clock - pointerMovedAt < GAZE_FOR;
    if (watching && pointerX !== null) {
      const nose = mouthOf(pose.body, straight(facing));
      const eyesX = x + px(nose.x - CENTER_X) - facing * px(10);
      const eyesY = px(GROUND - nose.y) + px(6);
      const ahead = (pointerX - eyesX) * facing;
      const rise = Math.atan2(pointerY - eyesY, Math.max(50, Math.abs(ahead)));
      if (ahead < -GAZE_BEHIND) lostBehind = true;
      else if (ahead > -GAZE_AGAIN) lostBehind = false;
      if (lostBehind) gazeTo = { lead: 0, head: 0 };
      else {
        gazeTo = {
          lead: 38 * smooth((20 - ahead) / 55),
          head: -clamp(((rise * 180) / Math.PI) * 0.6, -12, 30),
        };
        // Something moving catches her ear.
        if (pointerMoved) perkUntil = Math.max(perkUntil, clock + 0.5);
      }
    } else gazeTo = { lead: 0, head: 0 };
    gaze.lead += (gazeTo.lead - gaze.lead) * Math.min(1, dt * 6);
    gaze.head += (gazeTo.head - gaze.head) * Math.min(1, dt * 7);

    // Standing straight, the head can still turn: watching the pointer, a
    // glance at you, or a shake. Not while she is going over, though: then
    // her head goes with the rest of her.
    const over = acted.body.roll ?? 0;
    const level = 1 - smooth(Math.min(over, 180 - over) / 20);
    if (!turn)
      view = {
        ...straight(facing),
        lead:
          (facing * Math.min(110, 40 * tiltAmp + gaze.lead) + shaking) * level,
      };
    if (twitch) {
      twitch.t += dt;
      const { t, leg } = twitch;
      if (t >= 0.55) twitch = null;
      else {
        const tremble = Math.sin((Math.PI * t) / 0.55) * 1.4;
        acted = {
          body: acted.body,
          feet: acted.feet.map((f, i) =>
            i === leg
              ? {
                  ...f,
                  dx: f.dx + tremble * Math.sin(TAU * 7 * t),
                  lift: f.lift + 0.7 * tremble * Math.sin(TAU * 7 * t + 1),
                  paw: f.paw + 6 * tremble * Math.sin(TAU * 7 * t + 2),
                }
              : f,
          ),
        };
      }
    }
    const shown: Pose = {
      feet: acted.feet,
      body: {
        ...acted.body,
        head: acted.body.head - 4 * perkAmp + look + gaze.head,
        ear: acted.body.ear + 9 * perkAmp,
        tail: acted.body.tail + wag * (6 + 13 * Math.sin(beat)),
        tailCurl: acted.body.tailCurl + wag * 3 * Math.sin(beat - 0.7),
      },
    };

    const mouth = mouthPoint(shown.body);
    if (ball.state === "carried") {
      ball.x = mouth.x;
      ball.y = mouth.y;
    }
    const asleep = sleeps(posture) && !blending() && plan.length === 0;

    const ballMoving =
      ball.state === "dragged" || (ball.state === "loose" && !ball.still);
    // Before the dog is in, only the falling ball needs drawing.
    const idle =
      !ballMoving &&
      (!visible ||
        (plan.length === 0 &&
          !blending() &&
          !turn &&
          gaitW === 0 &&
          !twitch &&
          specks.length === 0 &&
          clock >= wagUntil &&
          clock >= perkUntil &&
          clock >= tiltUntil &&
          wagAmp < 0.01 &&
          perkAmp < 0.01 &&
          tiltAmp < 0.01 &&
          Math.abs(look) < 0.05 &&
          Math.abs(gaze.lead - gazeTo.lead) < 0.4 &&
          Math.abs(gaze.head - gazeTo.head) < 0.25));

    // When to look in again while nothing is going on.
    let wakeIn = Infinity;
    if (visible && !calm) {
      if (sleeps(posture))
        wakeIn =
          Math.min(napUntil, posture === "sprawl" ? nextTwitch : Infinity) -
          clock;
      else {
        wakeIn = nextWag - clock;
        if (!staying) wakeIn = Math.min(wakeIn, nextIdea - clock);
      }
      // Once the pointer has been still a while she looks away again.
      if (watching)
        wakeIn = Math.min(wakeIn, pointerMovedAt + GAZE_FOR - clock);
      wakeIn = Math.max(0.05, wakeIn);
    }

    return {
      visible,
      x,
      view,
      pose: shown,
      ball: {
        visible: ball.state !== "hidden",
        x: ball.x,
        y: ball.y,
        loose: ball.state === "loose" || ball.state === "dragged" || gnawing,
      },
      // The z's rise from just above her head, wherever it is lying.
      sleeping: !asleep
        ? null
        : posture === "sprawl"
          ? { x: mouth.x - facing * px(2), y: mouth.y + px(9) }
          : { x: mouth.x - facing * px(13), y: mouth.y + px(15) },
      specks: specks.map((s) => ({ x: s.x, y: s.y })),
      idle,
      wakeIn,
    };
  };

  return {
    step,
    enter,
    command,
    tap,
    grab,
    drag,
    release,
    /** The pointer came near: it pricks its ears and looks up. */
    notice: () => {
      if (!visible) return;
      perkUntil = clock + 0.6;
      if (sleeps(posture) && plan.length === 0)
        setPlan([{ kind: "posture", posture: "lie" }]);
    },
    /** It heard something it does not know: it cocks its head at you. */
    puzzle: () => {
      if (!visible) return;
      perkUntil = clock + 0.9;
      tiltUntil = clock + 1.1;
      if (sleeps(posture) && plan.length === 0)
        setPlan([{ kind: "posture", posture: "lie" }]);
    },
    /**
     * Where the pointer is, across the screen and up from the bottom edge.
     * She watches it, and "come" brings her to it.
     */
    pointer: (atX: number, atY: number) => {
      pointerX = atX;
      pointerY = atY;
      pointerFresh = true;
    },
  };
};

export type Dog = ReturnType<typeof createDog>;
