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
  // /maintenance is the one page that must always render, so a hanging admin
  // query gets the same hard deadline lib/content.ts uses instead of holding
  // the response open for as long as the driver allows.
  const READ_TIMEOUT_MS = 3000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const admin = createAdminClient();
    const query = admin
      .from("AppSetting")
      .select("value")
      .eq("key", "maintenance_message")
      .maybeSingle();
    const timeout = new Promise<{ data: null; error: Error }>((resolve) => {
      timer = setTimeout(
        () => resolve({ data: null, error: new Error("maintenance message read timed out") }),
        READ_TIMEOUT_MS
      );
    });
    const { data, error } = await Promise.race([query, timeout]);
    if (error) return DEFAULT_MAINTENANCE_MESSAGE;
    return normalize(data?.value) ?? DEFAULT_MAINTENANCE_MESSAGE;
  } catch {
    return DEFAULT_MAINTENANCE_MESSAGE;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
