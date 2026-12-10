/** Check the canonical inputs and connections used by a DVT Preview. */
import { ConnectedSourceRefSchema, hasIncompleteDvtRelationalAuthoring } from '@dvt/contracts';
import { hasSameConnectionRef } from '@dvt/postgres-projection';
import type { CanonicalNode } from '../../types/canonical';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import { decodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { hasConnectedRelationSources } from './canvasConnectedRelationInputs';
import { resolveCanvasDbtModelSignature } from './canvasDbtModelReference';

function resolveProjectionInputs(sources: readonly CanonicalNode[]) {
  return sources.map((source) => {
    const signature = resolveCanvasDbtModelSignature(source);
    if (signature == null) {
      const sourceRef = ConnectedSourceRefSchema.parse(source.metadata?.connectedSourceRef);
      return { input: { sourceRef }, connection: sourceRef.connectionRef };
    }
    return {
      input: {
        sourceRef: null,
        producer: {
          nodeId: source.id,
          name: source.name,
          document: signature.document,
          connection: signature.connection,
        },
      },
      connection: signature.connection,
    };
  });
}

export function hasValidProjectionSources(
  transform: CanonicalNode,
  sources: readonly CanonicalNode[]
): boolean {
  if (hasIncompleteDvtRelationalAuthoring(transform.metadata)) return false;
  try {
    const authority = readDvtTransformAuthoringAuthority(transform);
    if (authority == null) return false;
    const prepared = resolveProjectionInputs(sources);
    const connections = prepared.map((entry) => entry.connection);
    if (connections.some((connection) => !hasSameConnectionRef(connections[0]!, connection)))
      return false;
    return hasConnectedRelationSources(
      decodeDvtSubstraitSemanticDocument(authority.semanticDocument),
      prepared.map((entry) => entry.input)
    );
  } catch {
    return false;
  }
}
