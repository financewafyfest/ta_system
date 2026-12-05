import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import type { UserRole } from "@/types/database";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("cic_no, name, role, is_approved")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    redirect("/dashboard");
  }

  if (profile.role !== "admin") {
    redirect("/dashboard");
  }

  return (
    <AppShell
      user={{
        cic_no: profile.cic_no,
        name: profile.name,
        role: profile.role as UserRole,
        is_approved: Boolean(profile.is_approved),
      }}
      mode="admin"
    >
      {children}
    </AppShell>
  );
}
