'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { ConsentScope, GuideConsent } from '@/lib/consent-copy';

export type ConsentListResponse = {
  consents: GuideConsent[];
  scope: ConsentScope;
};

export type ConsentMutationResponse = {
  reference: string;
  changed: boolean;
  consent: GuideConsent;
};

export function useStudentConsents(enabled = true) {
  return useQuery<ConsentListResponse>({
    queryKey: ['student-consents'],
    queryFn: () => api('/student/consents'),
    enabled,
  });
}

export function useGrantConsent() {
  const qc = useQueryClient();
  return useMutation<ConsentMutationResponse, Error, { guideId: string }>({
    mutationFn: ({ guideId }) =>
      api('/student/consents/grant', {
        method: 'POST',
        body: JSON.stringify({ guide_id: guideId }),
      }),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['student-consents'] }),
        qc.invalidateQueries({ queryKey: ['student-guide'] }),
      ]),
  });
}

export function useRevokeConsent() {
  const qc = useQueryClient();
  return useMutation<ConsentMutationResponse, Error, { guideId: string }>({
    mutationFn: ({ guideId }) =>
      api('/student/consents/revoke', {
        method: 'POST',
        body: JSON.stringify({ guide_id: guideId }),
      }),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['student-consents'] }),
        qc.invalidateQueries({ queryKey: ['student-guide'] }),
      ]),
  });
}
