import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { ConnectedSourceRef, DvtSubstraitAuthoringSidecarV1 } from '@dvt/contracts';

import type { DvtSubstraitCalculatedExpression } from './canvasDvtSubstraitCalculatedExpression';

export type DvtSubstraitProjectionAuthoringRejection =
  | 'invalid_alias'
  | 'duplicate_alias'
  | 'invalid_literal'
  | 'unsupported_capability'
  | 'invalid_reference'
  | 'invalid_target'
  | 'invalid_document';

export type DvtSubstraitProjectionField = Readonly<{
  name: string;
  dataType: string;
  nullable?: boolean;
}>;

export type DvtSubstraitProjectionSource = Readonly<{
  nodeId: string;
  schema: string;
  table: string;
  sourceRef: ConnectedSourceRef;
  fields: readonly DvtSubstraitProjectionField[];
}>;

type DvtSubstraitProjectionSemanticSource = Readonly<{
  schema: string;
  table: string;
  sourceRef: ConnectedSourceRef;
  fields: readonly DvtSubstraitProjectionField[];
}>;

export type DvtSubstraitScalarExpression =
  | Readonly<{ kind: 'field-reference'; sourceFieldName: string }>
  | Readonly<{ kind: 'timestamp-literal'; value: string }>
  | Readonly<{
      kind: 'scalar-function';
      functionName: 'trim' | 'upper' | 'lower';
      arguments: readonly [DvtSubstraitScalarExpression];
    }>
  | Readonly<{
      kind: 'scalar-function';
      functionName: 'concat';
      arguments: readonly [DvtSubstraitScalarExpression, DvtSubstraitScalarExpression];
      nullHandling: 'ACCEPT_NULLS';
    }>
  | Readonly<{
      kind: 'scalar-function';
      functionName: 'coalesce';
      arguments: readonly [
        DvtSubstraitScalarExpression,
        DvtSubstraitScalarExpression,
        ...DvtSubstraitScalarExpression[],
      ];
    }>
  | Readonly<{
      kind: 'scalar-function';
      functionName: 'extract';
      arguments: readonly [DvtSubstraitScalarExpression];
      component: 'YEAR';
      timezone: 'UTC';
    }>;

export type DvtSubstraitProjectionOutput = Readonly<{
  fieldId: string;
  name: string;
  sourceFieldId?: string;
  sourceFieldName?: string;
  calculation?: DvtSubstraitCalculatedExpression;
  dataType: string;
  nullable?: boolean;
  outputOrdinal: number;
  operations?: readonly string[];
  description?: string;
  scalarExpression?: DvtSubstraitScalarExpression;
  operandFieldIds?: readonly string[];
}>;

export type DvtSubstraitProjectionDraft = Readonly<{
  plan: Plan;
  sidecar: DvtSubstraitAuthoringSidecarV1;
}>;

export type DvtSubstraitProjection = Readonly<{
  targetNodeId: string;
  source: DvtSubstraitProjectionSource;
  outputs: readonly DvtSubstraitProjectionOutput[];
}>;

export type DvtSubstraitProjectionSemantics = Readonly<{
  source: DvtSubstraitProjectionSemanticSource;
  inputProjection?: DvtSubstraitProjectionSemantics;
  inputRelationId: string;
  inputFields: readonly Readonly<{
    fieldId: string;
    name: string;
    dataType: string;
    nullable: boolean;
  }>[];
  targetRelationId: string;
  outputs: readonly DvtSubstraitProjectionOutput[];
}>;

export type DvtSubstraitProjectionInspection =
  Readonly<{ ok: true; projection: DvtSubstraitProjectionSemantics }> | Readonly<{ ok: false }>;
