/** Resolve a file Model's authorized output before admitting its first graph dependency. */
import {
  readWorkspaceDbtModelReference,
  workspaceNodeDefinitionId,
  type WorkspaceDbtModelReference,
} from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import { assertLinkedDbtOutput, bindCanvasDbtOutput } from './canvasDbtModelOutputBinding';
import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';

type EdgeOutputContext = Readonly<{
  sourceId: string;
  draftSession: CanvasDraftSession;
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  observeOutput?: ObserveCanvasDbtOutput;
  signal?: AbortSignal;
}>;

function sourceDefinition(context: EdgeOutputContext): CanonicalNode | undefined {
  const { localNodeCatalog } = context.draftSession;
  const readNode = (id: string): CanonicalNode | undefined =>
    localNodeCatalog?.[id] ?? context.canonicalNodesById.get(id);
  const source = readNode(context.sourceId);
  const definitionId = workspaceNodeDefinitionId(source);
  return definitionId == null ? source : readNode(definitionId);
}

export async function prepareCanvasDbtEdgeOutput(
  context: EdgeOutputContext
): Promise<CanvasDraftSession | null> {
  context.signal?.throwIfAborted();
  const definition = sourceDefinition(context);
  if (definition == null) return context.draftSession;
  const reference = readWorkspaceDbtModelReference(definition);
  if (reference == null) return context.draftSession;
  return bindObservedOutput(context, definition, reference);
}

async function bindObservedOutput(
  context: EdgeOutputContext,
  definition: CanonicalNode,
  reference: WorkspaceDbtModelReference
): Promise<CanvasDraftSession | null> {
  try {
    const observed = reference.observedOutput;
    const receipt = await context.observeOutput?.(reference, observed?.projectRevisionSha256);
    context.signal?.throwIfAborted();
    if (receipt == null) return null;
    const fresh = bindCanvasDbtOutput(definition, receipt);
    assertLinkedDbtOutput(definition, fresh);
    if (observed != null) return context.draftSession;
    return canvasDraftSession.workingSet.updateNodeDefinition(context.draftSession, fresh);
  } catch {
    context.signal?.throwIfAborted();
    return null;
  }
}
