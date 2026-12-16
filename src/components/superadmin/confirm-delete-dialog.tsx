'use client';

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/** One controlled delete confirmation for a catalog list; open while `name` is set. */
export function ConfirmDeleteDialog({ name, pending, onConfirm, onCancel }: {
  name: string | null;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AlertDialog open={name !== null} onOpenChange={open => { if (!open) onCancel(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Slet {name}?</AlertDialogTitle>
          <AlertDialogDescription>Handlingen kan ikke fortrydes.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Annuller</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={event => { event.preventDefault(); onConfirm(); }}>Slet</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
