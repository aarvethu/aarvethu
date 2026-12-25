// lib/certificate-flow.ts — pure labels/shape checks for the My Campus
// Certificates card (STU-HUB-CERTS). Mirrors the certificate_returns statuses
// stored by the server; never invents a state the API did not return.

export type CertificateRecord = {
  id: string;
  application_id?: string;
  app_number: string;
  status: string;
  courier_ref?: string;
  note?: string;
};

export const CERTIFICATE_STATUS_LABELS: Record<string, string> = {
  held: 'Held by college',
  dispatched: 'Dispatched',
  received: 'Received',
};

export function certificateStatusLabel(status: string): string {
  return CERTIFICATE_STATUS_LABELS[status] ?? status;
}

export function certificateStatusVariant(status: string): 'success' | 'info' | 'warning' {
  if (status === 'received') return 'success';
  if (status === 'dispatched') return 'info';
  return 'warning';
}

export function certificateOwnerLine(name?: string | null, studentCode?: string | null): string {
  const person = (name ?? '').trim();
  const code = (studentCode ?? '').trim();
  if (person && code) return `${person} · ${code}`;
  return person || code || 'Your account';
}

export function parseCertificatesResponse(raw: unknown): CertificateRecord[] {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { certificates?: unknown }).certificates)) {
    throw new Error('Unexpected certificates response.');
  }
  return (raw as { certificates: unknown[] }).certificates.map((row) => {
    if (!row || typeof row !== 'object') throw new Error('Malformed certificate record.');
    const r = row as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.app_number !== 'string' || typeof r.status !== 'string') {
      throw new Error('Malformed certificate record.');
    }
    return {
      id: r.id,
      application_id: typeof r.application_id === 'string' ? r.application_id : undefined,
      app_number: r.app_number,
      status: r.status,
      courier_ref: typeof r.courier_ref === 'string' ? r.courier_ref : undefined,
      note: typeof r.note === 'string' ? r.note : undefined,
    };
  });
}
