"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";
import * as XLSX from "xlsx";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FilePlus2,
  FileSpreadsheet,
  Image as ImageIcon,
  IndianRupee,
  Loader2,
  Lock,
  QrCode,
  Save,
  Search,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate, formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { KpiCards } from "@/components/kpi-cards";
import { PaymentBadge, VerificationBadge } from "@/components/status-badges";
import { ReceiptLightbox } from "@/components/receipt-lightbox";
import {
  toggleClaimsEnabledAction,
  updatePayAmountAction,
  updatePaymentAction,
  verifyClaimAction,
} from "@/app/admin/actions";
import {
  PAYMENT_MEDIUMS,
  type AdminClaimExtraDetail,
  type AdminQueueRow,
  type KpiSummary,
  type PaymentMedium,
} from "@/types/database";

export type AdminTab =
  | "pending"
  | "verified-unpaid"
  | "paid"
  | "rejected"
  | "all";

interface AdminClaimsViewProps {
  kpis: KpiSummary;
  claims: AdminQueueRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  activeTab: AdminTab;
  searchQuery: string;
  claimsEnabled: boolean;
  settingsSchemaMissing?: boolean;
  loadError?: string;
}

function getPayableAmount(row: AdminQueueRow): number {
  return row.pay_amount ?? row.total_amount;
}

