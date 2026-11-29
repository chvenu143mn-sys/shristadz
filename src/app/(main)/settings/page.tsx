import { noindexMetadata } from "@/lib/seo";

import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getRemainingVideoQuota, hasCreatorCapability } from "@/lib/entitlements";
import { getFlowState } from "@/lib/flow/server";
import { getAccountPaths, brandState, creatorPathState, canSeeBilling } from "@/lib/account-paths";
import { getBrandFeaturesEnabled } from "@/lib/brand-features";
import { beginRenderTiming, reportRenderTiming } from "@/lib/server-timing-render";
import { SettingsClient } from "./SettingsClient";
import { colors as C } from "@/design-system";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Settings");

export default async function SettingsPage() {
  // Resolved FIRST, and deliberately. The App Router renders this page and the
  // (main) layout concurrently, so without this ordering the page reaches
  // auth.getUser() before the flow gate has a row to hand over  -  which is how
  // both ends used to verify the same session against GoTrue. Awaiting the
  // already-in-flight state costs no wall-clock: the layout gates this render
  // on it either way, and this is a cache hit, not a second computation (the
  // same pattern /creator/workspace relies on).
  const flow = await getFlowState();

  const user = await getCurrentUser();
  // The settings layout already gated this render (requireAuthOrRedirect); if
  // the user vanished between the two reads, the layout guard on the next
  // navigation handles it rather than a second, competing redirect here.
  if (!user) return null;
  const supabase = await createClient();

  // Mutually independent reads: blocked-users and account paths (which is two
  // RPCs of its own, already parallel).
  const [{ data: blocks }, paths] = await Promise.all([
    supabase.rpc("get_my_blocked_users"),
    getAccountPaths(user.id),
  ]);
  const timing = await beginRenderTiming();
  timing?.mark("page_reads_done", "blocked users + account paths resolved");
  const blockedCount = Array.isArray(blocks) ? blocks.length : 0;

  // The plan row and the usage counter are NOT re-read here. The flow gate
  // resolved both for this same request, off the same User row, and its `quota`
  // is exactly what getRemainingVideoQuota() would have returned  -  the two
  // calls were reading the same two rows twice. Only a degraded entitlement
  // read leaves it unresolved, and then we pay for the authoritative read
  // rather than render a made-up number.
  const [quota, capability, brandEnabled] = await Promise.all([
    flow.quota ?? getRemainingVideoQuota(user.id),
    hasCreatorCapability(user.id, paths.role),
    getBrandFeaturesEnabled(supabase),
  ]);
  timing?.mark("page_reads_all_done", "quota + capability resolved");

  // Report to the platform log rather than the response: headers are finalised
  // before the render finishes, and a streamed body has already begun by the
  // time this page returns, so a response-borne timeline can never be complete.
  // The log line is written here, when the render actually ends, and carries
  // the same x-gn-rid the response is tagged with. Phase names and elapsed
  // milliseconds only  -  no ids, emails, cookies, URLs or body content.
  reportRenderTiming(timing);

  const accountSection = {
    personal: { state: "ACTIVE", label: "Active" },
    creator: creatorPathState({ role: paths.role, capability, latestApplication: paths.creatorApplication }),
    brand: brandState(paths.role, paths.brandApplication, paths.brandProfileComplete),
  };

  // Plan & billing is a purchasing surface: it is offered only to accounts that
  // have been approved to hold the plan they would be buying. Everyone else
  // reaches the application from the Account rows above, which already link to
  // /settings/billing?intent=creator and /brand/application.
  const seeBilling = canSeeBilling({
    role: paths.role,
    creatorCapability: capability,
    brandApplication: paths.brandApplication,
  });

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <SettingsClient
        me={{
          id: user.id,
          username: user.username,
          name: user.name,
          image: user.image,
        }}
        role={user.role}
        blockedCount={blockedCount}
        quota={quota}
        accountSection={accountSection}
        canSeeBilling={seeBilling}
        brandHidden={!brandEnabled}
      />
    </div>
  );
}
