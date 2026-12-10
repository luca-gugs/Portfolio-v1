import Router from "next/router";
import { useEffect } from "react";

/**
 * Moving between pages. The pages lie side by side with the homepage on
 * the left, so going to a post slides everything off to the left and going
 * back slides it off to the right. The dog follows: see Dachshund.tsx.
 */

/** How long the old page takes to go, and the new one to come in. */
const OUT_MS = 150;
const IN_MS = 300;

const pathOf = (url: string) => url.split(/[?#]/)[0] ?? "";

/** Which way a move to `url` goes: "back" toward the homepage, else "on". */
export const shiftTo = (url: string) => (pathOf(url) === "/" ? "back" : "on");

/** True when `url` is a different page from the one being shown. */
export const leavesPage = (url: string) =>
  pathOf(url) !== pathOf(Router.asPath);

const calm = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The link under a pointer or click, if it goes to another page of this
 * site in this tab.
 */
export const pageLink = (target: EventTarget | null): URL | null => {
  const a = target instanceof Element ? target.closest("a[href]") : null;
  if (!(a instanceof HTMLAnchorElement)) return null;
  if (a.target === "_blank" || a.hasAttribute("download")) return null;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  // A file, such as a PDF, is not a page.
  if (/\.[a-z0-9]+$/i.test(url.pathname)) return null;
  return url.pathname === window.location.pathname ? null : url;
};

/**
 * Slides the page out before a link is followed and the next one in after.
 * The state lives in classes on <html>, which the styles and the dog read:
 * `page-leaving`, then `page-arriving`, with `data-shift` for the way.
 */
export const usePageShift = () => {
  useEffect(() => {
    const root = document.documentElement;
    let going = 0;
    let settling = 0;
    let moved = false;

    const leave = (url: string) => {
      window.clearTimeout(settling);
      root.dataset.shift = shiftTo(url);
      root.classList.remove("page-arriving");
      root.classList.add("page-leaving");
    };

    // A plain click on a link to another page: the page goes first, and
    // then the link is followed.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || calm()) return;
      const url = pageLink(e.target);
      if (!url) return;
      e.preventDefault();
      if (going) return;
      leave(url.pathname);
      going = window.setTimeout(() => {
        going = 0;
        void Router.push(url.pathname + url.search + url.hash);
      }, OUT_MS);
    };

    // Back and forward buttons come straight here, with no click first.
    const onStart = (url: string) => {
      moved = leavesPage(url);
      if (moved && !calm()) leave(url);
    };
    const onDone = (url: string) => {
      root.classList.remove("page-leaving");
      if (!moved || calm()) return;
      root.dataset.shift = shiftTo(url);
      root.classList.add("page-arriving");
      window.clearTimeout(settling);
      settling = window.setTimeout(
        () => root.classList.remove("page-arriving"),
        IN_MS + 60,
      );
    };
    const onError = () => root.classList.remove("page-leaving");

    document.addEventListener("click", onClick, true);
    Router.events.on("routeChangeStart", onStart);
    Router.events.on("routeChangeComplete", onDone);
    Router.events.on("routeChangeError", onError);
    return () => {
      window.clearTimeout(going);
      window.clearTimeout(settling);
      document.removeEventListener("click", onClick, true);
      Router.events.off("routeChangeStart", onStart);
      Router.events.off("routeChangeComplete", onDone);
      Router.events.off("routeChangeError", onError);
      root.classList.remove("page-leaving", "page-arriving");
    };
  }, []);
};
