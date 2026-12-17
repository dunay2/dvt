/** Resolve draft bindings and apply their changes to one session. */
import { resolvePostgresWorkspaceNodeInstances } from '@dvt/postgres-projection';
import type { CanonicalNode } from '../../types/canonical';
import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';
import { projectCanvasInputBindings, type CanvasInputBinding } from './canvasInputBindings';
import { readCanvasPublishedInputFields } from './canvasPublishedInputFields';
import {
  applyDvtSubstraitSemanticDocument,
  readDvtTransformAuthoringAuthority,
} from './canvasDvtTransformAuthoringAuthority';
import { isDbtCompatibleModel } from './canvasDbtAuthoringModel';

import type { CanvasColumnMappingResult } from './canvasColumnMappingModel';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from './canvasDvtSubstraitSemanticDocument';
import { resolveCanvasProducerDocument } from './canvasProducerDocument';
import { repairCanvasProducerInput } from './canvasProducerInputRepair';

export type CanvasInputCommand = Readonly<{
  draftSession: CanvasDraftSession;
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  target: Readonly<{ nodeId: string; inputId?: string }>;
  editable?: boolean;
  signal?: AbortSignal;
}>;

export async function readCanvasDraftInputs(args: CanvasInputCommand) {
  const catalog = new Map(args.canonicalNodesById);
  for (const node of Object.values(args.draftSession.localNodeCatalog ?? {}))
    catalog.set(node.id, node);
  const resolvedNodes = resolvePostgresWorkspaceNodeInstances([...catalog.values()]);
  const nodes = new Map(resolvedNodes.map((node) => [node.id, node]));
  const consumer = nodes.get(args.target.nodeId);
  if (consumer?.pluginId !== 'dvt' || consumer.kind !== 'dvt:transform') return null;
  if (isDbtCompatibleModel(consumer)) return null;
  const authority = readDvtTransformAuthoringAuthority(consumer);
  const edges = args.draftSession.workingSet.visibleEdges;
  const sourceIds = new Set(
    edges.filter((edge) => edge.targetId === consumer.id).map((edge) => edge.sourceId)
  );
  const producers = new Map(
    await Promise.all(
      [...sourceIds].map(async (id) => {
        const node = nodes.get(id);
        return [
          id,
          node == null
            ? []
            : await readCanvasPublishedInputFields(
                { node, nodes: resolvedNodes, edges },
                args.signal
              ),
        ] as const;
      })
    )
  );
  return {
    nodes,
    consumer,
    producers,
    inputs: projectCanvasInputBindings({
      targetNodeId: consumer.id,
      edges,
      producers,
      retainedSidecar: authority?.semanticDocument.sidecar,
    }),
  };
}

export function persistCanvasDraftInputs(
  args: CanvasInputCommand,
  inputs: readonly CanvasInputBinding[],
  producers: ReadonlySet<string>
): CanvasDraftSession {
  return canvasDraftSession.workingSet.replaceEdges(
    args.draftSession,
    args.draftSession.workingSet.visibleEdges.map((edge) =>
      edge.targetId !== args.target.nodeId || !producers.has(edge.sourceId)
        ? edge
        : {
            ...edge,
            inputBindings: {
              version: 'v1',
              fields: inputs
                .filter((input) => input.source.nodeId === edge.sourceId)
                .map((input) => ({
                  inputId: input.inputId,
                  producerFieldId: input.source.columnId,
                })),
            },
          }
    )
  );
}

function repairConsumedInput(
  context: InputSnapshot,
  previous: CanvasInputBinding,
  replacementFieldId: string
): CanonicalNode {
  const authority = readDvtTransformAuthoringAuthority(context.consumer)!;
  const producer = context.nodes.get(previous.source.nodeId)!;
  const producerDocument = resolveCanvasProducerDocument(producer, [...context.nodes.values()]);
  if (producerDocument == null) throw new Error('Producer publication is unavailable.');
  const repaired = repairCanvasProducerInput(
    decodeDvtSubstraitSemanticDocument(authority.semanticDocument),
    {
      producerNodeId: previous.source.nodeId,
      previousFieldId: previous.source.columnId,
      replacementFieldId,
      producerDocument,
    }
  );
  return applyDvtSubstraitSemanticDocument(
    context.consumer,
    encodeDvtSubstraitSemanticDocument(repaired)
  );
}

export type InputSnapshot = NonNullable<Awaited<ReturnType<typeof readCanvasDraftInputs>>>;

export function publishInputReplacement(
  args: CanvasInputCommand,
  context: InputSnapshot,
  replacement: {
    next: CanvasInputBinding;
    previous?: CanvasInputBinding;
    duplicates: readonly CanvasInputBinding[];
    consumed?: CanvasInputBinding;
  }
): CanvasColumnMappingResult {
  const { next, previous, duplicates, consumed } = replacement;
  const inputs = context.inputs.filter((input) => !duplicates.includes(input));
  const nextInputs =
    previous == null
      ? [...inputs, next]
      : inputs.map((input) => (input === previous ? next : input));
  const producers = new Set([next.source.nodeId, previous?.source.nodeId ?? next.source.nodeId]);
  args.signal?.throwIfAborted();
  const draftSession = persistCanvasDraftInputs(args, nextInputs, producers);
  return {
    outcome: 'applied',
    draftSession:
      consumed == null
        ? draftSession
        : canvasDraftSession.workingSet.updateNodeDefinition(
            draftSession,
            repairConsumedInput(context, consumed, next.source.columnId)
          ),
  };
}
