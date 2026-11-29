/** Authorize project metadata changes against the current grant and its locked revision. */
import type { AuthenticatedPrincipal } from '../../domain/auth/types.js';
import type { IAccessDecisionService } from '../ports/accessDecision.js';
import type {
  IProjectOnboardingRepository,
  UpdateProjectDescriptionCommand,
  UpdateProjectDescriptionOutcome,
} from '../ports/projectOnboarding.js';

import { projectUpdateScope } from './projectOnboardingPolicy.js';

export class UpdateProjectDescriptionUseCase {
  public constructor(
    private readonly repository: Pick<IProjectOnboardingRepository, 'updateProjectDescription'>,
    private readonly accessDecisions: Pick<IAccessDecisionService, 'decide' | 'decideFromSnapshot'>
  ) {}
  public async execute(
    principal: AuthenticatedPrincipal,
    command: UpdateProjectDescriptionCommand
  ): Promise<UpdateProjectDescriptionOutcome> {
    const scope = projectUpdateScope(command);
    if (!(await this.accessDecisions.decide(principal, scope)).ok) return { kind: 'forbidden' };
    return this.repository.updateProjectDescription(
      { ...command, principal },
      (grants) => this.accessDecisions.decideFromSnapshot(principal, grants, scope).ok
    );
  }
}
