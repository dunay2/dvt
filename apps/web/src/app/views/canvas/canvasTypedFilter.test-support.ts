/** Build typed input and persisted imported predicates using the real semantic codec. */
import { create } from '@bufbuild/protobuf';
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { buildPostgresScalarCast, resolvePostgresFieldType } from '@dvt/postgres-projection';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from './canvasDvtSubstraitSemanticDocument';
import { createDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjectionDraft';
import { resolveDvtSubstraitFilterCapabilities } from './canvasFilterCapabilities';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { applySelectedRelationFilter } from './canvasSelectedRelationFilter';

function projection(dataType: string) {
  return createDvtSubstraitProjectionDraft({
    source: {
      nodeId: 'lines',
      schema: 'raw',
      table: 'lines',
      sourceRef: {
        schemaVersion: 'connected-source-ref.v1',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'warehouse',
          provider: 'postgres',
        },
        sourceObjectId: 'raw.lines',
      },
      fields: [{ name: 'importe', dataType }],
    },
    targetNodeId: 'report',
    outputs: [{ fieldId: 'report:amount', name: 'neto_cent', sourceFieldName: 'importe' }],
  });
}

export async function prepare(dataType: string) {
  const session = new CanvasRelationAnalysisSession('report');
  session.receive(projection(dataType));
  const schema = await session.query(session.rootId);
  const comparison = resolveDvtSubstraitFilterCapabilities({ dataType: 'string' }).find(
    (c) => c.name === 'lte'
  )!;
  const request = {
    fieldId: schema.bindings[0]!.fieldId,
    capabilityId: comparison.capabilityId,
    expectedRevision: session.revision,
    relationId: session.rootId,
    intent: 'insert' as const,
  };
  return { session, request, schema };
}

export function read(session: CanvasRelationAnalysisSession) {
  const { relation, plan } = session.locate(session.rootId, session.revision);
  if (relation.relType.case !== 'filter') throw new Error('Expected FilterRel');
  const condition = relation.relType.value.condition!;
  if (condition.rexType.case !== 'scalarFunction') throw new Error('Expected comparison');
  const rhs = condition.rexType.value.arguments[1]!.argType;
  if (rhs.case !== 'value') throw new Error('Expected literal argument');
  return { plan, condition, rhs };
}

export function widened(value: number): Expression {
  const literal = create(ExpressionSchema, {
    rexType: { case: 'literal', value: { literalType: { case: 'i32', value } } },
  });
  return buildPostgresScalarCast(literal, resolvePostgresFieldType('bigint', false));
}

export async function importedFilter(mode: 'field' | 'widened' | 'decimal') {
  const { session, request } = await prepare(mode === 'decimal' ? 'numeric(38,0)' : 'bigint');
  try {
    const doc = await applySelectedRelationFilter(session, { ...request, value: '2' });
    if (mode === 'field') read(session).rhs.value = dvtSubstraitExpression.field(0);
    if (mode === 'widened') read(session).rhs.value = widened(2);
    return {
      draft: decodeDvtSubstraitSemanticDocument(encodeDvtSubstraitSemanticDocument(doc)),
      relationId: session.rootId,
    };
  } finally {
    session.dispose();
  }
}
