import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import type { ConnectedSourceRef } from '@dvt/contracts';
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import type { CanonicalNode } from '../../types/canonical';
import {
  applyDvtSubstraitProjectionFunction,
  createDvtSubstraitProjectionDraft,
  encodeDvtSubstraitProjectionDocument,
  resolveDvtSubstraitColumnFunctions,
} from './canvasDvtSubstraitProjection';
import { createDvtSubstraitProjectionOutput } from './canvasLegacyProjectionOutput.test-support';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';

export const SOURCE_REF: ConnectedSourceRef = {
  schemaVersion: 'connected-source-ref.v1',
  connectionRef: {
    schemaVersion: 'connection-ref.v1',
    connectionId: 'warehouse-main',
    provider: 'postgres',
  },
  sourceObjectId: 'raw.orders',
};

export const SOURCE: CanonicalNode = {
  id: 'source-orders',
  name: 'orders',
  pluginId: 'dvt',
  kind: 'dvt:source',
  role: 'input',
  status: 'idle',
  tags: [],
  metadata: {
    schema: 'raw',
    tableName: 'orders',
    connectedSourceRef: SOURCE_REF,
    columns: [
      { name: 'order_id', type: 'integer' },
      { name: 'customer', type: 'text', nullable: false },
      { name: 'amount', type: 'numeric' },
    ],
  },
};

export function buildCanonicalTransform(): CanonicalNode {
  const draft = createDvtSubstraitProjectionDraft({
    source: {
      nodeId: SOURCE.id,
      schema: 'raw',
      table: 'orders',
      sourceRef: SOURCE_REF,
      fields: [
        { name: 'order_id', dataType: 'integer' },
        { name: 'customer', dataType: 'text' },
        { name: 'amount', dataType: 'numeric' },
      ],
    },
    targetNodeId: 'transform-orders',
    outputs: [{ fieldId: 'output:order_id', name: 'order_id', sourceFieldName: 'customer' }],
  });
  const trim = resolveDvtSubstraitColumnFunctions({ dataType: 'text', provider: 'postgres' }).find(
    (entry) => entry.name === 'trim'
  );
  if (trim == null) throw new Error('Expected admitted trim capability.');
  const document = encodeDvtSubstraitProjectionDocument(
    applyDvtSubstraitProjectionFunction(draft, {
      fieldId: 'output:order_id',
      capabilityId: trim.capabilityId,
      alias: 'customer_clean',
      dataType: 'text',
      provider: 'postgres',
    })
  );
  return applyDvtSubstraitSemanticDocument(
    {
      id: 'transform-orders',
      name: 'Transform orders',
      pluginId: 'dvt',
      kind: 'dvt:transform',
      role: 'transform',
      status: 'idle',
      tags: [],
      metadata: {},
    },
    document
  );
}

export const buildSource = (id: string, nullable: boolean): CanonicalNode => ({
  ...SOURCE,
  id,
  name: id,
  metadata: {
    ...SOURCE.metadata,
    connectedSourceRef: {
      ...SOURCE_REF,
      sourceObjectId: 'raw.' + id,
    },
    columns: [{ name: 'customer', type: 'text', nullable }],
  },
});
export const buildTransform = (
  id: string,
  semanticDocument: ReturnType<typeof encodeDvtSubstraitProjectionDocument>
): CanonicalNode =>
  applyDvtSubstraitSemanticDocument(
    {
      id,
      name: id,
      pluginId: 'dvt',
      kind: 'dvt:transform',
      role: 'transform',
      status: 'idle',
      tags: [],
      metadata: {},
    },
    semanticDocument
  );
function requireCase<T extends { case: string | undefined; value?: unknown }, K extends T['case']>(
  choice: T | undefined,
  expected: K
): Extract<T, { case: K }>['value'] {
  if (choice?.case !== expected) throw new Error('Expected ' + expected);
  return (choice as Extract<T, { case: K }>).value;
}
function setWindowNullability(
  draft: ReturnType<typeof createDvtSubstraitProjectionDraft>,
  nullability: Type_Nullability
) {
  const root = requireCase(draft.plan.relations[0]?.relType, 'root');
  const project = requireCase(root.input?.relType, 'project');
  const expression = project.expressions.find((e) => e.rexType.case === 'windowFunction');
  const window = requireCase(expression?.rexType, 'windowFunction');
  requireCase(window.outputType?.kind, 'i64').nullability = nullability;
}
export function windowFixture(nullability: Type_Nullability) {
  const nullableSource: CanonicalNode = {
    ...SOURCE,
    metadata: {
      ...SOURCE.metadata,
      columns: [
        { name: 'order_id', type: 'integer' },
        { name: 'customer', type: 'text', nullable: false },
        { name: 'amount', type: 'numeric', nullable: true },
      ],
    },
  };
  const draft = createDvtSubstraitProjectionDraft({
    source: {
      nodeId: nullableSource.id,
      schema: 'raw',
      table: 'orders',
      sourceRef: SOURCE_REF,
      fields: [
        { name: 'order_id', dataType: 'integer' },
        { name: 'customer', dataType: 'text' },
        { name: 'amount', dataType: 'numeric' },
      ],
    },
    targetNodeId: 'transform-row-number',
    outputs: [{ fieldId: 'output:amount', name: 'amount', sourceFieldName: 'amount' }],
  });
  const created = createDvtSubstraitProjectionOutput(draft, {
    alias: 'row_id',
    expression: { kind: 'row-number', orderFieldId: 'output:amount' },
  });
  if (created.outcome !== 'applied') throw new Error('Expected row-number output.');
  setWindowNullability(created.draft, nullability);
  const transform = applyDvtSubstraitSemanticDocument(
    {
      id: 'transform-row-number',
      name: 'Transform row number',
      pluginId: 'dvt',
      kind: 'dvt:transform',
      role: 'transform',
      status: 'idle',
      tags: [],
      metadata: {},
    },
    encodeDvtSubstraitSemanticDocument(created.draft)
  );
  return { nullableSource, transform };
}
