/** One dirty registry per retained worksheet. Confirmation never changes the draft itself. */
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from '../../components/ui/alert-dialog';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';

const ChangedSheets = createContext<Set<string> | null>(null);
export function WorksheetCloseGuard({ children }: Readonly<{ children: ReactNode }>) {
  const [changed] = useState(() => new Set<string>());
  return <ChangedSheets.Provider value={changed}>{children}</ChangedSheets.Provider>;
}

export function useWorksheetChanges(id: string, dirty: boolean) {
  const sheets = useContext(ChangedSheets);
  useLayoutEffect(() => {
    if (!dirty || !sheets) return;
    sheets.add(id);
    return () => {
      sheets.delete(id);
    };
  }, [sheets, id, dirty]);
}

export function useWorksheetClose(copy: SqlWorksheetCopy, close: (id: string) => void) {
  const changed = useContext(ChangedSheets);
  const [pending, setPending] = useState<string | null>(null);
  function request(id: string) {
    if (changed?.has(id)) setPending(id);
    else close(id);
  }
  return {
    request,
    confirmation: (
      <AlertDialog
        open={pending != null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.closeModified}</AlertDialogTitle>
            <AlertDialogDescription>{copy.reopenHint}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{copy.keepEditing}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pending) close(pending);
              }}
            >
              {copy.closeSheet}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ),
  };
}
