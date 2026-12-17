/** The scoped LOCAL workbench composes capture and saved-generation preview. */
import { queryKeys } from '../../queries/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState, useSyncExternalStore, type Ref } from 'react';
import type { LocalDataGenerationManifestV1 } from '@dvt/contracts';

import { RotateCw } from 'lucide-react';
import { LocalDataQueryError } from '../../ports/localData';
import { DuckDbIcon } from './DuckDbIcon';
import { Button } from '../../components/ui/button';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useLocalDataPort, useSessionContext } from '../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';

import { LocalDataExamples } from './LocalDataExamples';
import { LocalDataCaptureForm } from './LocalDataCaptureForm';
import { localDataCopy, type LocalDataCopy } from './localDataCopy';
import { sameSource, sourceLabel } from './localDataChoice';
import { LocalDataError, LocalDataPreview } from './LocalDataPreview';
import styles from './LocalDataView.module.css';
import { useLocalDataCapture } from './useLocalDataCapture';

type Selection = LocalDataGenerationManifestV1;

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
  const datasetSelector = useRef<HTMLSelectElement>(null);
  const heads = useQuery({
    queryKey: queryKeys.workspace.localHeads(scopeKey),
    queryFn: ({ signal }) => port.list(signal),
    retry: false,
    gcTime: 0,
  });
  const capture = useLocalDataCapture(port, (generation) => {
    select(generation);
    void heads.refetch();
  });
  return (
    <section className={styles.workbench} aria-label={copy.title}>
      <header className={styles.header}>
        <div className={styles.title}>
          <DuckDbIcon aria-hidden="true" width={18} height={18} />
          <h1>{copy.title}</h1>
        </div>
        {heads.isSuccess && (
          <>
            <SavedDatasets
              {...{ copy, selection, select, capture, datasetSelector }}
              heads={heads.data}
            />
            <LocalDataCaptureForm
              scope={scope}
              copy={copy}
              busy={capture.busy}
              onCapture={capture.capture}
            />
          </>
        )}
        <LocalDataCaptureActions {...{ capture, copy }} />
      </header>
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
      <CaptureFailure
        copy={copy}
        capture={capture}
        selection={heads.isSuccess ? selection : null}
        language={language}
      />
      {heads.isSuccess &&
        (selection === null ? (
          <LocalDataExamples
            copy={copy}
            heads={heads.data}
            busy={capture.busy}
            onOpen={(head) => {
              select(head);
              datasetSelector.current?.focus();
            }}
          />
        ) : (
          <LocalDataPreview
            key={selection.generationId}
            port={port}
            scopeKey={scopeKey}
            selection={toSelection(selection)}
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
  selection,
  language,
}: Readonly<{
  copy: LocalDataCopy;
  capture: ReturnType<typeof useLocalDataCapture>;
  selection: Selection | null;
  language: string;
}>) {
  const { attempt, error } = capture;
  if (!attempt) return null;
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'medium' });
  const absent =
    error instanceof LocalDataQueryError &&
    error.reason === 'not-found' &&
    capture.recover !== null;
  return (
    <div className={styles.recovery}>
      <strong>
        {copy.attempt} · <bdi>{sourceLabel(attempt.sourceRef)}</bdi> ·{' '}
        {date.format(capture.startedAt)} · {attempt.captureId}
      </strong>
      {error &&
        (absent ? (
          <span role="alert">{copy.unconfirmed}</span>
        ) : (
          <LocalDataError copy={copy} error={error} />
        ))}
      {selection && (
        <span>
          {sameSource(selection.request.sourceRef, attempt.sourceRef)
            ? copy.lastCopy
            : copy.otherCopy}{' '}
          · <bdi>{sourceLabel(selection.request.sourceRef)}</bdi> ·{' '}
          {date.format(new Date(selection.createdAt))} · {selection.generationId.slice(-8)}
        </span>
      )}
    </div>
  );
}

function SavedDatasets({
  datasetSelector,
  heads,
  copy,
  selection,
  select,
  capture,
}: Readonly<{
  datasetSelector: Ref<HTMLSelectElement>;
  heads: readonly Selection[];
  copy: LocalDataCopy;
  selection: Selection | null;
  select: (selection: Selection | null) => void;
  capture: ReturnType<typeof useLocalDataCapture>;
}>): JSX.Element | null {
  if (heads.length === 0) return null;
  const selectedId = selection?.generationId;
  const current = heads.find((head) => head.generationId === selectedId);
  return (
    <>
      <select
        ref={datasetSelector}
        className={styles.select}
        aria-label={copy.datasets}
        value={selectedId ?? ''}
        disabled={capture.busy}
        onChange={(event) => {
          const chosen = heads.find((head) => head.generationId === event.currentTarget.value);
          select(chosen ?? null);
        }}
      >
        <option value="">{copy.datasets}</option>
        {heads.map((head) => (
          <option key={head.localDatasetId} value={head.generationId}>
            {savedDatasetLabel(head, copy)}
          </option>
        ))}
      </select>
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
    </>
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
        <span role="status">{capture.checking ? copy.checking : copy.working}</span>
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

function toSelection({ localDatasetId, generationId }: LocalDataGenerationManifestV1) {
  return { localDatasetId, generationId };
}

function savedDatasetLabel(head: LocalDataGenerationManifestV1, copy: LocalDataCopy): string {
  const { sourceRef } = head.request;
  const title = sourceLabel(sourceRef);
  const coverage = head.coverage.kind === 'full' ? copy.full : copy.sample;
  return `${title} · ${coverage} · ${copy.rows(head.rowCount)} · ${head.generationId.slice(-8)}`;
}

function catalogueFailure(error: unknown, copy: LocalDataCopy): string {
  if (!(error instanceof LocalDataQueryError)) return copy.connectionProblem;
  if (error.reason === 'not-found') return copy.engineMissing;
  if (error.reason === 'denied') return copy.permission;
  if (error.reason === 'unavailable' || error.reason === 'transport') return copy.connectionProblem;
  return copy.errors[error.reason];
}
