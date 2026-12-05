// Compatibility layer: maps the Next.js navigation API used by the imported pages onto TanStack Router.
import { useRouter as useTanRouter, useLocation, useParams as useTanParams } from "@tanstack/react-router";
import { useMemo } from "react";

export function useRouter() {
  const router = useTanRouter();
  return useMemo(
    () => ({
      push: (href: string, _opts?: unknown) => router.history.push(href),
      replace: (href: string, _opts?: unknown) => router.history.replace(href),
      back: () => router.history.back(),
      forward: () => router.history.forward(),
      refresh: () => router.invalidate(),
      prefetch: (_href: string) => {},
    }),
    [router],
  );
}

export function usePathname(): string {
  return useLocation({ select: (l) => l.pathname });
}

export function useSearchParams(): URLSearchParams {
  const searchStr = useLocation({ select: (l) => l.searchStr });
  return useMemo(() => new URLSearchParams(searchStr), [searchStr]);
}

export function useParams<T = Record<string, string>>(): T {
  return (useTanParams as unknown as (o: { strict: boolean }) => T)({ strict: false });
}
