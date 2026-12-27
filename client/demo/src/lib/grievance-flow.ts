// lib/grievance-flow.ts — pure labels/transitions shared by the grievance and
// NILA screens (Slice 6). Mirrors the server rules without calling the API.

export const ESCALATION_DESTINATIONS = ['mediation', 'escalation', 'government'] as const;
export type EscalationDestination = (typeof ESCALATION_DESTINATIONS)[number];

export const ESCALATION_LABELS: Record<EscalationDestination, string> = {
  mediation: 'Ask AARVETHU to mediate',
  escalation: 'Escalate to the college grievance officer',
  government: 'Forward to the government portal',
};

export const TRIAGE_ACTIONS = ['flag_sensitive', 'safe_next_step', 'block_evidence_share'] as const;
export type TriageAction = (typeof TRIAGE_ACTIONS)[number];

export const TRIAGE_LABELS: Record<TriageAction, string> = {
  flag_sensitive: 'Flag as sensitive (restricted)',
  safe_next_step: 'Record a safer next step',
  block_evidence_share: 'Block sharing evidence with the college',
};

export function canEscalate(status: string): boolean {
  return status !== 'closed';
}

export function canReopen(status: string): boolean {
  return status === 'resolved' || status === 'closed';
}

export function reopenReasonError(reason: string): string {
  const n = [...reason.trim()].length;
  if (n < 10) return 'Explain why you disagree in at least 10 characters.';
  if (n > 2000) return 'Keep the reason under 2000 characters.';
  return '';
}

export function triageNoteError(note: string): string {
  const n = [...note.trim()].length;
  if (n < 3) return 'Add a triage note of at least 3 characters.';
  if (n > 2000) return 'Keep the triage note under 2000 characters.';
  return '';
}

export function escalationPreviewPath(id: string, destination: EscalationDestination): string {
  return `/student/academic-grievances/${id}/escalation-preview?destination=${destination}`;
}

export function nilaHumanReferenceLabel(reference?: string): string {
  return reference
    ? `Reference ${reference} — Support will review your question.`
    : 'No human review requested yet.';
}
