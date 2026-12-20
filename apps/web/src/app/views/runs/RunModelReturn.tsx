/** Link back to the result or diagnostics of the recorded run. */
import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { WorkbenchHeader } from '../../components/shell/WorkbenchHeader';
import { Button } from '../../components/ui/button';
import { useRunSnapshotQuery } from '../../queries/runsQueries';
import { useWorkspaceQueryContext } from '../../queries/workspaceQueries';
import { useRunStatesCopy } from './runStatesCopy';
import { useRunListOrigin } from './runListOrigin';
import { resolveModelOrigin } from './runModelNavigation';

export function RunModelReturn({ params }: Readonly<{ params: URLSearchParams }>) {
  const { state } = useRunListOrigin();
  const { scope, layoutKey } = useWorkspaceQueryContext();
  const header = useContext(WorkbenchHeader);
  const { copy, language } = useRunStatesCopy();
  const query = useRunSnapshotQuery(layoutKey, params.get('fromRun') ?? undefined);
  const snapshot = query.data;
  if (!header) return null;
  if (!snapshot || query.isError) return null;
  const href = resolveModelOrigin(snapshot, scope, params);
  if (!href) return null;
  const started = Date.parse(snapshot.startedAt ?? snapshot.createdAt ?? '');
  const time = Number.isFinite(started)
    ? new Intl.DateTimeFormat(language, { timeStyle: 'medium' }).format(started)
    : snapshot.runId;
  const label = snapshot.status === 'failed' ? copy.returnToDiagnostics : copy.returnToResult;
  return createPortal(
    <Button variant="ghost" size="sm" asChild>
      <Link state={state} to={href} title={snapshot.runId} data-slot="model-origin-result">
        {label} · {time}
      </Link>
    </Button>,
    header
  );
}
