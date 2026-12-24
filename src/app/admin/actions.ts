"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { logServerError } from "@/lib/utils";
import type {
  PaymentMedium,
  PaymentStatus,
  UserRole,
  VerificationStatus,
} from "@/types/database";

export interface AdminActionResult {
  error?: string;
  success?: string;
}

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, error: "Session expired." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "admin") {
    return { supabase, user: null, error: "Administrator access required." };
  }

  return { supabase, user, error: null };
}

export async function verifyClaimAction(
  claimId: string,
  status: VerificationStatus,
  adminRemark: string,
  payAmount?: number
): Promise<AdminActionResult> {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };

  if (status === "rejected" && !adminRemark.trim()) {
    return { error: "Please enter a remark explaining why this claim was rejected." };
  }

  if (status === "verified") {
    if (payAmount === undefined || Number.isNaN(payAmount) || payAmount < 0) {
      return { error: "Please enter a valid non-negative approved pay amount." };
    }
  }

  const updateData: {
    verification_status: VerificationStatus;
    admin_remark: string | null;
    pay_amount?: number | null;
    payment_status?: PaymentStatus;
    payment_medium?: PaymentMedium | null;
    transaction_ref?: string | null;
    paid_at?: string | null;
  } = {
    verification_status: status,
    admin_remark: adminRemark.trim() || null,
  };

  if (status === "verified" && payAmount !== undefined) {
    updateData.pay_amount = Number(payAmount.toFixed(2));
  } else if (status === "rejected") {
    updateData.pay_amount = null;
    updateData.payment_status = "unpaid";
    updateData.payment_medium = null;
    updateData.transaction_ref = null;
    updateData.paid_at = null;
  }

  const { error } = await supabase
    .from("ta_applications")
    .update(updateData)
    .eq("id", claimId);

  if (error) {
    logServerError("verifyClaimAction", error);
    return { error: "Failed to update verification status." };
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  return {
    success:
      status === "verified"
        ? "Claim verified and locked."
        : status === "rejected"
          ? "Claim rejected with remark."
          : "Claim reset to pending.",
  };
}

export async function updatePayAmountAction(
  claimId: string,
  payAmount: number
): Promise<AdminActionResult> {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };

  if (Number.isNaN(payAmount) || payAmount < 0) {
    return { error: "Please enter a valid non-negative pay amount." };
  }

  const normalized = Number(payAmount.toFixed(2));
  const { error } = await supabase
    .from("ta_applications")
    .update({ pay_amount: normalized })
    .eq("id", claimId);

  if (error) {
    logServerError("updatePayAmountAction", error);
    return { error: "Failed to update final pay amount." };
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  return { success: "Final pay amount updated." };
}

export async function updatePaymentAction(
  claimId: string,
  paymentStatus: PaymentStatus,
  paymentMedium: PaymentMedium,
  transactionRef: string
): Promise<AdminActionResult> {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };

  const updatePayload =
    paymentStatus === "paid"
      ? {
          payment_status: "paid" as const,
          payment_medium: paymentMedium,
          transaction_ref: transactionRef.trim() || null,
        }
      : {
          payment_status: "unpaid" as const,
          payment_medium: null,
          transaction_ref: null,
        };

  const { error } = await supabase
    .from("ta_applications")
    .update(updatePayload)
    .eq("id", claimId);

  if (error) {
    logServerError("updatePaymentAction", error);
    return {
      error: error.message.includes("Only verified claims")
        ? "Verify the claim before marking it as paid."
        : "Failed to update payment status.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  return {
    success:
      paymentStatus === "paid"
        ? "Claim marked as Paid."
        : "Payment status reverted to Unpaid.",
  };
}

export async function toggleUserApprovalAction(
  targetUserId: string,
  isApproved: boolean
): Promise<AdminActionResult> {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };

  const { error } = await supabase
    .from("profiles")
    .update({ is_approved: isApproved })
    .eq("id", targetUserId);

  if (error) {
    logServerError("toggleUserApprovalAction", error);
    return { error: "Failed to update user approval." };
  }

  revalidatePath("/admin/users");
  return {
    success: isApproved ? "User approved." : "User approval revoked.",
  };
}

export async function updateUserRoleAction(
  targetUserId: string,
  role: UserRole
): Promise<AdminActionResult> {
  const { supabase, user, error: authError } = await requireAdmin();
  if (authError || !user) return { error: authError ?? "Unauthorized." };

  if (targetUserId === user.id && role !== "admin") {
    return { error: "You cannot remove your own admin role." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", targetUserId);

  if (error) {
    logServerError("updateUserRoleAction", error);
    return { error: "Failed to update user role." };
  }

  revalidatePath("/admin/users");
  return { success: `User role updated to ${role}.` };
}

export async function toggleClaimsEnabledAction(
  enabled: boolean
): Promise<AdminActionResult> {
  const { supabase, user, error: authError } = await requireAdmin();
  if (authError || !user) return { error: authError ?? "Unauthorized." };

  const { error } = await supabase.from("app_settings").upsert(
    {
      id: true,
      claims_enabled: enabled,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    },
    { onConflict: "id" }
  );

  if (error) {
    logServerError("toggleClaimsEnabledAction", error);
    if (error.code === "42P01" || error.code === "PGRST205") {
      return {
        error:
          "Database table app_settings is missing. Please run the updated supabase/schema.sql in your Supabase SQL Editor.",
      };
    }
    return { error: "Failed to update new-claim submission setting." };
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/new");
  return {
    success: enabled
      ? "New claim submissions are now ON."
      : "New claim submissions are now OFF.",
  };
}
