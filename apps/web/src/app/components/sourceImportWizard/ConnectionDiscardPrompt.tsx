import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '../ui/alert-dialog';
import { useSourceImportLocalization } from './copy';

export function useConnectionDiscardPrompt() {
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  return {
    discard,
    cancel: () => setDiscard(null),
    request(action: () => void, dirty: boolean): void {
      if (dirty) setDiscard(() => action);
      else action();
    },
  };
}

export function ConnectionDiscardPrompt({
  discard,
  cancel,
}: Readonly<{ discard: () => void; cancel: () => void }>): JSX.Element {
  const { copy } = useSourceImportLocalization();
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) cancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{copy.management.discardTitle}</AlertDialogTitle>
        <AlertDialogDescription>{copy.management.discardDescription}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{copy.management.keepEditing}</AlertDialogCancel>
          <AlertDialogAction onClick={discard}>{copy.management.discard}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
