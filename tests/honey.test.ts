import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  BALL_RADIUS,
  BED_WIDE,
  createDog,
  hearAtOnce,
} from "../src/components/dachshund-brain";
import { VIEW_BOX } from "../src/components/dachshund-rig";

const scale = 78 / VIEW_BOX.width;
const width = 680;
function scene(fps = 60, calm = false) {
  const dog = createDog(scale);
  const play = (seconds: number) =>
    Array.from({ length: Math.round(seconds * fps) }, () =>
      dog.step(1 / fps, width),
    );
  dog.enter(width, calm, { x: 276, y: 400 });
  play(12);
  return { dog, play };
}

void test("nap rolls her onto her back and she rolls off it before standing", () => {
  const { dog, play } = scene(60, true);
  assert.equal(hearAtOnce("nap"), "sleep");
  dog.command("sleep", width);
  const nap = play(3);
  assert.ok(nap.at(-1)!.sleeping);
  assert.equal(nap.at(-1)!.pose.body.roll, 180);
  dog.command("stand", width);
  const wake = play(3);
  assert.ok(
    wake.some((f) => {
      const roll = f.pose.body.roll ?? 0;
      return !f.sleeping && roll > 0 && roll < 180;
    }),
  );
  const awake = wake.at(-1)!;
  assert.equal(awake.sleeping, null);
  assert.equal(awake.pose.body.roll ?? 0, 0);
  assert.equal(awake.pose.body.y, 0);
});

void test("she moves fully onto the bed before napping near either edge", () => {
  for (const offset of [-17, 17]) {
    const { dog, play } = scene(60, true);
    dog.atPage(true);
    dog.setBed(dog.step(0, width).x + offset, width);
    dog.command("sleep", width);
    const asleep = play(15).find((f) => f.sleeping);
    assert.ok(asleep);
    assert.equal(asleep.pose.body.roll, 180);
    assert.ok(
      Math.abs(asleep.x - asleep.bed.x) + (VIEW_BOX.width * scale) / 2 <=
        BED_WIDE / 2,
    );
  }
});

for (const fps of [20, 60, 120]) {
  void test(`toss, catch in the air and drop the ball at ${fps} fps`, () => {
    const { dog, play } = scene(fps);
    dog.command("catch", width);
    const frames = play(8);
    const toss = frames.findIndex((f) => f.ball.loose && f.ball.y > 80);
    assert.ok(toss > 0);
    const caught = frames.slice(toss).find((f) => !f.ball.loose);
    assert.ok(caught && caught.lift > 8 && caught.ball.y > 42);
    const last = frames.at(-1)!;
    assert.ok(last.ball.loose);
    assert.equal(last.ball.y, BALL_RADIUS);
    assert.equal(last.lift, 0);
  });

  void test(`lines up under the hand on either side at ${fps} fps`, () => {
    for (const x of [112, 470]) {
      const { dog, play } = scene(fps);
      assert.ok(dog.grab());
      dog.drag(x, 160);
      const waiting = play(6).at(-1)!;
      assert.ok(Math.abs(Math.abs(x - waiting.x) - 30) < 6);
      dog.release(0, 0);
      assert.ok(play(0.5).some((f) => f.lift > 6 && !f.ball.loose));
    }
  });
}

void test("a fast throw stays loose until she can retrieve it", () => {
  const { dog, play } = scene();
  assert.ok(dog.grab());
  dog.drag(270, 190);
  play(2);
  dog.release(700, 0);
  assert.ok(play(0.6).every((f) => f.ball.loose && f.lift === 0));
  assert.ok(play(8).some((f) => !f.ball.loose));
});

void test("stay overrides both tracking and catching, even on slow frames", () => {
  const { dog, play } = scene(20);
  dog.command("stand", width);
  const start = play(1).at(-1)!;
  dog.command("stay", width);
  assert.ok(dog.grab());
  dog.drag(470, 200);
  play(4);
  dog.release(0, 0);
  const waiting = play(4);
  assert.ok(
    waiting.every((f) => f.x === start.x && f.lift === 0 && f.ball.loose),
  );
  assert.equal(waiting.at(-1)!.ball.y, BALL_RADIUS);
  dog.command("free", width);
  assert.ok(play(8).some((f) => !f.ball.loose));
});

void test("a sneeze stays planted and settles back to standing", () => {
  const { dog, play } = scene();
  assert.equal(hearAtOnce("sneeze"), "sneeze");
  dog.command("sneeze", width);
  play(0.8);
  const frames = play(2);
  const inhale = frames.findIndex((f) => f.pose.body.head < -9);
  const sneeze = frames.findIndex((f) => f.pose.body.head > 20);
  assert.ok(inhale >= 0 && sneeze > inhale);
  assert.ok(frames.every((f) => f.lift === 0 && f.x === frames[0]!.x));
  assert.ok(Math.abs(frames.at(-1)!.pose.body.head) < 1);
});

void test("navigation interrupts a toss and brings the ball along", () => {
  const { dog, play } = scene();
  dog.command("catch", width);
  let f = dog.step(1 / 60, width);
  for (let i = 0; i < 300 && f.ball.y < 80; i++) f = dog.step(1 / 60, width);
  assert.ok(f.ball.y >= 80);
  dog.travel(-1, false, width);
  const post = play(1);
  assert.ok(post.every((f) => !f.ball.loose && !f.bed.visible && f.lift === 0));
});

void test("reduced motion stays idle until asked", () => {
  const { play } = scene(20, true);
  const frames = play(60);
  assert.ok(frames.every((f) => f.idle && f.wakeIn === Infinity));
});

void test("calling her back on a bed run keeps the turn in view", () => {
  const { dog, play } = scene();
  dog.command("bed", width);
  let f = dog.step(1 / 60, width);
  for (let i = 0; i < 600 && f.x > 20; i++) f = dog.step(1 / 60, width);
  assert.ok(f.x > 10 && f.x <= 20);
  dog.command("stay", width);
  const returning = play(0.45);
  dog.command("spin", width);
  const turning = play(5);
  assert.ok([...returning, ...turning].every((frame) => frame.x > 10));
  assert.ok(turning.at(-1)!.x > 34);
});

void test("a still hand gets one reach, then she waits on all fours", () => {
  for (const height of [72, 160]) {
    const { dog, play } = scene();
    dog.command("stand", width);
    const start = play(1).at(-1)!;
    assert.ok(dog.grab());
    dog.drag(start.x + 30, height);
    const offer = play(2);
    const highest = Math.max(...offer.map((f) => f.pose.feet[1]!.lift));
    if (height === 72) assert.ok(highest > 20);
    else assert.ok(highest > 4 && highest < 10);
    const wait = play(4);
    assert.ok(wait.every((f) => f.pose.feet.every((paw) => paw.lift < 0.01)));
    assert.ok(wait.every((f) => f.pose.body.head < -10));
  }
});

void test("she watches the falling ball through takeoff and lands front feet first", () => {
  const { dog, play } = scene(120);
  dog.command("stand", width);
  const start = play(1).at(-1)!;
  assert.ok(dog.grab());
  dog.drag(start.x + 30, 160);
  play(3);
  dog.release(0, 0);
  const leap = play(1);
  const airborne = leap.findIndex((f) => f.lift > 0);
  assert.ok(airborne > 0);
  assert.ok(leap.slice(0, airborne).every((f) => f.pose.body.head < -15));
  const contact = leap.slice(airborne).find((f) => f.lift === 0)!;
  assert.ok(contact.pose.feet[1]!.lift < 0.01);
  assert.ok(contact.pose.feet[0]!.lift > 0.5);
});
