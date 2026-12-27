'use client';
// /academic-grievance — Academic Grievance (Dec 31 Second Dashboard), kept
// separate from engagement.support_tickets. Body in features/student/grievances.tsx.
import { GrievanceTracker } from '@/features/student/grievances';

export default function AcademicGrievancePage() {
  return <GrievanceTracker />;
}
