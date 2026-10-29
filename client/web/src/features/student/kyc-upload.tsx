// features/student/kyc-upload.tsx — student KYC document upload (user-directed
// 2026-10-29). One hook + one dialog reused by the Profile KYC section and the
// offer-acceptance popup. KYC is optional until offer acceptance; re-uploading
// replaces the current document (the previous one is preserved server-side, never
// deleted). Upload rides apiUpload() (multipart → Go → R2) so the server is the
// single validating write path (§3.5); the client rules below are fast feedback
// only and mirror the server's 10MB / PDF-JPG-PNG-WEBP allowlist.
'use client';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiUpload, type UploadProgress } from '@/lib/api-client';
import { Btn, Modal, SelectMenu } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentProgress } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { useToast } from '@/lib/toast-context';

export interface KYCDocument {
  id: string;
  document_type: string;
  file_name: string;
  content_type: string;
  file_size: number;
  is_current: boolean;
  is_verified: boolean;
  created_at: string;
  url?: string;
}

export interface KYCStatus {
  documents: KYCDocument[];
  has_current: boolean;
}

// Uploadable document types (user-directed 2026-11-03: Aadhaar, passport and the
// 10th/12th marksheets). This drives the upload dialog's selector; the server is
// the single source of truth and rejects anything else (migration 093,
// kyc_model.go).
export const KYC_DOCUMENT_TYPES = [
  { value: 'aadhaar', label: 'Aadhaar card' },
  { value: 'passport', label: 'Passport' },
  { value: 'tenth_marksheet', label: '10th marksheet' },
  { value: 'twelfth_marksheet', label: '12th marksheet' },
] as const;

// Display labels include the retired types so a document uploaded before the
// restriction still shows its real name in the history list (those rows are
// preserved server-side for audit and can no longer be re-uploaded).
const KYC_TYPE_LABEL: Record<string, string> = {
  aadhaar: 'Aadhaar card',
  passport: 'Passport',
  tenth_marksheet: '10th marksheet',
  twelfth_marksheet: '12th marksheet',
  pan: 'PAN card',
  voter_id: 'Voter ID',
  driving_license: 'Driving licence',
  other: 'Other government ID',
};

export function kycTypeLabel(value: string): string {
  return KYC_TYPE_LABEL[value] || 'Document';
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = /^application\/pdf$|^image\/(jpeg|png|webp)$/;
const ALLOWED_EXT = /\.(pdf|jpe?g|png|webp)$/i;
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export function useKYCDocuments(enabled = true) {
  return useQuery<KYCStatus>({
    queryKey: ['student-kyc'],
    queryFn: () => api<KYCStatus>('/student/kyc'),
    enabled,
  });
}

export function useUploadKYC() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      documentType,
      onProgress,
    }: {
      file: File;
      documentType: string;
      onProgress?: (progress: UploadProgress) => void;
    }) =>
      apiUpload<{ document: KYCDocument; message: string }>(
        `/student/kyc?document_type=${encodeURIComponent(documentType)}`,
        file,
        onProgress,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['student-kyc'] }),
  });
}

// ─── Upload dialog ──────────────────────────────────────────────────────────

