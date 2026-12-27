"use client";
import { useState } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { ERR } from "@/domain/labels";

/** Email one-time code. The reviewer mailbox stands in for the inbox, since the prototype sends no email. */
export function useOtp() { const [st, set] = useState<{ to: string; code: string; tries: number } | null>(null); return { st, send: (to: string) => set({ to, code: String(100000 + Math.floor(Math.random() * 900000)), tries: 0 }), fail: () => set((s) => (s ? { ...s, tries: s.tries + 1 } : s)), clear: () => set(null) }; }
export function OtpStep({ otp, onOk, label = "Enter the 6-digit code" }: { otp: ReturnType<typeof useOtp>; onOk: () => void; label?: string }) {
  const [v, setV] = useState(""); const [err, setErr] = useState<string | null>(null); const st = otp.st; if (!st) return null; const locked = st.tries >= 5;
  const check = (code: string) => { if (locked) return; if (code === st.code) { setErr(null); onOk(); } else { otp.fail(); setErr(st.tries + 1 >= 5 ? "RATE_LIMITED" : "OTP_INVALID"); setV(""); } };
  return <div className="grid gap-3">
    <p className="text-sm">We sent a code to <span className="font-medium">{st.to}</span>. {label}.</p>
    <InputOTP maxLength={6} value={v} onChange={(x) => { setV(x); if (x.length === 6) check(x); }} disabled={locked} aria-label="One-time code"><InputOTPGroup>{[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} />)}</InputOTPGroup></InputOTP>
    {err ? <p className="text-sm font-medium text-bad" role="alert">{ERR[err]} <span className="idcode">({err})</span></p> : null}
    <div className="flex flex-wrap items-center gap-3 text-sm"><Button variant="link" className="h-auto p-0" disabled={locked} onClick={() => { otp.send(st.to); setErr(null); }}>Send a new code</Button><Button variant="link" className="h-auto p-0 text-muted-foreground" onClick={otp.clear}>Use a different address</Button></div>
    <div className="flex items-start gap-2 rounded-sm border border-dashed border-warn bg-warn-soft px-3 py-2 text-xs"><Mail className="mt-0.5 size-3.5 shrink-0" /><span><span className="font-semibold">Reviewer mailbox.</span> No email is sent in this prototype. The code delivered to {st.to} is <button className="idcode font-bold underline" onClick={() => { setV(st.code); check(st.code); }}>{st.code}</button>.</span></div>
  </div>;
}
