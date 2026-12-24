import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getClaimsControlState } from "@/lib/app-settings";
import { UserClaimsView } from "@/components/user-claims-view";
import type { KpiSummary, UserClaimRow } from "@/types/database";

const PAGE_SIZE = 15;

const EMPTY_KPIS: KpiSummary = {
  total_claimed: 0,
  pending_verification: 0,
  verified_unpaid: 0,
  total_paid: 0,
  total_count: 0,
  pending_count: 0,
  verified_unpaid_count: 0,
  paid_count: 0,
  rejected_count: 0,
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [kpiResult, claimsResult, approvalResult, claimsControl] =
    await Promise.all([
      supabase.rpc("get_user_ta_kpis"),
      supabase
        .from("ta_applications")
        .select(
          "id, travel_date, purpose, from_location, to_location, distance_km, mode, total_amount, pay_amount, verification_status, payment_status, payment_medium, admin_remark",
          { count: "exact" }
        )
        .eq("user_id", user.id)
        .order("travel_date", { ascending: false })
        .range(from, to),
      supabase
        .from("profiles")
        .select("is_approved")
        .eq("id", user.id)
        .maybeSingle(),
      getClaimsControlState(supabase),
    ]);

  const rawKpi = Array.isArray(kpiResult.data)
    ? (kpiResult.data[0] as KpiSummary | undefined)
    : undefined;

  return (
    <UserClaimsView
      kpis={rawKpi ?? EMPTY_KPIS}
      claims={(claimsResult.data ?? []) as UserClaimRow[]}
      totalCount={claimsResult.count ?? 0}
      page={page}
      pageSize={PAGE_SIZE}
      isApproved={Boolean(approvalResult.data?.is_approved)}
      claimsEnabled={claimsControl.claimsEnabled}
    />
  );
}
