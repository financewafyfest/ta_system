"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getClaimsControlState } from "@/lib/app-settings";
import { logServerError } from "@/lib/utils";
import type { TravelMode } from "@/types/database";

export interface ActionResult {
  error?: string;
  success?: string;
  claimId?: string;
}

export interface ClaimPayload {
  id?: string;
  travel_date: string;
  co_travellers: string;
  purpose: string;
  from_location: string;
  to_location: string;
  distance_km: number;
  travel_fare: number;
  mode: TravelMode;
  attachments: string[];
  other_expenses_amount: number;
  other_expenses_desc: string;
  remarks: string;
  removedPaths?: string[];
}

export async function createClaimAction(
  payload: ClaimPayload
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Session expired. Please sign in again." };

  const { claimsEnabled } = await getClaimsControlState(supabase);
  if (!claimsEnabled) {
    return {
      error:
        "New Travel Allowance claim submissions are currently closed by an administrator.",
    };
  }

  if (
    !payload.travel_date ||
    !payload.purpose.trim() ||
    !payload.from_location.trim() ||
    !payload.to_location.trim() ||
    !payload.mode.trim()
  ) {
    return { error: "Please complete all required journey fields and select a mode of travel." };
  }

  const { data, error } = await supabase
    .from("ta_applications")
    .insert({
      id: payload.id,
      user_id: user.id,
      travel_date: payload.travel_date,
      co_travellers: payload.co_travellers.trim() || null,
      purpose: payload.purpose.trim(),
      from_location: payload.from_location.trim(),
      to_location: payload.to_location.trim(),
      distance_km: Math.max(0, Number(payload.distance_km) || 0),
      travel_fare: Math.max(0, Number(payload.travel_fare) || 0),
      mode: payload.mode,
      attachments: payload.attachments,
      other_expenses_amount: Math.max(
        0,
        Number(payload.other_expenses_amount) || 0
      ),
      other_expenses_desc: payload.other_expenses_desc.trim() || null,
      remarks: payload.remarks.trim() || null,
    })
    .select("id")
    .single();

  if (error) {
    logServerError("createClaimAction", error);
    if (error.message.includes("row-level security")) {
      const latestState = await getClaimsControlState(supabase);
      if (!latestState.claimsEnabled) {
        return {
          error:
            "New Travel Allowance claim submissions are currently closed by an administrator.",
        };
      }
      return {
        error:
          "Your account must be approved by an administrator before submitting claims.",
      };
    }
    if (error.code === "23514" && error.message.includes("ta_applications_mode_check")) {
      return {
        error:
          "Database mode constraint is outdated (23514). Run the updated supabase/schema.sql (ALTER TABLE ta_applications_mode_check) in Supabase SQL Editor.",
      };
    }
    return {
      error: `Failed to submit TA claim (${error.code ?? "ERR"}): ${error.message}`,
    };
  }

  revalidatePath("/dashboard");
  return { success: "TA claim submitted for verification.", claimId: data.id };
}

