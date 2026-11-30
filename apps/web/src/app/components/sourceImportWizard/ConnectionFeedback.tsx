import { CheckCircle2 } from 'lucide-react';
import type { TestWarehouseConnectionResult } from '../../ports/workspace';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { useSourceImportLocalization } from './copy';

function ConnectionTestFeedback({ result }: Readonly<{ result: TestWarehouseConnectionResult }>) {
  const { copy } = useSourceImportLocalization();
  if (result.status === 'failed')
    return (
      <Alert
        data-slot="source-import-connection-test-failure"
        aria-live="assertive"
        aria-atomic="true"
        variant="destructive"
        className="border-red-700 bg-red-950/30 px-3 py-2 text-sm text-red-100"
      >
        <AlertTitle>{copy.connection.testFailed}</AlertTitle>
        <AlertDescription className="text-xs text-red-100/85">
          {copy.connection.testFailedDetail}
        </AlertDescription>
      </Alert>
    );
  return (
    <div
      data-slot="source-import-connection-test-success"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-emerald-800/70 bg-emerald-950/20 px-3 py-2 text-xs leading-4 text-emerald-200"
    >
      <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="font-medium">{copy.connection.testPassed}</span>
      <span className="text-emerald-300/80">
        {result.objectCount} {copy.connection.reachableObjects}
      </span>
    </div>
  );
}

interface ConnectionFeedbackProps {
  loadError: string | null;
  connectionTestResult: TestWarehouseConnectionResult | null;
  renameConnectionSucceeded: boolean;
}

export function ConnectionFeedback({
  loadError,
  connectionTestResult,
  renameConnectionSucceeded,
}: ConnectionFeedbackProps) {
  const { copy } = useSourceImportLocalization();
  const hasFeedback =
    loadError !== null || connectionTestResult !== null || renameConnectionSucceeded;

  if (!hasFeedback) return null;

  return (
    <div data-slot="source-import-connection-feedback" className="space-y-2">
      {loadError ? (
        <Alert
          data-slot="source-import-connection-load-error"
          aria-live="assertive"
          aria-atomic="true"
          variant="destructive"
          className="border-red-700 bg-red-950/30 px-3 py-2 text-sm text-red-200"
        >
          <AlertDescription className="text-red-200">{loadError}</AlertDescription>
        </Alert>
      ) : null}

      {renameConnectionSucceeded ? (
        <div
          data-slot="source-import-rename-connection-success"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="rounded-md border border-emerald-800/70 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200"
        >
          {copy.connection.renameSuccess}
        </div>
      ) : null}

      {connectionTestResult && <ConnectionTestFeedback result={connectionTestResult} />}
    </div>
  );
}
