import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ supported: false, permission: "unsupported", subscriptions: 0 });
  }

  const { data: subs } = await supabase.rpc("get_my_push_subscriptions");

  // The server cannot read Notification.permission (client-only API). Report
  // the subscription count truthfully and let the client combine it with its
  // local permission state — never claim "granted" on the server's behalf.
  return NextResponse.json({
    supported: true,
    permission: "unknown",
    clientCheckRequired: true,
    subscriptions: subs?.length ?? 0,
  });
}