export function KycUploadDialog({
  open,
  onClose,
  onUploaded,
}: {
  open: boolean;
  onClose: () => void;
  onUploaded?: (doc: KYCDocument) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { notify } = useToast();
  const upload = useUploadKYC();
  const [documentType, setDocumentType] = useState<string>('aadhaar');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [percent, setPercent] = useState(0);

  function reset() {
    setFile(null);
    setError('');
    setPercent(0);
  }

  function close() {
    if (upload.isPending) return;
    reset();
    onClose();
  }

  function selectFile(list: FileList | null) {
    const picked = list?.[0];
    if (!picked) return;
    if (!ALLOWED_MIME.test(picked.type) || !ALLOWED_EXT.test(picked.name)) {
      setFile(null);
      setError('Use a PDF, JPG, PNG or WEBP file.');
      return;
    }
    if (picked.size > MAX_BYTES) {
      setFile(null);
      setError('File must be 10MB or smaller.');
      return;
    }
    setError('');
    setFile(picked);
  }

  async function submit() {
    if (!file) {
      setError('Choose a document to upload.');
      return;
    }
    setError('');
    setPercent(0);
    try {
      const res = await upload.mutateAsync({
        file,
        documentType,
        onProgress: (p) => setPercent(p.percent),
      });
      notify(res.message || 'KYC document uploaded.');
      onUploaded?.(res.document);
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    }
  }

  return (
    <Modal open={open} onClose={close} title="Upload KYC document">
      <div className="space-y-5">
        <div className="rounded-2xl bg-lumina-muted/60 p-4 text-sm text-lumina-muted-foreground">
          <p className="font-semibold text-lumina-foreground">Identity and academic documents</p>
          <p className="mt-1">
            Upload a government-issued ID (Aadhaar, passport) or a 10th/12th marksheet. PDF, JPG, PNG
            or WEBP · max 10MB. Your document is stored securely and shared only with the college for
            admission verification.
          </p>
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-lumina-muted-foreground">Document type</p>
          <SelectMenu
            options={KYC_DOCUMENT_TYPES.map((t) => ({ value: t.value, label: t.label }))}
            value={documentType}
            onChange={setDocumentType}
            ariaLabel="KYC document type"
            disabled={upload.isPending}
          />
        </div>

        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={ACCEPT}
          onChange={(event) => {
            selectFile(event.target.files);
            event.target.value = '';
          }}
        />
        <Btn
          tone="trust"
          variant="outline"
          full
          disabled={upload.isPending}
          onClick={() => inputRef.current?.click()}
        >
          <I.Upload size={15} className="mr-2 inline" />
          {file ? 'Choose a different file' : 'Choose a file'}
        </Btn>

        {file && (
          <div className="flex items-center gap-2 rounded-2xl border border-lumina-border bg-lumina-card p-3">
            <I.File size={16} className="shrink-0 text-lumina-muted-foreground" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-lumina-foreground">{file.name}</p>
              <p className="text-[11px] text-lumina-muted-foreground">{bytes(file.size)}</p>
            </div>
          </div>
        )}

        {upload.isPending && (
          <div>
            <StudentProgress value={percent} className="h-2.5" />
            <p className="mt-1 text-[11px] text-lumina-muted-foreground">{percent}%</p>
          </div>
        )}

        {error && <p className="text-xs text-red-700">{error}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Btn variant="ghost" onClick={close} disabled={upload.isPending}>
            Cancel
          </Btn>
          <Btn tone="trust" onClick={submit} disabled={upload.isPending || !file}>
            {upload.isPending ? 'Uploading...' : 'Upload document'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

// ─── Profile card (current document + history) ──────────────────────────────

export function KycDocumentsCard() {
  const { data, isLoading } = useKYCDocuments();
  const [dialogOpen, setDialogOpen] = useState(false);
  const documents = data?.documents || [];
  const current = documents.find((d) => d.is_current);
  const history = documents.filter((d) => !d.is_current);

  return (
    <StudentCard className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-lumina-foreground">KYC Documents</h2>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Upload an Aadhaar card, passport or 10th/12th marksheet for admission verification. One
            document is current at a time — uploading a new one replaces it (the previous is kept for
            audit). Optional now — required when you accept an offer.
          </p>
        </div>
        <Btn tone="trust" onClick={() => setDialogOpen(true)}>
          <I.Upload size={15} className="mr-2 inline" />
          {current ? 'Replace document' : 'Upload document'}
        </Btn>
      </div>

      {isLoading ? (
        <p className="mt-4 text-sm text-lumina-muted-foreground">Loading…</p>
      ) : current ? (
        <div className="mt-4 rounded-2xl border border-lumina-border bg-lumina-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-semibold text-lumina-foreground">
                <I.File size={15} /> {kycTypeLabel(current.document_type)}
                {current.is_verified ? (
                  <StudentBadge variant="success">Verified</StudentBadge>
                ) : (
                  <StudentBadge variant="warning">Pending verification</StudentBadge>
                )}
              </p>
              <p className="mt-1 truncate text-[11px] text-lumina-muted-foreground">
                {current.file_name} · {bytes(current.file_size)} · uploaded{' '}
                {current.created_at.slice(0, 10)}
              </p>
            </div>
            {current.url && (
              <a
                href={current.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-lumina-primary hover:opacity-80"
              >
                <I.Eye size={13} /> View
              </a>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl bg-lumina-muted/60 p-4 text-sm text-lumina-muted-foreground">
          No document uploaded yet.
        </div>
      )}

      {history.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
            Previous uploads (kept for audit)
          </p>
          <div className="mt-2 space-y-1.5">
            {history.map((d) => (
              <p key={d.id} className="text-[11px] text-lumina-muted-foreground">
                {kycTypeLabel(d.document_type)} · {d.file_name} · {d.created_at.slice(0, 10)}
              </p>
            ))}
          </div>
        </div>
      )}

      <KycUploadDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </StudentCard>
  );
}
