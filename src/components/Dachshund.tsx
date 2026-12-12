import Router from "next/router";
import { useEffect, useRef } from "react";

import {
  BALL_RADIUS,
  BED_WIDE,
  createDog,
  finishPhrase,
  hearAtOnce,
  hearCommand,
  type Frame,
} from "./dachshund-brain";
import { STAND, VIEW_BOX, draw, type Drawing } from "./dachshund-rig";
import { leavesPage, pageLink, shiftTo } from "./page-shift";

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
/** Resting the pointer on a link this long looks like going somewhere. */
const LINGER_MS = 220;
/** Away from the tab for this many seconds, and she is glad to see you. */
const MISSED_AFTER = 20;
/** Most bits of dirt in the air at once. */
const SPECKS = 8;
/** The pocket guide is also a way to ask for a trick on touchscreens. */
const TRICKS = [
  "catch",
  "zoomies",
  "paw",
  "beg",
  "spin",
  "speak",
  "roll over",
  "play dead",
  "jump",
  "stretch",
  "sneeze",
  "dig",
  "sit",
  "down",
  "stand",
  "stay",
  "ok",
  "come",
  "fetch",
  "drop it",
  "sniff",
  "treat",
  "bed",
  "nap",
];
const HINT_MS = 2400;
/** Where her bed was last left, kept from one visit to the next. */
const BED_KEY = "honey-bed";
/** The page her bed is on, and the one shown when there is no such page. */
const HOME = "/";
const NOT_FOUND = "/404";

/** Her bed is drawn in two layers, and she lies between them. */
const BED_TALL = 12;
const bedRim = (w: number) =>
  `M0 12C0 5 1.5 1.5 6 1.5C10 1.5 12 4.2 17 4.6L${w - 17} 4.6C${w - 12} 4.2 ${
    w - 10
  } 1.5 ${w - 6} 1.5C${w - 1.5} 1.5 ${w} 5 ${w} 12Z`;
const bedLip = (w: number) =>
  `M0 12C0 7 1.5 3.6 6 3.6C10.5 3.6 12 7.2 18 7.4L${w - 18} 7.4C${w - 12} 7.2 ${
    w - 10.5
  } 3.6 ${w - 6} 3.6C${w - 1.5} 3.6 ${w} 7 ${w} 12Z`;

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
 * Honey, a small black dog (dachshund chihuahua mix). The red dot after
 * the name drops off the heading, and when it lands she runs in, grabs it,
 * gives it a shake, drops it and looks round at you. Left alone she chews
 * the ball, sniffs about, digs, rolls over, naps and wanders. On the
 * homepage she goes and fetches her bed, and that is where she sleeps.
 *
 * Type a word anywhere on the page and she obeys: sit, down, stand, stay,
 * ok, come, fetch, drop it, roll over, dig, nap, paw, beg, spin, speak,
 * play dead, jump, bed, treat, zoomies, good girl, no, catch, sneeze.
 * What you type shows in small letters above her, and she knows her name.
 *
 * Drag the ball and let go to throw it. Hold it high and she lines up
 * for a catch. Clicking her moves her to her next posture,
 * pressing and holding means stay, and stroking her while she lies down
 * gets you her belly. Her bed can be dragged to wherever you want it.
 *
 * She comes with you from page to page: see page-shift.ts.
 */
