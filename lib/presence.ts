"use client";

import { useEffect, useState } from "react";

export const MOTION_MS = 280;

export function motionDuration(ms = MOTION_MS) {
  if (typeof window === "undefined") return ms;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;
}

export function useExitPresence(open: boolean, duration = MOTION_MS) {
  const [present, setPresent] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const reduced = typeof window !== "undefined" && motionDuration(duration) === 0;

  if (open) {
    if (!present) setPresent(true);
    if (leaving) setLeaving(false);
  } else if (present) {
    if (reduced) {
      setPresent(false);
      if (leaving) setLeaving(false);
    } else if (!leaving) {
      setLeaving(true);
    }
  }

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => {
      setPresent(false);
      setLeaving(false);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [leaving, duration]);

  return { present, leaving };
}
