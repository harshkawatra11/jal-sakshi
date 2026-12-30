"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False on the server and while this component takes over the server's HTML, true from then on. Parts of a page
 * hydrate at different times, so anything read from the session has to wait for its own part to be ready.
 */
export const useHydrated = () => useSyncExternalStore(subscribe, () => true, () => false);
