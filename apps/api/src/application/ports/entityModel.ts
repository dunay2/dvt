/** The product owns semantic definitions independently of the Canvas graph. */
import type {
  AcceptEntityIdentity,
  EntityRevision,
  WorkspaceGraphDraftScope,
} from '@dvt/contracts';

export interface IEntityModelStore {
  list(scope: WorkspaceGraphDraftScope): Promise<EntityRevision[]>;
  accept(
    scope: WorkspaceGraphDraftScope,
    author: string,
    command: AcceptEntityIdentity,
    verifiedSourceRevision?: string
  ): Promise<EntityRevision | null>;
}
