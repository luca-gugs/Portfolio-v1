import { useEffect, useRef } from "react";

import {
  BALL_RADIUS,
  createDog,
  finishPhrase,
  hearAtOnce,
  hearCommand,
  type Frame,
} from "./dachshund-brain";
import { STAND, VIEW_BOX, draw, type Drawing } from "./dachshund-rig";

/** Rendered width in px. */
const WIDTH = 78;
/** How long after the site loads the ball drops. */
const ENTER_AFTER_MS = 5_000;
/** A pause this long after typing means the word is finished. */
const HEAR_AFTER_MS = 800;
/** How long the words stay up once the dog has heard them. */
const SAID_FOR_MS = 700;
/** Pressing on the dog for this long means "stay". */
const HOLD_MS = 550;
/** Most bits of dirt in the air at once. */
const SPECKS = 8;
/** Words offered, one at a time, when the pointer is over the dog. */
const HINTS = ["sit", "fetch", "roll over", "come", "dig", "stay", "nap"];

const STANDING = draw(STAND);

/** The dog's paths in drawing order: far legs, body, then near legs. */
const parts = (d: Drawing) => [
  d.legs[2],
  d.legs[3],
  d.tail,
  d.torso,
  d.head,
  d.ears[1],
  d.ears[0],
  d.legs[0],
  d.legs[1],
];

/**
 * A small black dog (dachshund chihuahua mix). The red dot after the name
 * drops off the heading, and when it lands she runs in, grabs it, gives it
 * a shake, drops it and looks round at you. Left alone she chews the ball,
 * digs, rolls over, naps and wanders about.
 *
 * Type a word anywhere on the page and she obeys: sit, down, stand, stay,
 * ok, come, fetch, drop it, roll over, dig, nap, good dog. What you type
 * shows in small letters above her. Drag the ball and let go to throw it.
 * Clicking her moves her to her next posture, and pressing and holding
 * means stay.
 */
