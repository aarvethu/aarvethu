// Compatibility layer: Next.js <Link href> rendered as a client-side anchor via TanStack Router.
import { forwardRef, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { useRouter } from "@tanstack/react-router";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string | { pathname?: string | null }; prefetch?: boolean; replace?: boolean; scroll?: boolean };

const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, prefetch: _p, replace, scroll: _s, onClick, ...rest }, ref) {
  const router = useRouter();
  const url = typeof href === "string" ? href : href.pathname ?? "/";
  const internal = url.startsWith("/") && !url.startsWith("//");
  return (
    <a
      ref={ref}
      href={url}
      {...rest}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || !internal || rest.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        if (replace) router.history.replace(url);
        else router.history.push(url);
      }}
    />
  );
});
export default Link;
