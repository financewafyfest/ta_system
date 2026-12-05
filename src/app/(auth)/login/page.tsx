"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Loader2,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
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
import {
  loginWithCicAction,
  resendConfirmationAction,
} from "../actions";

export default function LoginPage() {
  const [pending, setPending] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [cicValue, setCicValue] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrorMsg(null);
    setNeedsConfirmation(false);

    try {
      const formData = new FormData(event.currentTarget);
      const result = await loginWithCicAction(formData);
      if (result.error) {
        setErrorMsg(result.error);
        setNeedsConfirmation(result.code === "email_not_confirmed");
        toast.error(result.error);
        return;
      }
      if (result.success) {
        toast.success(result.success);
      }
      // Full navigation ensures fresh session cookies are applied cleanly
      window.location.assign(result.redirectTo ?? "/dashboard");
    } catch {
      const msg = "Sign-in request failed. Please check your connection and try again.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setPending(false);
    }
  }

  async function handleResend() {
    if (!cicValue.trim()) {
      toast.error("Please enter your CIC No. first.");
      return;
    }
    setResending(true);
    try {
      const result = await resendConfirmationAction(cicValue);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Confirmation email sent.");
    } finally {
      setResending(false);
    }
  }

  return (
    <Card className="w-full max-w-md shadow-md">
      <CardHeader className="space-y-1">
        <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary mb-1">
          <ShieldCheck className="h-3.5 w-3.5" />
          CIC Identity Sign-In
        </div>
        <CardTitle className="text-2xl font-semibold tracking-tight">
          Welcome back
        </CardTitle>
        <CardDescription>
          Sign in with your registered CIC No. and password to manage TA claims.
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {needsConfirmation && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleResend}
                  disabled={resending}
                  className="w-full"
                >
                  {resending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <MailCheck className="h-3.5 w-3.5" />
                      Resend Confirmation Email
                    </>
                  )}
                </Button>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cic_no">CIC No.</Label>
            <Input
              id="cic_no"
              name="cic_no"
              placeholder="e.g. CIC1024"
              autoComplete="username"
              required
              value={cicValue}
              onChange={(e) => setCicValue(e.target.value)}
              className="uppercase"
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-primary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="password"
              name="password"
              placeholder="••••••••"
              autoComplete="current-password"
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
                Signing in...
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                Sign In
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            New member?{" "}
            <Link
              href="/register"
              className="font-medium text-primary hover:underline"
            >
              Register your account 
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
