/** Browse a stable LOCAL generation with the standard workbench grid. */
import { queryKeys } from '../../queries/queryKeys';
import { MAX_LOCAL_DATA_PREVIEW_ROWS, type LocalDataGenerationManifestV1 } from '@dvt/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { OperationalDrawerDataTable } from '../../components/shell/OperationalDrawerDataTable';
import { Button } from '../../components/ui/button';
import { LocalDataQueryError, type ILocalDataPort } from '../../ports/localData';

import { sourceLabel } from './localDataChoice';
import type { LocalDataCopy } from './localDataCopy';
import styles from './LocalDataView.module.css';

export function LocalDataError({
  error,
  copy,
}: Readonly<{ error: unknown; copy: LocalDataCopy }>): JSX.Element {
  const reason = error instanceof LocalDataQueryError ? error.reason : 'unavailable';
  return (
    <p className={styles.error} role="alert">
      {error instanceof LocalDataQueryError && error.column && (
        <strong>
          <bdi>{error.column}</bdi> ·{' '}
        </strong>
      )}
      {copy.errors[reason]}
    </p>
  );
}

export function LocalDataPreview({
  port,
  scopeKey,
  selection,
  copy,
  language,
}: Readonly<{
  port: ILocalDataPort;
  scopeKey: string;
  selection: Pick<LocalDataGenerationManifestV1, 'localDatasetId' | 'generationId'>;
  copy: LocalDataCopy;
  language: string;
}>): JSX.Element {
  const [offset, setOffset] = useState(0);
  const limit = MAX_LOCAL_DATA_PREVIEW_ROWS;
  const page = useQuery({
    queryKey: queryKeys.workspace.localPage(scopeKey, selection, offset),
    queryFn: ({ signal }) => port.preview({ ...selection, limit, offset }, signal),
    retry: false,
    gcTime: 0,
  });
  if (page.isError) return <LocalDataError error={page.error} copy={copy} />;
  if (page.data === undefined)
    return (
      <p role="status" className={styles.message}>
        {copy.loading}
      </p>
    );
  const { generation, rows } = page.data;
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'medium' });
  return (
    <div className={styles.grid}>
      <div className={styles.facts}>
        <strong>
          DuckDB · LOCAL · <bdi>{sourceLabel(generation.request.sourceRef)}</bdi>
        </strong>
        <span>{generation.coverage.kind === 'full' ? copy.full : copy.sample}</span>
        <span>
          {new Intl.NumberFormat(language).format(BigInt(generation.rowCount))} {copy.rows}
        </span>
        <span>
          {copy.captured}{' '}
          <time dateTime={generation.createdAt}>{date.format(new Date(generation.createdAt))}</time>
        </span>
        <span>{generation.generationId.slice(-8)}</span>
        {generation.request.policy.kind === 'sample' && (
          <span>
            {copy.requestedRows} · {generation.request.policy.requestedRows}
          </span>
        )}
        <span>{copy.unknownFreshness}</span>
        {Number(generation.rowCount) > limit && <span>{copy.filterScope}</span>}
        <div className={styles.previewPaging}>
          <Button
            size="sm"
            variant="outline"
            disabled={offset === 0 || page.isFetching}
            onClick={() => setOffset(offset - limit)}
          >
            {copy.previous}
          </Button>
          <span>
            {copy.page} {offset / limit + 1}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={offset + limit >= Number(generation.rowCount) || page.isFetching}
            onClick={() => setOffset(offset + limit)}
          >
            {copy.next}
          </Button>
        </div>
      </div>
      <OperationalDrawerDataTable
        caption={copy.title}
        columns={generation.request.schema.columns.map((column) => ({
          name: column.name,
          type: column.localType,
        }))}
        rows={rows.map((values) => ({ values }))}
        nullValueLabel={copy.nullValue}
      />
    </div>
  );
}
