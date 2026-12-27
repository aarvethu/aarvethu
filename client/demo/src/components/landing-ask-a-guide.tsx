// LandingAskAGuide — the anonymous "Ask a Guide" capture control (user-directed,
// 2026-10-04; slimmed 2026-10-11).
//
// This is the ONLY client child of the otherwise stats-free LandingConfusionBand
// (§6.1ao). It holds the trigger Btn + open state; the Modal, form, honeypot and
// mutation now live in the shared AskAGuideDialog (components/ask-a-guide-dialog.tsx)
// so other public pages (e.g. /guides, §6.1aw) can open the SAME popup from their
// own CTAs without duplicating the capture. The band stays server-rendered and
// ISR-safe: no new landing fetch (§3.9), no route, table, or migration on the
// client, and this component's rendered output is unchanged.
//
// Color: the solid CTA is the action token via Btn's default tone (§3.8a).
//
// See docs/client-web-architecture.md §6.1ao / §6.1ap.
'use client';
import { useState } from 'react';
import { Btn } from '@/components/ui';
import { AskAGuideDialog } from '@/components/ask-a-guide-dialog';

export function LandingAskAGuide() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Btn size="lg" className="mt-6" onClick={() => setOpen(true)}>
        Ask a Guide
      </Btn>

      <AskAGuideDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}