export const Dachshund = () => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const ballRef = useRef<HTMLDivElement>(null);
  const sayRef = useRef<HTMLDivElement>(null);
  const zzzRef = useRef<HTMLDivElement>(null);
  const specksRef = useRef<HTMLDivElement>(null);
  /** Every path of the dog, in drawing order. */
  const partRefs = useRef<(SVGPathElement | null)[]>([]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const svg = svgRef.current;
    const ballEl = ballRef.current;
    const sayEl = sayRef.current;
    const zzzEl = zzzRef.current;
    const specksEl = specksRef.current;
    if (!wrap || !svg || !ballEl || !sayEl || !zzzEl || !specksEl) return;
    const saidEl = sayEl.querySelector(".said");
    const restEl = sayEl.querySelector(".rest");
    const speckEls = Array.from(specksEl.children) as HTMLElement[];
    if (!saidEl || !restEl) return;

    const dog = createDog(WIDTH / VIEW_BOX.width);
    let raf = 0;
    let sleep = 0;
    let running = false;
    let last = performance.now();
    /** Middle of the dog on screen, for placing the words above it. */
    let dogX = 48;

    const move = (el: HTMLElement, x: number, up: number) => {
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${(-up).toFixed(
        2,
      )}px, 0)`;
    };
    const placeWords = () => {
      const x = Math.min(Math.max(dogX, 44), window.innerWidth - 44);
      sayEl.style.transform = `translate3d(${x.toFixed(
        1,
      )}px, 0, 0) translateX(-50%)`;
    };

    const render = (f: Frame) => {
      wrap.style.visibility = f.visible ? "visible" : "hidden";
      move(wrap, f.x - WIDTH / 2, 0);
      parts(draw(f.pose, f.view)).forEach(
        (d, i) => partRefs.current[i]?.setAttribute("d", d),
      );

      ballEl.style.visibility = f.ball.visible ? "visible" : "hidden";
      ballEl.style.pointerEvents = f.ball.loose ? "auto" : "none";
      move(ballEl, f.ball.x - BALL_RADIUS, f.ball.y - BALL_RADIUS);

      // Asleep: it breathes, and z's drift up from its head.
      wrap.classList.toggle("is-asleep", f.sleeping !== null);
      zzzEl.classList.toggle("is-on", f.sleeping !== null);
      if (f.sleeping) move(zzzEl, f.sleeping.x, f.sleeping.y);

      speckEls.forEach((el, i) => {
        const speck = f.specks[i];
        el.style.opacity = speck ? "1" : "0";
        if (speck) move(el, speck.x - 1, speck.y - 1);
      });

      if (f.visible) dogX = f.x;
      placeWords();
    };

    const tick = (now: number) => {
      // After a pause this is the whole pause, so the dog's clock catches up.
      const frame = dog.step((now - last) / 1000, window.innerWidth);
      last = now;
      render(frame);
      if (!frame.idle) {
        raf = requestAnimationFrame(tick);
        return;
      }
      // Nothing is moving. Stop drawing until something is due.
      running = false;
      if (Number.isFinite(frame.wakeIn))
        sleep = window.setTimeout(wake, frame.wakeIn * 1000);
    };
    const wake = () => {
      window.clearTimeout(sleep);
      if (running) return;
      running = true;
      raf = requestAnimationFrame(tick);
    };

    // It all starts with the red dot after the name dropping off the
    // heading. When it lands, the dog comes running in for it.
    let begun = false;
    const begin = () => {
      if (begun) return;
      begun = true;
      const calm = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const dot = document.querySelector("[data-dog-ball]");
      const box = dot?.getBoundingClientRect();
      // On a page without the name, the ball falls in from above instead.
      const drop =
        box && box.width > 0
          ? {
              x: box.left + box.width / 2,
              y: window.innerHeight - (box.top + box.height / 2),
            }
          : {
              x: Math.min(window.innerWidth * 0.32, 420),
              y: window.innerHeight + 10,
            };
      // From here on the ball is the ball, so the dot in the heading goes.
      document.documentElement.classList.add("dog-ball-out");
      if (calm) {
        // No dropping or running in: fade in already lying beside it.
        wrap.classList.add("fade-in");
        ballEl.classList.add("fade-in");
      }
      dog.enter(window.innerWidth, calm, drop);
      wake();
    };
    const entrance = window.setTimeout(begin, ENTER_AFTER_MS);

    // Words typed anywhere on the page, shown above the dog as they go.
    let typed = "";
    let hovering = false;
    let hint = 0;
    let hearing = 0;
    let fading = 0;
    const showWords = () => {
      saidEl.textContent = typed;
      // The rest of the phrase, or a word to try, shown faintly.
      restEl.textContent = typed
        ? finishPhrase(typed)
        : hovering
          ? HINTS[hint % HINTS.length]!
          : "";
      sayEl.classList.remove("is-heard", "is-missed");
      sayEl.classList.toggle("is-on", typed !== "" || hovering);
      placeWords();
    };
    const hear = () => {
      window.clearTimeout(hearing);
      const words = typed;
      typed = "";
      if (!words.trim()) return showWords();
      const command = hearCommand(words);
      // Calling her before she has come in starts things early.
      if (command === "come" && !begun) begin();
      else if (command) dog.command(command, window.innerWidth);
      else dog.puzzle();
      wake();
      // Leave the words up for a moment, then let them fade.
      restEl.textContent = "";
      sayEl.classList.add(command ? "is-heard" : "is-missed");
      window.clearTimeout(fading);
      fading = window.setTimeout(() => {
        if (typed === "") sayEl.classList.toggle("is-on", hovering);
        if (typed === "" && hovering) showWords();
      }, SAID_FOR_MS);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el && (el.isContentEditable || el.closest("input, textarea, select")))
        return;
      if (e.key === "Escape" || e.key === "Backspace") {
        if (typed === "") return;
        typed = e.key === "Escape" ? "" : typed.slice(0, -1);
        window.clearTimeout(hearing);
        if (typed) hearing = window.setTimeout(hear, HEAR_AFTER_MS);
        return showWords();
      }
      if (e.key === "Enter") {
        if (typed) hear();
        return;
      }
      if (e.key.length !== 1 || !/[a-z ]/i.test(e.key)) return;
      if (e.key === " ") {
        // A space on its own is the page scrolling, not talking.
        if (typed === "") return;
        e.preventDefault();
      }
      typed = (typed + e.key.toLowerCase()).slice(-24);
      window.clearTimeout(hearing);
      window.clearTimeout(fading);
      showWords();
      // A whole command that could not be the start of a longer one is
      // obeyed at once. Anything else waits for a pause.
      if (hearAtOnce(typed)) hear();
      else hearing = window.setTimeout(hear, HEAR_AFTER_MS);
    };

    // She watches the pointer, so she needs to know where it is.
    const onPointer = (e: PointerEvent) => {
      dog.pointer(e.clientX, window.innerHeight - e.clientY);
      wake();
    };

    // A click on the dog, or a press and hold.
    let pressed = false;
    let held = false;
    let holding = 0;
    const onDogDown = () => {
      pressed = true;
      held = false;
      window.clearTimeout(holding);
      holding = window.setTimeout(() => {
        held = true;
        dog.command("stay", window.innerWidth);
        wake();
      }, HOLD_MS);
    };
    const onDogUp = () => {
      window.clearTimeout(holding);
      if (pressed && !held) {
        dog.tap();
        wake();
      }
      pressed = false;
    };
    const onDogEnter = (e: PointerEvent) => {
      dog.notice();
      wake();
      // With a mouse over it, a word to try is offered.
      if (e.pointerType !== "mouse") return;
      hovering = true;
      hint += 1;
      if (typed === "") showWords();
    };
    const onDogLeave = () => {
      window.clearTimeout(holding);
      pressed = false;
      hovering = false;
      if (typed === "" && !sayEl.classList.contains("is-heard")) showWords();
    };

    // Dragging the ball, and how fast it was moving when let go. The drag
    // is followed on the window, so it carries on when the pointer leaves
    // the ball, which is only a few px across.
    let trail: { t: number; x: number; y: number }[] = [];
    let dragging: number | null = null;
    const spot = (e: PointerEvent) => ({
      t: e.timeStamp,
      x: e.clientX,
      y: window.innerHeight - e.clientY,
    });
    const onBallDown = (e: PointerEvent) => {
      if (dragging !== null || !dog.grab()) return;
      e.preventDefault();
      dragging = e.pointerId;
      ballEl.classList.add("is-held");
      const p = spot(e);
      trail = [p];
      dog.drag(p.x, p.y);
      window.addEventListener("pointermove", onBallMove);
      window.addEventListener("pointerup", onBallUp);
      window.addEventListener("pointercancel", onBallUp);
      wake();
    };
    const onBallMove = (e: PointerEvent) => {
      if (e.pointerId !== dragging) return;
      const p = spot(e);
      trail = [...trail.filter((s) => p.t - s.t < 90), p];
      dog.drag(p.x, p.y);
    };
    const onBallUp = (e: PointerEvent) => {
      if (e.pointerId !== dragging) return;
      dragging = null;
      ballEl.classList.remove("is-held");
      window.removeEventListener("pointermove", onBallMove);
      window.removeEventListener("pointerup", onBallUp);
      window.removeEventListener("pointercancel", onBallUp);
      const from = trail[0];
      const to = trail[trail.length - 1];
      const seconds = from && to ? (to.t - from.t) / 1000 : 0;
      if (from && to && seconds > 0.012)
        dog.release((to.x - from.x) / seconds, (to.y - from.y) / seconds);
      else dog.release(0, 0);
      wake();
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("resize", wake);
    svg.addEventListener("pointerenter", onDogEnter);
    svg.addEventListener("pointerdown", onDogDown);
    svg.addEventListener("pointerup", onDogUp);
    svg.addEventListener("pointerleave", onDogLeave);
    svg.addEventListener("pointercancel", onDogLeave);
    ballEl.addEventListener("pointerdown", onBallDown);

    return () => {
      window.clearTimeout(entrance);
      window.clearTimeout(sleep);
      window.clearTimeout(hearing);
      window.clearTimeout(fading);
      window.clearTimeout(holding);
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("resize", wake);
      svg.removeEventListener("pointerenter", onDogEnter);
      svg.removeEventListener("pointerdown", onDogDown);
      svg.removeEventListener("pointerup", onDogUp);
      svg.removeEventListener("pointerleave", onDogLeave);
      svg.removeEventListener("pointercancel", onDogLeave);
      ballEl.removeEventListener("pointerdown", onBallDown);
      window.removeEventListener("pointermove", onBallMove);
      window.removeEventListener("pointerup", onBallUp);
      window.removeEventListener("pointercancel", onBallUp);
    };
  }, []);

  return (
    <>
      <div
        ref={wrapRef}
        aria-hidden="true"
        className="dachshund"
        style={{ width: WIDTH }}
      >
        <svg
          ref={svgRef}
          viewBox={`${VIEW_BOX.x} ${VIEW_BOX.y} ${VIEW_BOX.width} ${VIEW_BOX.height}`}
          width={WIDTH}
          fill="#111"
        >
          {parts(STANDING).map((d, i) => (
            <path
              key={i}
              ref={(el) => {
                partRefs.current[i] = el;
              }}
              d={d}
            />
          ))}
        </svg>
      </div>
      <div
        ref={ballRef}
        aria-hidden="true"
        className="dog-ball"
        style={{ width: BALL_RADIUS * 2, height: BALL_RADIUS * 2 }}
      />
      <div ref={specksRef} aria-hidden="true" className="dog-specks">
        {Array.from({ length: SPECKS }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <div ref={zzzRef} aria-hidden="true" className="dog-zzz">
        <span>z</span>
        <span>z</span>
        <span>z</span>
      </div>
      <div ref={sayRef} aria-hidden="true" className="dog-say">
        <span className="said" />
        <span className="caret" />
        <span className="rest" />
      </div>
    </>
  );
};