function buildUpiUri(row: AdminQueueRow): string {
  const rawUpi = row.profiles.upi_id.trim();
  const pa = rawUpi.includes("@") ? rawUpi : `${rawUpi}@upi`;
  const pn = encodeURIComponent(row.profiles.name);
  const am = Number(getPayableAmount(row)).toFixed(2);
  const tn = encodeURIComponent(`TA ${row.profiles.cic_no} ${row.travel_date}`);
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function AdminClaimsView({
  kpis,
  claims,
  totalCount,
  page,
  pageSize,
  activeTab,
  searchQuery,
  claimsEnabled,
  settingsSchemaMissing = false,
  loadError,
}: AdminClaimsViewProps) {
  const router = useRouter();
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const [toggleBusy, startToggleTransition] = React.useTransition();
  const [addingClaimsOn, setOptimisticAddingClaimsOn] =
    React.useOptimistic(claimsEnabled);

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [selectedRow, setSelectedRow] = React.useState<AdminQueueRow | null>(
    null
  );
  const [extraLoading, setExtraLoading] = React.useState(false);
  const [extraDetail, setExtraDetail] =
    React.useState<AdminClaimExtraDetail | null>(null);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);

  const [adminRemark, setAdminRemark] = React.useState("");
  const [payAmountInput, setPayAmountInput] = React.useState("");
  const [paymentMedium, setPaymentMedium] =
    React.useState<PaymentMedium>("UPI");
  const [transactionRef, setTransactionRef] = React.useState("");
  const [actionBusy, setActionBusy] = React.useState(false);

  function handleToggleAddingClaims() {
    const nextValue = !addingClaimsOn;
    startToggleTransition(async () => {
      setOptimisticAddingClaimsOn(nextValue);
      const result = await toggleClaimsEnabledAction(nextValue);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.success ??
          (nextValue
            ? "New claim submissions are now ON."
            : "New claim submissions are now OFF.")
      );
      router.refresh();
    });
  }

  function buildUrl(nextTab: AdminTab, nextPage: number, nextQuery: string) {
    const params = new URLSearchParams();
    params.set("tab", nextTab);
    if (nextPage > 1) params.set("page", String(nextPage));
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    return `/admin?${params.toString()}`;
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const q = String(formData.get("q") ?? "");
    router.push(buildUrl(activeTab, 1, q));
  }

  async function openReviewDrawer(row: AdminQueueRow) {
    setSelectedRow(row);
    setAdminRemark(row.admin_remark ?? "");
    setPayAmountInput(String(row.pay_amount ?? row.total_amount));
    setPaymentMedium(row.payment_medium ?? "UPI");
    setTransactionRef("");
    setExtraDetail(null);
    setDrawerOpen(true);
    setExtraLoading(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("ta_applications")
        .select(
          "id, attachments, remarks, co_travellers, other_expenses_desc, transaction_ref, verified_at, paid_at, profiles!ta_applications_user_id_fkey!inner(phone_no)"
        )
        .eq("id", row.id)
        .single();

      if (error || !data) {
        toast.error("Failed to load claim extra details.");
        return;
      }

      const normalized = {
        ...data,
        profiles: Array.isArray(data.profiles)
          ? data.profiles[0]
          : data.profiles,
      } as AdminClaimExtraDetail;

      setExtraDetail(normalized);
      setTransactionRef(normalized.transaction_ref ?? "");
    } finally {
      setExtraLoading(false);
    }
  }

  async function handleVerify(status: "verified" | "rejected") {
    if (!selectedRow) return;
    const parsedPay =
      status === "verified" ? parseFloat(payAmountInput) : undefined;
    if (
      status === "verified" &&
      (parsedPay === undefined || Number.isNaN(parsedPay) || parsedPay < 0)
    ) {
      toast.error("Please enter a valid non-negative approved pay amount.");
      return;
    }

    setActionBusy(true);
    try {
      const result = await verifyClaimAction(
        selectedRow.id,
        status,
        adminRemark,
        parsedPay
      );
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Updated.");
      setSelectedRow({
        ...selectedRow,
        verification_status: status,
        admin_remark: adminRemark.trim() || null,
        pay_amount:
          status === "verified" && parsedPay !== undefined
            ? Number(parsedPay.toFixed(2))
            : null,
        ...(status === "rejected"
          ? { payment_status: "unpaid" as const, payment_medium: null }
          : {}),
      });
      if (status === "rejected") {
        setPayAmountInput(String(selectedRow.total_amount));
        setTransactionRef("");
      }
      router.refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSavePayAmount() {
    if (!selectedRow) return;
    const parsedPay = parseFloat(payAmountInput);
    if (Number.isNaN(parsedPay) || parsedPay < 0) {
      toast.error("Please enter a valid non-negative final pay amount.");
      return;
    }
    setActionBusy(true);
    try {
      const result = await updatePayAmountAction(selectedRow.id, parsedPay);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Final pay amount updated.");
      const normalized = Number(parsedPay.toFixed(2));
      setPayAmountInput(String(normalized));
      setSelectedRow({
        ...selectedRow,
        pay_amount: normalized,
      });
      router.refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handlePayment(nextStatus: "paid" | "unpaid") {
    if (!selectedRow) return;
    setActionBusy(true);
    try {
      const result = await updatePaymentAction(
        selectedRow.id,
        nextStatus,
        paymentMedium,
        transactionRef
      );
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Payment updated.");
      setSelectedRow({
        ...selectedRow,
        payment_status: nextStatus,
        payment_medium: nextStatus === "paid" ? paymentMedium : null,
      });
      router.refresh();
    } finally {
      setActionBusy(false);
    }
  }

  function exportRows(format: "csv" | "xlsx") {
    if (claims.length === 0) {
      toast.error("No rows on this page to export.");
      return;
    }

    const records = claims.map((c) => ({
      "CIC No": c.profiles.cic_no,
      Name: c.profiles.name,
      Place: c.profiles.place,
      "UPI ID": c.profiles.upi_id,
      "Travel Date": c.travel_date,
      From: c.from_location,
      To: c.to_location,
      "Distance (km)": c.distance_km,
      Mode: c.mode,
      Purpose: c.purpose,
      "Travel Fare (INR)": c.travel_fare,
      "Other Expenses (INR)": c.other_expenses_amount,
      "Claimed Total (INR)": c.total_amount,
      "Approved Pay (INR)": c.pay_amount ?? "",
      Verification: c.verification_status,
      Payment: c.payment_status,
      "Payment Medium": c.payment_medium ?? "",
      "Admin Remark": c.admin_remark ?? "",
    }));

    const worksheet = XLSX.utils.json_to_sheet(records);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "TA_Claims");

    const fileStamp = new Date().toISOString().slice(0, 10);
    if (format === "csv") {
      XLSX.writeFile(workbook, `ta-claims-${activeTab}-${fileStamp}.csv`, {
        bookType: "csv",
      });
    } else {
      XLSX.writeFile(workbook, `ta-claims-${activeTab}-${fileStamp}.xlsx`);
    }
    toast.success(`Exported ${records.length} rows as ${format.toUpperCase()}.`);
  }

  const tabs: { key: AdminTab; label: string; count: number }[] = [
    { key: "pending", label: "Pending", count: kpis.pending_count },
    {
      key: "verified-unpaid",
      label: "Verified Unpaid",
      count: kpis.verified_unpaid_count,
    },
    { key: "paid", label: "Paid", count: kpis.paid_count },
    { key: "rejected", label: "Rejected", count: kpis.rejected_count },
    { key: "all", label: "All", count: kpis.total_count },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Admin Verification &amp; Payout Console
          </h1>
          <p className="text-sm text-muted-foreground">
            Review TA claims, inspect compressed receipts, generate UPI payout
            QRs, and settle claims.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            title={
              settingsSchemaMissing
                ? "Run updated supabase/schema.sql in Supabase SQL Editor to persist this control"
                : addingClaimsOn
                  ? "New claim submissions are enabled"
                  : "New claim submissions are disabled"
            }
            className={`inline-flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              addingClaimsOn
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300"
            }`}
          >
            <Label
              htmlFor="claims-control-switch"
              className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              {toggleBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : addingClaimsOn ? (
                <FilePlus2 className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              <span>Add Claims</span>
            </Label>
            <Switch
              id="claims-control-switch"
              checked={addingClaimsOn}
              disabled={toggleBusy}
              onCheckedChange={() => handleToggleAddingClaims()}
              aria-label="Toggle new claim submissions"
            />
            <Badge
              variant={addingClaimsOn ? "emerald" : "rose"}
              className="text-[10px] px-1.5 py-0"
            >
              {addingClaimsOn ? "ON" : "OFF"}
            </Badge>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportRows("csv")}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportRows("xlsx")}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export XLSX
          </Button>
        </div>
      </div>

      <KpiCards kpis={kpis} />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1">
          {tabs.map((tab) => (
            <Link
              key={tab.key}
              href={buildUrl(tab.key, 1, searchQuery)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                activeTab === tab.key
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{tab.label}</span>
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {tab.count}
              </Badge>
            </Link>
          ))}
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex items-center gap-2 w-full lg:w-80"
        >
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              key={searchQuery}
              name="q"
              placeholder="Search CIC, name, route, purpose..."
              defaultValue={searchQuery}
              className="pl-8"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
        </form>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base font-semibold">
            Claims Queue ({totalCount})
          </CardTitle>
          <span className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </span>
        </CardHeader>
        <CardContent className="p-0">
          {loadError ? (
            <div className="py-16 text-center text-sm text-rose-600 dark:text-rose-400">
              {loadError}
            </div>
          ) : claims.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No claims match the selected filter.
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Staff (CIC)</TableHead>
                      <TableHead>Travel Date</TableHead>
                      <TableHead>Route &amp; Purpose</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Verification</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {claims.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="default"
                              className="font-mono text-[11px]"
                            >
                              {row.profiles.cic_no}
                            </Badge>
                          </div>
                          <p className="font-medium text-sm mt-1">
                            {row.profiles.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {row.profiles.place}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatDate(row.travel_date)}
                        </TableCell>
                        <TableCell className="max-w-[240px]">
                          <p className="font-medium truncate">
                            {row.from_location} &rarr; {row.to_location}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {row.purpose}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          <span className="font-medium">{row.mode}</span>
                          <div className="text-muted-foreground">
                            {row.distance_km} km
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">
                          <div>{formatINR(getPayableAmount(row))}</div>
                          {row.pay_amount !== null &&
                            row.pay_amount !== row.total_amount && (
                              <div className="text-[11px] font-normal text-muted-foreground">
                                Claimed: {formatINR(row.total_amount)}
                              </div>
                            )}
                        </TableCell>
                        <TableCell>
                          <VerificationBadge status={row.verification_status} />
                        </TableCell>
                        <TableCell>
                          <PaymentBadge status={row.payment_status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openReviewDrawer(row)}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Review
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="md:hidden divide-y divide-border">
                {claims.map((row) => (
                  <div key={row.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="default"
                            className="font-mono text-[11px]"
                          >
                            {row.profiles.cic_no}
                          </Badge>
                          <span className="font-medium text-sm">
                            {row.profiles.name}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {formatDate(row.travel_date)} • {row.from_location}{" "}
                          &rarr; {row.to_location}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-semibold text-sm tabular-nums block">
                          {formatINR(getPayableAmount(row))}
                        </span>
                        {row.pay_amount !== null &&
                          row.pay_amount !== row.total_amount && (
                            <span className="text-[11px] text-muted-foreground">
                              Req: {formatINR(row.total_amount)}
                            </span>
                          )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <VerificationBadge status={row.verification_status} />
                        <PaymentBadge status={row.payment_status} />
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openReviewDrawer(row)}
                      >
                        Review
                      </Button>
                    </div>
                  </div>
                ))}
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
                        <Link href={buildUrl(activeTab, page - 1, searchQuery)}>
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
                        <Link href={buildUrl(activeTab, page + 1, searchQuery)}>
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
            <SheetTitle>Review &amp; Settle TA Claim</SheetTitle>
            <SheetDescription>
              Verify travel details, inspect receipts, and record UPI payout.
            </SheetDescription>
          </SheetHeader>

          {selectedRow && (
            <div className="space-y-5 mt-2">
              <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="default" className="font-mono">
                      {selectedRow.profiles.cic_no}
                    </Badge>
                    <span className="font-semibold text-sm">
                      {selectedRow.profiles.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <VerificationBadge
                      status={selectedRow.verification_status}
                    />
                    <PaymentBadge status={selectedRow.payment_status} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>Unit: {selectedRow.profiles.place}</span>
                  <span>
                    Phone:{" "}
                    {extraLoading
                      ? "Loading..."
                      : extraDetail?.profiles?.phone_no ?? "—"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-foreground font-medium">
                    UPI: {selectedRow.profiles.upi_id}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          selectedRow.profiles.upi_id
                        );
                        toast.success("UPI ID copied");
                      }}
                      className="text-primary hover:opacity-80 cursor-pointer"
                      title="Copy UPI ID"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Travel Date</p>
                  <p className="font-medium">
                    {formatDate(selectedRow.travel_date)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Mode / Dist</p>
                  <p className="font-medium">
                    {selectedRow.mode} ({selectedRow.distance_km} km)
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground">Route</p>
                  <p className="font-medium">
                    {selectedRow.from_location} &rarr; {selectedRow.to_location}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground">Purpose</p>
                  <p className="font-medium">{selectedRow.purpose}</p>
                </div>
              </div>

              {extraLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                extraDetail && (
                  <div className="space-y-2 text-xs rounded-lg border border-border p-3">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Co-Travellers</span>
                      <span>{extraDetail.co_travellers || "None"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Other Exp. Desc
                      </span>
                      <span>{extraDetail.other_expenses_desc || "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">User Remarks</span>
                      <span className="text-right max-w-[220px]">
                        {extraDetail.remarks || "—"}
                      </span>
                    </div>
                    <div className="pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={extraDetail.attachments.length === 0}
                        onClick={() => setLightboxOpen(true)}
                      >
                        <ImageIcon className="h-4 w-4" />
                        Inspect Receipts ({extraDetail.attachments.length})
                      </Button>
                    </div>
                  </div>
                )
              )}

              <div className="space-y-1.5 rounded-lg border border-border bg-card p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Travel Fare</span>
                  <span className="tabular-nums">
                    {formatINR(selectedRow.travel_fare)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Other Expenses</span>
                  <span className="tabular-nums">
                    {formatINR(selectedRow.other_expenses_amount)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-base border-t border-border pt-1.5">
                  <span>Requested Total</span>
                  <span className="tabular-nums">
                    {formatINR(selectedRow.total_amount)}
                  </span>
                </div>
                {selectedRow.pay_amount !== null && (
                  <div className="flex justify-between font-semibold text-base text-primary">
                    <span>Approved Pay Amount</span>
                    <span className="tabular-nums">
                      {formatINR(selectedRow.pay_amount)}
                    </span>
                  </div>
                )}
              </div>

              <Separator />

              {selectedRow.verification_status === "verified" ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        <Lock className="h-3.5 w-3.5" />
                        Verified &amp; Locked
                      </span>
                      {extraDetail?.verified_at && (
                        <span className="text-muted-foreground">
                          {formatDate(extraDetail.verified_at)}
                        </span>
                      )}
                    </div>
                    {selectedRow.admin_remark && (
                      <p className="text-muted-foreground">
                        Remark: {selectedRow.admin_remark}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
                    <Label htmlFor="admin_remark" className="text-xs">
                      Rejection Remark (Required to Reject)
                    </Label>
                    <Textarea
                      id="admin_remark"
                      placeholder="Enter reason for rejecting this verified claim..."
                      value={adminRemark}
                      onChange={(e) => setAdminRemark(e.target.value)}
                      disabled={actionBusy}
                    />
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="w-full"
                      disabled={actionBusy}
                      onClick={() => handleVerify("rejected")}
                    >
                      {actionBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <XCircle className="h-4 w-4" />
                      )}
                      Reject Claim
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="pay_amount">
                      Approved Pay Amount (₹) *
                    </Label>
                    <Input
                      id="pay_amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={payAmountInput}
                      onChange={(e) => setPayAmountInput(e.target.value)}
                      disabled={actionBusy}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Requested: {formatINR(selectedRow.total_amount)}. Adjust if
                      only a partial amount is approved; UPI QR and payment link
                      use this amount.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin_remark">Verification Remark</Label>
                    <Textarea
                      id="admin_remark"
                      placeholder="Optional approval note or required reason for rejection..."
                      value={adminRemark}
                      onChange={(e) => setAdminRemark(e.target.value)}
                      disabled={actionBusy}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleVerify("verified")}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {actionBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Verify &amp; Lock
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={actionBusy}
                      onClick={() => handleVerify("rejected")}
                    >
                      <XCircle className="h-4 w-4" />
                      Reject Claim
                    </Button>
                  </div>
                </div>
              )}

              {selectedRow.verification_status === "verified" && (
                <>
                  <Separator />
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <QrCode className="h-4 w-4 text-primary" />
                      <span>UPI Payout QR &amp; Settlement</span>
                    </div>

                    <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3">
                      <Label htmlFor="final_pay_amount" className="text-xs">
                        Final Pay Amount (₹)
                      </Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="final_pay_amount"
                          type="number"
                          min="0"
                          step="0.01"
                          value={payAmountInput}
                          onChange={(e) => setPayAmountInput(e.target.value)}
                          disabled={actionBusy}
                          className="h-9"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={actionBusy}
                          onClick={handleSavePayAmount}
                        >
                          {actionBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          Update
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Adjusting and saving updates the UPI QR code, payment
                        link, and KPI totals immediately.
                      </p>
                    </div>

                    {selectedRow.payment_status === "unpaid" ? (
                      <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-border bg-white dark:bg-zinc-900 p-4">
                        <div className="rounded-lg bg-white p-2 border border-zinc-200 shrink-0">
                          <QRCodeSVG
                            value={buildUpiUri(selectedRow)}
                            size={128}
                            level="M"
                          />
                        </div>
                        <div className="space-y-2.5 text-xs text-center sm:text-left flex-1 w-full">
                          <div className="space-y-1">
                            <p className="font-semibold text-sm text-foreground">
                              Pay {formatINR(getPayableAmount(selectedRow))}
                            </p>
                            <p className="text-muted-foreground">
                              Payee: {selectedRow.profiles.name} (
                              {selectedRow.profiles.upi_id})
                            </p>
                            <p className="text-muted-foreground">
                              Note: TA {selectedRow.profiles.cic_no}{" "}
                              {selectedRow.travel_date}
                            </p>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <Button asChild size="sm" className="w-full sm:w-auto">
                              <a href={buildUpiUri(selectedRow)}>
                                <Smartphone className="h-4 w-4" />
                                Pay via UPI App
                              </a>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="w-full sm:w-auto"
                              onClick={() => {
                                navigator.clipboard.writeText(
                                  selectedRow.profiles.upi_id
                                );
                                toast.success("UPI ID copied");
                              }}
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copy UPI ID
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs space-y-1">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Payment Completed (
                          {formatINR(getPayableAmount(selectedRow))})
                        </p>
                        <p className="text-muted-foreground">
                          Medium: {selectedRow.payment_medium ?? "—"} • Ref:{" "}
                          {extraDetail?.transaction_ref || "—"}
                        </p>
                        {extraDetail?.paid_at && (
                          <p className="text-muted-foreground">
                            Paid On: {formatDate(extraDetail.paid_at)}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Payment Medium</Label>
                        <Select
                          value={paymentMedium}
                          onValueChange={(val) =>
                            setPaymentMedium(val as PaymentMedium)
                          }
                          disabled={actionBusy}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PAYMENT_MEDIUMS.map((m) => (
                              <SelectItem key={m} value={m}>
                                {m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="tx_ref">Transaction Ref / UTR</Label>
                        <Input
                          id="tx_ref"
                          placeholder="UPI Ref / UTR number"
                          value={transactionRef}
                          onChange={(e) => setTransactionRef(e.target.value)}
                          disabled={actionBusy}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        className="flex-1"
                        disabled={actionBusy}
                        onClick={() => handlePayment("paid")}
                      >
                        <IndianRupee className="h-4 w-4" />
                        {selectedRow.payment_status === "paid"
                          ? "Update Payment Details"
                          : "Mark as Paid"}
                      </Button>
                      {selectedRow.payment_status === "paid" && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={actionBusy}
                          onClick={() => handlePayment("unpaid")}
                        >
                          Mark Unpaid
                        </Button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ReceiptLightbox
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        attachments={extraDetail?.attachments ?? []}
        title={
          selectedRow
            ? `Receipts — ${selectedRow.profiles.cic_no} (${selectedRow.profiles.name})`
            : "Claim Receipts"
        }
      />
    </div>
  );
}
