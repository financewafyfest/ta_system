import type { SupabaseClient } from "@supabase/supabase-js";
import { logServerError } from "@/lib/utils";

export interface ClaimsControlState {
  claimsEnabled: boolean;
  schemaMissing: boolean;
}

/**
 * Reads the global new-claim submission flag from public.app_settings.
 * Defaults to enabled if the table or seed row has not yet been provisioned.
 */
export async function getClaimsControlState(
  supabase: SupabaseClient
): Promise<ClaimsControlState> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("claims_enabled")
    .eq("id", true)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return { claimsEnabled: true, schemaMissing: true };
    }
    logServerError("getClaimsControlState", error);
    return { claimsEnabled: true, schemaMissing: false };
  }

  return {
    claimsEnabled: data ? Boolean(data.claims_enabled) : true,
    schemaMissing: false,
  };
}
