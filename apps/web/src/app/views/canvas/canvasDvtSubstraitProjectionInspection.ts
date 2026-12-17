/** Adapt the canonical relation analysis to an editable, single-source projection. */
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { DvtSubstraitFieldBindingV1 } from '@dvt/contracts';
import {
  hasPinnedPlanVersion,
  inspectPostgresFieldType,
  readHasOnlyProjectionSemantics,
} from '@dvt/postgres-projection';
import {
  deriveSubstraitSchemas,
  isSchemaTypeNullable,
  SubstraitAnalysisError,
  type IndexedRelation,
  type SchemaField,
} from '@dvt/substrait-analysis';

import type {
  DvtSubstraitProjectionDraft,
  DvtSubstraitProjectionInspection,
  DvtSubstraitProjectionSemantics,
} from './canvasDvtSubstraitProjectionModel';
import { inspectProjectionOutputs } from './canvasDvtSubstraitProjectionOutputs';
import { projectionOutputMapping } from './canvasDvtSubstraitProjectionStructure';
import { hasExactProjectionExtensions } from './canvasDvtSubstraitProjectionExtensions';

function flatNamedFields(
  fields: readonly DvtSubstraitFieldBindingV1[],
  names: readonly string[]
): boolean {
  return (
    fields.length === names.length &&
    fields.every(
      (field, ordinal) =>
        field.parentFieldId == null &&
        field.outputOrdinal === ordinal &&
        field.displayName === names[ordinal]
    )
  );
}

function namedFields(
  entry: IndexedRelation,
  schema: readonly SchemaField[]
): DvtSubstraitProjectionSemantics['inputFields'] | null {
  const fields: DvtSubstraitProjectionSemantics['inputFields'][number][] = [];
  for (const [ordinal, field] of entry.fields.entries()) {
    const dataType = inspectPostgresFieldType(schema[ordinal]!.type);
    if (dataType == null || field.displayName == null) return null;
    fields.push({
      fieldId: field.fieldId,
      name: field.displayName,
      dataType,
      nullable: isSchemaTypeNullable(schema[ordinal]!.type),
    });
  }
  return fields;
}

function readSource(
  entry: IndexedRelation,
  schema: readonly SchemaField[]
): DvtSubstraitProjectionSemantics['source'] | null {
  const read = entry.relation.relType;
  const sourceRef = entry.binding.sourceRef;
  if (
    read.case !== 'read' ||
    !readHasOnlyProjectionSemantics(read.value) ||
    sourceRef?.connectionRef.provider !== 'postgres'
  )
    return null;
  const names = read.value.readType.value.names;
  const [namespace, table] = names;
  const fieldNames = read.value.baseSchema?.names ?? [];
  if (
    names.length !== 2 ||
    !namespace ||
    !table ||
    entry.fields.length === 0 ||
    !flatNamedFields(entry.fields, fieldNames)
  )
    return null;
  const fields = namedFields(entry, schema);
  return fields == null
    ? null
    : {
        schema: namespace,
        table,
        sourceRef,
        fields: fields.map(({ name, dataType, nullable }) => ({ name, dataType, nullable })),
      };
}

function readProject(entry: IndexedRelation, names: readonly string[]) {
  const relation = entry.relation.relType;
  if (relation.case !== 'project') return null;
  if (entry.binding.sourceRef != null) return null;
  if (!flatNamedFields(entry.fields, names)) return null;
  const project = relation.value;
  const mapping = projectionOutputMapping(project);
  return mapping?.length === names.length ? { project, mapping } : null;
}

type ProjectionTraversal = Readonly<{
  plan: Plan;
  schemas: ReturnType<typeof deriveSubstraitSchemas>['schemas'];
  source: DvtSubstraitProjectionSemantics['source'];
  anchors: Set<number>;
}>;

function projectFields(
  traversal: ProjectionTraversal,
  {
    entry,
    input,
    names,
    upstream,
  }: Readonly<{
    entry: IndexedRelation;
    input: IndexedRelation;
    names: readonly string[];
    upstream?: DvtSubstraitProjectionSemantics;
  }>
): DvtSubstraitProjectionSemantics | undefined {
  const parts = readProject(entry, names);
  if (parts == null) return undefined;
  const inputRelationId = input.binding.relationId;
  const targetRelationId = entry.binding.relationId;
  const inputs = traversal.schemas.get(inputRelationId)!;
  const inputFields = namedFields(input, inputs);
  if (inputFields == null) return undefined;
  const outputs = inspectProjectionOutputs({
    ...parts,
    scope: {
      plan: traversal.plan,
      inputs,
      names: inputFields.map((field) => field.name),
      anchors: traversal.anchors,
    },
    source: input.fields,
    target: entry.fields,
    schema: traversal.schemas.get(targetRelationId)!,
    requireDirectSourceFieldId: upstream != null && parts.project.expressions.length === 0,
  });
  return outputs == null
    ? undefined
    : {
        source: traversal.source,
        ...(upstream == null ? {} : { inputProjection: upstream }),
        inputRelationId,
        inputFields,
        targetRelationId,
        outputs,
      };
}

function inspectProjectChain(
  plan: Plan,
  { index, schemas }: ReturnType<typeof deriveSubstraitSchemas>,
  rootNames: readonly string[]
): DvtSubstraitProjectionSemantics | undefined {
  const [sourceId, ...projectIds] = index.postorder;
  if (sourceId == null) return undefined;
  let input = index.relations.get(sourceId)!;
  const source = readSource(input, schemas.get(sourceId)!);
  if (source == null) return undefined;
  const traversal: ProjectionTraversal = { plan, schemas, source, anchors: new Set() };
  let projection: DvtSubstraitProjectionSemantics | undefined;
  for (const id of projectIds) {
    const entry = index.relations.get(id)!;
    const names =
      id === index.rootId ? rootNames : entry.fields.map((field) => field.displayName ?? '');
    projection = projectFields(traversal, { entry, input, names, upstream: projection });
    if (projection == null) return undefined;
    input = entry;
  }
  return hasExactProjectionExtensions(plan, traversal.anchors) ? projection : undefined;
}

function analyseProjection(
  draft: DvtSubstraitProjectionDraft
): ReturnType<typeof deriveSubstraitSchemas> | null {
  try {
    return deriveSubstraitSchemas(draft);
  } catch (error) {
    if (!(error instanceof SubstraitAnalysisError)) throw error;
    return null;
  }
}

export function inspectDvtSubstraitProjectionDraft(
  draft: DvtSubstraitProjectionDraft
): DvtSubstraitProjectionInspection {
  const root = draft.plan.relations[0]?.relType;
  if (root?.case !== 'root' || !hasPinnedPlanVersion(draft.plan)) return { ok: false };
  const analysed = analyseProjection(draft);
  if (analysed == null) return { ok: false };
  const projection = inspectProjectChain(draft.plan, analysed, root.value.names);
  return projection == null ? { ok: false } : { ok: true, projection };
}
