import { redirect } from "next/navigation";
import { AlertTriangle, Lock, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getClaimsControlState } from "@/lib/app-settings";
import { AppShell } from "@/components/app-shell";
import { CompleteProfileForm } from "@/components/complete-profile-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/app/(auth)/actions";
import type { UserRole } from "@/types/database";

export default async function DashboardLayout({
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

  const [{ data: profile, error: profileError }, claimsControl] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("cic_no, name, role, is_approved")
        .eq("id", user.id)
        .maybeSingle(),
      getClaimsControlState(supabase),
    ]);

  if (profileError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background">
        <Card className="max-w-lg w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" />
              Database Permission / Schema Error ({profileError.code ?? "ERR"})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>{profileError.message}</p>
            <p className="text-xs">
              Run <code>supabase/schema.sql</code> in your Supabase SQL Editor
              (including the <code>GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated</code> statements).
            </p>
            <form action={signOutAction}>
              <Button type="submit" variant="outline" className="w-full">
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!profile) {
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    return (
      <CompleteProfileForm
        email={user.email ?? ""}
        defaults={{
          cic_no: typeof meta.cic_no === "string" ? meta.cic_no : "",
          code: typeof meta.code === "string" ? meta.code : "",
          name: typeof meta.name === "string" ? meta.name : "",
          place: typeof meta.place === "string" ? meta.place : "",
          phone_no: typeof meta.phone_no === "string" ? meta.phone_no : "",
          upi_id: typeof meta.upi_id === "string" ? meta.upi_id : "",
        }}
      />
    );
  }

  const shellUser = {
    cic_no: profile.cic_no,
    name: profile.name,
    role: profile.role as UserRole,
    is_approved: Boolean(profile.is_approved),
  };

  return (
    <AppShell
      user={shellUser}
      mode="user"
      claimsEnabled={claimsControl.claimsEnabled}
    >
      {!claimsControl.claimsEnabled && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-300">
          <Lock className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">New Claim Submissions Closed</p>
            <p className="text-xs opacity-90 mt-0.5">
              An administrator has turned off new Travel Allowance claim
              submissions. You can still view, edit, or delete your existing
              unverified claims.
            </p>
          </div>
        </div>
      )}
      {!shellUser.is_approved && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Account Approval Paused</p>
            <p className="text-xs opacity-90 mt-0.5">
              Your profile ({shellUser.cic_no}) is currently not approved by an
              administrator. New Travel Allowance claim submissions are disabled
              until approval is restored.
            </p>
          </div>
        </div>
      )}
      {children}
    </AppShell>
  );
}
