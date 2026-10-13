// toolbar.tsx — the Site Pages Word-like editor toolbar (zero dependencies).
//
// Every button is live: it maps to a document.execCommand command that the
// canvas executes. There are deliberately no dead icons — features that need a
// richer model (images, tables, track-changes) are out of scope, not stubbed.
// Active state is driven by queryCommandState/queryCommandValue (passed in as
// `active`/`block`) so a button reflects the caret's formatting, exactly as a
// word processor does.
'use client';
import React from 'react';
import { I } from '@/components/ui/icons';

function ToolButton({
  onClick,
  title,
  active,
  disabled,
  children,
  className = '',
}: {
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      // Keep the caret/selection in the canvas: a mousedown on a toolbar button
      // would otherwise blur the contentEditable and lose the selection the
      // command should act on.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg px-2 text-xs font-semibold transition-colors disabled:opacity-40 ${
        active ? 'bg-lumina-primary/15 text-lumina-primary' : 'text-lumina-foreground hover:bg-lumina-muted'
      } ${className}`}
    >
      {children}
    </button>
  );
}

const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-lumina-border" aria-hidden />;

export function EditorToolbar({
  onCmd,
  onLink,
  active,
  block,
  disabled,
}: {
  onCmd: (cmd: string, arg?: string) => void;
  onLink: () => void;
  active: Record<string, boolean>;
  block: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-lumina-border px-2 py-1.5" role="toolbar" aria-label="Formatting">
      <ToolButton title="Undo (Ctrl+Z)" onClick={() => onCmd('undo')} disabled={disabled}>
        <I.ArrowL size={14} />
      </ToolButton>
      <ToolButton title="Redo (Ctrl+Y)" onClick={() => onCmd('redo')} disabled={disabled}>
        <I.ArrowR size={14} />
      </ToolButton>
      <Divider />
      <ToolButton title="Bold (Ctrl+B)" active={active.bold} onClick={() => onCmd('bold')} disabled={disabled}>
        <span className="font-black">B</span>
      </ToolButton>
      <ToolButton title="Italic (Ctrl+I)" active={active.italic} onClick={() => onCmd('italic')} disabled={disabled}>
        <span className="italic">I</span>
      </ToolButton>
      <ToolButton title="Underline (Ctrl+U)" active={active.underline} onClick={() => onCmd('underline')} disabled={disabled}>
        <span className="underline">U</span>
      </ToolButton>
      <ToolButton title="Strikethrough" active={active.strikeThrough} onClick={() => onCmd('strikeThrough')} disabled={disabled}>
        <span className="line-through">S</span>
      </ToolButton>
      <Divider />
      <ToolButton title="Normal text" active={block === 'p' || block === 'div' || block === ''} onClick={() => onCmd('formatBlock', 'p')} disabled={disabled}>
        P
      </ToolButton>
      <ToolButton title="Heading 1" active={block === 'h1'} onClick={() => onCmd('formatBlock', 'h1')} disabled={disabled}>
        H1
      </ToolButton>
      <ToolButton title="Heading 2" active={block === 'h2'} onClick={() => onCmd('formatBlock', 'h2')} disabled={disabled}>
        H2
      </ToolButton>
      <ToolButton title="Heading 3" active={block === 'h3'} onClick={() => onCmd('formatBlock', 'h3')} disabled={disabled}>
        H3
      </ToolButton>
      <Divider />
      <ToolButton title="Bulleted list" active={active.insertUnorderedList} onClick={() => onCmd('insertUnorderedList')} disabled={disabled}>
        • List
      </ToolButton>
      <ToolButton title="Numbered list" active={active.insertOrderedList} onClick={() => onCmd('insertOrderedList')} disabled={disabled}>
        1. List
      </ToolButton>
      <ToolButton title="Quote" active={block === 'blockquote'} onClick={() => onCmd('formatBlock', 'blockquote')} disabled={disabled}>
        ❝
      </ToolButton>
      <Divider />
      <ToolButton title="Insert link" onClick={onLink} disabled={disabled}>
        Link
      </ToolButton>
      <ToolButton title="Remove link" onClick={() => onCmd('unlink')} disabled={disabled}>
        Unlink
      </ToolButton>
      <Divider />
      <ToolButton title="Align left" active={active.justifyLeft} onClick={() => onCmd('justifyLeft')} disabled={disabled}>
        L
      </ToolButton>
      <ToolButton title="Align center" active={active.justifyCenter} onClick={() => onCmd('justifyCenter')} disabled={disabled}>
        C
      </ToolButton>
      <ToolButton title="Align right" active={active.justifyRight} onClick={() => onCmd('justifyRight')} disabled={disabled}>
        R
      </ToolButton>
      <ToolButton title="Justify" active={active.justifyFull} onClick={() => onCmd('justifyFull')} disabled={disabled}>
        J
      </ToolButton>
      <Divider />
      <ToolButton title="Clear formatting" onClick={() => onCmd('removeFormat')} disabled={disabled}>
        Clear
      </ToolButton>
    </div>
  );
}