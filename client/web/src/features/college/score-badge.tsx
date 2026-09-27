// features/college/score-badge.tsx — the college top-bar AARVETHU Score pill.
// Shares the ['college-portal'] query cache with CollegeArea, so it adds no
// extra request when the portal is already loaded, and renders nothing until a
// score is available.
'use client';
import { useCollegePortal } from '@/features/college/hooks';
import { ScorePill } from '@/components/ui/score-gauge';
import { hasSessionCookie } from '@/lib/session-cookie';

export function CollegeScoreBadge() {
  // Only probe the portal when a session cookie exists; a dead session leaves
  // the badge rendering null without firing a 401.
  const { data } = useCollegePortal(hasSessionCookie());
  const health = data?.score_health;
  if (!health) return null;
  return <ScorePill health={health} rules={data?.scoring_rules} className="hidden sm:block" />;
}
