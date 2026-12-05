"use client";

import * as React from "react";
import { ExternalLink, ImageOff, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface ReceiptLightboxProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  attachments: string[];
  title?: string;
}

interface SignedItem {
  path: string;
  url: string | null;
}

export function ReceiptLightbox({
  open,
  onOpenChange,
  attachments,
  title = "Receipt Attachments",
}: ReceiptLightboxProps) {
  const [loading, setLoading] = React.useState(false);
  const [items, setItems] = React.useState<SignedItem[]>([]);
  const [activeIdx, setActiveIdx] = React.useState(0);

  // Lazy-fetch signed URLs ONLY when modal is explicitly opened
  React.useEffect(() => {
    if (!open || attachments.length === 0) {
      return;
    }

    let cancelled = false;
    async function loadSignedUrls() {
      setLoading(true);
      try {
        const supabase = createClient();
        const { data, error } = await supabase.storage
          .from("ta-receipts")
          .createSignedUrls(attachments, 120);

        if (cancelled) return;

        if (error || !data) {
          setItems(attachments.map((path) => ({ path, url: null })));
          return;
        }

        setItems(
          data.map((entry, idx) => ({
            path: attachments[idx] ?? entry.path ?? "",
            url: entry.signedUrl || null,
          }))
        );
        setActiveIdx(0);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadSignedUrls();
    return () => {
      cancelled = true;
    };
  }, [open, attachments]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setItems([]);
      setActiveIdx(0);
    }
    onOpenChange(nextOpen);
  }

  const active = items[activeIdx];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {attachments.length} compressed receipt
            {attachments.length === 1 ? "" : "s"} attached. Signed URLs expire
            in 2 minutes to conserve egress.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Generating secure preview...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
            <ImageOff className="h-8 w-8" />
            <p className="text-sm">No receipts attached to this claim.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative flex items-center justify-center rounded-lg border border-border bg-muted/40 min-h-[300px] max-h-[60vh] overflow-hidden p-2">
              {active?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={active.url}
                  alt={`Receipt ${activeIdx + 1}`}
                  className="max-h-[56vh] w-auto rounded object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-muted-foreground py-12">
                  <ImageOff className="h-8 w-8" />
                  <p className="text-xs">Unable to load this receipt image.</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {items.map((item, idx) => (
                  <Button
                    key={item.path}
                    type="button"
                    size="sm"
                    variant={idx === activeIdx ? "default" : "outline"}
                    onClick={() => setActiveIdx(idx)}
                  >
                    Receipt {idx + 1}
                  </Button>
                ))}
              </div>
              {active?.url && (
                <Button variant="outline" size="sm" asChild>
                  <a
                    href={active.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Full Size
                  </a>
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
