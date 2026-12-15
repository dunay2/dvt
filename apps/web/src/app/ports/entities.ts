/** Project-scoped port for the accepted Entity Model. */
import type { AcceptEntityIdentity, EntityModel, EntityRevision } from '@dvt/contracts';
import type { WorkspaceScope } from './sessionContext';

export interface EntityModelPort {
  get(scope: WorkspaceScope, signal: AbortSignal): Promise<EntityModel>;
  accept(scope: WorkspaceScope, command: AcceptEntityIdentity): Promise<EntityRevision>;
}

export class EntityFailure extends Error {
  public constructor(public readonly reason: 'denied' | 'conflict' | 'invalid' | 'unavailable') {
    super(reason);
  }
}
