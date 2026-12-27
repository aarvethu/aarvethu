"use client";

import * as React from "react";

const PortalSurfaceContext = React.createContext<string | null>(null);

export function PortalSurfaceProvider({ surface, children }: { surface: string; children: React.ReactNode }) {
  return <PortalSurfaceContext.Provider value={surface}>{children}</PortalSurfaceContext.Provider>;
}

export function usePortalSurface() {
  return React.useContext(PortalSurfaceContext);
}

export function portalSurfaceAttr(surface: string | null): { "data-portal-surface"?: string; "data-surface"?: string } {
  return surface ? { "data-portal-surface": "", "data-surface": surface } : {};
}
