"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logServerError } from "@/lib/utils";

export interface AuthActionResult {
  error?: string;
  code?: "email_not_confirmed" | "schema_missing" | "rate_limited";
  success?: string;
  redirectTo?: string;
}

interface CicLookupRow {
  id: string;
  email: string;
  is_approved: boolean;
}

export async function loginWithCicAction(
  formData: FormData
): Promise<AuthActionResult> {
  const rawCic = String(formData.get("cic_no") ?? "").trim();
  const cicNo = rawCic.toUpperCase();
  const password = String(formData.get("password") ?? "");

  if (!cicNo || !password) {
    return { error: "CIC No. and password are required." };
  }

  if (rawCic.includes("@")) {
    return {
      error: "Please sign in using your CIC No. (e.g., CIC1024), not your email address.",
    };
  }

  const supabase = await createClient();

  // Query ONLY id, email, is_approved for the matching cic_no
  const { data: rows, error: lookupError } = await supabase.rpc(
    "lookup_login_by_cic",
    { p_cic_no: cicNo }
  );

  if (lookupError) {
    logServerError("loginWithCicAction:lookup", lookupError);
    if (lookupError.code === "PGRST202") {
      return {
        error:
          "Database schema is not initialized yet. Please run supabase/schema.sql in your Supabase SQL Editor.",
        code: "schema_missing",
      };
    }
    return { error: "Unable to verify CIC No. Please try again." };
  }

  const match = Array.isArray(rows)
    ? (rows[0] as CicLookupRow | undefined)
    : undefined;

  if (!match?.email) {
    return { error: "Invalid CIC No. or password." };
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: match.email,
    password,
  });

  if (signInError) {
    const msg = signInError.message.toLowerCase();
    if (
      signInError.code === "email_not_confirmed" ||
      msg.includes("email not confirmed")
    ) {
      return {
        error:
          "Your email address is not confirmed yet. Click the link in your confirmation email, or ask your admin to disable 'Confirm email' in Supabase Auth settings.",
        code: "email_not_confirmed",
      };
    }
    if (signInError.status === 429 || msg.includes("rate limit")) {
      return {
        error: "Too many login attempts. Please wait a moment and try again.",
        code: "rate_limited",
      };
    }
    return { error: "Invalid CIC No. or password." };
  }

  // Fetch only role for routing decision
  const { data: roleRow } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", match.id)
    .maybeSingle();

  const destination = roleRow?.role === "admin" ? "/admin" : "/dashboard";
  return {
    success: match.is_approved
      ? "Signed in successfully."
      : "Signed in. Your account is pending admin approval.",
    redirectTo: destination,
  };
}

export async function resendConfirmationAction(
  cicNoRaw: string
): Promise<AuthActionResult> {
  const cicNo = cicNoRaw.trim().toUpperCase();
  if (!cicNo) {
    return { error: "Enter your CIC No. first." };
  }

  const supabase = await createClient();
  const { data: rows, error: lookupError } = await supabase.rpc(
    "lookup_login_by_cic",
    { p_cic_no: cicNo }
  );

  if (lookupError) {
    logServerError("resendConfirmationAction:lookup", lookupError);
    return { error: "Unable to look up CIC No." };
  }

  const match = Array.isArray(rows)
    ? (rows[0] as CicLookupRow | undefined)
    : undefined;

  if (!match?.email) {
    return {
      success:
        "If an unconfirmed account exists for that CIC No., a new confirmation email has been queued.",
    };
  }

  const headersList = await headers();
  const host = headersList.get("host");
  const protocol = headersList.get("x-forwarded-proto") ?? "http";
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL || (host ? `${protocol}://${host}` : "");

  const { error } = await supabase.auth.resend({
    type: "signup",
    email: match.email,
    options: {
      emailRedirectTo: `${baseUrl}/auth/callback?next=/dashboard`,
    },
  });

  if (error) {
    logServerError("resendConfirmationAction:resend", error);
    if (error.status === 429 || error.message.toLowerCase().includes("rate limit")) {
      return {
        error:
          "Email rate limit reached (Supabase Free plan allows 2 emails/hour on default SMTP). Disable 'Confirm email' in Supabase Auth → Providers → Email for instant logins.",
        code: "rate_limited",
      };
    }
    return { error: "Failed to resend confirmation email." };
  }

  return {
    success:
      "If an unconfirmed account exists for that CIC No., a new confirmation email has been sent.",
  };
}

