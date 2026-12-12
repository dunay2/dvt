import { clone, create } from '@bufbuild/protobuf';
import {
  ProjectRelSchema,
  ReadRelSchema,
  ReadRel_NamedTableSchema,
  RelCommonSchema,
  RelCommon_EmitSchema,
  RelRootSchema,
  RelSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  PlanRelSchema,
  PlanSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  NamedStructSchema,
  Type_Nullability,
  Type_StructSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import {
  DVT_SUBSTRAIT_AUTHORING_SIDECAR_SCHEMA_VERSION,
  DVT_SUBSTRAIT_PLAN_VERSION,
  allocateDvtFieldId,
  allocateDvtRelationId,
  type DvtSubstraitAuthoringSidecarV1,
} from '@dvt/contracts';

import { inspectDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjectionInspection';
import type {
  DvtSubstraitProjectionDraft,
  DvtSubstraitProjectionSource,
} from './canvasDvtSubstraitProjectionModel';
import { createProjectionType } from './canvasDvtSubstraitProjectionStructure';

const ZERO_SHA256 = '0'.repeat(64);

export function createDvtSubstraitProjectionDraft(args: {
  source: DvtSubstraitProjectionSource;
  targetNodeId: string;
  outputs: readonly Readonly<{
    fieldId: string;
    name: string;
    sourceFieldName: string;
  }>[];
}): DvtSubstraitProjectionDraft {
  if (args.targetNodeId.trim().length === 0 || args.targetNodeId !== args.targetNodeId.trim()) {
    throw new Error('Substrait projection requires a target identity.');
  }
  const sourceFieldOrdinals = new Map(
    args.source.fields.map((field, ordinal) => [field.name, ordinal] as const)
  );
  if (args.outputs.some((output) => !output.fieldId.trim() || !output.name.trim())) {
    throw new Error('Substrait projection output must reference one connected source field.');
  }
  const outputMapping = args.outputs.map((output) => {
    const ordinal = sourceFieldOrdinals.get(output.sourceFieldName);
    if (ordinal == null) {
      throw new Error('Substrait projection output must reference one connected source field.');
    }
    return ordinal;
  });
  if (new Set(args.outputs.map((output) => output.fieldId)).size !== args.outputs.length) {
    throw new Error('Substrait projection output identities must be unique.');
  }

  const sourceTypes = args.source.fields.map((field) =>
    createProjectionType(field.dataType, field.nullable)
  );

  const read = create(RelSchema, {
    relType: {
      case: 'read',
      value: create(ReadRelSchema, {
        common: create(RelCommonSchema, { relAnchor: 1 }),
        baseSchema: create(NamedStructSchema, {
          names: args.source.fields.map((field) => field.name),
          struct: create(Type_StructSchema, {
            types: sourceTypes,
            nullability: Type_Nullability.REQUIRED,
          }),
        }),
        readType: {
          case: 'namedTable',
          value: create(ReadRel_NamedTableSchema, {
            names: [args.source.schema, args.source.table],
          }),
        },
      }),
    },
  });
  const project = create(RelSchema, {
    relType: {
      case: 'project',
      value: create(ProjectRelSchema, {
        common: create(RelCommonSchema, {
          relAnchor: 2,
          emitKind: {
            case: 'emit',
            value: create(RelCommon_EmitSchema, { outputMapping }),
          },
        }),
        input: read,
        expressions: [],
      }),
    },
  });
  const plan = create(PlanSchema, {
    version: {
      ...DVT_SUBSTRAIT_PLAN_VERSION,
      producer: 'dvt-vtx2-connected-field-projection',
    },
    relations: [
      create(PlanRelSchema, {
        relType: {
          case: 'root',
          value: create(RelRootSchema, {
            input: project,
            names: args.outputs.map((output) => output.name),
          }),
        },
      }),
    ],
  });
  const sourceRelationId = allocateDvtRelationId();
  const targetRelationId = allocateDvtRelationId();
  const sourceFields = args.source.fields.map((field, outputOrdinal) => ({
    fieldId: allocateDvtFieldId(),
    relationId: sourceRelationId,
    outputOrdinal,
    displayName: field.name,
  }));
  const sourceFieldIdByName = new Map(
    sourceFields.map((field) => [field.displayName, field.fieldId] as const)
  );
  const sidecar: DvtSubstraitAuthoringSidecarV1 = {
    schemaVersion: DVT_SUBSTRAIT_AUTHORING_SIDECAR_SCHEMA_VERSION,
    semanticPlanSha256: ZERO_SHA256,
    relations: [
      {
        relationId: sourceRelationId,
        relAnchor: 1,
        sourceRef: args.source.sourceRef,
        displayName: args.source.table,
      },
      { relationId: targetRelationId, relAnchor: 2 },
    ],
    fields: [
      ...sourceFields,
      ...args.outputs.map((output, outputOrdinal) => ({
        fieldId: output.fieldId,
        relationId: targetRelationId,
        sourceFieldId: sourceFieldIdByName.get(output.sourceFieldName)!,
        outputOrdinal,
        displayName: output.name,
      })),
    ],
  };
  return { plan, sidecar };
}

export function createDvtSubstraitProjectionDraftFromTransform(args: {
  source: DvtSubstraitProjectionDraft;
  targetNodeId: string;
  outputs: readonly Readonly<{
    fieldId: string;
    name: string;
    sourceFieldId: string;
  }>[];
}): DvtSubstraitProjectionDraft {
  if (args.targetNodeId.trim().length === 0 || args.targetNodeId !== args.targetNodeId.trim()) {
    throw new Error('Substrait projection requires a target identity.');
  }
  const sourceInspection = inspectDvtSubstraitProjectionDraft(args.source);
  if (!sourceInspection.ok) {
    throw new Error('Substrait Transform input must be a valid projection.');
  }
  const existingFieldIds = new Set(args.source.sidecar.fields.map((field) => field.fieldId));
  if (
    args.outputs.some(
      (output) =>
        output.fieldId.trim().length === 0 ||
        output.name.trim().length === 0 ||
        output.sourceFieldId.trim().length === 0 ||
        existingFieldIds.has(output.fieldId)
    ) ||
    new Set(args.outputs.map((output) => output.fieldId)).size !== args.outputs.length
  ) {
    throw new Error('Substrait projection output identities must be unique and nonblank.');
  }
  const sourceOrdinalByFieldId = new Map(
    sourceInspection.projection.outputs.map((output, ordinal) => [output.fieldId, ordinal] as const)
  );
  const outputMapping = args.outputs.map((output) => {
    const ordinal = sourceOrdinalByFieldId.get(output.sourceFieldId);
    if (ordinal == null) {
      throw new Error('Substrait Transform input must reference an existing FieldId.');
    }
    return ordinal;
  });

  const plan = clone(PlanSchema, args.source.plan);
  const root = plan.relations[0]?.relType;
  if (root?.case !== 'root' || root.value.input == null) {
    throw new Error('Substrait Transform input must expose one root relation.');
  }
  const input = root.value.input;
  const nextAnchor =
    Math.max(0, ...args.source.sidecar.relations.map((relation) => relation.relAnchor)) + 1;
  root.value.input = create(RelSchema, {
    relType: {
      case: 'project',
      value: create(ProjectRelSchema, {
        common: create(RelCommonSchema, {
          relAnchor: nextAnchor,
          emitKind: {
            case: 'emit',
            value: create(RelCommon_EmitSchema, { outputMapping }),
          },
        }),
        input,
        expressions: [],
      }),
    },
  });
  root.value.names = args.outputs.map((output) => output.name);

  const targetRelationId = allocateDvtRelationId();
  return {
    plan,
    sidecar: {
      ...args.source.sidecar,
      relations: [
        ...args.source.sidecar.relations,
        { relationId: targetRelationId, relAnchor: nextAnchor },
      ],
      fields: [
        ...args.source.sidecar.fields,
        ...args.outputs.map((output, outputOrdinal) => ({
          fieldId: output.fieldId,
          relationId: targetRelationId,
          sourceFieldId: output.sourceFieldId,
          outputOrdinal,
          displayName: output.name,
        })),
      ],
    },
  };
}
