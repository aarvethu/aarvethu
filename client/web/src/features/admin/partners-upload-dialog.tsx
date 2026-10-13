// partners-upload-dialog.tsx — Super Admin logo upload for a landing partner.
//
// Mirrors the college media dialog (byte-level XHR progress + retry) but is
// WEBP-only with client-side dimension/ratio validation for instant feedback.
// The server independently re-validates ext/content-type/size and parses the
// real WEBP header (§3.4), so the client check is UX only.
'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Btn, Modal } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentProgress } from '@/components/ui/student-feedback';
import { apiUpload } from '@/lib/api-client';
import { useToast } from '@/lib/toast-context';
import type { AdminPartner } from './hooks';

const MB = 1024 * 1024;
const MAX_BYTES = 5 * MB;
// Mirror server/internal/domain/partners/service.go (the server is authoritative
// per §3.4); the 640×400 floor also matches the 049 DB CHECK outer wall
// (width >= 640, height >= 400). The landing tile is a fixed aspect-[16/10]
// frame with object-cover, so any ratio in the band renders correctly
// cover-cropped.
const MIN_WIDTH = 640;
const MIN_HEIGHT = 400;
const ASPECT_MIN = 1.5;
const ASPECT_MAX = 1.85;

type UploadStatus = 'idle' | 'ready' | 'uploading' | 'done' | 'error' | 'invalid';

