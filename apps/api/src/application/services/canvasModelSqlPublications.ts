/** Adapt authorized physical/native publications to the SQL input namespace. */
import { ConnectedSourceRefSchema, type WorkspaceGraphAuthoringNode } from '@dvt/contracts';
import { resolvePostgresSourceDataType, sourceFieldType } from '@dvt/postgres-projection';
import {
  deriveSubstraitSchemas,
  isSchemaTypeNullable,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import { z } from 'zod';

import {
  CanvasModelSqlUnavailableError,
  type ModelSqlPublishedInput,
} from '../ports/canvasModelSql.js';

import { dvtSourcePublication } from './dvtSourcePublication.js';

const physicalColumnSchema = z.object({
  name: z.string().min(1),
  type: z.string().optional().catch(undefined),
  nullable: z.boolean().nullable().catch(null),
});

const physicalSourceSchema = z.object({
  schema: z.string().min(1),
  tableName: z.string().min(1),
  columns: z.array(physicalColumnSchema),
});

function physicalSqlColumn({ name, type, nullable }: z.infer<typeof physicalColumnSchema>) {
  // Absent catalog nullability cannot authorize a typed operation.
  const dataType = nullable == null || type == null ? null : resolvePostgresSourceDataType(type);
  return { id: name, name, nullable, dataType, type: sourceFieldType(dataType, nullable ?? false) };
}

export function physicalModelSqlPublication(
  node: WorkspaceGraphAuthoringNode
): ModelSqlPublishedInput {
  const ref = ConnectedSourceRefSchema.parse(node.metadata?.connectedSourceRef);
  const metadata = physicalSourceSchema.safeParse(node.metadata);
  if (ref.connectionRef.provider !== 'postgres' || !metadata.success)
    throw new CanvasModelSqlUnavailableError('input_unavailable');
  const { schema, tableName, columns: raw } = metadata.data;
  const publication = dvtSourcePublication(node);
  const catalogColumns = raw.map(physicalSqlColumn);
  const columns = catalogColumns.filter(
    (column) => publication == null || publication.has(column.name)
  );
  if (new Set(columns.map((column) => column.id)).size !== columns.length)
    throw new CanvasModelSqlUnavailableError('input_unavailable');
  return {
    name: node.name,
    connection: ref.connectionRef,
    input: {
      nodeId: node.id,
      sqlName: node.name,
      columns,
      source: { sourceRef: ref, names: [schema, tableName], columns: catalogColumns },
    },
    columns: columns.map(({ id, name, dataType, nullable }) => ({ id, name, dataType, nullable })),
  };
}

export function producerModelSqlPublication(
  node: WorkspaceGraphAuthoringNode,
  document: SubstraitDocument,
  connection: ModelSqlPublishedInput['connection']
): ModelSqlPublishedInput {
  const { index, schemas } = deriveSubstraitSchemas(document);
  const root = index.relations.get(index.rootId)!;
  const schema = schemas.get(index.rootId)!;
  const fields = root.fields
    .filter((field) => field.parentFieldId == null)
    .sort((a, b) => a.outputOrdinal - b.outputOrdinal);
  if (fields.length !== root.fields.length || fields.length !== schema.length)
    throw new CanvasModelSqlUnavailableError('input_unavailable');
  const columns = fields.map((field, ordinal) => ({
    id: field.fieldId,
    name: field.displayName ?? '',
    type: schema[ordinal]!.type,
  }));
  return {
    name: node.name,
    connection,
    input: {
      nodeId: node.id,
      sqlName: node.name,
      columns,
      source: { producer: { nodeId: node.id, document } },
    },
    columns: columns.map((column) => ({
      id: column.id,
      name: column.name,
      dataType: column.type.kind.case === 'unbound' ? null : (column.type.kind.case ?? null),
      nullable: column.type.kind.case === 'unbound' ? null : isSchemaTypeNullable(column.type),
    })),
  };
}
