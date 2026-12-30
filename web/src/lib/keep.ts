/**
 * Answers already read, kept for the life of the tab, so a screen that is opened again draws at once.
 * A key must name everything the answer depends on: the session, the state version, the settings.
 */
const held = new Map<string, { reply: Promise<unknown>; value?: unknown }>();
const MOST = 150;

function hold(key: string, item: { reply: Promise<unknown>; value?: unknown }) {
  held.delete(key);
  held.set(key, item);
  while (held.size > MOST) held.delete(held.keys().next().value!);
}

/** Reads once per key. A second caller shares the first request, and a failure is forgotten so it can be tried again. */
export function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  const have = held.get(key);
  if (have) return have.reply as Promise<T>;
  const item: { reply: Promise<unknown>; value?: unknown } = { reply: Promise.resolve() };
  const reply = load().then(
    (value) => {
      item.value = value;
      return value;
    },
    (e) => {
      if (held.get(key) === item) held.delete(key);
      throw e;
    },
  );
  item.reply = reply;
  hold(key, item);
  return reply;
}

/** The answer if it is already here. */
export const recall = <T>(key: string) => held.get(key)?.value as T | undefined;

export const keep = <T>(key: string, value: T) => hold(key, { reply: Promise.resolve(value), value });
