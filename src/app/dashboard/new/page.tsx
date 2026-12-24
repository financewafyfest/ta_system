import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getClaimsControlState } from "@/lib/app-settings";
import { ClaimForm } from "@/components/claim-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function NewClaimPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, claimsControl] = await Promise.all([
    supabase
      .from("profiles")
      .select("is_approved")
      .eq("id", user.id)
      .maybeSingle(),
    getClaimsControlState(supabase),
  ]);

  if (!claimsControl.claimsEnabled) {
    return (
      <Card className="max-w-lg mx-auto mt-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Lock className="h-5 w-5 text-rose-500" />
            New Claim Submissions Closed
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>
            New Travel Allowance claim submissions are currently disabled by an
            administrator. You can still view, edit, or delete your existing
            unverified claims from the dashboard.
          </p>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Return to Dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!profile?.is_approved) {
    return (
      <Card className="max-w-lg mx-auto mt-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Lock className="h-5 w-5 text-amber-500" />
            Administrator Approval Required
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>
            Your account must be approved by an administrator before you can
            submit new Travel Allowance claims.
          </p>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Return to Dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return <ClaimForm userId={user.id} mode="create" />;
}
