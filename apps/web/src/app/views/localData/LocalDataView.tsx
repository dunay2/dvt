/** The scoped LOCAL workbench composes capture and saved-generation preview. */
import { queryKeys } from '../../queries/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import type { LocalDataGenerationManifestV1 } from '@dvt/contracts';

import { RotateCw } from 'lucide-react';
import { LocalDataQueryError } from '../../ports/localData';
import { DuckDbIcon } from './DuckDbIcon';
import { Button } from '../../components/ui/button';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useLocalDataPort, useSessionContext } from '../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';

import { LocalDataCaptureForm } from './LocalDataCaptureForm';
import { localDataCopy, type LocalDataCopy } from './localDataCopy';
import { LocalDataError, LocalDataPreview } from './LocalDataPreview';
import styles from './LocalDataView.module.css';
import { useLocalDataCapture } from './useLocalDataCapture';

type Selection = Pick<LocalDataGenerationManifestV1, 'localDatasetId' | 'generationId'>;

export default function LocalDataView(): JSX.Element {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const actor = useAuthorizationStore((state) => state.principalId);
  const scopeKey = JSON.stringify([actor, scope.tenantId, scope.projectId, scope.environmentId]);
  return <LocalDataWorkbench key={scopeKey} scope={scope} scopeKey={scopeKey} />;
}

function LocalDataWorkbench({
  scope,
  scopeKey,
}: Readonly<{ scope: WorkspaceScope; scopeKey: string }>): JSX.Element {
  const port = useLocalDataPort();
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = localDataCopy[language];
  const [selection, select] = useState<Selection | null>(null);
  const heads = useQuery({
    queryKey: queryKeys.workspace.localHeads(scopeKey),
    queryFn: ({ signal }) => port.list(signal),
    retry: false,
    gcTime: 0,
  });
  const capture = useLocalDataCapture(port, (generation) => {
    select(toSelection(generation));
    void heads.refetch();
  });
  return (
    <section className={styles.workbench} aria-label={copy.title}>
      <LocalDataHeader
        {...{ copy, selection, select, capture }}
        heads={heads.isSuccess ? heads.data : undefined}
      />
      {heads.isSuccess ? (
        <LocalDataCaptureForm
          scope={scope}
          copy={copy}
          busy={capture.busy}
          onCapture={capture.capture}
        />
      ) : null}
      {heads.isPending && (
        <p className={styles.message} role="status">
          {copy.loading}
        </p>
      )}
      {heads.isError && (
        <div className={styles.recovery}>
          <p role="alert">{catalogueFailure(heads.error, copy)}</p>
          <Button
            size="sm"
            variant="outline"
            disabled={heads.isFetching}
            onClick={() => void heads.refetch()}
          >
            <RotateCw aria-hidden="true" />
            {copy.retry}
          </Button>
        </div>
      )}
      <CaptureFailure copy={copy} capture={capture} hasSelection={selection !== null} />
      {heads.isSuccess &&
        (selection === null ? (
          <p className={styles.message}>{heads.data.length === 0 ? copy.empty : copy.select}</p>
        ) : (
          <LocalDataPreview
            key={selection.generationId}
            port={port}
            scopeKey={scopeKey}
            selection={selection}
            copy={copy}
            language={language}
          />
        ))}
    </section>
  );
}

function CaptureFailure({
  copy,
  capture,
  hasSelection,
}: Readonly<{
  copy: LocalDataCopy;
  capture: ReturnType<typeof useLocalDataCapture>;
  hasSelection: boolean;
}>) {
  const { attempt, error } = capture;
  if (!attempt || !error) return null;
  const absent =
    error instanceof LocalDataQueryError &&
    error.reason === 'not-found' &&
    capture.recover !== null;
  return (
    <div className={styles.recovery}>
      <strong>
        {copy.attempt} · {sourceLabel(attempt.sourceRef.sourceObjectId)} ·{' '}
        {attempt.captureId.slice(-8)}
      </strong>
      {absent ? (
        <span role="alert">{copy.unconfirmed}</span>
      ) : (
        <LocalDataError copy={copy} error={error} />
      )}
      {hasSelection && <span>{copy.lastCopy}</span>}
    </div>
  );
}

function LocalDataHeader({
  heads,
  copy,
  selection,
  select,
  capture,
}: Readonly<{
  heads: readonly LocalDataGenerationManifestV1[] | undefined;
  copy: LocalDataCopy;
  selection: Selection | null;
  select: (selection: Selection | null) => void;
  capture: ReturnType<typeof useLocalDataCapture>;
}>): JSX.Element {
  const selectedId = selection?.generationId;
  const current = heads?.find((head) => head.generationId === selectedId);
  return (
    <header className={styles.header}>
      <DuckDbIcon aria-hidden="true" width={18} height={18} />
      <h1>{copy.title}</h1>
      {heads != null && heads.length > 0 && (
        <select
          className={styles.select}
          aria-label={copy.datasets}
          value={selectedId ?? ''}
          disabled={capture.busy}
          onChange={(event) => {
            const chosen = heads?.find((head) => head.generationId === event.currentTarget.value);
            select(chosen === undefined ? null : toSelection(chosen));
          }}
        >
          <option value="">{copy.datasets}</option>
          {heads?.map((head) => (
            <option key={head.localDatasetId} value={head.generationId}>
              {savedDatasetLabel(head, copy)}
            </option>
          ))}
        </select>
      )}
      {current === undefined ? null : (
        <Button
          size="sm"
          variant="outline"
          disabled={capture.busy}
          onClick={() =>
            capture.capture(current.request.sourceRef, current.request.policy, current)
          }
        >
          {copy.refresh}
        </Button>
      )}
      <LocalDataCaptureActions {...{ capture, copy }} />
    </header>
  );
}

function LocalDataCaptureActions({
  capture,
  copy,
}: Readonly<{
  capture: ReturnType<typeof useLocalDataCapture>;
  copy: LocalDataCopy;
}>): JSX.Element | null {
  if (capture.busy)
    return (
      <>
        <span role="status">{copy.working}</span>
        <Button size="sm" variant="outline" onClick={capture.cancel}>
          {copy.cancel}
        </Button>
      </>
    );
  if (capture.error == null || capture.recover === null) return null;
  return (
    <Button size="sm" variant="ghost" onClick={capture.recover}>
      {copy.recover}
    </Button>
  );
}

function toSelection({ localDatasetId, generationId }: LocalDataGenerationManifestV1): Selection {
  return { localDatasetId, generationId };
}

function savedDatasetLabel(head: LocalDataGenerationManifestV1, copy: LocalDataCopy): string {
  const { sourceRef } = head.request;
  const title = sourceLabel(sourceRef.sourceObjectId);
  const coverage = head.coverage.kind === 'full' ? copy.full : copy.sample;
  return `${title} · ${coverage} · ${head.rowCount} ${copy.rows} · ${sourceRef.connectionRef.connectionId} · ${head.generationId.slice(-8)}`;
}

function sourceLabel(id: string): string {
  if (!id.startsWith('relation/')) return id;
  try {
    return id
      .split('/')
      .slice(-2)
      .map((part) => decodeURIComponent(part))
      .join('.');
  } catch {
    return id;
  }
}

function catalogueFailure(error: unknown, copy: LocalDataCopy): string {
  if (!(error instanceof LocalDataQueryError)) return copy.connectionProblem;
  if (error.reason === 'not-found') return copy.engineMissing;
  if (error.reason === 'denied') return copy.permission;
  if (error.reason === 'unavailable') return copy.connectionProblem;
  return copy.errors[error.reason];
}
