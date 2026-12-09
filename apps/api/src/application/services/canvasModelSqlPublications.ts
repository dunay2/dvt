/** Adapt authorized physical/native publications to the SQL input namespace. */
import { ConnectedSourceRefSchema, type WorkspaceGraphAuthoringNode } from '@dvt/contracts';
import { postgresOutputType, resolvePostgresFieldType } from '@dvt/postgres-projection';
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

function physicalSqlColumn({
  name,
  type: declaration,
  nullable,
}: z.infer<typeof physicalColumnSchema>) {
  // Absent catalog nullability cannot authorize a typed operation.
  const type = resolvePostgresFieldType(
    nullable == null ? '' : (declaration ?? ''),
    nullable ?? false
  );
  return { id: name, name, nullable, dataType: postgresOutputType(type), type };
}

export function physicalModelSqlSourceRef(node: WorkspaceGraphAuthoringNode) {
  const ref = ConnectedSourceRefSchema.safeParse(node.metadata?.connectedSourceRef);
  if (!ref.success || ref.data.connectionRef.provider !== 'postgres')
    throw CanvasModelSqlUnavailableError.forInput(node, 'source_connection');
  return ref.data;
}

function physicalSqlColumns(
  node: WorkspaceGraphAuthoringNode,
  raw: readonly z.infer<typeof physicalColumnSchema>[]
) {
  const publication = dvtSourcePublication(node);
  const catalogColumns = raw.map(physicalSqlColumn);
  const columns = catalogColumns.filter(
    (column) => publication == null || publication.has(column.name)
  );
  if (new Set(columns.map((column) => column.id)).size !== columns.length)
    throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
  return { columns, catalogColumns };
}

export function physicalModelSqlPublication(
  node: WorkspaceGraphAuthoringNode
): ModelSqlPublishedInput {
  const ref = physicalModelSqlSourceRef(node);
  const metadata = physicalSourceSchema.safeParse(node.metadata);
  if (!metadata.success) throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
  const { schema, tableName, columns: raw } = metadata.data;
  const { columns, catalogColumns } = physicalSqlColumns(node, raw);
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
    throw CanvasModelSqlUnavailableError.forInput(node, 'model_publication');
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
      dataType: postgresOutputType(column.type),
      nullable: column.type.kind.case === 'unbound' ? null : isSchemaTypeNullable(column.type),
    })),
  };
}
