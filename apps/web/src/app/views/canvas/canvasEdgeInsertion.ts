/** Replace one occupied port with a unary operation in the private model graph. */
import { admitCanvasStagedConnection } from './canvasStagedConnectionAdmission';
import { invalidateCanvasOperationConsumers } from './canvasRetainedOperationConfiguration';
import type { GraphSnapshot } from './canvasRelationalTreeDraftGraph';
import { connectCanvasStagedOperation, type CanvasStagedOperation } from './canvasStagedOperation';

export type CanvasConnection = Readonly<{
  producer: string;
  consumer: string | null;
  port: number;
}>;

export function excludedCanvasOperations(
  operations: readonly CanvasStagedOperation[],
  output: string | null
) {
  const byId = new Map(operations.map((op) => [op.id, op]));
  const pending = [output];
  const reached = new Set<string>();
  while (pending.length) {
    const id = pending.pop();
    if (id == null || reached.has(id)) continue;
    reached.add(id);
    const operation = byId.get(id);
    if (operation) pending.push(...operation.inputs);
  }
  return operations.filter((op) => !reached.has(op.id));
}

export function acceptsCanvasInsertion(operation: CanvasStagedOperation | undefined): boolean {
  if (!operation) return false;
  return (
    operation.inputs.length === 1 &&
    operation.inputs[0] === null &&
    operation.configurationDocument == null &&
    operation.semanticDocument == null
  );
}

function replaceInput(
  operations: readonly CanvasStagedOperation[],
  edge: CanvasConnection,
  id: string
) {
  const target = operations.find((op) => op.id === edge.consumer);
  if (target?.inputs[edge.port] !== edge.producer) return null;
  const connected = connectCanvasStagedOperation(target, edge.port, id);
  if (connected.inputs[edge.port] !== id) return null;
  return invalidateCanvasOperationConsumers(
    operations.map((op) => (op === target ? connected : op)),
    new Set([target.id])
  );
}

function rewire(graph: GraphSnapshot, edge: CanvasConnection, id: string): GraphSnapshot | null {
  if (edge.consumer == null) {
    if (edge.port !== 0 || graph.outputRelationId !== edge.producer) return null;
    return { ...graph, outputRelationId: id };
  }
  const stagedOperations = replaceInput(graph.stagedOperations, edge, id);
  return stagedOperations == null ? null : { ...graph, stagedOperations };
}

export function availableOperation(graph: GraphSnapshot, operation: CanvasStagedOperation) {
  const { id } = operation;
  if (!acceptsCanvasInsertion(operation)) return false;
  return (
    graph.outputRelationId !== id && !graph.stagedOperations.some((op) => op.inputs.includes(id))
  );
}

export function insertOnCanvasEdge(
  graph: GraphSnapshot,
  edge: CanvasConnection,
  operation: CanvasStagedOperation
): GraphSnapshot | null {
  const { id } = operation;
  if (!availableOperation(graph, operation)) return null;
  const next = rewire(graph, edge, id);
  if (next == null) return null;
  const operations = next.stagedOperations.filter((op) => op.id !== id);
  const scope = {
    editable: true,
    producerIds: [edge.producer],
    consumedProducerIds: next.outputRelationId == null ? [] : [next.outputRelationId],
  };
  const admitted = admitCanvasStagedConnection(
    scope,
    [...operations, operation],
    id,
    0,
    edge.producer
  );
  if (admitted == null) return null;
  return {
    ...next,
    stagedOperations: [...operations, connectCanvasStagedOperation(admitted, 0, edge.producer)],
  };
}
