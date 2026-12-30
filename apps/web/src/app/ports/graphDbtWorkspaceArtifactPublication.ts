/** Owned concern: expose the specific graph-derived dbt artifact publication command. */
import type {
  GraphDbtWorkspaceArtifactPublicationResult,
  GraphDbtNativeModel,
  PublishGraphDbtWorkspaceArtifactsRequest,
} from '@dvt/contracts';

import type { WorkspaceScopeIdentity } from './workspaceScopeSelection';

export class GraphDbtPublicationError extends Error {
  public constructor(public readonly reason: 'stale' | 'denied' | 'unsupported' | 'unavailable') {
    super('Graph dbt publication ' + reason);
  }
}

export interface IGraphDbtWorkspaceArtifactPublicationCommandPort {
  publish(
    request:
      | PublishGraphDbtWorkspaceArtifactsRequest
      | Readonly<{ nativeModel: GraphDbtNativeModel; scope: WorkspaceScopeIdentity }>
  ): Promise<GraphDbtWorkspaceArtifactPublicationResult>;
}
