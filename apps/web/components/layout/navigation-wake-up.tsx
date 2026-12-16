"use client";
import { startTransition, useEffect, useReducer } from "react";

/** Milliseconds after a navigation starts. A navigation that finished earlier ignores the rest. */
const WAKE_UPS_MS = [100, 250, 500, 1000, 2000, 4000, 8000, 16000];

/**
 * Keeps clicks from being lost. The React build bundled with Next 15 can miss the signal that the
 * data of a pending navigation is ready, and then the old page stays for ever (react#36134). Any
 * state update makes React look at the pending navigation again, so this component makes a few
 * empty ones. Remove it, and the event in instrumentation-client.ts, with Next 16.3 or later.
 */
export function NavigationWakeUp() {
  const [, wakeUp] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    const cancel = () => timers.forEach(clearTimeout);
    const schedule = () => {
      cancel();
      // As a transition, the update joins the pending navigation instead of interrupting it.
      timers = WAKE_UPS_MS.map((delay) => setTimeout(() => startTransition(wakeUp), delay));
    };
    window.addEventListener("talkytown:navigation-start", schedule);
    return () => {
      cancel();
      window.removeEventListener("talkytown:navigation-start", schedule);
    };
  }, []);
  return null;
}
