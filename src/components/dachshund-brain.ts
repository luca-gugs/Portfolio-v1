/**
 * What the dog does: walking in, obeying commands, chasing the ball, and
 * amusing itself when left alone. No drawing and no DOM in here, so it can
 * be stepped and tested on its own.
 *
 * Distances are screen px along the bottom edge. Heights are px above it.
 */

import {
  BEG,
  BOW,
  CENTER_X,
  COWER,
  DIG,
  DROP,
  GNAW,
  GROUND,
  IS_HIND,
  LIE,
  PAW,
  PICKUP,
  POINT,
  REAR,
  ROLLED,
  RUN,
  SIT,
  SNIFF,
  SPLOOT,
  SPRAWL,
  STAND,
  STRETCH,
  TROT,
  TRUNK,
  TUG,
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
import { AT_CATCH, CATCH, leap } from "./honey-catch";

export type Command =
  | "sneeze"
  | "catch"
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
  | "sleep"
  | "paw"
  | "beg"
  | "spin"
  | "speak"
  | "dead"
  | "name"
  | "no"
  | "jump"
  | "stretch"
  | "bed"
  | "treat"
  | "zoom"
  | "sniff";

/** Everything the page needs to draw one moment. */
export type Frame = {
  visible: boolean;
  /** Screen x of the middle of the dog. */
  x: number;
  /** How far the whole of her is off the floor, in px: a jump, or her bed. */
  lift: number;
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
  /** A biscuit dropped for her, until she has eaten it. */
  treat: { x: number; y: number } | null;
  /** Her bed. Only one page has it, and she brings it in herself. */
  bed: {
    visible: boolean;
    /** Screen x of the middle of it. */
    x: number;
    /**
     * Tipped up by the end she has in her teeth, in degrees. Positive lifts
     * the right-hand end, negative the left.
     */
    tilt: number;
    /** Lying where it was left, so it can be picked up and moved. */
    loose: boolean;
  };
  /**
   * How many times she has barked, and where her mouth was at the last
   * one, so the page can mark each bark as it comes.
   */
  bark: { count: number; x: number; y: number; facing: number };
  /** Awake but lying or sitting quietly: she can be seen to breathe. */
  resting: boolean;
  /** Nothing is moving. Drawing can stop until `wakeIn` seconds or input. */
  idle: boolean;
  wakeIn: number;
};

type Posture = "stand" | "sit" | "lie" | "sprawl";
const sleeps = (p: Posture) => p === "sprawl";
/** Things it does on the spot, layered over a pose. */
type Act =
  | "sneeze"
  | "toss"
  | "catch"
  | "chew"
  | "wiggle"
  | "dig"
  | "glance"
  | "shake"
  | "shakeoff"
  | "yawn"
  | "bark"
  | "sniff"
  | "offer"
  | "beg"
  | "limp"
  | "thump"
  | "sorry"
  | "jump"
  | "eat"
  | "rub";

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
      /** Nose to the ground all the way, following a smell. */
      nose?: boolean;
      /** The spot may be off the edge of the screen. */
      free?: boolean;
      /** Back into view before turning when recalled at the edge. */
      backIn?: boolean;
      /** She does not stop there: it is only somewhere to run past. */
      through?: boolean;
      /** The spot can move while she is on her way, and she goes after it. */
      track?: boolean;
    }
  | { kind: "haul"; to: number; t?: number }
  | { kind: "face"; dir: number; begun?: boolean }
  | { kind: "circle" }
  | { kind: "turn"; hurry?: boolean; shape?: Shape; begun?: boolean }
  | { kind: "do"; what: () => void }
  | { kind: "chase" }
  | { kind: "intercept"; until: number; launched?: boolean }
  | { kind: "take" }
  | { kind: "letGo"; gently?: boolean }
  | {
      kind: "watch";
      mode: "stand" | "bow" | "rear" | "point";
      since: number;
      /** How long she has been reaching on this particular offer. */
      reach: number;
      hand: { x: number; y: number };
      high?: number;
    }
  | { kind: "wait"; time: number }
  | { kind: "wag"; time: number }
  | { kind: "act"; act: Act; time: number; t?: number; done?: number };

const POSES: Record<Posture, Pose> = {
  stand: STAND,
  sit: SIT,
  lie: LIE,
  sprawl: SPRAWL,
};

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

export const BALL_RADIUS = 3.5;
/** Her bed: how wide it is, and how far its cushion lifts her off the floor. */
export const BED_WIDE = 96;
const BED_LIFT = 3.5;
/** How far in from the end of the bed she takes hold of it. */
const BED_GRIP = BED_WIDE / 2 - 5;
/** An amble, a trot for when she has somewhere to be, and a flat-out run. */
const STROLL = 34;
const BRISK = 62;
const SPRINT = 195;
/** Following her nose, she goes slower still. */
const NOSING = 24;
/** At this many px/s and over she trots, and under it she walks. */
const TROT_FROM = 45;
const paceOf = (speed: number) => (speed >= TROT_FROM ? TROT : WALK);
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
/** Round and round where she stands, ending up where she began. */
const IN_A_CIRCLE: Shape = { pivot: TRUNK / 2, forward: 26 };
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

/** Barking: a moment to draw breath, and then one bark every so often. */
const BARK_LEAD = 0.12;
const BARK_EVERY = 0.4;

/** Flat on her back and not moving a muscle, for "play dead". */
const DEAD: Pose = { feet: SPRAWL.feet, body: { ...SPRAWL.body, head: 82 } };

/** Legs move a beat apart during a change of pose, not all at once. */
const LEG_ORDER = [0, 3, 2, 1];

/** Seconds to get from one posture to another. */
const postureTime = (from: Posture, to: Posture) => {
  // Onto her back and off it again is a roll.
  if (to === "sprawl") return 1;
  if (from === "sprawl") return 0.9;
  const pair = [from, to];
  if (pair.includes("lie")) return pair.includes("sit") ? 0.6 : 0.75;
  return 0.5;
};

/** Words the dog knows, with spaces removed. Longest match wins. */
const WORDS: Record<string, Command> = {
  sneeze: "sneeze",
  catch: "catch",
  toss: "catch",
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
  paw: "paw",
  shake: "paw",
  givepaw: "paw",
  highfive: "paw",
  beg: "beg",
  pretty: "beg",
  spin: "spin",
  twirl: "spin",
  turnaround: "spin",
  speak: "speak",
  bark: "speak",
  woof: "speak",
  playdead: "dead",
  bang: "dead",
  honey: "name",
  no: "no",
  baddog: "no",
  jump: "jump",
  hup: "jump",
  stretch: "stretch",
  bed: "bed",
  gotobed: "bed",
  place: "bed",
  kennel: "bed",
  sniff: "sniff",
  findit: "sniff",
  treat: "treat",
  cookie: "treat",
  biscuit: "treat",
  zoomies: "zoom",
  zoom: "zoom",
  run: "zoom",
};

