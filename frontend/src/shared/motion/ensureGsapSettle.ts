/**
 * Ensures GSAP root timeline tweens always advance to completion even when
 * Chromium throttles requestAnimationFrame in occluded/unfocused viewports
 * or between discrete touch/wheel scroll steps.
 *
 * On normal 60/120Hz active displays where gsap.ticker ticks every 8-16ms,
 * the elapsed check skips redundant ticks cleanly.
 */
export function ensureGsapSettle(gsap: any, totalDurationMs = 1150): () => void {
  if (typeof window === 'undefined' || !gsap?.ticker?.tick) {
    return () => {};
  }

  const checkpoints = [100, 240, 420, 640, 860, totalDurationMs, totalDurationMs + 180];
  const timers = checkpoints.map((ms) =>
    window.setTimeout(() => {
      try {
        gsap.ticker.wake?.();
        gsap.ticker.tick();
      } catch {
        // Ignore if ticker was torn down
      }
    }, ms)
  );

  return () => {
    timers.forEach((id) => window.clearTimeout(id));
  };
}
