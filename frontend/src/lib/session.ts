/** What is on screen right now. The tutor, the classroom broadcaster and voice all read it from here. */
import { useSyncExternalStore } from 'react';
import type { Json } from './state';

export interface Current { path: string; title: string; state: Json; explain: string; stats: string }
let current: Current | null = null;
let tutorOpen = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export const session = {
  get: () => current,
  set(c: Current | null) { current = c; emit(); },
  subscribe,
  openTutor(v: boolean) { tutorOpen = v; emit(); },
};
export const useTutorOpen = () => useSyncExternalStore(subscribe, () => tutorOpen, () => false);
export const useCurrent = () => useSyncExternalStore(subscribe, () => current, () => null);
