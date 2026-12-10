/**
 * Owned concern: Stage working definitions and local Reads in the existing discardable Model session.
 * Reason to change: Model composition gesture-to-session coordination changes.
 * @baseline ADR-0064 / ADR-0069: canonical semantics and focused application boundaries.
 * @decision Delegate semantic preparation and dependency admission before opening the editing transaction.
 * @consequence Cancel owns all staged copies and admitted gestures allocate distinct identities.
 * @version 1.0.0
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { readWorkspaceDbtModelReference, type WorkspaceDbtModelReference } from '@dvt/contracts';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import {
  canvasModelCopySourceSignature,
  prepareCanvasModelWorkingCopy,
} from './canvasModelWorkingCopy';
import { prepareCanvasModelCompositionCandidate } from './canvasModelCompositionCandidate';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { nextSourceOccurrenceAlias } from './relational-source-occurrence/sourceOccurrenceAlias';
import type { useCanvasRelationalTreeDraftState } from './useCanvasRelationalTreeDraftState';
import type { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import {
  assertCanvasModelCompositionPhysicalInputAvailable,
  readCanvasModelCompositionPhysicalInputs,
} from './canvasModelCompositionPhysicalAdmission';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import type { SourceOccurrenceActions } from './relational-source-occurrence/sourceOccurrenceActions';
import {
  canvasDbtModelCompositionSourceSignature,
  prepareCanvasDbtModelCompositionReference,
} from './canvasDbtModelCompositionDiscovery';
import type {
  CanvasDbtModelDiscovery,
  CanvasDbtModelPublication,
} from './canvasDbtModelCompositionDiscovery';
import type { CompositionProducer } from './canvasModelCompositionAdmission';

export function useCanvasModelCompositionDrop(
  args: Readonly<{
    nodes: readonly CanonicalNode[];
    edges: readonly CanonicalEdge[];
    targetId: string;
    enabled: boolean;
    pluginPorts: PluginPortMap;
    state: ReturnType<typeof useCanvasRelationalTreeDraftState>;
    start: () => boolean;
    analysis: Readonly<{ session: CanvasRelationAnalysisSession; revision: number }> | null;
    discoveries: ReadonlyMap<string, CanvasDbtModelDiscovery>;
    observeOutput: CanvasDbtModelPublication['observeOutput'];
    inputs: readonly CanvasDvtCompositionInput[];
    occurrences: Pick<SourceOccurrenceActions, 'drop'>;
  }>
) {
  const { edges, enabled, targetId, observeOutput, state } = args;
  const observation = useRef<AbortController | null>(null);
  const { active, graphSnapshot } = state;
  useLayoutEffect(
    () => () => observation.current?.abort(),
    [targetId, enabled, observeOutput, active, graphSnapshot, args.nodes, edges, args.discoveries]
  );
  const nodes = useMemo(
    () => [
      ...new Map(
        [...args.nodes, ...[...args.discoveries.values()].map((item) => item.definition)].map(
          (node) => [node.id, node]
        )
      ).values(),
    ],
    [args.nodes, args.discoveries]
  );
  const physicalInputs = useMemo(
    () => readCanvasModelCompositionPhysicalInputs({ nodes, edges, targetId, inputs: args.inputs }),
    [nodes, edges, targetId, args.inputs]
  );
  const nodeIds = useMemo(
    () =>
      new Set(
        enabled
          ? nodes
              .filter((node) => {
                try {
                  if (physicalInputs.has(node.id)) return physicalInputs.get(node.id) != null;
                  if (readWorkspaceDbtModelReference(node) != null)
                    canvasDbtModelCompositionSourceSignature(node);
                  else canvasModelCopySourceSignature({ nodes, edges, sourceId: node.id });
                  assertCanvasModelCompositionPhysicalInputAvailable({
                    nodes,
                    edges,
                    sourceId: node.id,
                    targetId,
                  });
                  return true;
                } catch {
                  return false;
                }
              })
              .map((node) => node.id)
          : []
      ),
    [nodes, edges, enabled, targetId, physicalInputs]
  );
  function stage(copy: CompositionProducer): boolean {
    const candidate = prepareCanvasModelCompositionCandidate({ ...args, nodes, copy });
    const occurrence = createPendingSourceOccurrence(candidate.input);
    const occupied = new Set([
      ...(args.analysis?.session.sourceAliases(args.analysis.revision) ?? []),
      ...state.pendingSources.map((source) => source.read.binding.displayName),
    ]);
    const displayName = nextSourceOccurrenceAlias(occurrence.read.binding.displayName, occupied);
    if (!args.start()) return false;
    state.appendModelCopy(candidate.addition, {
      ...occurrence,
      read: { ...occurrence.read, binding: { ...occurrence.read.binding, displayName } },
    });
    return true;
  }

  async function link(sourceId: string, reference: WorkspaceDbtModelReference): Promise<boolean> {
    if (observeOutput == null) return false;
    const controller = new AbortController();
    observation.current = controller;
    try {
      const discovery = args.discoveries.get(sourceId);
      const revision =
        discovery?.projectRevisionSha256 ?? reference.observedOutput?.projectRevisionSha256;
      const receipt = await observeOutput(reference, revision);
      if (controller.signal.aborted || receipt == null) return false;
      return stage(
        prepareCanvasDbtModelCompositionReference({
          nodes,
          sourceId,
          receipt,
          ...(discovery == null ? {} : { discovery }),
        })
      );
    } catch {
      return false;
    }
  }

  function copy(sourceId: string): boolean | Promise<boolean> {
    if (!enabled || !nodeIds.has(sourceId)) return false;
    observation.current?.abort();
    try {
      const input = physicalInputs.get(sourceId);
      if (input != null) return args.occurrences.drop(input.nodeId) != null;
      const source = nodes.find((node) => node.id === sourceId)!;
      const reference = readWorkspaceDbtModelReference(source);
      return reference == null
        ? stage(prepareCanvasModelWorkingCopy({ ...args, sourceId }))
        : link(sourceId, reference);
    } catch {
      return false;
    }
  }

  return { nodeIds, copy };
}
