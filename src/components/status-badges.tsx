import { CheckCircle2, Clock, XCircle, IndianRupee, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { PaymentStatus, VerificationStatus } from "@/types/database";

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  if (status === "verified") {
    return (
      <Badge variant="emerald">
        <CheckCircle2 className="h-3 w-3" />
        Verified
      </Badge>
    );
  }
  if (status === "rejected") {
    return (
      <Badge variant="rose">
        <XCircle className="h-3 w-3" />
        Rejected
      </Badge>
    );
  }
  return (
    <Badge variant="amber">
      <Clock className="h-3 w-3" />
      Pending
    </Badge>
  );
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  if (status === "paid") {
    return (
      <Badge variant="emerald">
        <IndianRupee className="h-3 w-3" />
        Paid
      </Badge>
    );
  }
  return (
    <Badge variant="rose">
      <AlertCircle className="h-3 w-3" />
      Unpaid
    </Badge>
  );
}
