export type UserRole = "user" | "admin";

export type TravelMode =
  | "Bus"
  | "Train"
  | "Auto/Taxi"
  | "Private Vehicle"
  | "Flight"
  | "Other";

export type VerificationStatus = "pending" | "verified" | "rejected";
export type PaymentStatus = "unpaid" | "paid";
export type PaymentMedium = "UPI" | "Bank Transfer" | "Cash" | "Other";

export const TRAVEL_MODES: readonly TravelMode[] = [
  "Bus",
  "Train",
  "Auto/Taxi",
  "Private Vehicle",
  "Flight",
  "Other",
] as const;

export const PAYMENT_MEDIUMS: readonly PaymentMedium[] = [
  "UPI",
  "Bank Transfer",
  "Cash",
  "Other",
] as const;

export interface KpiSummary {
  total_claimed: number;
  pending_verification: number;
  verified_unpaid: number;
  total_paid: number;
  total_count: number;
  pending_count: number;
  verified_unpaid_count: number;
  paid_count: number;
  rejected_count: number;
}

/** Strict projection for /dashboard table rows (no attachments/remarks/tx_ref) */
export interface UserClaimRow {
  id: string;
  travel_date: string;
  purpose: string;
  from_location: string;
  to_location: string;
  distance_km: number;
  mode: TravelMode;
  total_amount: number;
  pay_amount: number | null;
  verification_status: VerificationStatus;
  payment_status: PaymentStatus;
  payment_medium: PaymentMedium | null;
  admin_remark: string | null;
}

/** Single-row detail projection for View modal and /dashboard/edit/[id] */
export interface ClaimDetail {
  id: string;
  user_id: string;
  travel_date: string;
  co_travellers: string | null;
  purpose: string;
  from_location: string;
  to_location: string;
  distance_km: number;
  travel_fare: number;
  mode: TravelMode;
  attachments: string[];
  other_expenses_amount: number;
  other_expenses_desc: string | null;
  total_amount: number;
  pay_amount: number | null;
  remarks: string | null;
  verification_status: VerificationStatus;
  admin_remark: string | null;
  payment_status: PaymentStatus;
  payment_medium: PaymentMedium | null;
  transaction_ref: string | null;
  verified_at: string | null;
  paid_at: string | null;
}

/** Strict projection for /dashboard/profile */
export interface UserProfileView {
  cic_no: string;
  code: string | null;
  name: string;
  place: string;
  email: string;
  phone_no: string;
  upi_id: string;
  is_approved: boolean;
}

/** Strict projection for /admin queue rows */
export interface AdminQueueRow {
  id: string;
  user_id: string;
  travel_date: string;
  purpose: string;
  from_location: string;
  to_location: string;
  distance_km: number;
  travel_fare: number;
  other_expenses_amount: number;
  total_amount: number;
  pay_amount: number | null;
  mode: TravelMode;
  verification_status: VerificationStatus;
  admin_remark: string | null;
  payment_status: PaymentStatus;
  payment_medium: PaymentMedium | null;
  profiles: {
    cic_no: string;
    name: string;
    place: string;
    upi_id: string;
  };
}

/** Lazy-loaded extra fields fetched ONLY when admin opens the claim drawer */
export interface AdminClaimExtraDetail {
  id: string;
  attachments: string[];
  remarks: string | null;
  co_travellers: string | null;
  other_expenses_desc: string | null;
  transaction_ref: string | null;
  verified_at: string | null;
  paid_at: string | null;
  profiles: {
    phone_no: string;
  };
}

/** Strict projection for /admin/users table */
export interface AdminUserRow {
  id: string;
  cic_no: string;
  code: string | null;
  name: string;
  place: string;
  email: string;
  phone_no: string;
  upi_id: string;
  role: UserRole;
  is_approved: boolean;
  created_at: string;
}
