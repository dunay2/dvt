/** Browse actual project definitions and protected database catalogues for SQL insertion. */
import { useMemo, useState, type DragEvent } from 'react';
import type { SourceObject, SourceObjectCatalogSchemaSummary } from '@dvt/contracts';
import { ChevronRight } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { CanvasExplorerList } from '../canvas/explorer/CanvasExplorerList';
import { CanvasWarehouseConnections } from '../canvas/explorer/CanvasWarehouseConnections';
import { ExplorerResources } from '../canvas/explorer/ExplorerResources';
import explorerStyles from '../canvas/explorer/CanvasExplorer.module.css';
import { writeSqlWorksheetReference, type SqlWorksheetDragReference } from './sqlWorksheet.types';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import type { useSqlWorksheetCatalogue } from './useSqlWorksheetCatalogue';
import styles from './SqlWorksheet.module.css';
import { hasPublishedCanvasExplorerDefinition } from '../canvas/explorer/canvasExplorerItems';

type Catalogue = ReturnType<typeof useSqlWorksheetCatalogue>;
type Props = Readonly<{
  catalogue: Catalogue;
  scopeKey: string;
  enabled: boolean;
  busy: boolean;
  onManageConnections?: () => void;
  onReference: (reference: SqlWorksheetDragReference) => void;
  copy: SqlWorksheetCopy;
}>;

function writeReference(
  event: DragEvent<HTMLButtonElement>,
  reference: SqlWorksheetDragReference
): void {
  writeSqlWorksheetReference(event.dataTransfer, reference);
  event.dataTransfer.effectAllowed = 'copy';
}

function schemaKey(item: SourceObjectCatalogSchemaSummary): string {
  return JSON.stringify([item.catalog, item.schema]);
}

function SqlWorksheetSchemas(props: Props): JSX.Element {
  const { catalogue, enabled, copy } = props;
  const { schemas, schemaItems } = catalogue;
  const selected = catalogue.schema == null ? null : schemaKey(catalogue.schema);
  return (
    <>
      <ul className={styles.objectList} aria-label={copy.schema}>
        {schemaItems.map((item) => {
          const key = schemaKey(item);
          const expanded = key === selected && !catalogue.query;
          return (
            <li key={key}>
              <button
                type="button"
                className={styles.schemaRow}
                aria-expanded={expanded}
                title={item.schema}
                disabled={!enabled}
                onClick={() => catalogue.chooseSchema(expanded ? null : item)}
              >
                <ChevronRight className={styles.icon} aria-hidden="true" />
                <span>{item.schema}</span>
                <small>{item.objectCount}</small>
              </button>
              {expanded && <SqlWorksheetRelations {...props} />}
            </li>
          );
        })}
      </ul>
      {schemas.hasNextPage ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={schemas.isFetching}
          onClick={() => {
            void schemas.fetchNextPage();
          }}
        >
          {copy.loadMore}
        </Button>
      ) : null}
    </>
  );
}

function SqlWorksheetCatalogueStatus({
  catalogue,
  enabled,
  copy,
}: Pick<Props, 'catalogue' | 'enabled' | 'copy'>): JSX.Element {
  const { schemas, objects } = catalogue;
  const queries = [schemas, objects];
  const error = queries.some((query) => query.isError);
  const loading = enabled && queries.some((query) => query.isFetching);
  const empty = objects.isSuccess && catalogue.objectItems.length === 0;
  function retry(): void {
    void schemas.refetch();
    if (objects.isEnabled) void objects.refetch();
  }
  return (
    <>
      {error ? (
        <p className={styles.error} role="alert">
          {copy.catalogError}
          <Button size="sm" variant="ghost" onClick={retry}>
            {copy.retry}
          </Button>
        </p>
      ) : null}
      {loading ? (
        <p className={styles.message} role="status">
          {copy.loading}
        </p>
      ) : null}
      {empty ? <p className={styles.message}>{copy.noObjects}</p> : null}
    </>
  );
}

