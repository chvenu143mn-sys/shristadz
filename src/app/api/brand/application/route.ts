import { NextResponse, after } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse, SIGNUP } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";
import { mapSubmitError, validateBrandApplication } from "@/lib/applications";
import { getServiceLegalRequirements } from "@/lib/legal";
import {
  isMinorAccount,
  GUARDIAN_CONFIRMATION_CODE,
  GUARDIAN_CONFIRMATION_MESSAGE,
} from "@/lib/minor-guard";
import { siteUrl } from "@/lib/site";

const FRIENDLY_RPC_ERROR =
  /already in progress|limit reached|not eligible|already exists|Unauthorized|Brand name must|Enter a valid (website|contact email)|Choose a category|Pitch must/i;

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );
}

function confirmationEmailHtml(brandName: string): string {
  const link = `${siteUrl()}/brand/application`;
  return `<!doctype html><html><body style="margin:0;padding:16px;background:#000000;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
<p style="color:#FFFFFF;font-size:15px;line-height:1.55;margin:0 0 12px;">We received your brand application for ${escapeHtml(brandName)}.</p>
<p style="color:rgba(255,255,255,.55);font-size:13px;line-height:1.55;margin:0 0 16px;">Our team reviews every submission; you'll get an email when it's approved or needs changes.</p>
<p style="margin:0;"><a href="${link}" style="color:#E8491D;font-size:13px;font-weight:600;">View your application</a></p>
</body></html>`;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to continue" } }, { status: 401 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_my_brand_application");

    if (error) throw error;

    const application = Array.isArray(data) && data.length > 0 ? data[0] : null;

    return NextResponse.json({ application });
  } catch (err) {
    console.error("[brand/application] GET error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Failed to load application" } },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to continue" } }, { status: 401 });
    }

    const rateCheck = await rateLimit({ key: `brand-app:user:${user.id}`, ...SIGNUP });
    if (!rateCheck.ok) {
      return rateLimitedResponse(rateCheck.retryAfterMs ?? 3600_000, "Too many applications, try again later");
    }

    const rawBody = await request.json().catch(() => null);
    const validated = validateBrandApplication(rawBody);
    if (!validated.ok) {
      return NextResponse.json(
        { error: { code: "VALIDATION", message: validated.error } },
        { status: 400 }
      );
    }
    const v = validated.value;

    const supabase = await createClient();
    const serviceReqs = await getServiceLegalRequirements(supabase, "BRAND_ONBOARDING");
    const pendingLegal = serviceReqs.filter((d) => d.status === "NOT_ACCEPTED");
    if (pendingLegal.length > 0) {
      return NextResponse.json(
        {
          error: {
            code: "LEGAL_REQUIREMENT_PENDING",
            message: "Accept the required policies before continuing",
            documents: pendingLegal,
          },
        },
        { status: 409 }
      );
    }

    // Under-18 accounts need a guardian confirmation to enter the seller
    // contract. Soft gate: one checkbox in the form, nothing else changes.
    if ((await isMinorAccount(supabase, user.id)) && rawBody?.guardianConsent !== true) {
      return NextResponse.json(
        {
          error: {
            code: GUARDIAN_CONFIRMATION_CODE,
            message: GUARDIAN_CONFIRMATION_MESSAGE,
          },
        },
        { status: 403 }
      );
    }
    const { data, error } = await supabase.rpc("submit_brand_application", {
      p_user_id: user.id,
      p_brand_name: v.brandName,
      p_website: v.website,
      p_category: v.category,
      p_contact_email: v.contactEmail,
      p_pitch: v.pitch,
    });

    if (error) {
      console.error("[brand/application] submit error:", error);
      const message = error.message;
      if (/^Unauthorized$/i.test(message)) {
        return NextResponse.json(
          { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } },
          { status: 401 }
        );
      }
      if (FRIENDLY_RPC_ERROR.test(message)) {
        return NextResponse.json({ error: message }, { status: 409 });
      }
      return NextResponse.json(
        { error: { code: "SUBMIT_FAILED", message: mapSubmitError(message) } },
        { status: 500 }
      );
    }

    after(async () => {
      try {
        const sent = await sendEmail({
          to: user.email,
          subject: "We received your brand application",
          html: confirmationEmailHtml(v.brandName),
        });
        if (!sent.ok) console.error("[brand/application] confirmation email failed:", sent.error ?? "unknown");
      } catch (err) {
        console.error("[brand/application] confirmation email error:", err);
      }
    });

    return NextResponse.json({ application: data }, { status: 201 });
  } catch (err) {
    console.error("[brand/application] POST error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Failed to submit application" } },
      { status: 500 }
    );
  }
}
