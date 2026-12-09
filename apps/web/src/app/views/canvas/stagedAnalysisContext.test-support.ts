/** Real canonical documents and admitted inputs for staged context regression tests. */
import type { ConnectionRef } from '@dvt/contracts';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { createDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjection';
import { source } from './canvasRelationalOperator.test-support';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import type { CompositionGraph } from './canvasStagedCompositionConfiguration';
import { prepareCanvasStagedJoinFormula } from './canvasStagedJoinFormula';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { decodeCanvasStagedOperation } from './canvasStagedOperationDocument';

export function compositionInput(
  name: string,
  model: boolean,
  connection: ConnectionRef = source(name).sourceRef.connectionRef
): CanvasDvtCompositionInput {
  const physical = source(name);
  const sourceRef = { ...physical.sourceRef, connectionRef: connection };
  const fields = physical.fields.map((field) => ({
    name: field.name,
    dataType: field.type,
    joinDataType: field.type,
  }));
  if (!model) return { nodeId: name, schema: 'public', table: name, sourceRef, fields };
  const nodeId = `${name}-model`;
  const document = createDvtSubstraitProjectionDraft({
    source: { ...physical, sourceRef, fields },
    targetNodeId: nodeId,
    outputs: fields.map((field) => ({
      fieldId: `${name}:${field.name}`,
      name: field.name,
      sourceFieldName: field.name,
    })),
  });
  return {
    nodeId,
    schema: '',
    table: nodeId,
    sourceRef: null,
    producer: { nodeId, name: nodeId, document, connection },
    fields: fields.map((field) => ({ ...field, id: `${name}:${field.name}` })),
  };
}

export function stagedModelJoinFixture(models: readonly [boolean, boolean] = [true, true]) {
  const inputs = models.map((model, port) =>
    compositionInput(port === 0 ? 'left' : 'right', model)
  );
  const sources = inputs.map(createPendingSourceOccurrence);
  const staged = configureTestJoin(
    {
      id: 'pending-operation:join',
      operation: 'inner_join',
      inputs: sources.map((item) => item.read.binding.relationId),
    },
    [inputs, sources, []]
  );
  const document = decodeCanvasStagedOperation(staged)!;
  return {
    inputs,
    staged,
    document,
    binding: {
      inputs,
      readFieldEligibility: () => ({ denied: new Set<string>(), disconnected: new Set<string>() }),
    },
  };
}

/** Explicit equality for fixture scenarios testing JOIN consumers rather than key suggestion. */
export function configureTestJoin(
  staged: CanvasStagedOperation,
  graph: CompositionGraph,
  formula?: string
) {
  const scope = prepareCanvasStagedJoinFormula(staged, graph, () => ({ denied: new Set() }))!;
  const key = (side: number) =>
    JSON.stringify(scope.fields.find((field) => field.inputIndex === side)!.name);
  return scope.configure(scope.compile(formula ?? `${key(0)} = ${key(1)}`));
}

export const placesInput = {
  ...source('places'),
  nodeId: 'places-source',
  fields: [
    { id: 'places-id', name: 'id', dataType: 'bigint', joinDataType: 'i64', nullable: false },
    {
      id: 'places-parent-id',
      name: 'parent_id',
      dataType: 'bigint',
      joinDataType: 'i64',
      nullable: true,
    },
  ],
} satisfies CanvasDvtCompositionInput;