export async function updateClaimAction(
  claimId: string,
  payload: ClaimPayload
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Session expired. Please sign in again." };

  const { claimsEnabled } = await getClaimsControlState(supabase);
  if (!claimsEnabled) {
    return {
      error:
        "New Travel Allowance claim submissions are currently closed by an administrator.",
    };
  }

  if (!payload.mode.trim()) {
    return { error: "Please select at least one mode of travel." };
  }

  const { data: existing, error: fetchError } = await supabase
    .from("ta_applications")
    .select("id, verification_status")
    .eq("id", claimId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "TA claim not found." };
  }

  if (existing.verification_status === "verified") {
    return { error: "Verified claims are locked and cannot be edited." };
  }

  const { error: updateError } = await supabase
    .from("ta_applications")
    .update({
      travel_date: payload.travel_date,
      co_travellers: payload.co_travellers.trim() || null,
      purpose: payload.purpose.trim(),
      from_location: payload.from_location.trim(),
      to_location: payload.to_location.trim(),
      distance_km: Math.max(0, Number(payload.distance_km) || 0),
      travel_fare: Math.max(0, Number(payload.travel_fare) || 0),
      mode: payload.mode,
      attachments: payload.attachments,
      other_expenses_amount: Math.max(
        0,
        Number(payload.other_expenses_amount) || 0
      ),
      other_expenses_desc: payload.other_expenses_desc.trim() || null,
      remarks: payload.remarks.trim() || null,
    })
    .eq("id", claimId)
    .eq("user_id", user.id)
    .neq("verification_status", "verified");

  if (updateError) {
    logServerError("updateClaimAction", updateError);
    if (
      updateError.code === "23514" &&
      updateError.message.includes("ta_applications_mode_check")
    ) {
      return {
        error:
          "Database mode constraint is outdated (23514). Run the updated supabase/schema.sql in Supabase SQL Editor.",
      };
    }
    return {
      error: `Failed to update TA claim (${updateError.code ?? "ERR"}): ${updateError.message}`,
    };
  }

  // Clean up removed receipt files from Storage
  if (payload.removedPaths && payload.removedPaths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from("ta-receipts")
      .remove(payload.removedPaths);
    if (storageError) {
      logServerError("updateClaimAction:storageCleanup", storageError);
    }
  }

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/edit/${claimId}`);
  return {
    success:
      existing.verification_status === "rejected"
        ? "Claim updated and resubmitted for verification."
        : "TA claim updated.",
    claimId,
  };
}

export async function deleteClaimAction(
  claimId: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Session expired. Please sign in again." };

  const { claimsEnabled } = await getClaimsControlState(supabase);
  if (!claimsEnabled) {
    return {
      error:
        "New Travel Allowance claim submissions are currently closed by an administrator.",
    };
  }

  const { data: claim, error: fetchError } = await supabase
    .from("ta_applications")
    .select("id, attachments, verification_status")
    .eq("id", claimId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !claim) {
    return { error: "TA claim not found." };
  }

  if (claim.verification_status === "verified") {
    return { error: "Verified claims are locked and cannot be deleted." };
  }

  const { error: deleteError } = await supabase
    .from("ta_applications")
    .delete()
    .eq("id", claimId)
    .eq("user_id", user.id)
    .neq("verification_status", "verified");

  if (deleteError) {
    logServerError("deleteClaimAction", deleteError);
    return { error: "Failed to delete TA claim." };
  }

  if (Array.isArray(claim.attachments) && claim.attachments.length > 0) {
    const { error: storageError } = await supabase.storage
      .from("ta-receipts")
      .remove(claim.attachments);
    if (storageError) {
      logServerError("deleteClaimAction:storageCleanup", storageError);
    }
  }

  revalidatePath("/dashboard");
  return { success: "TA claim deleted." };
}

export async function updateProfileAction(
  formData: FormData
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Session expired." };

  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim() || null;
  const place = String(formData.get("place") ?? "").trim();
  const phoneNo = String(formData.get("phone_no") ?? "").trim();
  const upiId = String(formData.get("upi_id") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!name || !place || !phoneNo || !upiId || !email) {
    return { error: "Name, place, email, phone number, and UPI ID are required." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      name,
      code,
      place,
      phone_no: phoneNo,
      upi_id: upiId,
    })
    .eq("id", user.id);

  if (error) {
    logServerError("updateProfileAction", error);
    return { error: "Failed to update profile." };
  }

  let emailMessage = "";
  const currentEmail = (user.email ?? "").toLowerCase();
  if (email !== currentEmail) {
    const headersList = await headers();
    const host = headersList.get("host");
    const protocol = headersList.get("x-forwarded-proto") ?? "http";
    const baseUrl =
      process.env.NEXT_PUBLIC_SITE_URL || (host ? `${protocol}://${host}` : "");

    const { data: emailData, error: emailError } =
      await supabase.auth.updateUser(
        { email },
        { emailRedirectTo: `${baseUrl}/auth/callback?next=/dashboard/profile` }
      );

    if (emailError) {
      logServerError("updateProfileAction:email", emailError);
      return {
        error: `Profile details saved, but email change failed: ${emailError.message}`,
      };
    }

    if (emailData.user?.email?.toLowerCase() === email) {
      emailMessage = " Email address updated.";
    } else {
      emailMessage =
        " Confirmation link sent to your new email address—click it to finalize the email change.";
    }
  }

  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard");
  return { success: `Profile updated successfully.${emailMessage}` };
}

export async function completeProfileAction(
  formData: FormData
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return { error: "Session expired. Please sign in again." };
  }

  const cicNo = String(formData.get("cic_no") ?? "")
    .trim()
    .toUpperCase();
  const code = String(formData.get("code") ?? "").trim() || null;
  const name = String(formData.get("name") ?? "").trim();
  const place = String(formData.get("place") ?? "").trim();
  const phoneNo = String(formData.get("phone_no") ?? "").trim();
  const upiId = String(formData.get("upi_id") ?? "").trim();

  if (!cicNo || !name || !place || !phoneNo || !upiId) {
    return { error: "All required profile fields must be filled." };
  }

  const { error } = await supabase.from("profiles").insert({
    id: user.id,
    cic_no: cicNo,
    code,
    name,
    place,
    email: user.email.toLowerCase(),
    phone_no: phoneNo,
    upi_id: upiId,
    role: "user",
    is_approved: true,
  });

  if (error) {
    logServerError("completeProfileAction", error);
    if (error.code === "23505") {
      return { error: "This CIC No. or email is already linked to another profile." };
    }
    if (error.code === "42501") {
      return {
        error:
          "Database permission denied (42501). Please run the GRANT and RLS statements from supabase/schema.sql in the Supabase SQL Editor.",
      };
    }
    return {
      error: `Failed to save profile (${error.code ?? "ERR"}): ${error.message}`,
    };
  }

  revalidatePath("/dashboard");
  return { success: "Profile created successfully!" };
}
