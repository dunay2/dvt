/** Page through the shared catalogue without loading unrelated schemas or model files. */
import { Button } from '../../../components/ui/button';
import type { useWarehouseCatalogue } from '../../../queries/useWarehouseCatalogue';
import type { useWarehouseConnectionsQuery } from '../../../queries/warehouseConnectionQueries';
import type { BindingCopy } from './sourceBindingCopy';

type Catalogue = ReturnType<typeof useWarehouseCatalogue>;
type SelectorProps = Readonly<{
  copy: BindingCopy;
  connections: ReturnType<typeof useWarehouseConnectionsQuery>;
  catalogue: Catalogue;
  connectionId: string;
  objectId: string;
  chooseConnection: (id: string) => void;
  chooseObject: (id: string) => void;
}>;

function More({ page, copy }: Readonly<{ page: Catalogue['objects']; copy: BindingCopy }>) {
  if (!page.hasNextPage) return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={page.isFetching}
      onClick={() => void page.fetchNextPage()}
    >
      {copy.more}
    </Button>
  );
}

function schemaId(value: { catalog: string; schema: string }) {
  return JSON.stringify([value.catalog, value.schema]);
}

const selectStyle =
  'w-full rounded border border-(--border-strong) bg-(--surface-panel) px-2 py-1 text-sm';
export function BindingSelectors({
  copy,
  connections,
  catalogue,
  connectionId,
  objectId,
  chooseConnection,
  chooseObject,
}: SelectorProps) {
  const { schemas, objects, schema, schemaItems, objectItems } = catalogue;
  const failed = [connections, schemas, objects].some((query) => query.isError);
  const relations = objectItems.filter((item) => item.locator.kind === 'relation');
  function changeSchema(key: string) {
    chooseObject('');
    catalogue.chooseSchema(schemaItems.find((item) => schemaId(item) === key) ?? null);
  }
  return (
    <>
      <label>
        {copy.connection}
        <select
          className={selectStyle}
          value={connectionId}
          onChange={(event) => chooseConnection(event.target.value)}
        >
          <option value="">{copy.choose}</option>
          {connections.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {copy.schema}
        <select
          className={selectStyle}
          value={schema ? schemaId(schema) : ''}
          disabled={!connectionId}
          onChange={(event) => changeSchema(event.target.value)}
        >
          <option value="">{copy.choose}</option>
          {schemaItems.map((item) => (
            <option key={schemaId(item)} value={schemaId(item)}>
              {item.catalog}.{item.schema}
            </option>
          ))}
        </select>
      </label>
      <More page={schemas} copy={copy} />
      <label>
        {copy.table}
        <select
          className={selectStyle}
          value={objectId}
          disabled={!schema}
          onChange={(event) => chooseObject(event.target.value)}
        >
          <option value="">
            {objects.isSuccess && !relations.length ? copy.empty : copy.choose}
          </option>
          {relations.map((item) => (
            <option key={item.objectId} value={item.objectId}>
              {item.locator.kind === 'relation' ? item.locator.name : item.objectId}
            </option>
          ))}
        </select>
      </label>
      <More page={objects} copy={copy} />
      {failed && <p role="alert">{copy.loadFailed}</p>}
    </>
  );
}
