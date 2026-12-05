"use client";

import * as React from "react";
import imageCompression from "browser-image-compression";
import { toast } from "sonner";
import { ImagePlus, Loader2, Trash2, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatBytes } from "@/lib/utils";
import { ReceiptLightbox } from "@/components/receipt-lightbox";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export interface PendingCompressedReceipt {
  id: string;
  file: File;
  originalSize: number;
  compressedSize: number;
  previewUrl: string;
}

interface ReceiptUploaderProps {
  existingPaths: string[];
  onExistingPathsChange: (next: string[]) => void;
  pendingFiles: PendingCompressedReceipt[];
  onPendingFilesChange: (next: PendingCompressedReceipt[]) => void;
  disabled?: boolean;
}

export function ReceiptUploader({
  existingPaths,
  onExistingPathsChange,
  pendingFiles,
  onPendingFilesChange,
  disabled = false,
}: ReceiptUploaderProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [compressing, setCompressing] = React.useState(false);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    setCompressing(true);
    const added: PendingCompressedReceipt[] = [];

    try {
      for (const file of Array.from(fileList)) {
        if (!ACCEPTED_TYPES.includes(file.type)) {
          toast.error(
            `Skipped "${file.name}": only JPEG, PNG, and WebP images are allowed.`
          );
          continue;
        }

        const compressedBlob = await imageCompression(file, {
          maxSizeMB: 0.25,
          maxWidthOrHeight: 1280,
          fileType: "image/jpeg",
          initialQuality: 0.72,
          useWebWorker: true,
        });

        const compressedFile = new File(
          [compressedBlob],
          `${file.name.replace(/\.[^.]+$/, "")}.jpg`,
          { type: "image/jpeg" }
        );

        if (compressedFile.size > 512000) {
          toast.error(
            `"${file.name}" exceeds 500 KB even after compression. Please use a clearer crop.`
          );
          continue;
        }

        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file: compressedFile,
          originalSize: file.size,
          compressedSize: compressedFile.size,
          previewUrl: URL.createObjectURL(compressedFile),
        });
      }

      if (added.length > 0) {
        onPendingFilesChange([...pendingFiles, ...added]);
        toast.success(
          `Compressed ${added.length} receipt${added.length > 1 ? "s" : ""} for upload.`
        );
      }
    } catch {
      toast.error("Failed to compress one or more images.");
    } finally {
      setCompressing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function removePending(id: string) {
    const target = pendingFiles.find((item) => item.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    onPendingFilesChange(pendingFiles.filter((item) => item.id !== id));
  }

  function removeExisting(path: string) {
    onExistingPathsChange(existingPaths.filter((item) => item !== path));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Receipts (Images Only)</p>
          <p className="text-xs text-muted-foreground">
            JPEG, PNG, or WebP — auto-compressed client-side to &le; 250 KB
            (max 500 KB).
          </p>
        </div>
        <div className="flex items-center gap-2">
          {existingPaths.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLightboxOpen(true)}
            >
              <Eye className="h-3.5 w-3.5" />
              View Existing ({existingPaths.length})
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || compressing}
            onClick={() => inputRef.current?.click()}
          >
            {compressing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Compressing...
              </>
            ) : (
              <>
                <ImagePlus className="h-3.5 w-3.5" />
                Add Receipts
              </>
            )}
          </Button>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={handleFileSelect}
        disabled={disabled || compressing}
      />

      {existingPaths.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Uploaded Receipts ({existingPaths.length})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {existingPaths.map((path, idx) => (
              <div
                key={path}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs"
              >
                <span className="truncate font-mono">
                  Receipt #{idx + 1} ({path.split("/").pop()})
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-rose-600 hover:text-rose-700"
                  disabled={disabled}
                  onClick={() => removeExisting(path)}
                  title="Remove receipt"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {pendingFiles.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {pendingFiles.map((item) => {
            const savedPct =
              item.originalSize > 0
                ? Math.max(
                    0,
                    Math.round(
                      ((item.originalSize - item.compressedSize) /
                        item.originalSize) *
                        100
                    )
                  )
                : 0;
            return (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-card p-2.5"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="h-12 w-12 rounded object-cover border border-border shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-medium truncate">
                    {item.file.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                      Orig: {formatBytes(item.originalSize)}
                    </Badge>
                    <Badge variant="emerald" className="text-[10px] px-1.5 py-0">
                      Comp: {formatBytes(item.compressedSize)} (-{savedPct}%)
                    </Badge>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-rose-600 shrink-0"
                  disabled={disabled}
                  onClick={() => removePending(item.id)}
                  title="Remove image"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <ReceiptLightbox
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        attachments={existingPaths}
        title="Uploaded Claim Receipts"
      />
    </div>
  );
}
