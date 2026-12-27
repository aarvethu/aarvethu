// rich-text.tsx — the single renderer for DB-managed document bodies.
//
// A published body is stored in one of two shapes:
//   · legacy plain text, where a line written as "## Heading" is a heading and
//     blank lines separate paragraphs — the shape every prese-083 row uses; and
//   · sanitized HTML produced by the Super-Admin Word-like canvas.
//
// Both must render identically in the page, so the branch lives here rather
// than in each page. The HTML path is safe because the server strips all but an
// allowlist of tags before the string is stored (internal/platform/htmlsanitize
// is authoritative); the client only injects it and decorates headings with the
// stable slug ids that make sections deep-linkable (/privacy#your-rights).
//
// Styling is applied through Tailwind arbitrary-variant selectors on the
// container, so the injected HTML needs no per-element classes and the canvas
// output stays clean.
'use client';
import React, { useEffect, useRef } from 'react';

/** True when content is richer than the legacy plain-text format. */
export function looksLikeHtml(content: string): boolean {
  const t = content.trimStart();
  return t.startsWith('<') && t.includes('>');
}

/** Stable heading anchor id, shared by both renderers. */
export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const PROSE =
  'text-sm leading-relaxed text-lumina-muted-foreground ' +
  '[&_h1]:mb-3 [&_h1]:mt-8 [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-lumina-foreground ' +
  '[&_h2]:mb-3 [&_h2]:mt-6 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-lumina-foreground ' +
  '[&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-lumina-foreground ' +
  '[&_h1:first-child]:mt-0 [&_h2:first-child]:mt-0 [&_h3:first-child]:mt-0 ' +
  '[&_p]:mb-4 [&_p]:last:mb-0 ' +
  '[&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6 ' +
  '[&_li]:mb-1.5 [&_li]:leading-relaxed ' +
  '[&_blockquote]:mb-4 [&_blockquote]:border-l-4 [&_blockquote]:border-lumina-border [&_blockquote]:pl-4 [&_blockquote]:italic ' +
  '[&_a]:font-medium [&_a]:text-lumina-primary [&_a]:underline ' +
  '[&_strong]:font-semibold [&_strong]:text-lumina-foreground';

export const RichText: React.FC<{ content: string; className?: string }> = ({ content, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const isHtml = looksLikeHtml(content);

  // Decorate headings with slug ids after the HTML is in the DOM. The server
  // stores sanitized HTML without ids, so this is where /privacy#your-rights
  // resolves — and the ids follow an edit because they are derived from text.
  useEffect(() => {
    if (!isHtml || !ref.current) return;
    ref.current.querySelectorAll('h1, h2, h3').forEach((h) => {
      const text = h.textContent || '';
      if (text && !h.id) h.id = slugifyHeading(text);
    });
  }, [content, isHtml]);

  if (!isHtml) {
    return (
      <div className={className}>
        {content.split('\n\n').map((block, i) => {
          const heading = /^#{1,3}\s+(.*)$/.exec(block.trim());
          if (heading) {
            const text = heading[1].trim();
            return (
              <h2
                key={i}
                id={slugifyHeading(text)}
                className="mb-3 mt-6 scroll-mt-24 text-base font-bold text-lumina-foreground first:mt-0"
              >
                {text}
              </h2>
            );
          }
          return (
            <p key={i} className="mb-4 text-sm leading-relaxed text-lumina-muted-foreground last:mb-0">
              {block}
            </p>
          );
        })}
      </div>
    );
  }

  return <div ref={ref} className={`${PROSE} ${className}`} dangerouslySetInnerHTML={{ __html: content }} />;
};