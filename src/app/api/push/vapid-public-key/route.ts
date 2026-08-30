import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { noStoreHeaders } from "@/lib/http";

export async function GET() {
  const envKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
  if (envKey) {
    return NextResponse.json({ publicKey: envKey }, { headers: noStoreHeaders() });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ publicKey: null }, { headers: noStoreHeaders() });
  }

  const { data } = await supabase.rpc("get_vapid_public_key");
  const key = typeof data === "string" ? data : null;

  return NextResponse.json({ publicKey: key }, { headers: noStoreHeaders() });
}
