import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminUsersView } from "@/components/admin-users-view";
import type { AdminUserRow } from "@/types/database";

const PAGE_SIZE = 20;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; page?: string; q?: string }>;
}) {
  const params = await searchParams;
  const filter = (
    ["all", "pending", "approved"].includes(params.filter ?? "")
      ? params.filter
      : "all"
  ) as "all" | "pending" | "approved";
  const page = Math.max(1, Number(params.page) || 1);
  const queryText = (params.q ?? "").trim();
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let usersQuery = supabase
    .from("profiles")
    .select(
      "id, cic_no, code, name, place, email, phone_no, upi_id, role, is_approved, created_at",
      { count: "exact" }
    );

  if (filter === "pending") {
    usersQuery = usersQuery.eq("is_approved", false);
  } else if (filter === "approved") {
    usersQuery = usersQuery.eq("is_approved", true);
  }

  if (queryText) {
    const safeQ = queryText.replace(/[%_,()]/g, "");
    if (safeQ) {
      usersQuery = usersQuery.or(
        `cic_no.ilike.%${safeQ}%,name.ilike.%${safeQ}%,email.ilike.%${safeQ}%`
      );
    }
  }

  const { data, count } = await usersQuery
    .order("created_at", { ascending: false })
    .range(from, to);

  return (
    <AdminUsersView
      users={(data ?? []) as AdminUserRow[]}
      totalCount={count ?? 0}
      page={page}
      pageSize={PAGE_SIZE}
      filter={filter}
      searchQuery={queryText}
      currentAdminId={user.id}
    />
  );
}
