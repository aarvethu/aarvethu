'use client';

// features/support/college-management.tsx — Support entry point for the shared
// College Management hub: same directory, creation flow and modals as Admin,
// with bank details read-only and publish/delete left to Admin (server-enforced).

import { CollegeManagementPanel } from '@/features/shared/college-management-panel';

export function CollegeManagement() {
  return <CollegeManagementPanel support />;
}