function SqlWorksheetObjectRows({
  catalogue,
  scopeKey,
  enabled,
  busy,
  onReference,
  copy,
}: Props): JSX.Element {
  const insert = (object: SourceObject) =>
    onReference({ scopeKey, kind: 'table', id: object.objectId });
  return (
    <ul className={styles.objectList}>
      {catalogue.objectItems.map((object) => {
        const available = enabled && !busy && object.locator.kind === 'relation';
        return (
          <li key={object.objectId}>
            <button
              className={styles.objectButton}
              type="button"
              disabled={!available}
              draggable={available}
              onDragStart={(event) =>
                writeReference(event, { scopeKey, kind: 'table', id: object.objectId })
              }
              onClick={() => insert(object)}
              title={copy.insert}
              data-object-id={object.objectId}
            >
              <span>
                {object.locator.kind === 'relation'
                  ? `${object.locator.schema}.${object.locator.name}`
                  : object.displayName}
              </span>
              <small>
                {object.locator.kind === 'relation'
                  ? object.locator.relationType
                  : object.locator.kind}
              </small>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SqlWorksheetRelations(props: Props): JSX.Element {
  const { objects } = props.catalogue;
  return (
    <>
      <SqlWorksheetObjectRows {...props} />
      {objects.hasNextPage && (
        <Button
          size="sm"
          variant="ghost"
          disabled={objects.isFetching}
          onClick={() => void objects.fetchNextPage()}
        >
          {props.copy.loadMore}
        </Button>
      )}
    </>
  );
}

function SqlWorksheetObjects(props: Props): JSX.Element {
  const [search, setSearch] = useState('');
  const { catalogue, enabled, copy } = props;
  return (
    <details className={styles.objects} open>
      <summary className={styles.catalogueHeading}>{copy.objects}</summary>
      <form
        className={styles.objectSearch}
        onSubmit={(event) => {
          event.preventDefault();
          catalogue.searchObjects(search);
        }}
      >
        <input
          className={styles.search}
          aria-label={copy.searchObjects}
          value={search}
          disabled={!enabled}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Button variant="outline" size="sm" disabled={!enabled} type="submit">
          {copy.search}
        </Button>
      </form>
      <SqlWorksheetCatalogueStatus catalogue={catalogue} enabled={enabled} copy={copy} />
      {catalogue.query && <SqlWorksheetRelations {...props} />}
      <SqlWorksheetSchemas {...props} />
    </details>
  );
}

export function SqlWorksheetExplorer(props: Props): JSX.Element {
  const { catalogue, scopeKey, enabled, busy, onReference, copy } = props;
  const items = useMemo(() => {
    const published = new Set(
      catalogue.nodes.filter(hasPublishedCanvasExplorerDefinition).map((node) => node.id)
    );
    return catalogue.items.map((item) =>
      published.has(item.id)
        ? item
        : {
            ...item,
            disabled: true,
            draggable: false,
            description:
              item.definitionIdentity == null ? copy.unpublished : copy.unavailableFileModel,
          }
    );
  }, [catalogue.items, catalogue.nodes, copy.unpublished, copy.unavailableFileModel]);
  return (
    <div className={explorerStyles.listPanel}>
      <CanvasExplorerList
        items={items}
        directFlows={catalogue.directFlows}
        disabled={!enabled || busy}
        pending={catalogue.schemas.isFetching}
        onSelect={(id) => onReference({ scopeKey, kind: 'node', id })}
        onDragStart={(id, event) => writeReference(event, { scopeKey, kind: 'node', id })}
        connections={<CanvasWarehouseConnections onManage={props.onManageConnections} />}
      />
      {enabled && (
        <ExplorerResources panel="data">
          <SqlWorksheetObjects {...props} />
        </ExplorerResources>
      )}
    </div>
  );
}
