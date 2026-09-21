// Student apply route: the shared wizard also powers the grant-checked guide
// act-as flow, preserving one UI/state machine and one mutation adapter seam.
'use client';

import { Suspense } from 'react';
import { ApplyWizard } from '@/components/apply-wizard';
import { RoleGate } from '@/components/need-login';

export default function ApplyPage() {
  return (
    <RoleGate role="student">
      <Suspense fallback={null}>
        <ApplyWizard />
      </Suspense>
    </RoleGate>
  );
}
