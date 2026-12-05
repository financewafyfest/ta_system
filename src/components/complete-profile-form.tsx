"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, LogOut, UserCheck } from "lucide-react";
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
import { completeProfileAction } from "@/app/dashboard/actions";
import { signOutAction } from "@/app/(auth)/actions";

interface CompleteProfileFormProps {
  email: string;
  defaults: {
    cic_no: string;
    code: string;
    name: string;
    place: string;
    phone_no: string;
    upi_id: string;
  };
}

export function CompleteProfileForm({
  email,
  defaults,
}: CompleteProfileFormProps) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const formData = new FormData(event.currentTarget);
      const result = await completeProfileAction(formData);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Profile created!");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="max-w-lg w-full shadow-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-xl font-semibold">
            Complete Your CIC Profile
          </CardTitle>
          <CardDescription>
            Your login account is active, but your profile record was not yet
            created in <code>public.profiles</code>. Confirm your details below
            to finish setup.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" value={email} disabled />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cic_no">CIC No. *</Label>
              <Input
                id="cic_no"
                name="cic_no"
                defaultValue={defaults.cic_no}
                placeholder="CIC1024"
                className="uppercase"
                required
                disabled={pending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="code">CODE (Optional)</Label>
              <Input
                id="code"
                name="code"
                defaultValue={defaults.code}
                placeholder="Optional code"
                disabled={pending}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="name">Full Name *</Label>
              <Input
                id="name"
                name="name"
                defaultValue={defaults.name}
                placeholder="Your full name"
                required
                disabled={pending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="place">Place / Unit *</Label>
              <Input
                id="place"
                name="place"
                defaultValue={defaults.place}
                placeholder="Regional Office"
                required
                disabled={pending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone_no">Phone No. *</Label>
              <Input
                id="phone_no"
                name="phone_no"
                type="tel"
                defaultValue={defaults.phone_no}
                placeholder="9876543210"
                required
                disabled={pending}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="upi_id">UPI Number / ID *</Label>
              <Input
                id="upi_id"
                name="upi_id"
                defaultValue={defaults.upi_id}
                placeholder="user@okicici or 9876543210"
                required
                disabled={pending}
              />
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-2 border-t border-border pt-4">
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving profile...
                </>
              ) : (
                <>
                  <UserCheck className="h-4 w-4" />
                  Save &amp; Continue to Dashboard
                </>
              )}
            </Button>
          </CardFooter>
        </form>

        <div className="px-6 pb-5">
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="sm" className="w-full">
              <LogOut className="h-4 w-4" />
              Sign Out Instead
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
