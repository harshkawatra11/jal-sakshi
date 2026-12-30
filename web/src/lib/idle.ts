/** Runs once the browser has nothing better to do. */
export function whenIdle(run: () => void, wait = 2000) {
  if (typeof requestIdleCallback === "undefined") {
    const timer = setTimeout(run, 300);
    return () => clearTimeout(timer);
  }
  const id = requestIdleCallback(run, { timeout: wait });
  return () => cancelIdleCallback(id);
}
