import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";

// Active deal categories carry no viewer state and change rarely.
const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  
  const { data: categories, error } = await supabase
    .from("DealCategory")
    .select("id, name, slug, description, slotCount, isActive, createdAt, _slotStats:DealSlot(status)")
    .eq("isActive", true)
    .order("name", { ascending: true });
  
  if (error) {
    console.error("[deal-categories] failed to fetch:", error.message);
    return NextResponse.json({ error: "Failed to load categories" }, { status: 500 });
  }
  
  const result = (categories ?? []).map((c: any) => {
    const dealtSlots = c._slotStats?.DealSlot ?? [];
    const usedSlots = dealtSlots.filter((s: any) => s.status === "USED").length;
    const availableSlots = c.slotCount - usedSlots;
    
    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      slotCount: c.slotCount,
      availableSlots,
      usedSlots,
      isActive: c.isActive,
      createdAt: c.createdAt,
    };
  });
  
  return applyHeaders(NextResponse.json({ categories: result }), CACHE);
}