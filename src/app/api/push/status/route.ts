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

  return NextResponse.json({
    supported: true,
    permission: "granted",
    subscriptions: subs?.length ?? 0,
  });
}
