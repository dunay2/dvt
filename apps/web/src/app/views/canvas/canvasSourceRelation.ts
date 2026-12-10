/** Create one physical or published-producer Read; never copy producer operations. */
import { create } from '@bufbuild/protobuf';
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import {
  allocateDvtFieldId,
  allocateDvtRelationId,
  ConnectedSourceRefSchema,
  DvtSemanticFieldNameV1Schema,
  type ConnectedSourceRef,
  type DvtInputBindingsV1,
} from '@dvt/contracts';
import { resolvePostgresFieldType, resolvePostgresInputDataType } from '@dvt/postgres-projection';
export { sourceFieldType } from '@dvt/postgres-projection';
import type {
  CanvasDvtCompositionField,
  CanvasDvtCompositionInput,
} from './canvasDvtCompositionInputCatalog';
import { createProducerInput, type IndexedRelation } from '@dvt/substrait-analysis';

export type ConnectedRelationSource = Readonly<{
  nodeId: string;
  schema: string;
  table: string;
  sourceRef: ConnectedSourceRef;
}>;
export type CanvasRelationInputSource =
  | ConnectedRelationSource
  | Pick<
      Extract<CanvasDvtCompositionInput, { sourceRef: null }>,
      'nodeId' | 'schema' | 'table' | 'sourceRef' | 'producer'
    >;
export type SourceRelationInput<
  Source extends CanvasRelationInputSource = ConnectedRelationSource,
> = Readonly<{
  source: Source;
  fields: readonly string[];
  fieldIds?: readonly string[];
  fieldTypes?: readonly (string | null)[];
  fieldNullabilities?: readonly boolean[];
  inputBindings?: DvtInputBindingsV1;
}>;

export function canvasInputSourceType(field: CanvasDvtCompositionField) {
  return resolvePostgresFieldType(
    field.joinDataType == null ? '' : field.dataType,
    field.nullable ?? true
  );
}

export function toSourceRelationInput(
  input: CanvasDvtCompositionInput
): SourceRelationInput<CanvasRelationInputSource> {
  const fieldTypes = input.fields.map((field) => {
    if (field.joinDataType == null) return null;
    if (resolvePostgresInputDataType(field.dataType) !== field.joinDataType)
      throw new Error('The field declaration differs from its published JOIN type.');
    return field.dataType;
  });
  return {
    source: input,
    fields: input.fields.map((field) => field.name),
    fieldIds: input.fields.map((field) => field.id ?? field.name),
    fieldTypes,
    fieldNullabilities: input.fields.map((field) => field.nullable ?? true),
    ...(input.inputBindings == null ? {} : { inputBindings: input.inputBindings }),
  };
}

/** An explicit operation owns a local Read; producer operations stay in their own model. */
export function createCanvasInputRead(
  input: CanvasDvtCompositionInput,
  relAnchor: number
): Pick<IndexedRelation, 'relation' | 'fields'> & {
  binding: IndexedRelation['binding'] & { displayName: string };
} {
  return createSourceRelation(toSourceRelationInput(input), relAnchor);
}

export function canvasInputConnection(source: CanvasRelationInputSource) {
  return source.sourceRef == null ? source.producer.connection : source.sourceRef.connectionRef;
}

export function createSourceRelation(
  input: SourceRelationInput<CanvasRelationInputSource>,
  relAnchor: number
): Pick<IndexedRelation, 'relation'> & {
  binding: IndexedRelation['binding'] & { displayName: string };
  fields: (IndexedRelation['fields'][number] & { displayName: string })[];
} {
  if (input.source.sourceRef == null) {
    const read = createProducerInput(input.source.producer, relAnchor);
    return {
      ...read,
      binding: { ...read.binding, displayName: input.source.table },
      fields: read.fields.map((field) => ({
        ...field,
        displayName: field.displayName ?? field.fieldId,
      })),
    };
  }
  const sourceRef = ConnectedSourceRefSchema.parse(input.source.sourceRef);
  const names = input.fields.map((name) => DvtSemanticFieldNameV1Schema.parse(name));
  if (
    names.length === 0 ||
    new Set(names).size !== names.length ||
    (input.fieldTypes != null && input.fieldTypes.length !== names.length) ||
    (input.fieldNullabilities != null && input.fieldNullabilities.length !== names.length)
  )
    throw new Error('Read fields need unique names and a complete schema.');
  const relationId = allocateDvtRelationId();
  const binding = { relationId, relAnchor, sourceRef, displayName: input.source.table };
  const fields = names.map((name, outputOrdinal) => ({
    fieldId: allocateDvtFieldId(),
    relationId,
    displayName: name,
    outputOrdinal,
  }));
  const relation = create(RelSchema, {
    relType: {
      case: 'read',
      value: {
        common: { relAnchor },
        readType: {
          case: 'namedTable',
          value: { names: [input.source.schema, input.source.table] },
        },
        baseSchema: {
          names,
          struct: {
            nullability: Type_Nullability.REQUIRED,
            types: names.map((_, ordinal) =>
              resolvePostgresFieldType(
                input.fieldTypes === undefined ? 'string' : (input.fieldTypes[ordinal] ?? ''),
                input.fieldNullabilities?.[ordinal] ?? true
              )
            ),
          },
        },
      },
    },
  });
  return { relation, binding, fields };
}
