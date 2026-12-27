"use client";
import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function useLocation() {
  const pathname = usePathname() ?? "/";
  const params = useSearchParams();
  const searchStr = params ? params.toString() : "";
  return { pathname, searchStr };
}

export function useNav() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const params = useSearchParams();
  const searchStr = params ? params.toString() : "";
  const push = useCallback((to: string) => router.push(to), [router]);
  const replace = useCallback((to: string) => router.replace(to), [router]);
  const replaceSearch = useCallback(
    (next: URLSearchParams | string) => {
      const qs = typeof next === "string" ? next : next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname],
  );
  const invalidate = useCallback(() => router.refresh(), [router]);
  return { pathname, searchStr, push, replace, replaceSearch, invalidate, history: { push, replace } };
}

export function useIsActive(href: string) {
  const pathname = usePathname() ?? "/";
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
