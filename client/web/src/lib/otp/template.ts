// template.ts — OTP email content, rendered in the web client (the Go server no
// longer touches mail content). Multipart text + HTML keeps deliverability high
// and works in text-only clients.

export const OTP_SUBJECT = 'Your AARVETHU verification code';

// Subject for the proof-only form-verify code (guide/college registration,
// landing capture). Same body; a distinct subject keeps the two flows legible
// in a mailbox.
export const VERIFY_SUBJECT = 'Verify your email for AARVETHU';

export function otpEmailHtml(code: string, ttlMinutes: number): string {
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f7f9fc;font-family:Inter,Arial,sans-serif;color:#1b2430">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f9fc;padding:32px 0">
    <tr><td align="center">
      <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;padding:32px">
        <tr><td style="font-size:13px;font-weight:800;letter-spacing:2px;color:#0052cc;padding-bottom:12px">AARVETHU</td></tr>
        <tr><td style="font-size:20px;font-weight:700;padding-bottom:8px">Your verification code</td></tr>
        <tr><td style="font-size:14px;color:#5b6675;padding-bottom:20px">Use the code below to finish signing in. It expires in ${ttlMinutes} minutes.</td></tr>
        <tr><td style="padding-bottom:20px">
          <div style="font-size:34px;font-weight:800;letter-spacing:10px;background:#f7f9fc;border-radius:12px;padding:18px 0;text-align:center;color:#1b2430">${code}</div>
        </td></tr>
        <tr><td style="font-size:12px;color:#8892a0">If you did not request this code, you can safely ignore this email.</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export function otpEmailText(code: string, ttlMinutes: number): string {
  return `Your AARVETHU verification code is ${code}.\nIt expires in ${ttlMinutes} minutes. If you did not request this, ignore this email.`;
}
