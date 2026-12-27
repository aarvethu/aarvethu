type LoaderProps = {
  label?: string;
};

// Single swap point for a future custom loading animation.
function LoaderAnimation({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`${compact ? 'h-6 w-6 border-[3px]' : 'h-10 w-10 border-4'} animate-spin rounded-full border-lumina-border border-t-lumina-primary motion-reduce:animate-pulse`}
    />
  );
}

export function FullScreenLoader({ label }: LoaderProps) {
  return (
    <div
      className="flex min-h-dvh w-full items-center justify-center bg-lumina-background text-lumina-foreground"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-3">
        <LoaderAnimation />
        {label ? (
          <p className="text-sm text-lumina-muted-foreground">{label}</p>
        ) : (
          <span className="sr-only">Loading</span>
        )}
      </div>
    </div>
  );
}

export function InlineLoader({ label }: LoaderProps) {
  return (
    <div
      className="flex w-full items-center justify-center py-20 text-lumina-foreground"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-2">
        <LoaderAnimation compact />
        {label ? (
          <p className="text-sm text-lumina-muted-foreground">{label}</p>
        ) : (
          <span className="sr-only">Loading</span>
        )}
      </div>
    </div>
  );
}
