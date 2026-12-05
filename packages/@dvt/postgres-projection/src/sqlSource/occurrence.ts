/** Allocate a source occurrence once and register its published lineage. */
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  TypeSchema,
  Type_Nullability,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { clone, create } from '@bufbuild/protobuf';
import { allocateDvtRelationId } from '@dvt/contracts';
import type { createProducerInput, IndexedRelation } from '@dvt/substrait-analysis';

import {
  appendSourceRelation,
  sourceBudget,
  sourceError,
  sourceOutputFields,
  type ModelSqlSourceInput,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { createSourceProducerOccurrence } from './producerOccurrence.js';
import { projectSourcePublication, sourcePublicationOrdinals } from './publication.js';
import { admitRetainedRead, type AdmittedRetainedRead } from './retainedReadAuthority.js';

type SourceBundle = ReturnType<typeof createProducerInput>;
type PhysicalInput = Readonly<{
  columns: ModelSqlSourceInput['columns'];
  source: Extract<ModelSqlSourceInput['source'], { sourceRef: unknown }>;
}>;

function cloneRetainedRead(retained: AdmittedRetainedRead, relAnchor: number): SourceBundle {
  const entry = retained.entry;
  const relation = clone(RelSchema, entry.relation);
  if (relation.relType.case !== 'read')
    return sourceError('invalid_model', 'Expected a retained Read.');
  relation.relType.value.common = { ...relation.relType.value.common!, relAnchor };
  relation.relType.value.baseSchema!.struct!.types = retained.types.map((type) =>
    clone(TypeSchema, type)
  );
  return {
    relation,
    binding: { ...entry.binding, relAnchor },
    fields: entry.fields.map((field) => ({ ...field })),
  };
}

function createPhysicalRead(
  input: PhysicalInput,
  qualifier: string,
  relAnchor: number
): SourceBundle {
  const binding = {
    relationId: allocateDvtRelationId(),
    relAnchor,
    sourceRef: input.source.sourceRef,
    displayName: qualifier,
  };
  const names = input.columns.map((column) => column.name);
  return {
    binding,
    fields: [...sourceOutputFields(binding.relationId, names)],
    relation: create(RelSchema, {
      relType: {
        case: 'read',
        value: {
          common: { relAnchor },
          readType: { case: 'namedTable', value: { names: [...input.source.names] } },
          baseSchema: {
            names,
            struct: {
              types: input.columns.map((column) => column.type),
              nullability: Type_Nullability.REQUIRED,
            },
          },
        },
      },
    }),
  };
}

function sourceBundle(
  state: SqlCompilationState,
  input: ModelSqlSourceInput,
  qualifier: string
): SourceBundle {
  const retained = admitRetainedRead(state, input);
  const anchor = state.entries.length + 1;
  if (retained != null && !state.usedReadIds.has(retained.entry.binding.relationId))
    return cloneRetainedRead(retained, anchor);
  if ('producer' in input.source) return createSourceProducerOccurrence(input, qualifier, anchor);
  return createPhysicalRead({ columns: input.columns, source: input.source }, qualifier, anchor);
}

function registerReadOrigins(
  state: SqlCompilationState,
  entry: IndexedRelation,
  input: ModelSqlSourceInput,
  ordinals: readonly number[]
): void {
  const retainedPhysical =
    entry.binding.sourceRef != null && state.retainedReads.has(entry.binding.relationId);
  for (const [position, ordinal] of ordinals.entries()) {
    const field = entry.fields[ordinal]!;
    if (retainedPhysical) state.retainedPhysicalFields.add(field.fieldId);
    state.readOrigins.set(field.fieldId, {
      nodeId: input.nodeId,
      columnId: input.columns[position]!.id,
    });
  }
}

export function readSourceOccurrence(
  state: SqlCompilationState,
  input: ModelSqlSourceInput,
  qualifier: string
): SqlScope {
  sourceBudget(state);
  if (input.columns.length === 0)
    return sourceError('input_unavailable', 'The logical input publishes no fields.');
  const bundle = sourceBundle(state, input, qualifier);
  state.usedReadIds.add(bundle.binding.relationId);
  const entry = appendSourceRelation(state, { ...bundle, inputs: [] });
  const ordinals = sourcePublicationOrdinals(entry, input);
  registerReadOrigins(state, entry, input, ordinals);
  return {
    entry: projectSourcePublication(state, entry, input, ordinals),
    bindings: input.columns.map((column, ordinal) => ({ name: column.name, qualifier, ordinal })),
  };
}
