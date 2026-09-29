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
    const json = (await res.json().catch(() => ({}))) as { request_id?: string };
    return { ok: true, id: json.request_id };
  } catch (err) {
    console.error("[email] send failed:", err instanceof Error ? err.message : String(err));
    return { ok: false, error: err instanceof Error ? err.message : "network_error" };
  }
}
