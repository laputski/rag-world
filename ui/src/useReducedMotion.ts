import { useSyncExternalStore } from "react";

/**
 * Whether the reader asked the system for reduced motion.
 *
 * Every motion on the portal asks this first. The setting is read live rather
 * than once: a reader who turns it on with the page open is obeyed at once, not
 * on the next visit.
 *
 * A browser without `matchMedia` is taken to allow motion, which is what the
 * absence of the setting means everywhere else.
 */
const QUERY = "(prefers-reduced-motion: reduce)";

function list(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(QUERY)
    : null;
}

function subscribe(onChange: () => void): () => void {
  const query = list();
  if (!query) return () => {};
  // Safari before 14 knows only the older pair of methods.
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }
  query.addListener(onChange);
  return () => query.removeListener(onChange);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => list()?.matches ?? false, () => false);
}

/** The motion of a change on the portal: short, and eased at both ends. */
export const MOTION = {
  durationMs: 550,
  /** The CSS curve and the chart library's name for the same curve. */
  easingCss: "cubic-bezier(0.65, 0, 0.35, 1)",
  easingChart: "cubicInOut",
} as const;