interface Inspection {
  error?: string;
  width?: number;
  height?: number;
  ratio?: number;
  ratioLabel?: string;
}

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < MB) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / MB).toFixed(1)} MB`;
}

// ratioLabel names the closest common ratio for the admin's own context.
function ratioLabel(ratio: number): string {
  const named: [number, string][] = [
    [16 / 9, '16:9'], [16 / 10, '16:10'], [3 / 2, '3:2'],
    [4 / 3, '4:3'], [1, '1:1'],
  ];
  for (const [value, label] of named) {
    if (Math.abs(ratio - value) < 0.02) return label;
  }
  return ratio < 1 ? 'portrait' : `${ratio.toFixed(2)}:1`;
}

// inspect validates a candidate logo client-side and returns its real
// dimensions (createImageBitmap decodes the header without a full paint). The
// numbers it returns drive the on-screen rule panel so a rejection is never a
// mystery.
async function inspect(file: File): Promise<Inspection> {
  if (!/^image\/webp$/.test(file.type) || !/\.webp$/i.test(file.name)) {
    return { error: 'Use a WEBP image.' };
  }
  if (file.size > MAX_BYTES) {
    return { error: 'File must be 5MB or smaller.' };
  }
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close?.();
    const ratio = width / height;
    const result: Inspection = { width, height, ratio, ratioLabel: ratioLabel(ratio) };
    if (width < MIN_WIDTH || height < MIN_HEIGHT) {
      return { ...result, error: `Logo must be at least ${MIN_WIDTH}×${MIN_HEIGHT}px (got ${width}×${height}).` };
    }
    if (ratio < ASPECT_MIN || ratio > ASPECT_MAX) {
      return {
        ...result,
        error: `Logo ratio ${ratio.toFixed(2)} (got ${width}×${height}) is outside the accepted ${ASPECT_MIN.toFixed(2)}–${ASPECT_MAX.toFixed(2)} band. Try 800×500 (16:10) or 800×450 (16:9).`,
      };
    }
    return result;
  } catch {
    return { error: 'Could not read that image.' };
  }
}

export function PartnersUploadDialog({ partner, open, onClose }: {
  partner: AdminPartner | null;
  open: boolean;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [inspection, setInspection] = useState<Inspection>({});
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState({ loaded: 0, total: 0, percent: 0 });
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const running = status === 'uploading';

  useEffect(() => {
    if (open) return;
    setFile(null);
    setPreview((url) => {
      if (url) URL.revokeObjectURL(url);
      return '';
    });
    setInspection({});
    setStatus('idle');
    setError('');
    setProgress({ loaded: 0, total: 0, percent: 0 });
  }, [open]);

  function close() {
    if (running) return;
    onClose();
  }

  async function select(next: File | null) {
    if (!next) return;
    setPreview((url) => {
      if (url) URL.revokeObjectURL(url);
      return URL.createObjectURL(next);
    });
    setFile(next);
    setProgress({ loaded: 0, total: next.size, percent: 0 });
    setStatus('ready');
    setError('');
    setInspection({});
    const result = await inspect(next);
    setInspection(result);
    if (result.error) {
      setStatus('invalid');
      setError(result.error);
    }
  }

  async function upload() {
    if (!file || !partner) return;
    setStatus('uploading');
    setError('');
    try {
      await apiUpload(`/admin/partners/${partner.id}/image`, file, setProgress);
      setStatus('done');
      await queryClient.invalidateQueries({ queryKey: ['admin-partners'] });
      await queryClient.invalidateQueries({ queryKey: ['landing-partners'] });
      notify('Partner logo uploaded.');
      onClose();
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Upload failed.');
    }
  }

  const badgeVariant = status === 'done' ? 'success'
    : status === 'invalid' || status === 'error' ? 'danger'
      : status === 'uploading' ? 'info' : 'warning';

  const { width, height, ratio, ratioLabel: label } = inspection;
  const hasDimensions = width !== undefined && height !== undefined && ratio !== undefined;
  const rules: { name: string; pass: boolean; detail: string }[] = [
    { name: 'Type', pass: !!file && /^image\/webp$/.test(file.type), detail: 'WEBP' },
    { name: 'Size', pass: !!file && file.size <= MAX_BYTES, detail: `≤ ${bytes(MAX_BYTES)} (${file ? bytes(file.size) : '—'})` },
    { name: 'Minimum', pass: hasDimensions && width! >= MIN_WIDTH && height! >= MIN_HEIGHT, detail: `≥ ${MIN_WIDTH}×${MIN_HEIGHT}${hasDimensions ? ` (${width}×${height})` : ''}` },
    { name: 'Ratio', pass: hasDimensions && ratio! >= ASPECT_MIN && ratio! <= ASPECT_MAX, detail: hasDimensions ? `${ratio!.toFixed(2)} · ${label}` : `${ASPECT_MIN.toFixed(2)}–${ASPECT_MAX.toFixed(2)}` },
  ];

  return (
    <Modal open={open} onClose={close} title={`Upload logo — ${partner?.title ?? ''}`}>
      <div className="space-y-5">
        <div className="rounded-2xl bg-lumina-muted/60 p-4 text-sm text-lumina-muted-foreground">
          <p className="font-semibold text-lumina-foreground">
            Accepted ratios {ASPECT_MIN.toFixed(2)}–{ASPECT_MAX.toFixed(2)} (16:10 → 16:9) · min {MIN_WIDTH}×{MIN_HEIGHT}px · 800×500 recommended.
          </p>
          <p className="mt-1">WEBP only · max 5MB. The landing tile is a 16:10 frame and cover-crops, so a 16:9 upload is cropped, not rejected.</p>
        </div>

        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept="image/webp"
          onChange={(event) => { void select(event.target.files?.[0] ?? null); event.target.value = ''; }}
        />
        <Btn tone="trust" variant="outline" full onClick={() => inputRef.current?.click()} disabled={running}>
          <I.Upload size={15} className="mr-2 inline" /> Choose a WEBP file
        </Btn>

        {file && (
          <div className="rounded-2xl border border-lumina-border bg-lumina-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-lumina-foreground">{file.name}</p>
                <p className="text-[11px] text-lumina-muted-foreground">{bytes(file.size)}</p>
              </div>
              <StudentBadge variant={badgeVariant}>
                {status === 'ready' ? 'Ready' : status === 'uploading' ? 'Uploading' : status === 'done' ? '✓ Done' : status === 'invalid' ? 'Invalid' : status === 'error' ? 'Error' : 'Queued'}
              </StudentBadge>
            </div>
            {preview && (
              <div className="mt-3">
                <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-lumina-border bg-lumina-muted/40">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
                  <img src={preview} alt="Logo preview" className="h-full w-full object-cover" />
                </div>
                <p className="mt-1 text-[11px] text-lumina-muted-foreground">Preview shows the exact 16:10 landing-tile crop.</p>
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {rules.map((rule) => (
                <div key={rule.name} className="flex items-start gap-2 rounded-lg bg-lumina-muted/40 px-2.5 py-1.5">
                  <span className={`mt-0.5 text-xs font-bold ${rule.pass ? 'text-emerald-600' : 'text-red-600'}`}>{rule.pass ? '✓' : '✕'}</span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-lumina-foreground">{rule.name}</p>
                    <p className="truncate text-[10px] text-lumina-muted-foreground">{rule.detail}</p>
                  </div>
                </div>
              ))}
            </div>
            {(status === 'uploading' || status === 'done') && (
              <div className="mt-3">
                <StudentProgress value={progress.percent} className="h-2.5" />
                <p className="mt-1 text-[11px] text-lumina-muted-foreground">{progress.percent}% · {bytes(progress.loaded)} of {bytes(progress.total)}</p>
              </div>
            )}
            {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
            {status === 'error' && (
              <Btn tone="trust" variant="outline" className="mt-3 !text-xs" disabled={running} onClick={upload}>Retry</Btn>
            )}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Btn variant="ghost" onClick={close} disabled={running}>Cancel</Btn>
          <Btn tone="trust" onClick={upload} disabled={running || !file || status === 'invalid' || status === 'done'}>
            {running ? 'Uploading…' : 'Upload logo'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
