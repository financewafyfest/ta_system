"use client";

import * as React from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { updateProfileAction } from "@/app/dashboard/actions";
import type { UserProfileView } from "@/types/database";

export function ProfileForm({ profile }: { profile: UserProfileView }) {
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const formData = new FormData(event.currentTarget);
      const result = await updateProfileAction(formData);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Profile updated.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle className="text-xl">My Profile</CardTitle>
          <CardDescription>
            Keep your contact and UPI payout information up to date.
          </CardDescription>
        </div>
        {profile.is_approved ? (
          <Badge variant="emerald">
            <CheckCircle2 className="h-3 w-3" />
            Approved
          </Badge>
        ) : (
          <Badge variant="amber">
            <Clock className="h-3 w-3" />
            Pending Approval
          </Badge>
        )}
      </CardHeader>

      <form onSubmit={handleSubmit}>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="cic_no">CIC No. (Locked)</Label>
            <Input
              id="cic_no"
              value={profile.cic_no}
              disabled
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="code">CODE (Optional)</Label>
            <Input
              id="code"
              name="code"
              defaultValue={profile.code ?? ""}
              placeholder="Optional code"
              disabled={pending}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="email">Email Address *</Label>
            <Input
              id="email"
              name="email"
              type="email"
              defaultValue={profile.email}
              required
              disabled={pending}
            />
            <p className="text-[11px] text-muted-foreground">
              If email confirmation is enabled, changing your email sends a
              verification link to the new address.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="name">Full Name *</Label>
            <Input
              id="name"
              name="name"
              defaultValue={profile.name}
              required
              disabled={pending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="place">Place / Unit *</Label>
            <Input
              id="place"
              name="place"
              defaultValue={profile.place}
              required
              disabled={pending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone_no">Phone No. *</Label>
            <Input
              id="phone_no"
              name="phone_no"
              defaultValue={profile.phone_no}
              required
              disabled={pending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="upi_id">UPI Number / ID *</Label>
            <Input
              id="upi_id"
              name="upi_id"
              defaultValue={profile.upi_id}
              required
              disabled={pending}
            />
          </div>
        </CardContent>

        <CardFooter className="flex justify-end border-t border-border pt-4">
          <Button type="submit" disabled={pending}>
            {pending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Profile
              </>
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
