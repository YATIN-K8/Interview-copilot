"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

interface EndSessionModalProps {
  canFinish: boolean;
  isOpen: boolean;
  onClose: () => void;
  onFinish: () => void;
  onDiscard: () => void;
  isLoading?: boolean;
}

export function EndSessionModal({
  canFinish,
  isOpen,
  onClose,
  onFinish,
  onDiscard,
  isLoading,
}: EndSessionModalProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>End practice interview?</DialogTitle>
          <DialogDescription>
            {canFinish
              ? "Finish to review your answers or discard this session permanently."
              : "Answer a question before finishing, or discard this session."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="ghost" disabled={isLoading} onClick={onClose}>
            Continue
          </Button>
          <Button
            variant="outline"
            className="text-destructive"
            disabled={isLoading}
            onClick={onDiscard}
          >
            Discard
          </Button>
          <Button disabled={!canFinish || isLoading} onClick={onFinish}>
            Finish interview
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
