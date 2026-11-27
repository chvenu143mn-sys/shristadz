import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const DEFAULT_MAINTENANCE_MESSAGE =
  "We are making improvements. Please try again in a little while  -  your videos and saves are safe.";

export const MAX_MAINTENANCE_MESSAGE_LENGTH = 500;

function normalize(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const collapsed = value.replace(/\s+/g, " ").trim();
  if (!collapsed) return null;
  return collapsed.slice(0, MAX_MAINTENANCE_MESSAGE_LENGTH);
}

export async function getMaintenanceMessage(): Promise<string> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("AppSetting")
      .select("value")
      .eq("key", "maintenance_message")
      .maybeSingle();

    if (error) return DEFAULT_MAINTENANCE_MESSAGE;
    return normalize(data?.value) ?? DEFAULT_MAINTENANCE_MESSAGE;
  } catch {
    return DEFAULT_MAINTENANCE_MESSAGE;
  }
}
