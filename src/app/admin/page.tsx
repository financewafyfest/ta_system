import { createClient } from "@/lib/supabase/server";
import { getClaimsControlState } from "@/lib/app-settings";
import { logServerError } from "@/lib/utils";
import { AdminClaimsView, type AdminTab } from "@/components/admin-claims-view";
import type { AdminQueueRow, KpiSummary } from "@/types/database";

const PAGE_SIZE = 20;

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

export default async function AdminQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string; q?: string }>;
}) {
  const params = await searchParams;
  const tab = (
    ["pending", "verified-unpaid", "paid", "rejected", "all"].includes(
      params.tab ?? ""
    )
      ? params.tab
      : "pending"
  ) as AdminTab;
  const page = Math.max(1, Number(params.page) || 1);
  const queryText = (params.q ?? "").trim();
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = await createClient();

  const kpiPromise = supabase.rpc("get_admin_ta_kpis");

  // Two-step minimal ID lookup if search query matches CIC No. or Name
  let matchingUserIds: string[] = [];
  if (queryText) {
    const safeQ = queryText.replace(/[%_,()]/g, "");
    if (safeQ) {
      const { data: matchedUsers } = await supabase
        .from("profiles")
        .select("id")
        .or(`cic_no.ilike.%${safeQ}%,name.ilike.%${safeQ}%`)
        .limit(50);
      matchingUserIds = (matchedUsers ?? []).map((u) => u.id);
    }
  }

  let claimsQuery = supabase
    .from("ta_applications")
    .select(
      "id, user_id, travel_date, purpose, from_location, to_location, distance_km, travel_fare, other_expenses_amount, total_amount, pay_amount, mode, verification_status, admin_remark, payment_status, payment_medium, profiles!ta_applications_user_id_fkey!inner(cic_no, name, place, upi_id)",
      { count: "exact" }
    );

  if (tab === "pending") {
    claimsQuery = claimsQuery.eq("verification_status", "pending");
  } else if (tab === "verified-unpaid") {
    claimsQuery = claimsQuery
      .eq("verification_status", "verified")
      .eq("payment_status", "unpaid");
  } else if (tab === "paid") {
    claimsQuery = claimsQuery.eq("payment_status", "paid");
  } else if (tab === "rejected") {
    claimsQuery = claimsQuery.eq("verification_status", "rejected");
  }

  if (queryText) {
    const safeQ = queryText.replace(/[%_,()]/g, "");
    if (safeQ) {
      const textClause = `purpose.ilike.%${safeQ}%,from_location.ilike.%${safeQ}%,to_location.ilike.%${safeQ}%`;
      const combinedClause =
        matchingUserIds.length > 0
          ? `${textClause},user_id.in.(${matchingUserIds.join(",")})`
          : textClause;
      claimsQuery = claimsQuery.or(combinedClause);
    }
  }

  const [kpiResult, claimsResult, claimsControl] = await Promise.all([
    kpiPromise,
    claimsQuery.order("travel_date", { ascending: false }).range(from, to),
    getClaimsControlState(supabase),
  ]);

  if (claimsResult.error) {
    logServerError("AdminQueuePage:claims", claimsResult.error);
  }
  if (kpiResult.error) {
    logServerError("AdminQueuePage:kpis", kpiResult.error);
  }

  const rawKpi = Array.isArray(kpiResult.data)
    ? (kpiResult.data[0] as KpiSummary | undefined)
    : undefined;

  const normalizedRows: AdminQueueRow[] = (claimsResult.data ?? []).map(
    (row) => ({
      ...row,
      profiles: Array.isArray(row.profiles) ? row.profiles[0] : row.profiles,
    })
  ) as AdminQueueRow[];

  return (
    <AdminClaimsView
      kpis={rawKpi ?? EMPTY_KPIS}
      claims={normalizedRows}
      totalCount={claimsResult.count ?? 0}
      page={page}
      pageSize={PAGE_SIZE}
      activeTab={tab}
      searchQuery={queryText}
      claimsEnabled={claimsControl.claimsEnabled}
      settingsSchemaMissing={claimsControl.schemaMissing}
      loadError={claimsResult.error ? "Failed to load claims queue." : undefined}
    />
  );
}