export async function registerAction(
  formData: FormData
): Promise<AuthActionResult> {
  const cicNo = String(formData.get("cic_no") ?? "")
    .trim()
    .toUpperCase();
  const code = String(formData.get("code") ?? "").trim() || null;
  const name = String(formData.get("name") ?? "").trim();
  const place = String(formData.get("place") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const phoneNo = String(formData.get("phone_no") ?? "").trim();
  const upiId = String(formData.get("upi_id") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");

  if (
    !cicNo ||
    !name ||
    !place ||
    !email ||
    !phoneNo ||
    !upiId ||
    password.length < 6
  ) {
    return {
      error:
        "All fields are required and password must be at least 6 characters.",
    };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match." };
  }

  const supabase = await createClient();

  const { data: existingRows, error: lookupError } = await supabase.rpc(
    "lookup_login_by_cic",
    { p_cic_no: cicNo }
  );

  if (lookupError) {
    logServerError("registerAction:lookup", lookupError);
    if (lookupError.code === "PGRST202") {
      return {
        error:
          "Database schema is not initialized yet. Please run supabase/schema.sql in your Supabase SQL Editor.",
      };
    }
    return { error: "Registration check failed. Please try again." };
  }

  if (Array.isArray(existingRows) && existingRows.length > 0) {
    return { error: "An account with this CIC No. is already registered." };
  }

  const headersList = await headers();
  const host = headersList.get("host");
  const protocol = headersList.get("x-forwarded-proto") ?? "http";
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL || (host ? `${protocol}://${host}` : "");

  const { data, error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${baseUrl}/auth/callback?next=/dashboard`,
      data: {
        cic_no: cicNo,
        code,
        name,
        place,
        phone_no: phoneNo,
        upi_id: upiId,
      },
    },
  });

  if (signUpError) {
    logServerError("registerAction:signUp", signUpError);
    const msg = signUpError.message.toLowerCase();
    if (msg.includes("already registered") || msg.includes("already exists")) {
      return { error: "This email address is already registered." };
    }
    if (signUpError.status === 429 || msg.includes("rate limit")) {
      return {
        error:
          "Signup email rate limit exceeded (Supabase Free SMTP allows 2 emails/hour). Disable 'Confirm email' in Supabase Auth → Providers → Email or wait before retrying.",
      };
    }
    if (msg.includes("database error")) {
      return {
        error:
          "Could not save user profile. Ensure CIC No. and email are unique and supabase/schema.sql was applied.",
      };
    }
    return {
      error: "Unable to create account. Please verify your details.",
    };
  }

  if (data.session && data.user) {
    // Safeguard: ensure profile row exists even if auth trigger wasn't attached prior to signup
    await supabase.from("profiles").upsert(
      {
        id: data.user.id,
        cic_no: cicNo,
        code,
        name,
        place,
        email,
        phone_no: phoneNo,
        upi_id: upiId,
        role: "user",
        is_approved: false,
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

    return {
      success:
        "Account created! An administrator must approve your profile before you can submit TA claims.",
      redirectTo: "/dashboard",
    };
  }

  return {
    success:
      "Registration successful! Please check your email to confirm your address, then sign in.",
  };
}

export async function forgotPasswordAction(
  formData: FormData
): Promise<AuthActionResult> {
  const cicNo = String(formData.get("cic_no") ?? "")
    .trim()
    .toUpperCase();

  if (!cicNo) {
    return { error: "Please enter your CIC No." };
  }

  const supabase = await createClient();
  const { data: rows, error: lookupError } = await supabase.rpc(
    "lookup_login_by_cic",
    { p_cic_no: cicNo }
  );

  if (lookupError) {
    logServerError("forgotPasswordAction:lookup", lookupError);
    return { error: "Unable to process password reset right now." };
  }

  const match = Array.isArray(rows)
    ? (rows[0] as CicLookupRow | undefined)
    : undefined;

  if (!match?.email) {
    // Generic message prevents CIC enumeration
    return {
      success:
        "If an account exists for that CIC No., a password reset link has been sent to its registered email.",
    };
  }

  const headersList = await headers();
  const host = headersList.get("host");
  const protocol = headersList.get("x-forwarded-proto") ?? "http";
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL || (host ? `${protocol}://${host}` : "");

  const { error: resetError } = await supabase.auth.resetPasswordForEmail(
    match.email,
    {
      redirectTo: `${baseUrl}/auth/callback?next=/reset-password`,
    }
  );

  if (resetError) {
    logServerError("forgotPasswordAction:reset", resetError);
    return { error: "Failed to send password reset email. Try again later." };
  }

  return {
    success:
      "If an account exists for that CIC No., a password reset link has been sent to its registered email.",
  };
}

export async function updatePasswordAction(
  formData: FormData
): Promise<AuthActionResult> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");

  if (password.length < 6) {
    return { error: "Password must be at least 6 characters." };
  }
  if (password !== confirm) {
    return { error: "Passwords do not match." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    logServerError("updatePasswordAction", error);
    return { error: "Unable to update password. Your reset link may have expired." };
  }

  return {
    success: "Password updated successfully.",
    redirectTo: "/dashboard",
  };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
