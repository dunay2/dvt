/** Admit environment creation through the existing project administration permissions. */
import type { AuthenticatedPrincipal } from '../../domain/auth/types.js';
import type { IAccessDecisionService } from '../ports/accessDecision.js';
import type {
  CreateProjectEnvironmentCommand,
  CreateProjectEnvironmentOutcome,
  IProjectOnboardingRepository,
} from '../ports/projectOnboarding.js';

import { projectUpdateScope } from './projectOnboardingPolicy.js';

export class CreateProjectEnvironmentUseCase {
  public constructor(
    private readonly repository: Pick<IProjectOnboardingRepository, 'createEnvironment'>,
    private readonly accessDecisions: Pick<IAccessDecisionService, 'decide' | 'decideFromSnapshot'>
  ) {}

  public async execute(
    principal: AuthenticatedPrincipal,
    command: CreateProjectEnvironmentCommand
  ): Promise<CreateProjectEnvironmentOutcome> {
    const scope = projectUpdateScope(command);
    if (!(await this.accessDecisions.decide(principal, scope)).ok) return { kind: 'forbidden' };
    return this.repository.createEnvironment(
      { ...command, principal },
      (grants) => this.accessDecisions.decideFromSnapshot(principal, grants, scope).ok
    );
  }
}
