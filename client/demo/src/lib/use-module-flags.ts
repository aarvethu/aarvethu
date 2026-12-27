'use client';
// lib/use-module-flags.ts — server-backed module release flags (GET /modules).
// The student dashboard and the sandboxed /learning catalogue read enabled
// state from here; no client-side defaults stand in for the server.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { ModuleFlagMap } from '@/lib/campus-modules';

interface ModuleFlagRow {
  key: string;
  enabled: boolean;
}

export function useModuleFlags(enabled = true) {
  return useQuery<ModuleFlagMap>({
    queryKey: ['module-flags'],
    queryFn: async () => {
      const res = await api<{ modules: ModuleFlagRow[] }>('/modules');
      const flags: ModuleFlagMap = {};
      for (const m of res.modules ?? []) flags[m.key] = m.enabled;
      return flags;
    },
    enabled,
  });
}
