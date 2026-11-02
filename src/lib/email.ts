type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
};

export type SendEmailResult = {
  ok: boolean;
  skipped?: boolean;
  error?: string;
  id?: string;
};

const ZOHO_KEY_PREFIX = "Zoho-enczapikey";
const DEFAULT_SENDER = "Getnayi <alerts@getnayi.com>";
// Live-verified 2026-09-30: every accepted send answers 201 with
// data[0].code = EM_104 "Email request received"  -  an ACCEPTANCE receipt,
// not a delivery verdict (an unroutable recipient got the identical 201/EM_104).
// Delivery/bounce dispositions only ever arrive via ZeptoMail's async webhook,
// never in this response, so anything other than EM_104 on a 2xx is worth an
// ops log line but must not block the send.
const ZOHO_ACCEPTED_CODE = "EM_104";
const EMAIL_TIMEOUT_MS = 5_000;
const EMAIL_ADDRESS_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseFrom(raw: string): { address: string; name?: string } {
  const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (!match) return { address: raw.trim() };
  const name = match[1].replace(/^"|"$/g, "").trim();
  return { address: match[2].trim(), ...(name ? { name } : {}) };
}

function resolveFrom(): { address: string; name?: string } {
  const parsed = parseFrom(process.env.EMAIL_FROM?.trim() || DEFAULT_SENDER);
  if (!EMAIL_ADDRESS_RE.test(parsed.address)) {
    console.error("[email] invalid EMAIL_FROM, falling back to default sender:", parsed.address);
    return parseFrom(DEFAULT_SENDER);
  }
  return parsed;
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.ZEPTOMAIL_API_KEY?.trim().replace(/^(?:Zoho-enczapikey|Bearer)\s+/i, "");
  if (!apiKey) return { ok: false, skipped: true, error: "no_api_key" };
  const from = resolveFrom();
  try {
    const res = await fetch("https://cpaas.zoho.in/v1.1/email", {
      method: "POST",
      headers: {
        Authorization: `${ZOHO_KEY_PREFIX} ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [{ email_address: { address: input.to } }],
        subject: input.subject,
        htmlbody: input.html,
      }),
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("[email] zeptomail rejected:", res.status, detail.slice(0, 300));
      return { ok: false, error: `zeptomail_${res.status}` };
    }
    const json = (await res.json().catch(() => ({}))) as {
      request_id?: string;
      data?: Array<{ code?: string; message?: string }>;
    };
    const disposition = json.data?.[0];
    if (disposition?.code && disposition.code !== ZOHO_ACCEPTED_CODE) {
      console.error(
        "[email] zeptomail non-accept disposition:",
        disposition.code,
        (disposition.message ?? "").slice(0, 200),
        json.request_id ?? ""
      );
    }
    return { ok: true, id: json.request_id };
  } catch (err) {
    console.error("[email] send failed:", err instanceof Error ? err.message : String(err));
    return { ok: false, error: err instanceof Error ? err.message : "network_error" };
  }
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );
}

/**
 * Fallback sign-in code email for the admin panel, used when the Turnstile
 * challenge cannot run (blocked CDN, JS off). Lives beside `sendEmail` so both
 * apps share one transport + one template-escaping helper; the admin copy of
 * this file is byte-identical and guarded by `npm run verify:lib-fork`.
 */
export function otpEmailHtml(code: string): string {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#000000;font-family:ui-sans-serif,system-ui,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#111318;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:24px;">
<tr><td style="color:#FFFFFF;font-size:18px;font-weight:600;padding-bottom:14px;">Your admin sign-in code</td></tr>
<tr><td style="color:rgba(255,255,255,.72);font-size:15px;line-height:1.5;padding-bottom:12px;">The human check couldn&apos;t load in your browser, so here&apos;s a one-time code instead. It expires in 5 minutes.</td></tr>
<tr><td style="color:#FFFFFF;font-size:32px;font-weight:700;letter-spacing:8px;padding-bottom:12px;">${escapeHtml(code)}</td></tr>
<tr><td style="color:rgba(255,255,255,.48);font-size:12px;line-height:1.5;">If you didn&apos;t try to sign in, change your password  -  someone knows it.</td></tr>
</table></td></tr></table></body></html>`;
}
