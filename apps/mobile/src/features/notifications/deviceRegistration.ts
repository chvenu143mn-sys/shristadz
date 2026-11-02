import { getSupabase } from "@/lib/supabase";
import { DeviceRegistrationInput } from "./types";

/**
 * Native device registration against the Supabase device registry.
 *
 * All RPCs derive the user from `auth.uid()` server-side (migration
 * 202610310002). The client never sends a user id.
 */

export async function upsertDeviceRegistration(input: DeviceRegistrationInput): Promise<string> {
  const { data, error } = await getSupabase().rpc("upsert_device_registration", {
    p_platform: input.platform,
    p_token: input.token,
    p_installation_id: input.installationId ?? null,
    p_app_version: input.appVersion ?? null,
    p_os_version: input.osVersion ?? null,
    p_device_name: input.deviceName ?? null,
    p_locale: input.locale ?? null,
    p_time_zone: input.timeZone ?? null,
    p_permission_state: input.permissionState,
  });
  if (error) throw error;
  return data as string;
}

/** Revoke a single device by its raw FCM token. */
export async function revokeDeviceRegistration(token: string): Promise<void> {
  const { error } = await getSupabase().rpc("revoke_device_registration", { p_token: token });
  if (error) throw error;
}

/** Revoke every device the signed-in user owns (logout / account switch). */
export async function revokeAllDeviceRegistrations(): Promise<number> {
  const { data, error } = await getSupabase().rpc("revoke_all_device_registrations");
  if (error) throw error;
  return (data as number) ?? 0;
}
