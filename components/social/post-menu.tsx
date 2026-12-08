"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DropdownMenu } from "radix-ui";
import { reportReasons, type ReportReason } from "@/config/social";
import { floorAction, FloorRequestError, useFloorGate } from "@/lib/client/floor";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

/** "More" menu on a post or comment: report it, or delete it if it's yours. */
export function PostMenu({
  targetType,
  targetId,
  isOwn,
  label,
  onDeleted,
}: {
  targetType: "post" | "comment";
  targetId: string;
  isOwn: boolean;
  label: string;
  onDeleted?: () => void;
}) {
  const gate = useFloorGate();
  const toast = useToast();
  const router = useRouter();
  const [reportOpen, setReportOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const remove = async () => {
    try {
      await floorAction(targetType === "post" ? { type: "deletePost", postId: targetId } : { type: "deleteComment", commentId: targetId });
      setConfirmOpen(false);
      toast(targetType === "post" ? "Post deleted." : "Comment deleted.");
      if (onDeleted) onDeleted();
      else router.refresh();
    } catch (e) {
      toast(e instanceof FloorRequestError ? e.message : "That didn't work. Try again.");
    }
  };

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button type="button" aria-label={label} className="inline-flex size-11 items-center justify-center rounded-panel text-steel hover:bg-glass-raised hover:text-ice">
            <span aria-hidden="true" className="text-lg leading-none tracking-widest">
              ⋯
            </span>
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={4} className="z-[70] min-w-40 rounded-panel border border-gridline bg-glass-raised p-1 text-sm shadow-lg">
            {isOwn ? (
              <DropdownMenu.Item onSelect={() => setConfirmOpen(true)} className="cursor-pointer rounded px-3 py-2.5 text-sunset outline-none data-[highlighted]:bg-glass">
                Delete
              </DropdownMenu.Item>
            ) : (
              <DropdownMenu.Item
                onSelect={() => {
                  if (gate("Sign in to report posts that break the rules.")) setReportOpen(true);
                }}
                className="cursor-pointer rounded px-3 py-2.5 outline-none data-[highlighted]:bg-glass"
              >
                Report
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <ReportSheet open={reportOpen} onOpenChange={setReportOpen} targetType={targetType} targetId={targetId} />

      <Sheet open={confirmOpen} onOpenChange={setConfirmOpen} title={targetType === "post" ? "Delete this post?" : "Delete this comment?"}>
        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-steel">
            {targetType === "post" ? "Its comments, reactions and any AI review go with it." : "Replies to it are deleted too."} This can&apos;t be undone.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmOpen(false)}>
              Keep it
            </Button>
            <Button className="flex-1 bg-sunset text-void hover:bg-ice" onClick={remove}>
              Delete
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

function ReportSheet({ open, onOpenChange, targetType, targetId }: { open: boolean; onOpenChange: (o: boolean) => void; targetType: "post" | "comment"; targetId: string }) {
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await floorAction({ type: "report", targetType, targetId, reason, note });
      onOpenChange(false);
      setReason(null);
      setNote("");
      toast("Thanks. A moderator will take a look.");
    } catch (e) {
      toast(e instanceof FloorRequestError ? e.message : "The report didn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Report this ${targetType}`} description="Reports are private. The author isn't told who sent one.">
      <div className="space-y-4 px-5 py-4">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">What&apos;s wrong with it?</legend>
          <div className="space-y-1.5">
            {reportReasons.map((r) => (
              <label key={r.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-panel border border-gridline px-3 text-sm has-[:checked]:border-signal">
                <input type="radio" name="report-reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="size-4 accent-[var(--signal)]" />
                {r.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field id="report-note" label="Anything else? (optional)">
          <textarea id="report-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className={`${inputClass} py-2`} />
        </Field>
        <Button className="w-full" disabled={!reason || busy} onClick={submit}>
          {busy ? "Sending…" : "Send report"}
        </Button>
      </div>
    </Sheet>
  );
}
