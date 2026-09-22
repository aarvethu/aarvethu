'use client';

import { createContext, useContext } from 'react';

const CollegeEditScope = createContext<string | null>(null);

export function CollegeEditScopeProvider({ collegeId, children }: { collegeId: string; children: React.ReactNode }) {
  return <CollegeEditScope.Provider value={collegeId}>{children}</CollegeEditScope.Provider>;
}

export function useCollegeEditScope() {
  return useContext(CollegeEditScope);
}
