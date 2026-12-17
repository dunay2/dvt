/** Authorize the Entity Model query and identity acceptance against workspace authoring rights. */
import type { AcceptEntityIdentity, EntityModel, EntityRevision } from '@dvt/contracts';

import type { IEntityModelStore } from '../ports/entityModel.js';
import type { WorkspaceGraphDraftDecisionContext } from '../ports/workspaceGraphDraft.js';

import { entitySources, hasEntityMapping } from './entitySources.js';
import type { GetWorkspaceGraphDraftUseCase } from './getWorkspaceGraphDraftUseCase.js';

export class EntityModelService {
  public constructor(
    private readonly store: IEntityModelStore,
    private readonly graph: Pick<GetWorkspaceGraphDraftUseCase, 'execute'>
  ) {}

  public async get(access: WorkspaceGraphDraftDecisionContext): Promise<EntityModel | null> {
    if (!access.capability.canRead || !access.principal) return null;
    const [entities, { response }] = await Promise.all([
      this.store.list(access.scope),
      this.graph.execute(access),
    ]);
    const sources = response.kind === 'ok' ? entitySources(response.record.draft) : [];
    return { canWrite: access.capability.canWrite, entities, sources };
  }

  public async accept(
    access: WorkspaceGraphDraftDecisionContext,
    command: AcceptEntityIdentity
  ): Promise<EntityRevision | 'forbidden' | null> {
    if (!access.capability.canWrite) return 'forbidden';
    if (!access.capability.canRead || !access.principal) return 'forbidden';
    const revision = await this.sourceRevision(access, command);
    return this.store.accept(access.scope, access.principal.principalId, command, revision);
  }

  private async sourceRevision(
    access: WorkspaceGraphDraftDecisionContext,
    command: AcceptEntityIdentity
  ) {
    if (!command.definition.source) return;
    const { response } = await this.graph.execute(access);
    if (response.kind !== 'ok') return;
    if (hasEntityMapping(command.definition, entitySources(response.record.draft)))
      return response.record.revision;
  }
}
