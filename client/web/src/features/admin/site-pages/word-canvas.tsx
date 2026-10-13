// word-canvas.tsx — the Site Pages rich-text canvas (zero dependencies).
//
// A contentEditable region plus document.execCommand. execCommand is formally
// deprecated but is implemented by every browser and — crucially for this
// codebase — needs no new npm dependency (no TipTap/Quill/Lexical), no
// SSR/hydration shim, and produces plain semantic tags (<b>, <u>, <h2>, <ul>)
// that the server-side sanitizer can allowlist exactly. It is forced into
// semantic (not CSS) mode so the output is <b>/<u>/<strike> rather than
// styled <span>s the sanitizer would unwrap.
//
// The controlled/uncontrolled dance below is deliberate: the DOM is the source
// of truth while the editor is focused (so the caret never jumps), and the
// `value` prop is written back only when the editor is not focused (an external
// load: opening a version, discarding a draft).
'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Btn, Modal, TInput } from '@/components/ui';
import { EditorToolbar } from './toolbar';

export interface CanvasStatus {
  words: number;
  chars: number;
}

export function WordCanvas({
  value,
  onChange,
  disabled,
  minHeight = 420,
}: {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  minHeight?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [block, setBlock] = useState('p');
  const [status, setStatus] = useState<CanvasStatus>({ words: 0, chars: 0 });
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const measure = useCallback(() => {
    const text = ref.current?.textContent ?? '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    setStatus({ words, chars: text.length });
  }, []);

  // Write the external value into the DOM only when the editor is not focused.
  useEffect(() => {
    const el = ref.current;
    if (!el || focused.current) return;
    if (el.innerHTML !== value) {
      el.innerHTML = value;
      measure();
    }
  }, [value, measure]);

  const refreshState = useCallback(() => {
    const q = (c: string) => {
      try {
        return document.queryCommandState(c);
      } catch {
        return false;
      }
    };
    setActive({
      bold: q('bold'),
      italic: q('italic'),
      underline: q('underline'),
      strikeThrough: q('strikeThrough'),
      insertUnorderedList: q('insertUnorderedList'),
      insertOrderedList: q('insertOrderedList'),
      justifyLeft: q('justifyLeft'),
      justifyCenter: q('justifyCenter'),
      justifyRight: q('justifyRight'),
      justifyFull: q('justifyFull'),
    });
    try {
      setBlock(String(document.queryCommandValue('formatBlock') || 'p').toLowerCase());
    } catch {
      setBlock('p');
    }
  }, []);

  const sync = useCallback(() => {
    onChange(ref.current?.innerHTML ?? '');
    measure();
  }, [onChange, measure]);

  const exec = useCallback(
    (cmd: string, arg?: string) => {
      ref.current?.focus();
      try {
        document.execCommand('styleWithCSS', false, 'false');
      } catch {
        /* not supported everywhere; harmless */
      }
      document.execCommand(cmd, false, arg);
      sync();
      refreshState();
    },
    [sync, refreshState],
  );

  const onPaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      // Paste as plain text so markup from another site (or a hidden payload)
      // never enters the document. The admin can re-apply formatting with the
      // toolbar; the server would strip unsupported markup anyway.
      e.preventDefault();
      const text = e.clipboardData.getData('text/plain');
      document.execCommand('insertText', false, text);
      sync();
      refreshState();
    },
    [sync, refreshState],
  );

  const confirmLink = useCallback(() => {
    const url = linkUrl.trim();
    setLinkOpen(false);
    setLinkUrl('');
    if (url) exec('createLink', url);
  }, [linkUrl, exec]);

  return (
    <div className={`overflow-hidden rounded-2xl border bg-white ${disabled ? 'opacity-60' : ''}`} style={{ borderColor: 'var(--lumina-border, #E5E7EB)' }}>
      <EditorToolbar onCmd={exec} onLink={() => setLinkOpen(true)} active={active} block={block} disabled={disabled} />
      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label="Page content"
        contentEditable={!disabled}
        suppressContentEditableWarning
        onInput={sync}
        onKeyUp={refreshState}
        onMouseUp={refreshState}
        onFocus={() => {
          focused.current = true;
          refreshState();
        }}
        onBlur={() => {
          focused.current = false;
        }}
        onPaste={onPaste}
        className="max-w-none px-4 py-4 text-sm leading-relaxed text-lumina-foreground outline-none [&_a]:text-lumina-primary [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-lumina-border [&_blockquote]:pl-4 [&_blockquote]:italic [&_h1]:mb-3 [&_h1]:mt-6 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mb-3 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-base [&_h3]:font-bold [&_li]:mb-1 [&_ol]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-6"
        style={{ minHeight }}
      />
      <div className="flex items-center justify-between border-t border-lumina-border px-3 py-1.5 text-[11px] text-lumina-muted-foreground">
        <span>
          {status.words} word{status.words === 1 ? '' : 's'} · {status.chars} character{status.chars === 1 ? '' : 's'}
        </span>
        <span>Formatting is saved when you publish. Drafts stay in this browser.</span>
      </div>

      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} title="Insert link">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-lumina-muted-foreground">URL</label>
            <TInput
              autoFocus
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://example.com or /privacy"
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmLink();
              }}
            />
            <p className="mt-1 text-[11px] text-lumina-muted-foreground">
              Only http, https, mailto and in-site links are published.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setLinkOpen(false)}>
              Cancel
            </Btn>
            <Btn onClick={confirmLink} disabled={!linkUrl.trim()}>
              Insert link
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}