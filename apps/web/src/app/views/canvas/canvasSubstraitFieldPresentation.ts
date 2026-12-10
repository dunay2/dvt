/** Map the shared schema and stable identities into field presentation, independently of plan shape. */
import type { DvtSubstraitFieldBindingV1 } from '@dvt/contracts';
import { inspectPostgresFieldType } from '@dvt/postgres-projection';
import { isSchemaTypeNullable, type SchemaField } from '@dvt/substrait-analysis';
import type { CanvasNodePresentationColumn } from '../../components/canvas/canvasNodePresentationTruth.contract';
import { fieldSources } from './canvasSubstraitFieldSources';
import type {
  FieldPresentationContext as Context,
  FieldSource,
} from './canvasSubstraitFieldOrigin';
import { presentFieldOperations } from './canvasSubstraitFieldLabels';

function displayType({ type }: SchemaField, physical?: string): string {
  const kind = type.kind.case;
  if (kind === 'unbound') return physical ?? 'unknown';
  if (kind === 'string' && physical != null) return sourceStringLabel(physical);
  return inspectPostgresFieldType(type) ?? (kind === 'i8' ? 'tinyint' : (kind ?? 'unknown'));
}

function sourceStringLabel(physical: string): string {
  return ['text', 'string', 'varchar'].includes(physical) ? physical : 'string';
}

async function presentFields(
  context: Context,
  fields: readonly SchemaField[],
  parentFieldId?: string
): Promise<CanvasNodePresentationColumn[]> {
  const bindings = context.result.bindings
    .filter((field) => field.parentFieldId === parentFieldId)
    .sort((left, right) => left.outputOrdinal - right.outputOrdinal);
  if (bindings.length !== fields.length)
    throw new Error('Output field identities do not cover the derived schema.');
  return Promise.all(
    fields.map((field, ordinal) => {
      const binding = bindings[ordinal]!;
      if (binding.outputOrdinal !== ordinal)
        throw new Error('Output field identities are not contiguous.');
      return presentField(context, binding, field);
    })
  );
}

async function presentField(
  context: Context,
  binding: DvtSubstraitFieldBindingV1,
  field: SchemaField
): Promise<CanvasNodePresentationColumn> {
  const sources = await fieldSources(context, binding, field);
  const source = sources.length === 1 ? sources[0] : undefined;
  const physical = context.inherited.find(
    (column) => source && column.sourceNodeId === source.nodeId && column.name === source.name
  );
  const operations = await presentFieldOperations(context.entry, binding, context.signal);
  return {
    name: binding.displayName ?? binding.fieldId,
    reference: binding.fieldId,
    type: displayType(field, physical?.type),
    nullable: isSchemaTypeNullable(field.type),
    provenance: 'declared' as const,
    ...(binding.description == null ? {} : { description: binding.description }),
    ...(operations.length === 0 ? {} : { operations }),
    ...sourceIdentity(source),
    sources,
    ...(field.children == null
      ? {}
      : { children: await presentFields(context, field.children, binding.fieldId) }),
  };
}

function sourceIdentity(source: FieldSource | undefined) {
  if (!source) return {};
  return {
    sourceNodeId: source.nodeId,
    sourceNodeName: source.nodeName,
    sourceFieldName: source.name,
    sourceReference: source.fieldId,
  };
}

export function presentCanvasSubstraitFields(
  context: Context
): Promise<CanvasNodePresentationColumn[]> {
  return presentFields(context, context.result.fields);
}