export const Dachshund = () => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const ballRef = useRef<HTMLDivElement>(null);
  const sayRef = useRef<HTMLDivElement>(null);
  const zzzRef = useRef<HTMLDivElement>(null);
  const specksRef = useRef<HTMLDivElement>(null);
  const bedRimRef = useRef<SVGSVGElement>(null);
  const bedLipRef = useRef<SVGSVGElement>(null);
  const treatRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const barkRef = useRef<SVGSVGElement>(null);
  /** Every path of the dog, in drawing order. */
  const partRefs = useRef<(SVGPathElement | null)[]>([]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const svg = svgRef.current;
    const ballEl = ballRef.current;
    const sayEl = sayRef.current;
    const zzzEl = zzzRef.current;
    const specksEl = specksRef.current;
    const rimEl = bedRimRef.current;
    const lipEl = bedLipRef.current;
    const treatEl = treatRef.current;
    const barkEl = barkRef.current;
    const guide = guideRef.current;
    const trigger = guide?.querySelector("button");
    const menu = guide?.querySelector("dialog");
    if (!guide || !trigger || !menu) return;
    if (!wrap || !svg || !ballEl || !sayEl || !zzzEl || !specksEl) return;
    if (!rimEl || !lipEl || !treatEl || !barkEl) return;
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
    /** What was last put on screen, so nothing is written twice. */
    const drawn: string[] = [];
    let barksSeen = 0;
    let ready = false;
    let bedSaved = NaN;

    const move = (el: HTMLElement | SVGElement, x: number, up: number) => {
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
      move(wrap, f.x - WIDTH / 2, f.lift);
      parts(draw(f.pose, f.view)).forEach((d, i) => {
        if (drawn[i] === d) return;
        drawn[i] = d;
        partRefs.current[i]?.setAttribute("d", d);
      });

      ballEl.style.visibility = f.ball.visible ? "visible" : "hidden";
      ballEl.style.pointerEvents = f.ball.loose ? "auto" : "none";
      move(ballEl, f.ball.x - BALL_RADIUS, f.ball.y - BALL_RADIUS);

      // Her bed: tipped up by whichever end she has hold of.
      for (const el of [rimEl, lipEl]) {
        el.style.visibility = f.bed.visible ? "visible" : "hidden";
        el.style.pointerEvents = f.bed.loose ? "auto" : "none";
        el.style.transformOrigin = f.bed.tilt >= 0 ? "0 100%" : "100% 100%";
        el.style.transform = `translate3d(${(f.bed.x - BED_WIDE / 2).toFixed(
          2,
        )}px, 0, 0) rotate(${(-f.bed.tilt).toFixed(2)}deg)`;
      }
      // Wherever it is left is where it will be next time.
      if (f.bed.loose && f.bed.x !== bedSaved) {
        bedSaved = f.bed.x;
        try {
          window.localStorage.setItem(BED_KEY, String(Math.round(f.bed.x)));
        } catch {
          // No storage: she will just fetch it again next time.
        }
      }

      treatEl.style.visibility = f.treat ? "visible" : "hidden";
      if (f.treat) move(treatEl, f.treat.x - 2.5, f.treat.y - 2);

      // Asleep she breathes slowly, and z's drift up from her head. Awake
      // and lying quiet she breathes too, only just.
      wrap.classList.toggle("is-asleep", f.sleeping !== null);
      wrap.classList.toggle("is-resting", f.resting);
      zzzEl.classList.toggle("is-on", f.sleeping !== null);
      if (f.sleeping) move(zzzEl, f.sleeping.x, f.sleeping.y);

      speckEls.forEach((el, i) => {
        const speck = f.specks[i];
        el.style.opacity = speck ? "1" : "0";
        if (speck) move(el, speck.x - 1, speck.y - 1);
      });

      // A bark: three short marks fly out from her mouth.
      if (f.bark.count !== barksSeen) {
        barksSeen = f.bark.count;
        const way = f.bark.facing;
        barkEl.style.transform = `translate3d(${(f.bark.x + way * 4).toFixed(
          1,
        )}px, ${(-f.bark.y + 6).toFixed(1)}px, 0) scaleX(${way})`;
        barkEl.animate(
          [
            { opacity: 0.9, translate: "0 0" },
            { opacity: 0, translate: `${4 * way}px 0` },
          ],
          { duration: 260, easing: "ease-out" },
        );
      }

      if (f.visible) dogX = f.x;
      ready = f.visible && dogX > 0 && dogX < window.innerWidth;
      if (!menu.open) {
        guide.hidden = !ready;
        guide.style.left = `${Math.min(
          Math.max(dogX, 46),
          window.innerWidth - 46,
        )}px`;
      }
      placeWords();
    };

    const tick = (now: number) => {
      // After a pause this is the whole pause, so the dog's clock catches up.
      const frame = dog.step((now - last) / 1000, window.innerWidth);
      last = Math.max(last, now);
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
    /**
     * Something is being done to the dog. Her clock only moves when a frame
     * is drawn, and none is while nothing is moving or the tab is hidden,
     * so it is brought up to now first. Then whatever is set from here runs
     * for as long as it should.
     */
    const poke = (act: () => void, show = false) => {
      const now = performance.now();
      const frame = dog.step((now - last) / 1000, window.innerWidth);
      last = Math.max(last, now);
      act();
      if (show) render(dog.step(0, window.innerWidth));
      else if (!running) render(frame);
      wake();
    };

    // Her bed is on the homepage, where it was left last time. On a page
    // that does not exist she has a look for it.
    dog.atPage(Router.pathname === HOME, Router.pathname === NOT_FOUND);
    try {
      const at = Number(window.localStorage.getItem(BED_KEY) ?? NaN);
      if (Number.isFinite(at)) dog.setBed(at, window.innerWidth);
    } catch {
      // No storage: no bed until she fetches it.
    }
    render(dog.step(0, window.innerWidth));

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
      poke(() => dog.enter(window.innerWidth, calm, drop));
    };
    const entrance = window.setTimeout(begin, ENTER_AFTER_MS);

    // Words typed anywhere on the page, shown above the dog as they go.
    let typed = "";
    let hiding = 0;
    const hideHint = () => {
      window.clearTimeout(hiding);
      guide.classList.remove("is-near");
    };
    const offerHint = () => {
      window.clearTimeout(hiding);
      if (!typed && !menu.open && !sayEl.classList.contains("is-on"))
        guide.classList.add("is-near");
    };
    const fadeHint = () => {
      window.clearTimeout(hiding);
      hiding = window.setTimeout(hideHint, HINT_MS);
    };
    let hearing = 0;
    let fading = 0;
    const showWords = () => {
      saidEl.textContent = typed;
      hideHint();
      restEl.textContent = finishPhrase(typed);
      sayEl.classList.remove("is-heard", "is-missed");
      sayEl.classList.toggle("is-on", typed !== "");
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
      else if (command) poke(() => dog.command(command, window.innerWidth));
      else poke(() => dog.puzzle());
      // Leave the words up for a moment, then let them fade.
      restEl.textContent = "";
      sayEl.classList.add(command ? "is-heard" : "is-missed");
      window.clearTimeout(fading);
      fading = window.setTimeout(() => {
        if (typed === "") sayEl.classList.remove("is-on");
      }, SAID_FOR_MS);
    };
    // Freeze the guide at the spot where it opened so a moving dog
    // never pulls a button out from under a finger.
    const closeGuide = () => {
      if (!menu.open) return;
      menu.close();
      trigger.setAttribute("aria-expanded", "false");
      hideHint();
      wake();
    };
    const openGuide = () => {
      if (menu.open) return closeGuide();
      if (!ready) return;
      window.clearTimeout(hearing);
      typed = "";
      showWords();
      guide.style.setProperty("--guide-x", `${dogX}px`);
      menu.show();
      trigger.setAttribute("aria-expanded", "true");
    };
    const choose = (e: MouseEvent) => {
      const button =
        e.target instanceof Element ? e.target.closest("button") : null;
      if (!button) return;
      closeGuide();
      if (button.value) {
        typed = button.value;
        showWords();
        hear();
      }
    };
    const dismiss = (e: Event) => {
      if (e.target instanceof Node && !guide.contains(e.target)) closeGuide();
    };
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      )
        return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el && (el.isContentEditable || el.closest("input, textarea, select")))
        return;
      if (e.key === "?" && ready && !e.repeat) {
        e.preventDefault();
        openGuide();
        return;
      }
      if (menu.open && e.key === "Escape") return closeGuide();
      if ((e.key === "Enter" || e.key === " ") && el?.closest("button")) return;
      if (menu.open && /^[a-z]$/i.test(e.key)) closeGuide();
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
      // Update the target for the next frame. A high-polling mouse can
      // send many more events than we can usefully simulate or draw.
      if (guide.contains(e.target as Node)) return;
      dog.pointer(e.clientX, window.innerHeight - e.clientY);
      wake();
    };

    // A pointer resting on a link to another page: she can tell you are
    // about to go somewhere, and is up and ready to come.
    let lingering = 0;
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !pageLink(e.target)) return;
      window.clearTimeout(lingering);
      lingering = window.setTimeout(
        () => poke(() => dog.anticipate()),
        LINGER_MS,
      );
    };
    const onOut = (e: PointerEvent) => {
      if (pageLink(e.target)) window.clearTimeout(lingering);
    };

    // The page changes, and she comes too. The old page has gone off to one
    // side with her on it, so she runs in from that side to catch up.
    let moved = false;
    const onRouteStart = (url: string) => {
      closeGuide();
      hideHint();
      moved = leavesPage(url);
    };
    const onRouteDone = (url: string) => {
      if (!moved) return;
      const from = shiftTo(url) === "back" ? 1 : -1;
      poke(
        () =>
          dog.travel(
            from,
            Router.pathname === HOME,
            window.innerWidth,
            Router.pathname === NOT_FOUND,
          ),
        true,
      );
    };

    // Back after a while in another tab: she is pleased to see you.
    let leftAt = 0;
    const onVisibility = () => {
      if (document.hidden) {
        leftAt = performance.now();
        return;
      }
      const away = leftAt ? (performance.now() - leftAt) / 1000 : 0;
      leftAt = 0;
      if (away >= MISSED_AFTER) poke(() => dog.greet(away));
    };

    // A click on the dog, a press and hold, or a stroke.
    let pressed: number | null = null;
    let held = false;
    let holding = 0;
    let stroke = 0;
    let lastTouch = { x: 0, y: 0 };
    const cancelPress = () => {
      window.clearTimeout(holding);
      pressed = null;
    };
    const onDogDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.ctrlKey || !e.isPrimary) return;
      pressed = e.pointerId;
      svg.setPointerCapture(e.pointerId);
      held = false;
      stroke = 0;
      lastTouch = { x: e.clientX, y: e.clientY };
      holding = window.setTimeout(() => {
        held = true;
        poke(() => dog.command("stay", window.innerWidth));
      }, HOLD_MS);
    };
    const onDogUp = (e: PointerEvent) => {
      if (pressed !== e.pointerId) return;
      cancelPress();
      if (!held && stroke < 6) {
        poke(() => dog.tap());
        offerHint();
        fadeHint();
      }
    };
    const onDogEnter = () => {
      poke(() => dog.notice());
      offerHint();
    };
    const onDogMove = (e: PointerEvent) => {
      if (pressed === e.pointerId) {
        const far = Math.hypot(
          e.clientX - lastTouch.x,
          e.clientY - lastTouch.y,
        );
        lastTouch = { x: e.clientX, y: e.clientY };
        stroke += far;
        if (stroke < 6 || held) return;
        window.clearTimeout(holding);
        // Keep contact through the little gaps between her paws.
        if (
          Math.abs(e.clientX - dogX) <= WIDTH / 2 + 6 &&
          window.innerHeight - e.clientY < 54
        )
          poke(() => dog.pet(far));
      } else if (e.pointerType === "mouse" && pressed === null) {
        const far = Math.hypot(e.movementX, e.movementY);
        if (far > 0) poke(() => dog.pet(far));
      }
    };

    // Dragging the ball, and how fast it was moving when let go. The drag
    // is followed on the window, so it carries on when the pointer leaves
    // the ball, which is only a few px across.
    let trail: { t: number; x: number; y: number }[] = [];
    let dragging: number | null = null;
    /** The pointer that has hold of her bed, if one has. */
    let hauling: number | null = null;
    const spot = (e: PointerEvent) => ({
      t: e.timeStamp,
      x: e.clientX,
      y: window.innerHeight - e.clientY,
    });
    const onBallDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.ctrlKey) return;
      if (dragging !== null || hauling !== null) return;
      let got = false;
      poke(() => {
        got = dog.grab();
      });
      if (!got) return;
      e.preventDefault();
      dragging = e.pointerId;
      ballEl.classList.add("is-held");
      const p = spot(e);
      trail = [p];
      dog.drag(p.x, p.y);
      window.addEventListener("pointermove", onBallMove);
      window.addEventListener("pointerup", onBallUp);
      window.addEventListener("pointercancel", onBallUp);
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
      // Letting go after holding still is a drop, even after a fast drag.
      const from =
        e.type === "pointercancel"
          ? undefined
          : trail.find((p) => e.timeStamp - p.t < 90);
      const to = trail[trail.length - 1];
      const seconds = from && to ? (to.t - from.t) / 1000 : 0;
      poke(() => {
        if (from && to && seconds > 0.012)
          dog.release((to.x - from.x) / seconds, (to.y - from.y) / seconds);
        else dog.release(0, 0);
      });
    };

    // Dragging her bed along the floor to somewhere else.
    let gripAt = 0;
    const onBedDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.ctrlKey) return;
      if (hauling !== null || dragging !== null) return;
      let got = false;
      poke(() => {
        got = dog.bedGrab();
      });
      if (!got) return;
      e.preventDefault();
      hauling = e.pointerId;
      // Keep hold of the same part of it that was picked up.
      const box = lipEl.getBoundingClientRect();
      gripAt = e.clientX - (box.left + box.width / 2);
      document.documentElement.classList.add("dog-bed-held");
      window.addEventListener("pointermove", onBedMove);
      window.addEventListener("pointerup", onBedUp);
      window.addEventListener("pointercancel", onBedUp);
    };
    const onBedMove = (e: PointerEvent) => {
      if (e.pointerId !== hauling) return;
      poke(() => dog.bedDrag(e.clientX - gripAt));
    };
    const onBedUp = (e: PointerEvent) => {
      if (e.pointerId !== hauling) return;
      hauling = null;
      document.documentElement.classList.remove("dog-bed-held");
      window.removeEventListener("pointermove", onBedMove);
      window.removeEventListener("pointerup", onBedUp);
      window.removeEventListener("pointercancel", onBedUp);
      poke(() => dog.bedRelease());
    };

    trigger.addEventListener("click", openGuide);
    menu.addEventListener("click", choose);
    guide.addEventListener("pointerenter", offerHint);
    guide.addEventListener("pointerleave", fadeHint);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("resize", wake);
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("visibilitychange", onVisibility);
    Router.events.on("routeChangeStart", onRouteStart);
    Router.events.on("routeChangeComplete", onRouteDone);
    svg.addEventListener("pointerenter", onDogEnter);
    svg.addEventListener("pointerdown", onDogDown);
    svg.addEventListener("pointerup", onDogUp);
    svg.addEventListener("pointermove", onDogMove);
    svg.addEventListener("pointerleave", fadeHint);
    svg.addEventListener("pointercancel", cancelPress);
    ballEl.addEventListener("pointerdown", onBallDown);
    rimEl.addEventListener("pointerdown", onBedDown);
    lipEl.addEventListener("pointerdown", onBedDown);

    return () => {
      window.clearTimeout(entrance);
      window.clearTimeout(sleep);
      window.clearTimeout(hearing);
      window.clearTimeout(fading);
      window.clearTimeout(holding);
      window.clearTimeout(lingering);
      cancelAnimationFrame(raf);
      window.clearTimeout(hiding);
      trigger.removeEventListener("click", openGuide);
      menu.removeEventListener("click", choose);
      guide.removeEventListener("pointerenter", offerHint);
      guide.removeEventListener("pointerleave", fadeHint);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("resize", wake);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("visibilitychange", onVisibility);
      Router.events.off("routeChangeStart", onRouteStart);
      Router.events.off("routeChangeComplete", onRouteDone);
      svg.removeEventListener("pointerenter", onDogEnter);
      svg.removeEventListener("pointerdown", onDogDown);
      svg.removeEventListener("pointerup", onDogUp);
      svg.removeEventListener("pointermove", onDogMove);
      svg.removeEventListener("pointerleave", fadeHint);
      svg.removeEventListener("pointercancel", cancelPress);
      ballEl.removeEventListener("pointerdown", onBallDown);
      rimEl.removeEventListener("pointerdown", onBedDown);
      lipEl.removeEventListener("pointerdown", onBedDown);
      window.removeEventListener("pointermove", onBallMove);
      window.removeEventListener("pointerup", onBallUp);
      window.removeEventListener("pointercancel", onBallUp);
      window.removeEventListener("pointermove", onBedMove);
      window.removeEventListener("pointerup", onBedUp);
      window.removeEventListener("pointercancel", onBedUp);
      document.documentElement.classList.remove("dog-bed-held");
    };
  }, []);

  const bed = { width: BED_WIDE, height: BED_TALL };
  return (
    <>
      <svg
        ref={bedRimRef}
        aria-hidden="true"
        className="dog-bed is-rim"
        viewBox={`0 0 ${BED_WIDE} ${BED_TALL}`}
        {...bed}
      >
        <path d={bedRim(BED_WIDE)} />
      </svg>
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
      <svg
        ref={bedLipRef}
        aria-hidden="true"
        className="dog-bed is-lip"
        viewBox={`0 0 ${BED_WIDE} ${BED_TALL}`}
        {...bed}
      >
        <path d={bedLip(BED_WIDE)} />
      </svg>
      <div
        ref={ballRef}
        aria-hidden="true"
        className="dog-ball"
        style={{ width: BALL_RADIUS * 2, height: BALL_RADIUS * 2 }}
      />
      <div ref={treatRef} aria-hidden="true" className="dog-treat" />
      <div ref={specksRef} aria-hidden="true" className="dog-specks">
        {Array.from({ length: SPECKS }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <svg
        ref={barkRef}
        aria-hidden="true"
        className="dog-bark"
        viewBox="0 0 8 12"
        width="8"
        height="12"
      >
        <path d="M1 3.2L5 1M1.6 6H6.6M1 8.8L5 11" />
      </svg>
      <div ref={zzzRef} aria-hidden="true" className="dog-zzz">
        <span>z</span>
        <span>z</span>
        <span>z</span>
      </div>
      <div ref={guideRef} className="dog-guide" hidden>
        <button
          type="button"
          aria-label="Honey’s tricks"
          aria-expanded="false"
          aria-haspopup="dialog"
        >
          tricks <kbd>?</kbd>
        </button>
        <dialog aria-label="Honey’s tricks">
          <header>
            <strong>Honey</strong>
            <button type="button" aria-label="Close tricks">
              ×
            </button>
          </header>
          <div>
            {TRICKS.map((word) => (
              <button type="button" key={word} value={word}>
                {word}
              </button>
            ))}
          </div>
          <p>Hold the ball high, then let go.</p>
        </dialog>
      </div>
      <div ref={sayRef} aria-hidden="true" className="dog-say">
        <span className="said" />
        <span className="caret" />
        <span className="rest" />
      </div>
    </>
  );
};
