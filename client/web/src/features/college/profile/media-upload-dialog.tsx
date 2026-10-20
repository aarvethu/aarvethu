// College media upload dialog — the one progress-aware mutation surface for
// logo, cover, and gallery files (§6.1v; AGENTS.md §3.5/§3.8).
'use client';

import { useReducer, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Btn, Modal } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentProgress } from '@/components/ui/student-feedback';
import { apiUpload } from '@/lib/api-client';
import { useToast } from '@/lib/toast-context';
import { useCollegeEditScope } from '../edit-scope';

export type MediaUploadKind = 'logo' | 'cover' | 'gallery';

type UploadStatus = 'queued' | 'uploading' | 'done' | 'error' | 'invalid';
type UploadRow = {
  id: string;
  file: File;
  status: UploadStatus;
  error?: string;
  loaded: number;
  total: number;
  percent: number;
};
type Action =
  | { type: 'select'; rows: UploadRow[] }
  | { type: 'status'; id: string; status: UploadStatus; error?: string }
  | { type: 'progress'; id: string; loaded: number; total: number; percent: number }
  | { type: 'reset' };

const MB = 1024 * 1024;
const CONFIG = {
  logo: {
    title: 'Upload college logo',
    accept: 'image/jpeg,image/png,image/webp,image/svg+xml',
    allowed: /^image\/(jpeg|png|webp|svg\+xml)$/,
    extensions: /\.(jpe?g|png|webp|svg)$/i,
    maxBytes: 2 * MB,
    maxFiles: 1,
    path: '/college/media/logo',
    formats: 'JPG, PNG, WEBP or SVG',
    dimensions: 'Square artwork, at least 512×512px recommended.',
  },
  cover: {
    title: 'Upload cover photo',
    accept: 'image/jpeg,image/png,image/webp',
    allowed: /^image\/(jpeg|png|webp)$/,
    extensions: /\.(jpe?g|png|webp)$/i,
    maxBytes: 5 * MB,
    maxFiles: 1,
    path: '/college/media/image',
    formats: 'JPG, PNG or WEBP',
    dimensions: '16:9 composition, at least 1280×720px recommended.',
  },
  gallery: {
    title: 'Add gallery photos',
    accept: 'image/jpeg,image/png,image/webp',
    allowed: /^image\/(jpeg|png|webp)$/,
    extensions: /\.(jpe?g|png|webp)$/i,
    maxBytes: 5 * MB,
    maxFiles: 20,
    path: '/college/media/photos',
    formats: 'JPG, PNG or WEBP',
    dimensions: '16:9 composition, at least 1280×720px recommended.',
  },
} as const;

