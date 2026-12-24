"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FilePlus2,
  Image as ImageIcon,
  Lock,
  Plane,
  Trash2,
  Loader2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate, formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { KpiCards } from "@/components/kpi-cards";
import { PaymentBadge, VerificationBadge } from "@/components/status-badges";
import { ReceiptLightbox } from "@/components/receipt-lightbox";
import { deleteClaimAction } from "@/app/dashboard/actions";
import type { ClaimDetail, KpiSummary, UserClaimRow } from "@/types/database";

interface UserClaimsViewProps {
  kpis: KpiSummary;
  claims: UserClaimRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  isApproved: boolean;
  claimsEnabled?: boolean;
}

export function UserClaimsView({
  kpis,
  claims,
  totalCount,
  page,
  pageSize,
  isApproved,
  claimsEnabled = true,
}: UserClaimsViewProps) {
  const router = useRouter();
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [selectedDetail, setSelectedDetail] =
    React.useState<ClaimDetail | null>(null);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  async function openClaimDrawer(claimId: string) {
    setDrawerOpen(true);
    setDetailLoading(true);
    setSelectedDetail(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("ta_applications")
        .select(
          "id, user_id, travel_date, co_travellers, purpose, from_location, to_location, distance_km, travel_fare, mode, attachments, other_expenses_amount, other_expenses_desc, total_amount, pay_amount, remarks, verification_status, admin_remark, payment_status, payment_medium, transaction_ref, verified_at, paid_at"
        )
        .eq("id", claimId)
        .single();

      if (error || !data) {
        toast.error("Unable to load claim details.");
        setDrawerOpen(false);
        return;
      }

      setSelectedDetail(data as ClaimDetail);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDelete(claimId: string) {
    if (!window.confirm("Delete this TA claim and its uploaded receipts?")) {
      return;
    }
    setDeletingId(claimId);
    try {
      const result = await deleteClaimAction(claimId);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Claim deleted.");
      if (selectedDetail?.id === claimId) {
        setDrawerOpen(false);
        setSelectedDetail(null);
      }
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            My Travel Allowance Claims
          </h1>
          <p className="text-sm text-muted-foreground">
            Track verification status, payment settlement, and submit new
            claims.
          </p>
        </div>
        {!claimsEnabled ? (
          <Button
            disabled
            title="New claim submissions are currently closed by an administrator"
          >
            <Lock className="h-4 w-4" />
            Claims Closed
          </Button>
        ) : isApproved ? (
          <Button asChild>
            <Link href="/dashboard/new">
              <FilePlus2 className="h-4 w-4" />
              New TA Claim
            </Link>
          </Button>
        ) : (
          <Button disabled title="Awaiting administrator approval">
            <Lock className="h-4 w-4" />
            Approval Required
          </Button>
        )}
      </div>

      <KpiCards kpis={kpis} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base font-semibold">
            Submitted Claims ({totalCount})
          </CardTitle>
          <span className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </span>
        </CardHeader>
        <CardContent className="p-0">
          {claims.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted mb-3">
                <Plane className="h-6 w-6 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium">No TA claims submitted yet</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                {!claimsEnabled
                  ? "New Travel Allowance claim submissions are currently closed by an administrator."
                  : isApproved
                    ? "Click 'New TA Claim' to record a travel journey and attach compressed receipts."
                    : "Once an administrator approves your profile, you can start filing TA claims here."}
              </p>
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Travel Date</TableHead>
                      <TableHead>Route &amp; Purpose</TableHead>
                      <TableHead>Mode / Dist</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Verification</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {claims.map((claim) => {
                      const locked = claim.verification_status === "verified";
                      return (
                        <TableRow key={claim.id}>
                          <TableCell className="whitespace-nowrap font-medium">
                            {formatDate(claim.travel_date)}
                          </TableCell>
                          <TableCell className="max-w-[260px]">
                            <p className="font-medium truncate">
                              {claim.from_location} &rarr; {claim.to_location}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {claim.purpose}
                            </p>
                            {claim.admin_remark && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400 truncate mt-0.5">
                                Note: {claim.admin_remark}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {claim.mode}
                            </span>
                            <div>{claim.distance_km} km</div>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">
                            <div>{formatINR(claim.pay_amount ?? claim.total_amount)}</div>
                            {claim.pay_amount !== null &&
                              claim.pay_amount !== claim.total_amount && (
                                <div className="text-[11px] font-normal text-muted-foreground">
                                  Claimed: {formatINR(claim.total_amount)}
                                </div>
                              )}
                          </TableCell>
                          <TableCell>
                            <VerificationBadge
                              status={claim.verification_status}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1 items-start">
                              <PaymentBadge status={claim.payment_status} />
                              {claim.payment_medium && (
                                <span className="text-[11px] text-muted-foreground">
                                  via {claim.payment_medium}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openClaimDrawer(claim.id)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </Button>
                              {!locked ? (
                                <>
                                  <Button size="icon" variant="ghost" asChild>
                                    <Link
                                      href={`/dashboard/edit/${claim.id}`}
                                      title="Edit claim"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </Link>
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="text-rose-600 hover:text-rose-700"
                                    disabled={deletingId === claim.id}
                                    onClick={() => handleDelete(claim.id)}
                                    title="Delete claim"
                                  >
                                    {deletingId === claim.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-3.5 w-3.5" />
                                    )}
                                  </Button>
                                </>
                              ) : (
                                <span
                                  className="inline-flex items-center px-2 text-xs text-muted-foreground"
                                  title="Verified claims are locked"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                </span>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile card layout */}
              <div className="md:hidden divide-y divide-border">
                {claims.map((claim) => {
                  const locked = claim.verification_status === "verified";
                  return (
                    <div key={claim.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">
                            {formatDate(claim.travel_date)} • {claim.mode} (
                            {claim.distance_km} km)
                          </p>
                          <p className="font-medium text-sm truncate">
                            {claim.from_location} &rarr; {claim.to_location}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {claim.purpose}
                          </p>
                        </div>
                        <span className="font-semibold text-sm tabular-nums shrink-0">
                          {formatINR(claim.total_amount)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <VerificationBadge
                            status={claim.verification_status}
                          />
                          <PaymentBadge status={claim.payment_status} />
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openClaimDrawer(claim.id)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </Button>
                          {!locked && (
                            <Button size="sm" variant="ghost" asChild>
                              <Link href={`/dashboard/edit/${claim.id}`}>
                                <Edit3 className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border px-4 py-3">
                  <p className="text-xs text-muted-foreground">
                    Showing {(page - 1) * pageSize + 1}–
                    {Math.min(page * pageSize, totalCount)} of {totalCount}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      asChild={page > 1}
                    >
                      {page > 1 ? (
                        <Link href={`/dashboard?page=${page - 1}`}>
                          <ChevronLeft className="h-4 w-4" />
                          Previous
                        </Link>
                      ) : (
                        <>
                          <ChevronLeft className="h-4 w-4" />
                          Previous
                        </>
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages}
                      asChild={page < totalPages}
                    >
                      {page < totalPages ? (
                        <Link href={`/dashboard?page=${page + 1}`}>
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </Link>
                      ) : (
                        <>
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>TA Claim Details</SheetTitle>
            <SheetDescription>
              Full breakdown fetched on demand for this claim.
            </SheetDescription>
          </SheetHeader>

          {detailLoading ? (
            <div className="space-y-4 mt-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : selectedDetail ? (
            <div className="space-y-5 mt-2">
              <div className="flex flex-wrap items-center gap-2">
                <VerificationBadge
                  status={selectedDetail.verification_status}
                />
                <PaymentBadge status={selectedDetail.payment_status} />
                {selectedDetail.verification_status === "verified" && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Lock className="h-3 w-3" /> Edit Locked
                  </span>
                )}
              </div>

              {selectedDetail.admin_remark && (
                <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs space-y-1">
                  <p className="font-semibold text-foreground">Admin Remark</p>
                  <p className="text-muted-foreground">
                    {selectedDetail.admin_remark}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Travel Date</p>
                  <p className="font-medium">
                    {formatDate(selectedDetail.travel_date)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Mode</p>
                  <p className="font-medium">
                    {selectedDetail.mode} ({selectedDetail.distance_km} km)
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">From</p>
                  <p className="font-medium">{selectedDetail.from_location}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">To</p>
                  <p className="font-medium">{selectedDetail.to_location}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground">Purpose</p>
                  <p className="font-medium">{selectedDetail.purpose}</p>
                </div>
                {selectedDetail.co_travellers && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Co-Travellers</p>
                    <p className="font-medium">{selectedDetail.co_travellers}</p>
                  </div>
                )}
              </div>

              <Separator />

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Travel Fare</span>
                  <span className="tabular-nums">
                    {formatINR(selectedDetail.travel_fare)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Other Expenses
                    {selectedDetail.other_expenses_desc
                      ? ` (${selectedDetail.other_expenses_desc})`
                      : ""}
                  </span>
                  <span className="tabular-nums">
                    {formatINR(selectedDetail.other_expenses_amount)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-base pt-1 border-t border-border">
                  <span>Total Claimed</span>
                  <span className="tabular-nums">
                    {formatINR(selectedDetail.total_amount)}
                  </span>
                </div>
                {selectedDetail.pay_amount !== null && (
                  <div className="flex justify-between font-semibold text-base text-primary">
                    <span>Approved Pay Amount</span>
                    <span className="tabular-nums">
                      {formatINR(selectedDetail.pay_amount)}
                    </span>
                  </div>
                )}
              </div>

              {selectedDetail.remarks && (
                <div className="text-xs space-y-1">
                  <p className="text-muted-foreground font-medium">Remarks</p>
                  <p>{selectedDetail.remarks}</p>
                </div>
              )}

              {selectedDetail.payment_status === "paid" && (
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs space-y-1">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Payment Settled
                  </p>
                  <p>
                    Medium: {selectedDetail.payment_medium ?? "—"} • Ref:{" "}
                    {selectedDetail.transaction_ref || "—"}
                  </p>
                  <p>Paid On: {formatDate(selectedDetail.paid_at)}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLightboxOpen(true)}
                  disabled={selectedDetail.attachments.length === 0}
                >
                  <ImageIcon className="h-4 w-4" />
                  View Receipts ({selectedDetail.attachments.length})
                </Button>

                {selectedDetail.verification_status !== "verified" && (
                  <div className="flex items-center gap-2">
                    <Button variant="outline" asChild>
                      <Link href={`/dashboard/edit/${selectedDetail.id}`}>
                        <Edit3 className="h-4 w-4" />
                        Edit Claim
                      </Link>
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={deletingId === selectedDetail.id}
                      onClick={() => handleDelete(selectedDetail.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <ReceiptLightbox
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        attachments={selectedDetail?.attachments ?? []}
      />
    </div>
  );
}
