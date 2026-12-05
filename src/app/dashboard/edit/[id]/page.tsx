import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ClaimForm } from "@/components/claim-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { ClaimDetail } from "@/types/database";

export default async function EditClaimPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: claim } = await supabase
    .from("ta_applications")
    .select(
      "id, user_id, travel_date, co_travellers, purpose, from_location, to_location, distance_km, travel_fare, mode, attachments, other_expenses_amount, other_expenses_desc, total_amount, pay_amount, remarks, verification_status, admin_remark, payment_status, payment_medium, transaction_ref, verified_at, paid_at"
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!claim) {
    notFound();
  }

  if (claim.verification_status === "verified") {
    return (
      <Card className="max-w-lg mx-auto mt-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Lock className="h-5 w-5 text-emerald-600" />
            Claim Verified &amp; Locked
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>
            This Travel Allowance claim has already been verified by an
            administrator and is permanently locked against user edits.
          </p>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Back to My Claims</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <ClaimForm
      userId={user.id}
      mode="edit"
      initialClaim={claim as ClaimDetail}
    />
  );
}
