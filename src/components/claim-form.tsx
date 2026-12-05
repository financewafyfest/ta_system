"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  Loader2,
  Save,
  Send,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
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
import { Textarea } from "@/components/ui/textarea";
import {
  ReceiptUploader,
  type PendingCompressedReceipt,
} from "@/components/receipt-uploader";
import { formatINR } from "@/lib/utils";
import { TRAVEL_MODES, type ClaimDetail } from "@/types/database";
import { createClaimAction, updateClaimAction } from "@/app/dashboard/actions";

interface ClaimFormProps {
  userId: string;
  mode: "create" | "edit";
  initialClaim?: ClaimDetail;
}

export function ClaimForm({ userId, mode, initialClaim }: ClaimFormProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = React.useState(false);

  const [travelDate, setTravelDate] = React.useState(
    initialClaim?.travel_date ?? new Date().toISOString().slice(0, 10)
  );
  const [selectedModes, setSelectedModes] = React.useState<string[]>(() => {
    if (!initialClaim?.mode) return [];
    const parsed = initialClaim.mode
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return parsed.filter((m) =>
      (TRAVEL_MODES as readonly string[]).includes(m)
    );
  });
  const [fromLocation, setFromLocation] = React.useState(
    initialClaim?.from_location ?? ""
  );
  const [toLocation, setToLocation] = React.useState(
    initialClaim?.to_location ?? ""
  );
  const [distanceKm, setDistanceKm] = React.useState(
    initialClaim ? String(initialClaim.distance_km) : "0"
  );
  const [purpose, setPurpose] = React.useState(initialClaim?.purpose ?? "");
  const [coTravellers, setCoTravellers] = React.useState(
    initialClaim?.co_travellers ?? ""
  );
  const [travelFare, setTravelFare] = React.useState(
    initialClaim ? String(initialClaim.travel_fare) : "0"
  );
  const [otherExpensesAmount, setOtherExpensesAmount] = React.useState(
    initialClaim ? String(initialClaim.other_expenses_amount) : "0"
  );
  const [otherExpensesDesc, setOtherExpensesDesc] = React.useState(
    initialClaim?.other_expenses_desc ?? ""
  );
  const [remarks, setRemarks] = React.useState(initialClaim?.remarks ?? "");

  const [existingPaths, setExistingPaths] = React.useState<string[]>(
    initialClaim?.attachments ?? []
  );
  const [pendingFiles, setPendingFiles] = React.useState<
    PendingCompressedReceipt[]
  >([]);

  const liveTotal =
    (parseFloat(travelFare) || 0) + (parseFloat(otherExpensesAmount) || 0);

  function toggleMode(option: string) {
    setSelectedModes((prev) =>
      prev.includes(option)
        ? prev.filter((item) => item !== option)
        : TRAVEL_MODES.filter((m) => m === option || prev.includes(m))
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedModes.length === 0) {
      toast.error("Please select at least one mode of travel.");
      return;
    }

    setSubmitting(true);

    const claimId =
      mode === "edit" && initialClaim ? initialClaim.id : crypto.randomUUID();
    const uploadedPaths: string[] = [];

    try {
      const supabase = createClient();

      if (pendingFiles.length > 0) {
        const timestamp = Date.now();
        for (let idx = 0; idx < pendingFiles.length; idx++) {
          const item = pendingFiles[idx];
          const objectPath = `${userId}/${claimId}/${timestamp}-${idx}.jpg`;
          const { error: uploadError } = await supabase.storage
            .from("ta-receipts")
            .upload(objectPath, item.file, {
              contentType: "image/jpeg",
              upsert: false,
            });

          if (uploadError) {
            // Rollback any uploads from this attempt
            if (uploadedPaths.length > 0) {
              await supabase.storage.from("ta-receipts").remove(uploadedPaths);
            }
            toast.error("Receipt upload failed. Please try again.");
            return;
          }
          uploadedPaths.push(objectPath);
        }
      }

      const finalAttachments = [...existingPaths, ...uploadedPaths];
      const removedPaths =
        mode === "edit" && initialClaim
          ? initialClaim.attachments.filter((p) => !existingPaths.includes(p))
          : [];

      const payload = {
        id: claimId,
        travel_date: travelDate,
        co_travellers: coTravellers,
        purpose,
        from_location: fromLocation,
        to_location: toLocation,
        distance_km: parseFloat(distanceKm) || 0,
        travel_fare: parseFloat(travelFare) || 0,
        mode: selectedModes.join(", "),
        attachments: finalAttachments,
        other_expenses_amount: parseFloat(otherExpensesAmount) || 0,
        other_expenses_desc: otherExpensesDesc,
        remarks,
        removedPaths,
      };

      const result =
        mode === "edit" && initialClaim
          ? await updateClaimAction(initialClaim.id, payload)
          : await createClaimAction(payload);

      if (result.error) {
        if (uploadedPaths.length > 0) {
          await supabase.storage.from("ta-receipts").remove(uploadedPaths);
        }
        toast.error(result.error);
        return;
      }

      pendingFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      toast.success(result.success ?? "Saved.");
      router.push("/dashboard");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            Back to My Claims
          </Link>
        </Button>
      </div>

      {mode === "edit" && initialClaim?.verification_status === "rejected" && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-300">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Claim Rejected by Admin</p>
            <p className="text-xs">
              Remark: {initialClaim.admin_remark || "No remark provided."}
            </p>
            <p className="text-xs opacity-80">
              Saving your edits will automatically reset this claim to Pending
              for re-verification.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            {mode === "edit"
              ? "Edit Travel Allowance Claim"
              : "Submit New Travel Allowance Claim"}
          </CardTitle>
          <CardDescription>
            Enter journey details and attach compressed receipts. Totals are
            computed automatically in INR.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="travel_date">Travel Date *</Label>
                <Input
                  id="travel_date"
                  type="date"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Mode of Travel * (Select all that apply)</Label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  {TRAVEL_MODES.map((m) => {
                    const checked = selectedModes.includes(m);
                    return (
                      <label
                        key={m}
                        className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors cursor-pointer select-none ${
                          checked
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-input bg-background hover:bg-muted/50"
                        } ${submitting ? "opacity-50 pointer-events-none" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMode(m)}
                          disabled={submitting}
                          className="h-4 w-4 rounded border-input accent-primary cursor-pointer"
                        />
                        <span>{m}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="from_location">From Location *</Label>
                <Input
                  id="from_location"
                  placeholder="Origin city / station"
                  value={fromLocation}
                  onChange={(e) => setFromLocation(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="to_location">To Location *</Label>
                <Input
                  id="to_location"
                  placeholder="Destination city / college"
                  value={toLocation}
                  onChange={(e) => setToLocation(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="distance_km">Distance (km)</Label>
                <Input
                  id="distance_km"
                  type="number"
                  min="0"
                  step="0.1"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="co_travellers">Co-Travellers (Optional)</Label>
                <Input
                  id="co_travellers"
                  placeholder="Names / CIC No. if shared"
                  value={coTravellers}
                  onChange={(e) => setCoTravellers(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="purpose">Official Purpose *</Label>
                <Input
                  id="purpose"
                  placeholder="Fest Committee Meeting, Volunteers meeting, Orientation..."
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="travel_fare">Travel Fare (₹) *</Label>
                  <Input
                    id="travel_fare"
                    type="number"
                    min="0"
                    step="0.01"
                    value={travelFare}
                    onChange={(e) => setTravelFare(e.target.value)}
                    required
                    disabled={submitting}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="other_expenses_amount">
                    Other Expenses (₹)
                  </Label>
                  <Input
                    id="other_expenses_amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={otherExpensesAmount}
                    onChange={(e) => setOtherExpensesAmount(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="other_expenses_desc">
                    Other Expenses Description
                  </Label>
                  <Input
                    id="other_expenses_desc"
                    placeholder="Food expenses, parking, local transit..."
                    value={otherExpensesDesc}
                    onChange={(e) => setOtherExpensesDesc(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Calculator className="h-4 w-4 text-primary" />
                  <span>Total Claimable Amount</span>
                </div>
                <span className="text-lg font-bold text-primary tabular-nums">
                  {formatINR(liveTotal)}
                </span>
              </div>
            </div>

            <ReceiptUploader
              existingPaths={existingPaths}
              onExistingPathsChange={setExistingPaths}
              pendingFiles={pendingFiles}
              onPendingFilesChange={setPendingFiles}
              disabled={submitting}
            />

            <div className="space-y-1.5">
              <Label htmlFor="remarks">Additional Remarks</Label>
              <Textarea
                id="remarks"
                placeholder="Any notes for the financial Convenor..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={submitting}
              />
            </div>
          </CardContent>

          <CardFooter className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" asChild disabled={submitting}>
              <Link href="/dashboard">Cancel</Link>
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : mode === "edit" ? (
                <>
                  <Save className="h-4 w-4" />
                  Save Changes
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Submit TA Claim
                </>
              )}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
