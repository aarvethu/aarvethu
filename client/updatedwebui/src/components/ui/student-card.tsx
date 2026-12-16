import type { HTMLAttributes } from 'react';

function classes(...values: Array<string | undefined | false>) {
  return values.filter(Boolean).join(' ');
}

export function StudentCard({
  className,
  hover = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div
      className={classes(
        'min-w-0 overflow-hidden rounded-[32px] border-0 bg-lumina-card text-lumina-foreground shadow-[var(--lumina-card-shadow)]',
        hover && 'student-card-hover hover:shadow-lg',
        className,
      )}
      {...props}
    />
  );
}

export function StudentCardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  // 24px keeps the 4pt grid (`--aur-s-6`); content sits flush under the header.
  return <div className={classes('p-[var(--aur-s-6)]', className)} {...props} />;
}

export function StudentCardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={classes('text-2xl font-semibold', className)} {...props} />;
}

export function StudentCardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  // An inset panel inside this card takes
  // `calc(var(--aur-r-2xl) - var(--aur-s-6))` so radii stay concentric (Rule 4).
  return <div className={classes('p-[var(--aur-s-6)] pt-0', className)} {...props} />;
}
