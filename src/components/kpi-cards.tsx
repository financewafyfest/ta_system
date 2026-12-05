import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Wallet,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";
import type { KpiSummary } from "@/types/database";

export function KpiCards({ kpis }: { kpis: KpiSummary }) {
  const items = [
    {
      label: "Total Claimed",
      value: formatINR(kpis.total_claimed),
      sub: `${kpis.total_count} claim${kpis.total_count === 1 ? "" : "s"}`,
      icon: Wallet,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-500/10",
    },
    {
      label: "Pending Verification",
      value: formatINR(kpis.pending_verification),
      sub: `${kpis.pending_count} awaiting review`,
      icon: Clock,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-500/10",
    },
    {
      label: "Verified Unpaid",
      value: formatINR(kpis.verified_unpaid),
      sub: `${kpis.verified_unpaid_count} ready for payout`,
      icon: CheckCircle2,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
    },
    {
      label: "Total Paid",
      value: formatINR(kpis.total_paid),
      sub: `${kpis.paid_count} settled`,
      icon: IndianRupee,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Card key={item.label} className="overflow-hidden">
            <CardContent className="p-3.5 sm:p-4 flex items-start justify-between gap-2 sm:gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
                  {item.label}
                </p>
                <p className="text-base sm:text-xl font-semibold tracking-tight tabular-nums truncate">
                  {item.value}
                </p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate">
                  {item.sub}
                </p>
              </div>
              <div
                className={`flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg ${item.accent}`}
              >
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
