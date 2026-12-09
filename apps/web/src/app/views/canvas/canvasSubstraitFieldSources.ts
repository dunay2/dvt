/** Follow published and physical field dependencies across the semantic relation graph. */
import type { DvtSubstraitFieldBindingV1 } from '@dvt/contracts';
import type { SchemaField } from '@dvt/substrait-analysis';
import {
  resolveFieldSource,
  type FieldSource,
  type FieldPresentationContext,
} from './canvasSubstraitFieldOrigin';

export async function fieldSources(
  context: FieldPresentationContext,
  binding: DvtSubstraitFieldBindingV1,
  field: SchemaField
): Promise<FieldSource[]> {
  const direct = resolveFieldSource(context, binding.fieldId);
  if (
    direct != null &&
    context.entry.index.relations.get(binding.relationId)?.binding.producerRef != null
  )
    return [direct];
  const ancestor = await immediateSource(context, binding, field);
  if (ancestor) return [ancestor];
  const sources = field.sourceFieldIds.map((id) => resolveFieldSource(context, id));
  return sources.every((source): source is FieldSource => source != null) ? sources : [];
}

async function immediateSource(
  context: FieldPresentationContext,
  binding: DvtSubstraitFieldBindingV1,
  field: SchemaField
) {
  // Immediate producer identity wins over physical ancestry for chained model handles.
  let current: DvtSubstraitFieldBindingV1 | undefined = binding;
  const visited = new Set<string>();
  while (current?.sourceFieldId != null && !visited.has(current.fieldId)) {
    visited.add(current.fieldId);
    const source = resolveFieldSource(context, current.sourceFieldId);
    if (source != null) {
      const candidate = context.entry.index.fields.get(current.sourceFieldId)!;
      if (await sameDependencies(context, candidate, field)) return source;
    }
    current = context.entry.index.fields.get(current.sourceFieldId);
  }
  return null;
}

async function sameDependencies(
  context: FieldPresentationContext,
  binding: DvtSubstraitFieldBindingV1,
  projected: SchemaField
) {
  const schema = await context.entry.session.query(binding.relationId, context.signal);
  const path = [binding.outputOrdinal];
  let parent = binding.parentFieldId;
  while (parent != null) {
    const field = context.entry.index.fields.get(parent)!;
    path.unshift(field.outputOrdinal);
    parent = field.parentFieldId;
  }
  let candidate = schema.fields[path.shift()!];
  for (const ordinal of path) candidate = candidate?.children?.[ordinal];
  const dependencies = new Set(candidate?.sourceFieldIds);
  return (
    dependencies.size === projected.sourceFieldIds.length &&
    projected.sourceFieldIds.every((id) => dependencies.has(id))
  );
}