function reducer(state: UploadRow[], action: Action): UploadRow[] {
  if (action.type === 'select') return action.rows;
  if (action.type === 'reset') return [];
  return state.map((row) => {
    if (row.id !== action.id) return row;
    if (action.type === 'progress') return { ...row, ...action };
    return { ...row, status: action.status, error: action.error };
  });
}

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < MB) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / MB).toFixed(1)} MB`;
}

export function MediaUploadDialog({ kind, open, onClose, existingCount = 0 }: {
  kind: MediaUploadKind;
  open: boolean;
  onClose: () => void;
  existingCount?: number;
}) {
  const config = CONFIG[kind];
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, dispatch] = useReducer(reducer, []);
  const [running, setRunning] = useState(false);
  const queryClient = useQueryClient();
  const { notify } = useToast();
  // Media rides apiUpload() (no hook), so it must invalidate the same key the
  // profile read uses — ['college-portal'] in self mode, or the per-college
  // ['admin-college-profile', id] key when an admin/support edits a college.
  // (A hardcoded ['college-portal'] left the admin-scoped editor stale.)
  const editCollegeId = useCollegeEditScope();
  const portalKey = editCollegeId ? ['admin-college-profile', editCollegeId] : ['college-portal'];
  // apiUpload() takes an explicit path, so the scoped editor must swap the
  // college route for the admin one too — invalidation alone is not enough.
  // Hard-coding '/college/media/*' made every Admin/Support upload hit the
  // caller's own college endpoint (or fail) instead of the edited college.
  const uploadPath = editCollegeId
    ? `/admin/colleges/${editCollegeId}${config.path.slice('/college'.length)}`
    : config.path;
  const remaining = kind === 'gallery' ? Math.max(0, config.maxFiles - existingCount) : 1;
  const validRows = rows.filter((row) => row.status !== 'invalid');

  function close() {
    if (running) return;
    dispatch({ type: 'reset' });
    onClose();
  }

  function selectFiles(files: FileList | null) {
    const selected = Array.from(files || []);
    const next = selected.map((file, index): UploadRow => {
      let error = '';
      if (index >= remaining) error = `Gallery limit: ${remaining} more ${remaining === 1 ? 'photo' : 'photos'} allowed.`;
      else if ((!file.type || !config.allowed.test(file.type)) || !config.extensions.test(file.name)) error = `Use ${config.formats}.`;
      else if (file.size > config.maxBytes) error = `File must be ${config.maxBytes / MB}MB or smaller.`;
      return {
        id: `${file.name}-${file.size}-${file.lastModified}-${index}`,
        file,
        status: error ? 'invalid' : 'queued',
        error: error || undefined,
        loaded: 0,
        total: file.size,
        percent: 0,
      };
    });
    dispatch({ type: 'select', rows: next });
  }

  async function uploadRow(row: UploadRow): Promise<boolean> {
    dispatch({ type: 'status', id: row.id, status: 'uploading' });
    try {
      await apiUpload(uploadPath, row.file, (progress) => dispatch({ type: 'progress', id: row.id, ...progress }));
      dispatch({ type: 'status', id: row.id, status: 'done' });
      return true;
    } catch (error) {
      dispatch({ type: 'status', id: row.id, status: 'error', error: error instanceof Error ? error.message : 'Upload failed.' });
      return false;
    }
  }

  async function uploadAll() {
    setRunning(true);
    let successes = 0;
    let failures = 0;
    for (const row of validRows.filter((item) => item.status === 'queued' || item.status === 'error')) {
      if (await uploadRow(row)) successes++;
      else failures++;
    }
    if (successes > 0) await queryClient.invalidateQueries({ queryKey: portalKey });
    setRunning(false);
    if (failures === 0 && successes > 0) {
      notify(`${successes} ${successes === 1 ? 'file' : 'files'} uploaded.`);
      dispatch({ type: 'reset' });
      onClose();
    } else if (failures > 0) {
      notify(`${failures} ${failures === 1 ? 'upload needs' : 'uploads need'} attention.`);
    }
  }

  async function retry(row: UploadRow) {
    setRunning(true);
    const success = await uploadRow(row);
    if (success) {
      await queryClient.invalidateQueries({ queryKey: portalKey });
      notify(`${row.file.name} uploaded.`);
    }
    setRunning(false);
  }

  return (
    <Modal open={open} onClose={close} title={config.title} wide={kind === 'gallery'}>
      <div className="space-y-5">
        <div className="rounded-2xl bg-lumina-muted/60 p-4 text-sm text-lumina-muted-foreground">
          <p className="font-semibold text-lumina-foreground">{config.dimensions}</p>
          <p className="mt-1">{config.formats} · max {config.maxBytes / MB}MB per file{kind === 'gallery' ? ` · ${remaining} of 20 slots available` : ''}.</p>
        </div>

        <input ref={inputRef} type="file" className="hidden" accept={config.accept} multiple={kind === 'gallery'} onChange={(event) => { selectFiles(event.target.files); event.target.value = ''; }} />
        <Btn tone="trust" variant="outline" full onClick={() => inputRef.current?.click()} disabled={running || remaining === 0}>
          <I.Upload size={15} className="mr-2 inline" /> Choose {kind === 'gallery' ? 'files' : 'a file'}
        </Btn>

        {rows.length > 0 && (
          <div className="space-y-3">
            {rows.map((row) => (
              <div key={row.id} className="rounded-2xl border border-lumina-border bg-lumina-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0"><p className="truncate text-sm font-semibold text-lumina-foreground">{row.file.name}</p><p className="text-[11px] text-lumina-muted-foreground">{bytes(row.file.size)}</p></div>
                  <StudentBadge variant={row.status === 'done' ? 'success' : row.status === 'invalid' || row.status === 'error' ? 'danger' : row.status === 'uploading' ? 'info' : 'warning'}>
                    {row.status === 'queued' ? 'Queued' : row.status === 'uploading' ? 'Uploading' : row.status === 'done' ? '✓ Done' : row.status === 'invalid' ? 'Invalid' : 'Error'}
                  </StudentBadge>
                </div>
                {(row.status === 'uploading' || row.status === 'done') && <div className="mt-3"><StudentProgress value={row.percent} className="h-2.5" /><p className="mt-1 text-[11px] text-lumina-muted-foreground">{row.percent}% · {bytes(row.loaded)} of {bytes(row.total)}</p></div>}
                {row.error && <p className="mt-2 text-xs text-red-700">{row.error}</p>}
                {row.status === 'error' && <Btn tone="trust" variant="outline" className="mt-3 !text-xs" disabled={running} onClick={() => retry(row)}>Retry</Btn>}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Btn variant="ghost" onClick={close} disabled={running}>Cancel</Btn>
          <Btn tone="trust" onClick={uploadAll} disabled={running || validRows.every((row) => row.status === 'done') || validRows.length === 0}>
            {running ? 'Uploading…' : `Upload ${validRows.filter((row) => row.status !== 'done').length} ${validRows.filter((row) => row.status !== 'done').length === 1 ? 'file' : 'files'}`}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
