'use client';
/**
 * Routing in one place. Components import from here rather than from next/* so the
 * standalone preview bundle can swap in a hash router (scripts/preview/nav.tsx).
 */
import NextLink from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

export const Link = NextLink;
export const usePath = (): string => usePathname() ?? '/';
export function useGo(): (path: string) => void {
  const r = useRouter();
  return (p) => r.push(p);
}