/** How the words are offered back as you type, most useful first. */
export const PHRASES = [
  "sit",
  "sneeze",
  "catch",
  "stay",
  "stand",
  "down",
  "come",
  "fetch",
  "drop it",
  "roll over",
  "dig",
  "nap",
  "paw",
  "spin",
  "speak",
  "beg",
  "play dead",
  "bed",
  "treat",
  "jump",
  "zoomies",
  "sniff",
  "ok",
  "good girl",
  "good dog",
  "good boy",
  "honey",
  "stretch",
  "bark",
  "shake",
  "high five",
  "bad dog",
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
  const TUG_REACH = mouthAhead(TUG);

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
  /** The last of an act that was interrupted, as it fades out. */
  let cutShort: { act: Act; t: number; left: number; fade: number } | null =
    null;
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

  /**
   * Her bed. It starts out of sight off the left of the screen, and stays
   * there until she goes and drags it in.
   */
  const bed = {
    state: "down" as "down" | "hauled" | "held",
    x: -(BED_WIDE / 2 + span),
    tilt: 0,
    /** This page is the one with her bed on it. */
    here: true,
    /** You have picked it up with her on it, so she goes where it goes. */
    riding: false,
  };
  /** Hauling on something: leaning back, head low, in heaves. */
  let tugUntil = 0;
  let tugAmp = 0;
  let heave = 0;
  /** A biscuit dropped for her. */
  let treat: {
    x: number;
    y: number;
    vy: number;
    /** It has landed and is lying still. */
    down: boolean;
  } | null = null;
  /** Up on her toes, sure you are about to go somewhere. */
  let eagerUntil = 0;
  let eagerAmp = 0;
  /** Being stroked: how much lately, and when the last of it was. */
  let stroked = 0;
  let strokedAt = -Infinity;
  let petAmp = 0;
  /** The page asked for does not exist, and she is looking for it. */
  let lost = false;
  /** Late at night she is readier to sleep. */
  const hour = new Date().getHours();
  const night = hour >= 22 || hour < 6;

  let specks: { x: number; y: number; vx: number; vy: number }[] = [];
  let speckDue = 0;

  let wagUntil = 0;
  let wagAmp = 0;
  /** Where her tail is in its wag. It beats faster when she is worked up. */
  let wagPhase = 0;
  /** How worked up she is: set when something thrills her, and it fades. */
  let stirred = { at: -Infinity, by: 0 };
  /** Out of breath after a run, and how long she has been running. */
  let pantUntil = 0;
  let pantAmp = 0;
  let ran = 0;
  /** Nose to the ground. */
  let noseUntil = 0;
  let noseAmp = 0;
  /** Her body twisting along its length as she shakes herself off. */
  let sway = { front: 0, rear: 0 };
  /** Her floppy ear and the tip of her tail lag behind, and swing on. */
  const flop = { p: 0, v: 0, last: 0 };
  const whip = { p: 0, v: 0, last: 0 };
  /** How far off the floor she is, in px: in the air, or up on her bed. */
  let hopping = 0;
  let raised = 0;
  /** How many times she has barked, and where from. */
  let barks = 0;
  let barkAt = { x: 0, y: 0 };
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
  /**
   * Dreaming: a paw twitches in her sleep, and now and then she lets out a
   * small woof at whatever she is chasing.
   */
  let twitch: { t: number; leg: number; woof: boolean; said?: boolean } | null =
    null;
  let nextTwitch = 0;

  const thrill = () => stirred.by * Math.exp(-(clock - stirred.at) / 2.5);
  const excite = (by: number) => {
    stirred = { at: clock, by: Math.min(1, thrill() + by) };
  };

  /**
   * A loose part lags behind whatever carries it, then swings on past and
   * settles. `now` is where the thing carrying it has got to.
   */
  const trail = (
    part: { p: number; v: number; last: number },
    now: number,
    gain: number,
    dt: number,
  ) => {
    if (dt <= 0) return;
    const rate = clamp((now - part.last) / dt, -200, 200);
    part.last = now;
    part.v += ((rate * gain - part.p) * 220 - part.v * 15) * dt;
    part.p = clamp(part.p + part.v * dt, -16, 16);
  };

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
    shaped?: Shape,
  ) => {
    if (turn !== null || to === facing) return;
    const from = facing;
    const moving = gaitW > 0.5 && speed > 8 && moveDir === facing;
    const ahead = from === 1 ? width - x : x;
    const behind = from === 1 ? x : width - x;
    const shape =
      shaped ??
      (moving
        ? gait === RUN
          ? ON_THE_RUN
          : ON_THE_MOVE
        : ahead > 68
          ? FROM_A_STAND
          : behind > 52
            ? ON_THE_SPOT
            : ON_THE_FOREHAND);
    if (!moving) {
      // From a stand, the front foot on the inside of the turn leads off.
      speed = 0;
      gait = goal !== null ? paceOf(walk) : WALK;
      gaitW = 0;
      phase = wrap(gait.duty - gait.phases[from === 1 ? 3 : 1]);
      blendTo(STAND, 0.2);
    }
    const curve = curveOf(from, shape);
    turn = {
      to,
      originX: x,
      curve,
      c: 0,
      since: 0,
      // Asked to turn a circle, she gets on with it: no look round first.
      looks: !moving && !shaped,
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
    /** How fast she goes backwards, which is never fast. */
    back = 22,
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
      gait = backing ? WALK : away > runFrom ? RUN : paceOf(walkSpeed);
      phase = 0;
      if (!backing) {
        // Sets off on planted feet. Backing up is only ever a shuffle.
        strideOff(goal, walkSpeed);
        return false;
      }
    } else if (gait !== RUN && !backing && away > runFrom * 1.5) {
      // Far to go: break into a run.
      gait = RUN;
      phase = 0;
      strideOff(goal, walkSpeed);
      return false;
    } else if (gait === WALK && !backing && paceOf(walkSpeed) === TROT) {
      // Somewhere to be: she picks her walk up into a trot.
      if (away > 36) {
        gait = TROT;
        phase = 0;
        strideOff(goal, walkSpeed);
        return false;
      }
    }
    moveDir = dir;
    const running = gait === RUN;
    const top = running ? SPRINT : backing ? back : walkSpeed;
    // Slow down steadily over the last stretch. The legs follow distance,
    // so the steps slow with it.
    const room = running ? 56 : 24;
    const want = top * Math.max(0.15, Math.sqrt(Math.min(1, away / room)));
    speed = Math.min(
      want,
      speed + (running ? 620 : gait === TROT ? 240 : 160) * dt,
    );
    const move = Math.min(away, speed * dt);
    x += dir * move;
    phase += ((backing ? -1 : 1) * move) / px(strideOf(gait));
    gaitW = Math.min(1, gaitW + dt / 0.22);
    return away - move < 0.4;
  };

  // ------------------------------------------------------------- ball

  const mouthPoint = (body = pose.body) => {
    const m = mouthOf(body, view);
    return { x: x + px(m.x - CENTER_X), y: px(GROUND - m.y) + raised };
  };

  const moveBall = (dt: number) => {
    if (ball.state !== "loose" || ball.still) return;
    // Use the same parabola that she uses to judge an incoming throw.
    ball.x += ball.vx * dt;
    ball.y += (ball.vy - 0.5 * GRAVITY * dt) * dt;
    ball.vy -= GRAVITY * dt;
    const right = width - BALL_RADIUS;
    if (ball.x < BALL_RADIUS) {
      ball.x = BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.6;
    } else if (ball.x > right) {
      ball.x = right;
      ball.vx = -Math.abs(ball.vx) * 0.6;
    }
    if (ball.y <= BALL_RADIUS) {
      // Rewind to contact before applying restitution. Counting the time
      // below the floor as part of the fall adds energy on slow frames.
      const impact = Math.sqrt(
        Math.max(0, ball.vy ** 2 + 2 * GRAVITY * (ball.y - BALL_RADIUS)),
      );
      const after = clamp((-ball.vy - impact) / GRAVITY, 0, dt);
      ball.y = BALL_RADIUS;
      if (waiting) arrive();
      if (impact > 90) {
        ball.vy = impact * 0.55 - GRAVITY * after;
        ball.y += (ball.vy + 0.5 * GRAVITY * after) * after;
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

  const reach = mouthOf(AT_CATCH);
  const catchPoint = () => ({
    x: x + facing * px(reach.x - CENTER_X),
    y: px(GROUND - reach.y) + CATCH.height + onBed(),
  });

  // Solve for the descending crossing of her reach. A fast passing ball
  // or one that will hit a wall first is better chased on foot.
  const timeToCatch = () => {
    if (
      turn !== null ||
      posture !== "stand" ||
      gaitW > 0 ||
      Math.abs(ball.vx) > 360
    )
      return null;
    const target = catchPoint();
    const disc = ball.vy ** 2 + 2 * GRAVITY * (ball.y - target.y);
    if (disc <= 0) return null;
    const time = (ball.vy + Math.sqrt(disc)) / GRAVITY;
    const at = ball.x + time * ball.vx;
    return time >= CATCH.flight &&
      time < 1.3 &&
      at >= BALL_RADIUS &&
      at <= width - BALL_RADIUS &&
      Math.abs(at - target.x) <= 7
      ? time
      : null;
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

  // -------------------------------------------------------------- bed

  /** Her bed is on this page, and has been brought in. */
  const bedIn = () => bed.here && bed.x > BED_WIDE / 2;
  /** How far her bed is holding her up off the floor, in px. */
  const onBed = () =>
    bed.here && bed.state !== "hauled"
      ? BED_LIFT * smooth((54 - Math.abs(x - bed.x)) / 32)
      : 0;
  // The cushion lifts her even at the edge. Leave room for both ends of
  // her silhouette before she settles down for a nap.
  const inBed = () =>
    bedIn() &&
    posture !== "stand" &&
    Math.abs(x - bed.x) <= (BED_WIDE - span) / 2;
  /** The furthest either way that the middle of her bed can go. */
  const bedRoom = (at: number) =>
    clamp(
      at,
      BED_WIDE / 2 + 4,
      Math.max(BED_WIDE / 2 + 4, width - BED_WIDE / 2 - 4),
    );
  /** Where she puts it: toward the left, out of the way of the page. */
  const bedSpot = () => bedRoom(Math.round(Math.min(width * 0.16, 190)));

  /** Onto her bed, round and round, and down. */
  const intoBedSteps = (): Step[] => [
    { kind: "posture", posture: "stand" },
    // If it is moved while she is on her way, she goes to where it is now.
    { kind: "go", to: () => bed.x, speed: STROLL, runFrom: 260, track: true },
    { kind: "circle" },
    { kind: "posture", posture: "lie" },
  ];

  /** Goes and gets her bed, wherever it has got to, and drags it home. */
  const fetchBedSteps = (): Step[] => [
    { kind: "posture", posture: "stand" },
    // Round to the near end of it, which may be out of sight.
    {
      kind: "go",
      to: () => bed.x + BED_GRIP + TUG_REACH,
      speed: BRISK,
      runFrom: 240,
      free: true,
    },
    { kind: "face", dir: -1 },
    { kind: "pose", pose: TUG, time: 0.35 },
    { kind: "wait", time: 0.7 },
    {
      kind: "do",
      what: () => {
        bed.state = "hauled";
      },
    },
    // Back she comes, rump first, with it in her teeth.
    { kind: "haul", to: bedSpot() + BED_GRIP + TUG_REACH },
    {
      kind: "do",
      what: () => {
        bed.state = "down";
      },
    },
    { kind: "wait", time: 0.4 },
    { kind: "wag", time: 1.4 },
    ...intoBedSteps(),
  ];

  const moveTreat = (dt: number) => {
    if (!treat || treat.down) return;
    treat.vy -= GRAVITY * dt;
    treat.y += treat.vy * dt;
    if (treat.y > 2) return;
    treat.y = 2;
    // One small bounce, and it lies where it fell.
    if (treat.vy < -160) treat.vy = -treat.vy * 0.28;
    else treat.down = true;
  };

  // ------------------------------------------------------------- plan

  /** Goes to the ball and picks it up. */
  const pickUpSteps = (): Step[] => [
    { kind: "chase" },
    { kind: "pose", pose: PICKUP, time: 0.2 },
    { kind: "take" },
    { kind: "pose", pose: STAND, time: 0.22 },
  ];

  const fetchSteps = (intercept: number | null = null): Step[] => [
    ...(intercept === null
      ? pickUpSteps()
      : [{ kind: "intercept", until: intercept } as const]),
    // Bring it back to where it was thrown from.
    {
      kind: "go",
      to: () => throwX - (throwX >= x ? 1 : -1) * CARRY_REACH,
      speed: BRISK,
      runFrom: 170,
    },
    { kind: "pose", pose: DROP, time: 0.25 },
    { kind: "letGo" },
    { kind: "wait", time: 0.15 },
    { kind: "posture", posture: "sit" },
    { kind: "wag", time: 3 },
  ];

  /**
   * Puts the ball down before doing something that needs her mouth. On her
   * feet she lowers her head to do it. Sitting or lying she just lets it
   * fall.
   */
  const dropFirst = (steps: Step[]): Step[] =>
    ball.state !== "carried"
      ? steps
      : posture === "stand"
        ? [
            { kind: "pose", pose: DROP, time: 0.22 },
            { kind: "letGo" },
            ...steps,
          ]
        : [{ kind: "letGo" }, ...steps];

  // Things it does off its own bat, and when told to.
  const sneeze = (): Step => ({ kind: "act", act: "sneeze", time: 1.65 });

  const tossSteps = (): Step[] => [
    ...(ball.state === "carried" ? [] : pickUpSteps()),
    { kind: "posture", posture: "stand" },
    { kind: "act", act: "toss", time: 0.46 },
    {
      kind: "do",
      what: () => {
        const target = catchPoint();
        look = -24;
        ball.state = "loose";
        ball.still = false;
        ball.vx = (target.x - ball.x) / CATCH.toss;
        ball.vy = (target.y - ball.y) / CATCH.toss + (GRAVITY * CATCH.toss) / 2;
      },
    },
    { kind: "intercept", until: CATCH.toss, launched: true },
    { kind: "wag", time: 2 },
    { kind: "wait", time: 0.48 },
    { kind: "pose", pose: DROP, time: 0.3 },
    { kind: "letGo" },
    { kind: "pose", pose: BOW, time: 0.32 },
    { kind: "wait", time: 1 },
    { kind: "pose", pose: STAND, time: 0.4 },
  ];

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
    // And a good sniff at whatever she has turned up.
    { kind: "pose", pose: SNIFF, time: 0.35 },
    { kind: "act", act: "sniff", time: between(0.8, 1.4) },
    { kind: "pose", pose: STAND, time: 0.4 },
    { kind: "wag", time: 1.5 },
  ];
  const yawn = (): Step => ({ kind: "act", act: "yawn", time: 1.9 });
  const shakeOff = (): Step[] => [
    { kind: "posture", posture: "stand" },
    { kind: "act", act: "shakeoff", time: 1.3 },
  ];
  /** Off after a smell, nose down, stopping to look into it. */
  const sniffSteps = (): Step[] => {
    // Somewhere a little way off from wherever she is by then, whichever
    // way there is room.
    const off = (lo: number, hi: number) => () => {
      const reach = between(lo, hi) * (Math.random() < 0.5 ? -1 : 1);
      const to = x + reach;
      return to < EDGE + 20 || to > width - EDGE - 20 ? x - reach : to;
    };
    const nosing = (to: () => number): Step[] => [
      { kind: "go", to, speed: NOSING, runFrom: Infinity, nose: true },
      { kind: "pose", pose: SNIFF, time: 0.3 },
      { kind: "act", act: "sniff", time: between(1, 2.2) },
    ];
    return [
      ...nosing(off(50, 150)),
      ...(Math.random() < 0.5 ? nosing(off(20, 60)) : []),
      { kind: "pose", pose: STAND, time: 0.4 },
      ...(Math.random() < 0.16 ? [sneeze()] : []),
    ];
  };
  /** Over to the biscuit, a sniff, and it is gone. */
  const eatSteps = (): Step[] => [
    { kind: "posture", posture: "stand" },
    {
      kind: "go",
      to: () => (treat ? treat.x - (treat.x >= x ? 1 : -1) * PICKUP_REACH : x),
      speed: BRISK,
      runFrom: 140,
    },
    { kind: "pose", pose: PICKUP, time: 0.2 },
    { kind: "act", act: "eat", time: 1.5 },
    { kind: "pose", pose: STAND, time: 0.3 },
    // And she sits and looks at you, in case there is another.
    { kind: "posture", posture: "sit" },
    { kind: "wag", time: 2.6 },
  ];
  /** A mad dash from one side of the screen to the other and back. */
  const zoomSteps = (): Step[] => {
    const margin = 110;
    // No room to run: she spins on the spot instead.
    if (width < 2 * margin + 180)
      return [...spinSteps(), ...spinSteps(), { kind: "wag", time: 1.6 }];
    const far = x < width / 2 ? width - margin : margin;
    const dash = (to: number, through = true): Step => ({
      kind: "go",
      to,
      speed: BRISK,
      runFrom: 0,
      through,
    });
    return [
      { kind: "posture", posture: "stand" },
      { kind: "pose", pose: BOW, time: 0.25 },
      { kind: "wait", time: 0.3 },
      dash(far),
      dash(width - far),
      dash(far),
      dash(clamp(width / 2 + between(-80, 80), margin, width - margin), false),
      { kind: "pose", pose: BOW, time: 0.25 },
      { kind: "wag", time: 2 },
      { kind: "wait", time: 0.7 },
      { kind: "pose", pose: STAND, time: 0.3 },
    ];
  };
  /** Brings you the ball, drops it at your feet and bows: play with me. */
  const askSteps = (): Step[] => [
    ...(ball.state === "carried" ? [] : pickUpSteps()),
    {
      kind: "go",
      to: () => {
        const to = clamp(pointerX ?? x, EDGE, width - EDGE);
        return to - (to >= x ? 1 : -1) * CARRY_REACH;
      },
      speed: BRISK,
      runFrom: 160,
    },
    { kind: "pose", pose: DROP, time: 0.25 },
    { kind: "letGo" },
    { kind: "wait", time: 0.15 },
    { kind: "pose", pose: BOW, time: 0.3 },
    { kind: "wag", time: 2.6 },
    { kind: "wait", time: 1.8 },
    { kind: "pose", pose: STAND, time: 0.3 },
  ];
  /** Turns right round on the spot, and round again. */
  const spinSteps = (): Step[] => [
    { kind: "posture", posture: "stand" },
    { kind: "turn", hurry: true },
    { kind: "turn", hurry: true },
  ];
  const napSteps = (seconds: number): Step[] => {
    napUntil = clock + seconds;
    nextTwitch = clock + between(5, 9);
    return [
      // In her bed, if it is here and she is not in it already.
      ...(bedIn() && !inBed()
        ? intoBedSteps()
        : [{ kind: "posture", posture: "lie" } as const]),
      { kind: "posture", posture: "sprawl" },
    ];
  };
  const chewSteps = (): Step[] => [
    ...(ball.state === "carried" ? [] : pickUpSteps()),
    // Now and then she takes it to her bed to chew.
    ...(bedIn() && Math.random() < 0.5
      ? [
          {
            kind: "go",
            to: () => bed.x,
            speed: STROLL,
            runFrom: 260,
          } as const,
        ]
      : []),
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
    // Whatever she is off to do, she lets go of her bed first.
    if (bed.state === "hauled") bed.state = "down";
    // Part of the way round a turn, she finishes it and stops there.
    if (turn) turn.goal = null;
    // Out of sight off the edge on some errand, she comes back into view
    // before she does anything she has been asked to.
    const inView = clamp(x, EDGE, Math.max(EDGE, width - EDGE));
    const leads = steps[0]?.kind;
    if (
      visible &&
      !own &&
      inView !== x &&
      leads !== "go" &&
      leads !== "chase"
    ) {
      // Still running out to collect her bed? Brake before turning so
      // the sweep of the turn doesn't take her the rest of the way off.
      const backIn = (inView - x) * facing < 0;
      if (backIn) stop();
      steps.unshift({
        backIn,
        kind: "go",
        to: inView + (x < inView ? 24 : -24),
        speed: BRISK,
        runFrom: 200,
      });
    }
    const first = steps[0]?.kind;
    if (first !== "go" && first !== "chase") stop();
    // Cut short in the middle of something, she eases out of it.
    if (acting) cutShort = { ...acting, fade: 1 };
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
        if (s.act === "sniff") noseUntil = clock + 0.25;
        // The biscuit goes at the first bite.
        if (s.act === "eat" && s.t > 0.3) treat = null;
        // A belly rub lasts for as long as the hand keeps going.
        if (s.act === "rub" && s.t > 1.2 && clock - strokedAt > 1.6)
          s.time = Math.min(s.time, s.t + 0.3);
        if (s.act === "bark" && s.t >= BARK_LEAD && s.time - s.t > 0.15) {
          // Each bark is counted as it comes, so the page can mark it.
          const due = Math.floor((s.t - BARK_LEAD) / BARK_EVERY) + 1;
          if (due > (s.done ?? 0)) {
            s.done = due;
            barks += 1;
            barkAt = mouthPoint();
          }
        }
        if (
          s.act === "dig" &&
          clock >= speckDue &&
          specks.length < 8 &&
          onBed() === 0
        ) {
          // Dirt flies out behind it. Not from her bed: there she is only
          // scratching it into shape.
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
        if (s.goal === undefined || s.track) {
          const to = typeof s.to === "function" ? s.to() : s.to;
          s.goal = s.free ? to : clamp(to, EDGE, width - EDGE);
        }
        if (s.nose) noseUntil = clock + 0.25;
        if (s.through) {
          moveToward(s.goal, s.speed, s.runFrom, 14, dt);
          return !turn && Math.abs(s.goal - x) < 40;
        }
        if (
          !moveToward(
            s.goal,
            s.speed,
            s.runFrom,
            s.backIn ? span * 1.5 : 14,
            dt,
          )
        )
          return false;
        stop();
        return true;
      case "turn":
        if (!s.begun) {
          if (!standUp()) return false;
          s.begun = true;
          turnTo(-facing, null, STROLL, !!s.hurry, s.shape ?? IN_A_CIRCLE);
        }
        return !turn;
      case "do":
        s.what();
        return true;
      case "face":
        if (facing === s.dir) return true;
        if (!s.begun) {
          if (!standUp()) return false;
          s.begun = true;
          turnTo(s.dir);
        }
        return !turn;
      case "circle": {
        // Round once or more before she settles, to end up facing the page.
        const turns = facing === 1 ? 2 : Math.random() < 0.4 ? 3 : 1;
        plan.splice(
          0,
          1,
          ...Array.from({ length: turns }, (): Step => ({ kind: "turn" })),
        );
        return false;
      }
      case "haul": {
        // Backwards, in heaves: a pull, and a moment to get a fresh grip.
        s.t = (s.t ?? 0) + dt;
        tugUntil = clock + 0.25;
        heave = 0.5 - 0.5 * Math.cos(TAU * 0.85 * s.t);
        const there = moveToward(
          s.to,
          STROLL,
          Infinity,
          Infinity,
          dt,
          false,
          20 + 42 * heave,
        );
        if (!there) return false;
        stop();
        return true;
      }
      case "intercept": {
        if (s.launched) s.launched = false;
        else s.until -= dt;
        if (s.until > 0) lookAtBall();
        if (s.until > CATCH.lead) return false;
        if (s.until < -CATCH.settle) {
          acting = null;
          if (ball.state === "carried") return true;
          // A resize or a deflection can foil even a well-timed leap.
          plan.splice(0, 1, ...pickUpSteps());
          return false;
        }
        acting = { act: "catch", t: -s.until, left: CATCH.settle + s.until };
        return false;
      }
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
        // The hand moving renews her interest. A still hand gets a
        // moment of anticipation, then she plants her feet and waits.
        if (Math.hypot(ball.x - s.hand.x, ball.y - s.hand.y) > 18) {
          s.hand = { x: ball.x, y: ball.y };
          s.reach = 0;
          wagUntil = clock + 0.7;
          excite(0.12);
        }
        if (s.mode !== "stand") s.reach += dt;
        const dx = ball.x - x;
        const ahead = dx * facing;
        // Wait out a throwing gesture. If the hand stays high, line up
        // her muzzle with the ball. Leave some slack for a shaky hand.
        s.high = ball.y > 90 && !calm && !staying ? (s.high ?? 0) + dt : 0;
        const aim = clamp(x + ball.x - catchPoint().x, EDGE, width - EDGE);
        const lineUp =
          s.high > 0.36 &&
          ahead >= -15 &&
          Math.abs(aim - x) > (gaitW > 0 ? 1 : 5);
        // If she could almost reach it she tries once. A higher ball
        // gets just the front paw. She needs her hind legs for takeoff.
        let want: typeof s.mode = "stand";
        if (!staying && !calm && posture === "stand" && !lineUp) {
          if (ahead > 8 && ahead < 42 && ball.y > 58) {
            if (ball.y <= 90 && s.reach < 0.8) want = "rear";
            if (ball.y > 90 && s.reach < 1.05) want = "point";
          } else if (ahead > 34 && ahead < 170 && ball.y < 26 && s.reach < 1.45)
            want = "bow";
        }
        s.since = want === s.mode ? 0 : s.since + dt;
        if (s.since > 0.18 && !blending() && !turn && gaitW === 0) {
          const poses = { rear: REAR, bow: BOW, point: POINT, stand: STAND };
          const duration = want === "rear" || s.mode === "rear" ? 0.4 : 0.28;
          s.mode = want;
          s.since = 0;
          blendTo(poses[want], duration);
        }
        lookAtBall();
        if (s.mode !== "stand") return false;
        if (!staying && !standUp()) return false;
        if (lineUp) {
          moveToward(aim, BRISK, 150, 50, dt, true);
          return false;
        }
        // Off the edge of the screen on some errand, she comes back for it.
        const inView = clamp(x, EDGE, Math.max(EDGE, width - EDGE));
        if (!staying && inView !== x) {
          moveToward(inView, BRISK, 200, 14, dt);
          return false;
        }
        relax(dt);
        if (!staying && ahead < -15) turnTo(dx > 0 ? 1 : -1);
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
        // With no bed yet she does not lie about for long before she
        // thinks of fetching it.
        if (ownIdea && bed.here && !bedIn())
          nextIdea = Math.min(nextIdea, clock + between(3.5, 6));
      }
    }
  };

  /** Picks something to do, the way a dog left alone will. */
  const haveAnIdea = () => {
    const lying = posture === "lie";
    // The ball is hers to do something with: lying about, or in her mouth.
    const ballAbout =
      (ball.state === "loose" && ball.still) || ball.state === "carried";
    const glance = (): Step[] => [{ kind: "act", act: "glance", time: 2.4 }];
    // Once she has had a lie down, the first thing she thinks of is her bed.
    if (bed.here && !bedIn()) {
      lastIdea = "bed";
      setPlan(dropFirst(fetchBedSteps()), true);
      return;
    }
    // A biscuit still lying about does not lie about for long.
    if (treat?.down) {
      lastIdea = "eat";
      setPlan(dropFirst(eatSteps()), true);
      return;
    }
    // Somebody is about: the pointer has moved in the last little while.
    const company = pointerX !== null && clock - pointerMovedAt < 25;
    // Close by her bed, she gets right into it and does not lie half on it.
    const away = Math.abs(x - bed.x);
    const byBed = bedIn() && away > 20 && away < 84;
    const settle = (to: Posture) => (): Step[] => [
      ...(byBed
        ? [
            {
              kind: "go",
              to: () => bed.x,
              speed: STROLL,
              runFrom: Infinity,
            } as const,
          ]
        : []),
      { kind: "posture", posture: to },
    ];
    const hold = (held: Pose, time: number) => (): Step[] => [
      { kind: "posture", posture: "lie" },
      { kind: "pose", pose: held, time },
    ];
    const ideas: [string, number, () => Step[]][] = lying
      ? [
          ["chew", ballAbout ? 4 : 0, chewSteps],
          ["roll", 2.5, () => [...rollSteps(), ...shakeOff()]],
          ["nap", night ? 5 : 2.5, () => napSteps(between(35, 75))],
          ["ask", ballAbout && company ? 1.6 : 0, askSteps],
          ["glance", 1.5, glance],
          ["sploot", 1.2, hold(SPLOOT, 0.8)],
          ["yawn", 1.2, () => [yawn()]],
          ["wander", 1.2, wanderSteps],
          ["sniff", lost ? 7 : 1.2, sniffSteps],
          ["dig", lost ? 5 : 0.6, digSteps],
        ]
      : [
          ["lie", 3, settle("lie")],
          ["sit", posture === "stand" ? 2.5 : 0, settle("sit")],
          ["chew", ballAbout ? 3.5 : 0, chewSteps],
          ["ask", ballAbout && company ? 2 : 0, askSteps],
          ["zoom", thrill() > 0.25 ? 1.2 : 0.15, zoomSteps],
          ["sniff", lost ? 7 : 2, sniffSteps],
          ["wander", 1.5, wanderSteps],
          ["dig", lost ? 5 : 1.2, digSteps],
          ["stretch", 1, stretchSteps],
          ["glance", 1, glance],
          ["shake", 0.8, shakeOff],
          ["yawn", 0.8, () => [yawn()]],
        ];
    // Not the same thing twice running.
    const fresh = ideas.filter(([name, weight]) => weight && name !== lastIdea);
    let roll = Math.random() * fresh.reduce((sum, idea) => sum + idea[1], 0);
    const idea = fresh.find((i) => (roll -= i[1]) < 0) ?? fresh[0];
    if (!idea) return;
    lastIdea = idea[0];
    // Chewing it and bringing it to you are things she does with the ball.
    // For anything else she puts it down first.
    const keeps = idea[0] === "chew" || idea[0] === "ask";
    setPlan(keeps ? idea[2]() : dropFirst(idea[2]()), true);
  };

  /** What it gets up to when nobody has asked for anything. */
  const potter = (dt: number) => {
    if (turn) return;
    relax(dt);
    x = clamp(x, EDGE, Math.max(EDGE, width - EDGE));
    if (calm) return;
    if (sleeps(posture)) {
      // Wakes up, yawns, has a stretch and shakes herself down.
      if (clock > napUntil)
        setPlan(
          [
            { kind: "posture", posture: "lie" },
            yawn(),
            ...stretchSteps(),
            ...shakeOff(),
          ],
          true,
        );
      else if (!twitch && clock > nextTwitch) {
        // A dreaming paw twitches and sometimes she gives a little woof.
        twitch = {
          t: 0,
          leg: Math.floor(Math.random() * 4),
          woof: Math.random() < 0.3,
        };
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

  /** Where she takes herself when told to come and nobody is pointing. */
  const home = () =>
    bedIn()
      ? Math.min(bed.x + BED_WIDE / 2 + span / 2 + 8, width - EDGE)
      : Math.round(Math.min(width * 0.18, 220)) + span / 2;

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
        // On a page that is not there she has a look for it. Otherwise she
        // lies down by her ball.
        ...(lost
          ? [...sniffSteps(), ...digSteps()]
          : [{ kind: "posture", posture: "lie" } as const]),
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
      case "sneeze":
        setPlan(dropFirst([{ kind: "posture", posture: "stand" }, sneeze()]));
        break;
      case "catch":
        if (ball.state === "loose" || ball.state === "carried") {
          staying = false;
          wantsFetch = false;
          excite(0.65);
          setPlan(tossSteps());
        }
        break;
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
            runFrom: 170,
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
        excite(0.7);
        if (sleeps(posture)) setPlan([{ kind: "posture", posture: "lie" }]);
        break;
      case "name":
        // Her name: she looks round at you, and her tail goes.
        excite(0.45);
        wagUntil = clock + 2.4;
        tiltUntil = clock + 1.6;
        perkUntil = clock + 1.2;
        if (sleeps(posture)) setPlan([{ kind: "posture", posture: "lie" }]);
        break;
      case "paw":
        setPlan(
          dropFirst([
            { kind: "posture", posture: "sit" },
            { kind: "pose", pose: PAW, time: 0.35 },
            { kind: "act", act: "offer", time: 2.6 },
            { kind: "pose", pose: SIT, time: 0.35 },
            { kind: "wag", time: 1.6 },
          ]),
        );
        break;
      case "beg":
        setPlan(
          dropFirst([
            { kind: "posture", posture: "sit" },
            { kind: "pose", pose: BEG, time: 0.5 },
            { kind: "act", act: "beg", time: 3.2 },
            { kind: "pose", pose: SIT, time: 0.45 },
            { kind: "wag", time: 1.6 },
          ]),
        );
        break;
      case "spin":
        setPlan(dropFirst([...spinSteps(), { kind: "wag", time: 1.6 }]));
        break;
      case "speak":
        excite(0.5);
        setPlan(
          dropFirst([
            ...(sleeps(posture)
              ? [{ kind: "posture", posture: "lie" } as const]
              : []),
            {
              kind: "act",
              act: "bark",
              time: BARK_LEAD + BARK_EVERY * (Math.random() < 0.5 ? 2 : 3),
            },
            { kind: "wag", time: 1.4 },
          ]),
        );
        break;
      case "dead":
        setPlan(
          dropFirst([
            { kind: "posture", posture: "lie" },
            { kind: "pose", pose: DEAD, time: 0.75 },
            { kind: "act", act: "limp", time: 2.6 },
            // Her tail gives her away.
            { kind: "act", act: "thump", time: 1.2 },
            { kind: "pose", pose: LIE, time: 0.8 },
            { kind: "wag", time: 1.5 },
          ]),
        );
        break;
      case "no":
        // Told off: whatever she was at stops, and she looks sorry.
        wantsFetch = false;
        stirred = { at: clock, by: 0 };
        wagUntil = clock;
        setPlan(
          posture === "stand"
            ? dropFirst([
                { kind: "pose", pose: COWER, time: 0.35 },
                { kind: "wait", time: 1.5 },
                { kind: "pose", pose: STAND, time: 0.5 },
              ])
            : [
                ...(sleeps(posture)
                  ? [{ kind: "posture", posture: "lie" } as const]
                  : []),
                { kind: "act", act: "sorry", time: 2.4 },
              ],
        );
        break;
      case "jump":
        excite(0.3);
        setPlan(
          dropFirst([
            { kind: "posture", posture: "stand" },
            { kind: "act", act: "jump", time: 0.95 },
            { kind: "wag", time: 1.2 },
          ]),
        );
        break;
      case "stretch":
        setPlan(dropFirst([...stretchSteps(), yawn()]));
        break;
      case "treat": {
        staying = false;
        excite(0.6);
        // It drops from your hand, or just in front of her nose.
        const pointing = pointerX !== null && clock - pointerMovedAt < 30;
        treat = {
          x: clamp(
            pointing && pointerX !== null ? pointerX : x + facing * 64,
            6,
            width - 6,
          ),
          y: pointing ? clamp(pointerY, 40, 420) : 120,
          vy: 0,
          down: false,
        };
        setPlan(dropFirst(eatSteps()));
        break;
      }
      case "sniff":
        staying = false;
        setPlan(dropFirst(sniffSteps()));
        break;
      case "zoom":
        staying = false;
        excite(0.8);
        setPlan(dropFirst(zoomSteps()));
        break;
      case "bed":
        staying = false;
        // Where there is no bed she makes do with the floor.
        if (!bed.here) setPlan(dropFirst(napSteps(between(60, 120))));
        else if (!bedIn()) setPlan(dropFirst(fetchBedSteps()));
        else if (inBed()) setPlan([{ kind: "posture", posture: "lie" }]);
        else setPlan(dropFirst(intoBedSteps()));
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
    if (!visible || (ball.state !== "loose" && !gnawing)) return false;
    ball.state = "dragged";
    ball.still = false;
    ball.vx = 0;
    ball.vy = 0;
    perkUntil = clock + 0.5;
    wagUntil = clock + 0.85;
    excite(0.4);
    setPlan([
      {
        kind: "watch",
        mode: "stand",
        since: 0,
        reach: 0,
        hand: { x: ball.x, y: ball.y },
      },
    ]);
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
    } else {
      const intercept = calm ? null : timeToCatch();
      if (intercept !== null) {
        // She may still be up on her hind legs watching the hand.
        blendTo(STAND, Math.min(0.25, intercept * 0.85));
        excite(0.65);
      }
      setPlan(fetchSteps(intercept));
    }
  };

  /** The small on-the-spot movements of whatever it is busy with. */
  const perform = (base: Pose): Pose => {
    const doing = acting ?? cutShort;
    if (!doing) return base;
    const { act, t, left } = doing;
    // Ease in and out of it.
    const e = smooth(t / 0.3) * smooth(left / 0.3);
    const body = { ...base.body };
    let feet = base.feet;
    if (act === "sneeze") {
      // Two little hitches of the nose. The ears follow the head a
      // fraction late and the shoulders catch her weight on the way down.
      const pulse = (start: number, peak: number, end: number) =>
        smooth((t - start) / (peak - start)) * smooth((end - t) / (end - peak));
      const sniff = pulse(0.05, 0.19, 0.33) + 0.65 * pulse(0.34, 0.43, 0.58);
      const breath = pulse(0.46, 0.88, 1.02);
      const snap = pulse(0.88, 1.01, 1.39);
      const brace = pulse(0.94, 1.08, 1.55);
      body.head += -4 * sniff - 12 * breath + 27 * snap;
      body.nod = (body.nod ?? 0) - 4 * sniff - 6 * breath + 9 * snap;
      body.x += -1.4 * breath + 1.8 * brace;
      body.pitch += -1.8 * breath + 4 * brace;
      body.ear += 16 * pulse(0.96, 1.07, 1.29) - 6 * pulse(1.15, 1.32, 1.58);
      body.tail -= 8 * brace;
      body.jaw = 8 * breath + 14 * snap;
    } else if (act === "toss") {
      // Dip first, then flick the muzzle up at release.
      const dip = smooth(t / 0.3);
      const flick = smooth((t - 0.3) / 0.16);
      body.head += 17 * dip - 36 * flick;
      body.nod = -10 * flick;
      body.y += 2 * (dip - flick);
      body.ear += 12 * flick;
    } else if (act === "catch") {
      const jump = leap(base, t);
      hopping = jump.lift;
      Object.assign(body, jump.pose.body);
      feet = jump.pose.feet;
    } else if (act === "chew") {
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
    } else if (act === "shakeoff") {
      // A shake from nose to tail: the twist starts at her head and runs
      // down her body, with her ears and tail flying.
      const beat = TAU * 5.4 * t;
      shaking = e * 42 * Math.sin(beat);
      sway = {
        front: e * 12 * Math.sin(beat - 0.9),
        rear: e * 13 * Math.sin(beat - 2.1),
      };
      body.head += e * 9;
      body.y += e * 1;
      body.x += e * 0.8 * Math.sin(beat);
      body.ear += e * (8 + 17 * Math.abs(Math.sin(beat)));
      body.tail += e * 18 * Math.sin(beat - 3);
      body.tailCurl += e * 4 * Math.sin(beat - 3.8);
    } else if (act === "yawn") {
      // Mouth wide, head back, held a moment, and shut again.
      const open = smooth(t / 0.75) * smooth(left / 0.5);
      body.jaw = (body.jaw ?? 0) + 40 * open;
      body.head -= 13 * open;
      body.nod = (body.nod ?? 0) - 11 * open;
      body.ear -= 6 * open;
    } else if (act === "bark") {
      // Each bark throws her head up and rocks her back a little.
      const since = (t - BARK_LEAD) % BARK_EVERY;
      const on =
        t >= BARK_LEAD && left > 0.15
          ? Math.pow(Math.sin(Math.PI * clamp(since / 0.24, 0, 1)), 0.7)
          : 0;
      body.jaw = (body.jaw ?? 0) + 27 * on;
      body.head -= 8 * on;
      body.nod = (body.nod ?? 0) - 5 * on;
      body.pitch -= 2.2 * on;
      body.x -= 0.9 * on;
      body.ear += 7 * on;
      body.tail += 6 * on;
    } else if (act === "sniff") {
      body.head += e * 2.5 * Math.sin(TAU * 5.2 * t);
      body.nod = (body.nod ?? 0) + e * 3 * Math.sin(TAU * 5.2 * t + 1);
      body.tail += e * 4 * Math.sin(TAU * 1.1 * t);
    } else if (act === "offer") {
      // The paw she is holding up bobs, waiting to be taken.
      const bob = TAU * 1.1 * t;
      feet = feet.map((f, i) =>
        i === 1
          ? {
              ...f,
              lift: f.lift + e * 1.3 * Math.sin(bob),
              paw: f.paw + e * 6 * Math.sin(bob + 1),
            }
          : f,
      );
    } else if (act === "beg") {
      // Up on her haunches she wobbles, and her front paws paddle.
      body.pitch += e * 1.4 * Math.sin(TAU * 0.6 * t);
      body.head += e * 2 * Math.sin(TAU * 0.6 * t + 1);
      feet = feet.map((f, i) => {
        if (IS_HIND[i]) return f;
        const paddle = TAU * 2.2 * t + i;
        return {
          ...f,
          lift: f.lift + e * 1.6 * Math.sin(paddle),
          paw: f.paw + e * 8 * Math.sin(paddle + 1),
        };
      });
    } else if (act === "eat") {
      // Head down, jaws going.
      const bite = Math.max(0, Math.sin(TAU * 4.2 * t));
      body.jaw = (body.jaw ?? 0) + e * 13 * bite;
      body.head += e * (-3 + 3 * Math.sin(TAU * 2.1 * t));
      body.tail += e * 8 * Math.sin(TAU * 3 * t);
    } else if (act === "rub") {
      // On her back having her belly rubbed: a slow squirm, and while the
      // hand is on her a hind leg kicks away at nothing.
      const kicking = smooth(1 - (clock - strokedAt) / 0.45);
      body.pitch += e * 2.2 * Math.sin(TAU * 0.9 * t);
      body.head += e * 5 * Math.sin(TAU * 0.7 * t + 0.5);
      body.tail += e * 14 * Math.sin(TAU * 3.4 * t);
      feet = feet.map((f, i) => {
        const kick = i === 0 ? kicking : 0;
        const beat = TAU * (i === 0 ? 6.5 : 1.3) * t + i * 1.9;
        return {
          ...f,
          dx: f.dx + e * (1.6 + 4.5 * kick) * Math.sin(beat),
          lift: f.lift + e * (0.9 + 1.6 * kick) * Math.sin(beat + 1.2),
          paw: f.paw + e * 16 * kick * Math.sin(beat + 2),
        };
      });
    } else if (act === "thump") {
      body.tail += e * 18 * Math.max(0, Math.sin(TAU * 2.4 * t));
    } else if (act === "sorry") {
      body.head += e * 16;
      body.nod = (body.nod ?? 0) - e * 8;
      body.ear -= e * 8;
      body.tail -= e * 14;
    } else if (act === "jump") {
      // Down into a crouch, up off all four feet, and a soft landing.
      const air = clamp((t - 0.16) / 0.46, 0, 1);
      const up = 4 * air * (1 - air);
      const crouch = smooth(t / 0.14) * (1 - smooth((t - 0.12) / 0.1));
      const land = smooth((t - 0.6) / 0.05) * (1 - smooth((t - 0.66) / 0.28));
      hopping = 11 * up;
      body.y += 3.8 * crouch + 2.6 * land;
      body.pitch += 2 * crouch - 7 * Math.sin(Math.PI * air) + 2 * land;
      feet = feet.map((f, i) => ({
        ...f,
        dx: f.dx + up * (IS_HIND[i] ? -3 : 3),
        lift: f.lift + up * (IS_HIND[i] ? 1.5 : 3),
        paw: f.paw + up * (IS_HIND[i] ? 30 : 45),
      }));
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
    if (acting !== null || cutShort === null) return { feet, body };
    // Interrupted: what is left of it shrinks away to nothing.
    const k = smooth(cutShort.fade);
    hopping *= k;
    shaking *= k;
    sway = { front: sway.front * k, rear: sway.rear * k };
    return mix(base, { feet, body }, k);
  };

  const step = (given: number, viewWidth: number): Frame => {
    // The clock keeps real time, so things planned for later still happen
    // after a pause. Movement uses a capped step so nothing jumps.
    const elapsed = Math.max(0, given);
    clock += elapsed;
    width = viewWidth;
    const dt = Math.min(elapsed, 0.05);
    lookTarget = 0;
    // Her bed stays on the screen when the window narrows.
    if (bed.state === "down" && bedIn()) bed.x = bedRoom(bed.x);
    if (cutShort && !acting) {
      cutShort.fade -= dt / 0.18;
      cutShort.t += dt;
      if (cutShort.fade <= 0) cutShort = null;
    } else cutShort = null;
    const pointerMoved = pointerFresh;
    if (pointerFresh) pointerMovedAt = clock;
    pointerFresh = false;

    if (ball.state === "loose" || ball.state === "dragged")
      ball.x = clamp(
        ball.x,
        BALL_RADIUS,
        Math.max(BALL_RADIUS, width - BALL_RADIUS),
      );
    const beforeX = ball.x;
    const beforeY = ball.y;
    moveBall(dt);
    moveSpecks(dt);
    moveTreat(dt);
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
    pantAmp = ease(
      pantAmp,
      clock < pantUntil &&
        ball.state !== "carried" &&
        !sleeps(posture) &&
        !acting &&
        !turn &&
        gaitW === 0 &&
        !blending() &&
        blend.to === POSES[posture],
      5,
    );
    noseAmp = ease(noseAmp, clock < noseUntil, 5);
    tugAmp = ease(tugAmp, clock < tugUntil, 6);
    eagerAmp = ease(
      eagerAmp,
      clock < eagerUntil &&
        posture === "stand" &&
        plan.length === 0 &&
        gaitW === 0 &&
        !turn,
      5,
    );
    petAmp = ease(petAmp, clock - strokedAt < 0.5, 6);
    look += (lookTarget - look) * Math.min(1, dt * 8);
    // Her tail beats faster the more worked up she is.
    const keen = thrill();
    // A little ebb between bursts, with the tip following the base.
    wagPhase += TAU * (3.2 + 1.6 * keen + 0.3 * Math.sin(wagPhase / 3)) * dt;
    const beat = wagPhase;
    const wag =
      wagAmp *
      (0.82 + 0.18 * Math.cos(beat / 3)) *
      (posture === "lie" || sleeps(posture) ? 0.55 : 1);
    shaking = 0;
    sway = { front: 0, rear: 0 };
    hopping = 0;
    let acted = perform(pose);
    raised = hopping + onBed();
    // Sure she is off somewhere, she dances on her front paws.
    if (eagerAmp > 0.01) {
      const step = TAU * 2.5 * clock;
      acted = {
        body: {
          ...acted.body,
          y: acted.body.y - 0.5 * eagerAmp,
          head: acted.body.head - 7 * eagerAmp,
          ear: acted.body.ear + 5 * eagerAmp,
          tail: acted.body.tail + 12 * eagerAmp,
        },
        feet: acted.feet.map((f, i) => {
          if (IS_HIND[i]) return f;
          const up = Math.sin(step + (i === 1 ? 0 : Math.PI));
          return {
            ...f,
            lift: f.lift + eagerAmp * 2.4 * Math.max(0, up),
            paw: f.paw + eagerAmp * 26 * Math.max(0, up),
          };
        }),
      };
    }

    // A good run leaves her out of breath once she stops.
    if (gait === RUN && speed > 90) ran += dt;
    else if (speed === 0 && ran > 0) {
      if (ran > 1) pantUntil = clock + clamp(1.5 + ran, 2.5, 6);
      ran = 0;
    }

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
          head: -clamp(((rise * 180) / Math.PI) * 0.6, -12, 24),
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
    if (!turn) {
      const yaw = facing === 1 ? 0 : 180;
      // Worked up, her whole back end goes with her tail. Anything too
      // small to see is left out, so she is drawn square on when she can be.
      const seen = (v: number) => (Math.abs(v) < 0.15 ? 0 : v * level);
      const wiggle =
        posture === "stand" && gaitW === 0
          ? 5 * wag * keen * Math.sin(beat - 0.6)
          : 0;
      view = {
        rear: yaw + seen(sway.rear + wiggle),
        front: yaw + seen(sway.front),
        lead:
          (facing * Math.min(110, 40 * tiltAmp + gaze.lead) + shaking) * level,
        lag: 0,
      };
    }
    if (twitch) {
      twitch.t += dt;
      const { t, leg, woof } = twitch;
      if (t >= 0.55) twitch = null;
      else {
        const tremble = Math.sin((Math.PI * t) / 0.55) * 1.4;
        const quiver = tremble * Math.sin(TAU * 7 * t);
        if (woof && !twitch.said && t > 0.12) {
          twitch.said = true;
          barks += 1;
          barkAt = mouthPoint(acted.body);
        }
        acted = {
          body: {
            ...acted.body,
            tailCurl: acted.body.tailCurl + 0.8 * quiver,
            jaw: (acted.body.jaw ?? 0) + (woof ? 6 * tremble : 0),
          },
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
    // On a scent her nose goes down to the ground and stays there.
    // Hauling, she leans back with her head low, and more with each heave.
    // However many things have her looking up, her neck only goes so far.
    // Keep sight of the ball through the crouch. As she springs up,
    // the reach of the leap takes over from tracking the hand.
    const tracking =
      acting?.act === "catch" ? smooth(-acting.t / (CATCH.flight + 0.045)) : 1;
    const lifted =
      tracking *
      Math.max(
        -26 + 7 * eagerAmp,
        -4 * perkAmp - 5 * petAmp + look + gaze.head,
      );
    const head =
      acted.body.head +
      lifted +
      noseAmp * Math.max(0, 62 - acted.body.head) +
      tugAmp * (Math.max(0, 40 - acted.body.head) + 4 * heave);
    // Her ear and the tip of her tail are loose: they lag behind a quick
    // movement, and swing on a little once it stops.
    trail(
      flop,
      acted.body.y +
        0.45 * acted.body.pitch +
        0.5 * (head + (acted.body.nod ?? 0)) -
        (0.6 * hopping) / scale,
      0.12,
      dt,
    );
    trail(whip, acted.body.tail, -0.012, dt);
    const shown: Pose = {
      feet: acted.feet,
      body: {
        ...acted.body,
        x: acted.body.x - tugAmp * (3 + 2 * heave),
        y: acted.body.y + 0.8 * noseAmp + tugAmp * (2.6 + 0.8 * heave),
        pitch:
          acted.body.pitch +
          noseAmp * Math.max(0, 4 - acted.body.pitch) +
          tugAmp * Math.max(0, 5 - acted.body.pitch),
        head,
        ear:
          acted.body.ear +
          9 * perkAmp -
          5 * petAmp +
          flop.p * (1 - 0.5 * gaitW),
        tail: acted.body.tail + wag * (6 + (13 + 5 * keen) * Math.sin(beat)),
        tailCurl: acted.body.tailCurl + wag * 3 * Math.sin(beat - 0.7) + whip.p,
        // Panting: her mouth hangs open and her jaw goes with her breath.
        jaw:
          (acted.body.jaw ?? 0) +
          pantAmp * (5 + 3.5 * Math.sin(TAU * 3.1 * clock)),
      },
    };

    const mouth = mouthPoint(shown.body);
    // Test the entire swept segment so a falling ball cannot skip right
    // through her open jaws on a slow frame.
    if (
      acting?.act === "catch" &&
      ball.state === "loose" &&
      ball.vy < 0 &&
      Math.abs(acting.t) < 0.1 &&
      beforeY >= mouth.y &&
      ball.y <= mouth.y
    ) {
      const through = (beforeY - mouth.y) / Math.max(0.001, beforeY - ball.y);
      if (Math.abs(lerp(beforeX, ball.x, through) - mouth.x) < 9) {
        ball.state = "carried";
        wagUntil = clock + 2;
      }
    }
    if (ball.state === "carried") {
      ball.x = mouth.x;
      ball.y = Math.max(BALL_RADIUS, mouth.y);
    }
    if (bed.state === "hauled") {
      // The end in her teeth comes up off the floor, and the rest follows.
      bed.x = mouth.x + facing * BED_GRIP;
      bed.tilt =
        (-facing * 180 * Math.asin(clamp((mouth.y - 9) / 86, 0, 0.2))) /
        Math.PI;
    } else {
      bed.tilt -= bed.tilt * Math.min(1, dt * 10);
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
          clock >= pantUntil &&
          wagAmp < 0.01 &&
          perkAmp < 0.01 &&
          tiltAmp < 0.01 &&
          pantAmp < 0.01 &&
          noseAmp < 0.01 &&
          tugAmp < 0.01 &&
          eagerAmp < 0.01 &&
          petAmp < 0.01 &&
          !cutShort &&
          clock >= eagerUntil &&
          (!treat || treat.down) &&
          Math.abs(bed.tilt) < 0.05 &&
          Math.abs(flop.p) < 0.05 &&
          Math.abs(flop.v) < 0.6 &&
          Math.abs(whip.p) < 0.05 &&
          Math.abs(whip.v) < 0.6 &&
          Math.abs(look) < 0.05 &&
          Math.abs(gaze.lead - gazeTo.lead) < 0.4 &&
          Math.abs(gaze.head - gazeTo.head) < 0.25));

    // When to look in again while nothing is going on.
    let wakeIn = Infinity;
    if (visible && !calm) {
      if (sleeps(posture)) wakeIn = Math.min(napUntil, nextTwitch) - clock;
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
      lift: raised,
      view,
      pose: shown,
      ball: {
        visible: ball.state !== "hidden",
        x: ball.x,
        y: ball.y,
        loose: ball.state === "loose" || ball.state === "dragged" || gnawing,
      },
      sleeping: asleep
        ? { x: mouth.x - facing * px(2), y: mouth.y + px(9) }
        : null,
      specks: specks.map((s) => ({ x: s.x, y: s.y })),
      treat: treat && { x: treat.x, y: treat.y },
      bed: {
        visible: bed.here,
        x: bed.x,
        tilt: bed.tilt,
        loose: bed.state === "down" && bedIn(),
      },
      bark: { count: barks, x: barkAt.x, y: barkAt.y, facing },
      resting:
        visible &&
        !asleep &&
        plan.length === 0 &&
        !blending() &&
        (posture === "lie" || posture === "sit"),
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
    /**
     * The page has changed, and she comes too. The old page has slid away
     * to one side, so that is the side she runs in from to catch up
     * (`from`: -1 the left, 1 the right), with her ball in her mouth.
     * `bedHere` says whether the new page is the one her bed is on, and
     * `notFound` that there is no such page.
     */
    travel: (
      from: number,
      bedHere: boolean,
      viewWidth: number,
      notFound = false,
    ) => {
      width = viewWidth;
      lost = notFound;
      if (bed.state !== "down") {
        bed.state = "down";
        bed.riding = false;
      }
      bed.here = bedHere;
      if (!visible || calm) return;
      turn = null;
      speed = 0;
      gaitW = 0;
      gait = WALK;
      posture = "stand";
      pose = STAND;
      blend = { from: STAND, to: STAND, t: 1, time: 1, bow: 0, upright: true };
      staying = false;
      wantsFetch = false;
      specks = [];
      treat = null;
      gaze.lead = 0;
      gaze.head = 0;
      facing = -from;
      moveDir = facing;
      view = straight(facing);
      x = from === -1 ? -span / 2 - 6 : width + span / 2 + 6;
      ball.state = "carried";
      ball.vx = 0;
      ball.vy = 0;
      ball.still = true;
      excite(0.5);
      // Home, she takes her ball straight to her bed. Anywhere else she
      // settles down not far from where she came in.
      const spot = from === -1 ? home() : width - home();
      setPlan(
        [
          { kind: "wait", time: 0.55 },
          {
            kind: "go",
            to: () => (bedIn() ? bed.x : spot),
            speed: BRISK,
            runFrom: 220,
          },
          { kind: "pose", pose: DROP, time: 0.25 },
          { kind: "letGo", gently: bedIn() },
          { kind: "wait", time: 0.2 },
          { kind: "pose", pose: STAND, time: 0.3 },
          { kind: "act", act: "glance", time: 1.8 },
          { kind: "wag", time: 1.6 },
          // Nothing here: she has a look for it. Otherwise she settles.
          ...(lost
            ? sniffSteps()
            : [
                ...(bedIn() ? [{ kind: "circle" } as const] : []),
                { kind: "posture", posture: "lie" } as const,
              ]),
        ],
        true,
      );
    },
    /** You look about to go somewhere: she is up and ready to come. */
    anticipate: () => {
      if (!visible || calm || staying || sleeps(posture)) return;
      perkUntil = clock + 1;
      wagUntil = Math.max(wagUntil, clock + 2.5);
      excite(0.4);
      // In the middle of something she only pricks up her ears.
      const busy = plan.length > 0 || turn !== null || gaitW > 0;
      if (busy || ball.state !== "loose") return;
      eagerUntil = clock + 3.4;
      if (posture !== "stand")
        setPlan([{ kind: "posture", posture: "stand" }], true);
      nextIdea = Math.max(nextIdea, clock + between(5, 8));
    },
    /** You have been away a while and come back: she is pleased to see you. */
    greet: (awaySeconds: number) => {
      if (!visible || calm || awaySeconds < 20) return;
      if (ball.state === "dragged") return;
      staying = false;
      excite(1);
      perkUntil = clock + 1;
      wagUntil = clock + 5;
      const to = pointerX ?? x;
      setPlan(
        dropFirst([
          { kind: "posture", posture: "stand" },
          {
            kind: "go",
            to: () => to - (to >= x ? 1 : -1) * CARRY_REACH * 0.8,
            speed: BRISK,
            runFrom: 120,
          },
          { kind: "act", act: "jump", time: 0.95 },
          { kind: "wag", time: 2.4 },
          { kind: "pose", pose: BOW, time: 0.3 },
          { kind: "wait", time: 0.9 },
          { kind: "pose", pose: STAND, time: 0.3 },
          { kind: "posture", posture: "sit" },
          { kind: "wag", time: 2.5 },
        ]),
        true,
      );
    },
    /**
     * A hand moving over her, by how many px. She wags, and if she is lying
     * down and it keeps up she rolls over to have her belly rubbed.
     */
    pet: (dist: number) => {
      if (!visible || calm) return;
      stroked = Math.min(
        1.4,
        stroked * Math.exp(-(clock - strokedAt) / 1.2) + dist / 220,
      );
      strokedAt = clock;
      if (sleeps(posture)) return;
      wagUntil = Math.max(wagUntil, clock + 1.2);
      excite(dist / 900);
      if (
        stroked >= 1 &&
        posture === "lie" &&
        plan.length === 0 &&
        !blending() &&
        !staying &&
        ball.state !== "carried"
      )
        setPlan(
          [
            { kind: "pose", pose: ROLLED, time: 0.7 },
            { kind: "act", act: "rub", time: 40 },
            { kind: "pose", pose: LIE, time: 0.7 },
          ],
          true,
        );
    },
    /**
     * What sort of page she is on: the one with her bed on it, or one that
     * does not exist, where she sniffs and digs about looking for it.
     */
    atPage: (bedHere: boolean, notFound = false) => {
      bed.here = bedHere;
      lost = notFound;
    },
    /** Where her bed was left on an earlier visit, so it is there already. */
    setBed: (at: number, viewWidth: number) => {
      width = viewWidth;
      if (bed.state === "down") bed.x = bedRoom(at);
    },
    /** Picking her bed up to move it. If she is on it, she comes too. */
    bedGrab: () => {
      if (bed.state !== "down" || !bedIn()) return false;
      bed.state = "held";
      bed.riding = onBed() > BED_LIFT * 0.6 && gaitW === 0 && !turn;
      perkUntil = clock + 0.8;
      if (bed.riding && sleeps(posture) && plan.length === 0)
        setPlan([{ kind: "posture", posture: "lie" }]);
      return true;
    },
    bedDrag: (toX: number) => {
      if (bed.state !== "held") return;
      const to = bedRoom(toX);
      // Once she is on her feet and off, she is no longer along for the ride.
      if (gaitW > 0 || turn) bed.riding = false;
      if (bed.riding) x += to - bed.x;
      bed.x = to;
    },
    bedRelease: () => {
      if (bed.state !== "held") return;
      bed.state = "down";
      bed.riding = false;
    },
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
      pointerMovedAt = clock;
    },
  };
};

export type Dog = ReturnType<typeof createDog>;
