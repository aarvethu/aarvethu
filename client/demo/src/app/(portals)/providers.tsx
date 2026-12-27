"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ProtoBar } from "@/kit/shell";
import { runClaimSweep } from "@/services";

export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    runClaimSweep(true);
  }, []);

  return (
    <>
      {ready ? (
        <>
          <ProtoBar />
          {children}
        </>
      ) : (
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Loading Aarvethu…
        </div>
      )}
      <Toaster position="bottom-right" richColors closeButton />
    </>
  );
}
