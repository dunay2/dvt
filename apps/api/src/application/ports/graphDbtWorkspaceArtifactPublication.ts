/** Owned concern: define the specific graph-derived dbt artifact publication command. */
import type {
  GraphDbtWorkspaceArtifactPublicationResult,
  GraphDbtNativeModel,
  PublishGraphDbtWorkspaceArtifactsRequest,
} from '@dvt/contracts';

import type { AuthorizedExecutionContext } from './authContract.js';
import type { WorkspaceStorageScope } from './workspaceFiles.js';

export type PublishGraphDbtWorkspaceArtifactsInput = Readonly<
  (
    | PublishGraphDbtWorkspaceArtifactsRequest
    | { nativeModel: GraphDbtNativeModel; context: AuthorizedExecutionContext }
  ) & {
    scope: WorkspaceStorageScope;
  }
>;

export interface IPublishGraphDbtWorkspaceArtifactsCommand {
  execute(
    input: PublishGraphDbtWorkspaceArtifactsInput
  ): Promise<GraphDbtWorkspaceArtifactPublicationResult>;
}
