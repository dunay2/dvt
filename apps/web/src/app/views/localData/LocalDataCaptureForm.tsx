/** Select an authorized warehouse table and an explicit capture strategy. */
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { captureChoice, submittedSearch } from './localDataChoice';
import type {
  SourceObject,
  ConnectedSourceRef,
  LocalDataAcquisitionPolicyV1,
} from '@dvt/contracts';

import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useWarehouseConnectionsQuery } from '../../queries/warehouseConnectionQueries';
import { useSessionContext, useWarehouseSourceImportPort } from '../../services/AppServicesContext';
import {
  createWarehouseCatalogueReader,
  warehouseObjectOptions,
  projectWarehouseCataloguePages,
} from '../../queries/warehouseCatalogue';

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
  const read = createWarehouseCatalogueReader({ connectionId, port, session, scope });
  const scopeKey = `${scope.tenantId}::${scope.projectId}::${scope.environmentId}`;
  const objects = useInfiniteQuery(
    warehouseObjectOptions(
      { scopeKey, connectionId, open: true, read },
      { connectionId, schema: null, query: submitted }
    )
  );
  const tables = projectWarehouseCataloguePages(objects.data).objects;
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
          onChange={(event) => {
            const term = event.currentTarget.value;
            setSearch(term);
            setSubmitted(submittedSearch(term, submitted));
          }}
        />
        <Button type="submit" size="sm" variant="outline" disabled={busy || !search.trim()}>
          <Search />
          {copy.search}
        </Button>
      </form>
      {submitted ? (
        <>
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
      ) : null}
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

function validCoverage(coverage: string, requestedRows: string) {
  return (
    coverage === 'full' ||
    (/^[1-9]\d{0,5}$/u.test(requestedRows) && Number(requestedRows) <= 100000)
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
  tables: readonly SourceObject[];
}>): JSX.Element {
  const [sourceObjectId, setSource] = useState('');
  const [coverage, setCoverage] = useState('sample');
  const [requestedRows, setRequestedRows] = useState('100');
  const choices = tables.map(({ locator, objectId }) => ({
    objectId,
    ...captureChoice(locator, copy),
  }));
  const selected = choices.find((choice) => choice.objectId === sourceObjectId);
  const disabled = busy || !selected?.eligible || !validCoverage(coverage, requestedRows);
  return (
    <form
      className={styles.paging}
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled) return;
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
          {choices.map((table) => (
            <option value={table.objectId} key={table.objectId}>
              {table.label}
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
      <Button type="submit" size="sm" disabled={disabled}>
        {copy.capture}
      </Button>
      {selected && !selected.eligible && <span role="status">{copy.errors.relation}</span>}
    </form>
  );
}
