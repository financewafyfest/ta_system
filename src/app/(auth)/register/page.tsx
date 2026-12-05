"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Loader2, UserPlus } from "lucide-react";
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
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { registerAction } from "../actions";

export default function RegisterPage() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const formData = new FormData(event.currentTarget);
      const pwd = String(formData.get("password") ?? "");
      const confirmPwd = String(formData.get("confirm_password") ?? "");
      if (pwd !== confirmPwd) {
        const msg = "Passwords do not match.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      const result = await registerAction(formData);
      if (result.error) {
        setErrorMsg(result.error);
        toast.error(result.error);
        return;
      }
      if (result.success) {
        setSuccessMsg(result.success);
        toast.success(result.success);
      }
      if (result.redirectTo) {
        window.location.assign(result.redirectTo);
      } else {
        setTimeout(() => router.push("/login"), 2000);
      }
    } catch {
      const msg = "Registration request failed. Please try again.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="w-full max-w-lg shadow-md">
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl font-semibold tracking-tight">
          Create TA Portal Account
        </CardTitle>
        <CardDescription>
          Register your CIC profile. Administrator approval is required before
          submitting travel allowance claims.
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {errorMsg && (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cic_no">CIC No. *</Label>
            <Input
              id="cic_no"
              name="cic_no"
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
              placeholder="Optional unit / staff code"
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="name">Full Name *</Label>
            <Input
              id="name"
              name="name"
              placeholder="Aarav Sharma"
              required
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="place">Place / Unit *</Label>
            <Input
              id="place"
              name="place"
              placeholder="Kochi Regional Office"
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
              placeholder="9876543210"
              required
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="email">Email Address *</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="aarav.sharma@organization.org"
              autoComplete="email"
              required
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="upi_id">UPI Number / ID *</Label>
            <Input
              id="upi_id"
              name="upi_id"
              placeholder="aarav@okicici or 9876543210"
              required
              disabled={pending}
            />
            <p className="text-[11px] text-muted-foreground">
              Used by finance admins to generate direct UPI payout QR codes.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password *</Label>
            <PasswordInput
              id="password"
              name="password"
              placeholder="Minimum 6 characters"
              minLength={6}
              autoComplete="new-password"
              required
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm_password">Confirm Password *</Label>
            <PasswordInput
              id="confirm_password"
              name="confirm_password"
              placeholder="Re-enter password"
              minLength={6}
              autoComplete="new-password"
              required
              disabled={pending}
            />
          </div>
        </CardContent>
        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating account...
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Register Account
              </>
            )}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Already registered?{" "}
            <Link
              href="/login"
              className="font-medium text-primary hover:underline"
            >
              Sign in with CIC No.
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
