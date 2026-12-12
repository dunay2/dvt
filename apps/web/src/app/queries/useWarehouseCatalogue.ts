/** Scoped, paginated schema and object selection for consumers of the warehouse catalog. */
import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { SourceObjectCatalogSchemaSummary } from '@dvt/contracts';
import type { WorkspaceScope } from '../ports/sessionContext';

import { useSessionContext, useWarehouseSourceImportPort } from '../services/AppServicesContext';

import {
  EMPTY_WAREHOUSE_FILTER,
  warehouseSchemaOptions,
  warehouseObjectOptions,
  createWarehouseCatalogueReader,
  projectWarehouseCataloguePages,
  type WarehouseCatalogueFilter,
} from './warehouseCatalogue';

export function useWarehouseCatalogue(
  scope: WorkspaceScope,
  connection: Readonly<{ id: string }> | null,
  open: boolean
) {
  const session = useSessionContext();
  const port = useWarehouseSourceImportPort();
  const scopeKey = `${scope.tenantId}::${scope.projectId}::${scope.environmentId}`;

  const [selection, setSelection] = useState<WarehouseCatalogueFilter>(EMPTY_WAREHOUSE_FILTER);
  const filter = selection.connectionId === connection?.id ? selection : EMPTY_WAREHOUSE_FILTER;
  const { schema, query } = filter;
  const read = createWarehouseCatalogueReader({
    scope,
    session,
    connectionId: connection?.id,
    port,
  });
  const discovery = { scopeKey, connectionId: connection?.id, open, read };
  const schemas = useInfiniteQuery(warehouseSchemaOptions(discovery));
  const objects = useInfiniteQuery(warehouseObjectOptions(discovery, filter));
  return {
    schemas,
    objects,
    schema,
    query,
    schemaItems: projectWarehouseCataloguePages(schemas.data).schemas,
    objectItems: projectWarehouseCataloguePages(objects.data).objects,
    chooseSchema(value: SourceObjectCatalogSchemaSummary | null): void {
      if (connection == null) return;
      setSelection({ connectionId: connection.id, schema: value, query: '' });
    },
    searchObjects(value: string): void {
      if (connection != null)
        setSelection({ connectionId: connection.id, schema, query: value.trim() });
    },
  };
}
