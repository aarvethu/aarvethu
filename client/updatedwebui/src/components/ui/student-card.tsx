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
  return <div className={classes('p-6', className)} {...props} />;
}

export function StudentCardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={classes('text-2xl font-semibold', className)} {...props} />;
}

export function StudentCardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={classes('p-6 pt-0', className)} {...props} />;
}
