/** Select an authorized warehouse table and an explicit capture strategy. */
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Search } from 'lucide-react';
import type { ConnectedSourceRef, LocalDataAcquisitionPolicyV1 } from '@dvt/contracts';

import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useWarehouseConnectionsQuery } from '../../queries/warehouseConnectionQueries';
import { useSessionContext, useWarehouseSourceImportPort } from '../../services/AppServicesContext';
import { createSqlWorksheetCatalogueReader } from '../sql/sqlWorksheetCatalogueQueries';

import type { LocalDataCopy } from './localDataCopy';
import styles from './LocalDataView.module.css';

type CaptureTable = (source: ConnectedSourceRef, policy: LocalDataAcquisitionPolicyV1) => void;

export function LocalDataCaptureForm({
  copy,
  scope,
  busy,
  onCapture,
}: Readonly<{
  copy: LocalDataCopy;
  scope: WorkspaceScope;
  busy: boolean;
  onCapture: CaptureTable;
}>): JSX.Element {
  const warehouse = useWarehouseSourceImportPort();
  const connections = useWarehouseConnectionsQuery(warehouse);
  const [connectionId, selectConnection] = useState('');
  return (
    <div className={styles.form}>
      <label>
        {copy.connection}
        <select
          className={styles.select}
          value={connectionId}
          disabled={busy}
          onChange={(event) => selectConnection(event.currentTarget.value)}
        >
          <option value="">{copy.chooseConnection}</option>
          {connections.data?.map((connection) => (
            <option key={connection.id} value={connection.id}>
              {connection.name}
            </option>
          ))}
        </select>
      </label>
      {connections.isError ? <span role="alert">{copy.errors.unavailable}</span> : null}
      {connectionId ? (
        <LocalDataTablePicker
          key={connectionId}
          {...{ copy, scope, busy, onCapture, connectionId }}
        />
      ) : null}
    </div>
  );
}

function LocalDataTablePicker({
  copy,
  scope,
  busy,
  connectionId,
  onCapture,
}: Readonly<{
  copy: LocalDataCopy;
  scope: WorkspaceScope;
  busy: boolean;
  connectionId: string;
  onCapture: CaptureTable;
}>): JSX.Element {
  const port = useWarehouseSourceImportPort();
  const session = useSessionContext();
  const [search, setSearch] = useState('');
  const [submitted, setSubmitted] = useState('');
  const read = createSqlWorksheetCatalogueReader({ connectionId, port, session, scope });
  const objects = useInfiniteQuery({
    queryKey: [
      'workspace-local-data-source-search',
      scope.tenantId,
      scope.projectId,
      scope.environmentId,
      connectionId,
      submitted,
    ],
    enabled: submitted.length > 0,
    retry: false,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      read({ kind: 'name-search', name: submitted, limit: 50, cursor: pageParam }),
    getNextPageParam: (page) => page.nextCursor,
  });
  const tables =
    objects.data?.pages.flatMap((page) => (page.kind === 'object-page' ? page.objects : [])) ?? [];
  return (
    <>
      <form
        className={styles.paging}
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(search.trim());
        }}
      >
        <Input
          aria-label={copy.sourceName}
          placeholder={copy.sourceName}
          value={search}
          disabled={busy}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
        <Button type="submit" size="sm" variant="outline" disabled={busy || !search.trim()}>
          <Search />
          {copy.search}
        </Button>
      </form>
      <LocalDataTableMatches
        key={submitted}
        {...{ copy, busy, connectionId, onCapture, tables }}
        status={objects.status}
      />
      <MoreLocalDataTables
        copy={copy}
        busy={busy || objects.isFetching}
        next={objects.hasNextPage ? objects.fetchNextPage : undefined}
      />
    </>
  );
}

type CaptureOptionsProps = Parameters<typeof LocalDataCaptureOptions>[0];

function LocalDataTableMatches({
  status,
  ...props
}: CaptureOptionsProps & { status: 'pending' | 'error' | 'success' }): JSX.Element | null {
  if (status === 'error') return <span role="alert">{props.copy.errors.unavailable}</span>;
  if (status !== 'success') return null;
  if (props.tables.length === 0) return <span role="status">{props.copy.noSource}</span>;
  return <LocalDataCaptureOptions {...props} />;
}

function MoreLocalDataTables({
  copy,
  busy,
  next,
}: Readonly<{
  copy: LocalDataCopy;
  busy: boolean;
  next: (() => Promise<unknown>) | undefined;
}>): JSX.Element | null {
  if (next === undefined) return null;
  return (
    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void next()}>
      {copy.moreSources}
    </Button>
  );
}

function LocalDataCaptureOptions({
  copy,
  busy,
  connectionId,
  onCapture,
  tables,
}: Readonly<{
  copy: LocalDataCopy;
  busy: boolean;
  connectionId: string;
  onCapture: CaptureTable;
  tables: readonly { objectId: string; displayName: string }[];
}>): JSX.Element {
  const [sourceObjectId, setSource] = useState('');
  const [coverage, setCoverage] = useState('sample');
  const [requestedRows, setRequestedRows] = useState('100');
  const validCount = /^[1-9]\d{0,5}$/u.test(requestedRows) && Number(requestedRows) <= 100000;
  return (
    <form
      className={styles.paging}
      onSubmit={(event) => {
        event.preventDefault();
        onCapture(
          {
            schemaVersion: 'connected-source-ref.v1',
            connectionRef: {
              schemaVersion: 'connection-ref.v1',
              connectionId,
              provider: 'postgres',
            },
            sourceObjectId,
          },
          coverage === 'full'
            ? { kind: 'full' }
            : { kind: 'sample', method: 'first', requestedRows }
        );
      }}
    >
      <label>
        {copy.table}
        <select
          className={styles.select}
          value={sourceObjectId}
          disabled={busy}
          required
          onChange={(event) => setSource(event.currentTarget.value)}
        >
          <option value="">{copy.chooseTable}</option>
          {tables.map((table) => (
            <option value={table.objectId} key={table.objectId}>
              {table.displayName}
            </option>
          ))}
        </select>
      </label>
      <label>
        {copy.policy}
        <select
          className={styles.select}
          value={coverage}
          disabled={busy}
          onChange={(event) => setCoverage(event.currentTarget.value)}
        >
          <option value="sample">{copy.sample}</option>
          <option value="full">{copy.full}</option>
        </select>
      </label>
      {coverage === 'sample' ? (
        <label>
          {copy.requestedRows}
          <Input
            type="number"
            min="1"
            max="100000"
            required
            value={requestedRows}
            disabled={busy}
            onChange={(event) => setRequestedRows(event.currentTarget.value)}
          />
        </label>
      ) : null}
      <Button
        type="submit"
        size="sm"
        disabled={busy || !sourceObjectId || (coverage === 'sample' && !validCount)}
      >
        {copy.capture}
      </Button>
    </form>
  );
}
