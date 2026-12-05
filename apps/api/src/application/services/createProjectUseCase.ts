/**
 * Owned concern: execute the authenticated CreateProject command.
 */
import { TenantId, type AuthenticatedPrincipal } from '../../domain/auth/types.js';
import { AUTHORIZATION_ACTION_NAME, type IAccessDecisionService } from '../ports/accessDecision.js';
import type {
  CreateProjectCommand,
  CreateProjectOutcome,
  IProjectOnboardingRepository,
} from '../ports/projectOnboarding.js';

import { PROJECT_ONBOARDING_POLICY } from './projectOnboardingPolicy.js';

export class CreateProjectUseCase {
  public constructor(
    private readonly repository: IProjectOnboardingRepository,
    private readonly accessDecisions: Pick<IAccessDecisionService, 'decide' | 'decideFromSnapshot'>
  ) {}

  public async execute(
    principal: AuthenticatedPrincipal,
    command: CreateProjectCommand
  ): Promise<CreateProjectOutcome> {
    const requestedScope = {
      resource: 'tenant',
      tenantId: TenantId.unsafe(command.tenantId),
      action: PROJECT_ONBOARDING_POLICY.createAction,
    } as const;
    const decision = await this.accessDecisions.decide(principal, requestedScope);
    if (!decision.ok) {
      return {
        kind:
          decision.reason === 'TENANT_NOT_GRANTED' ||
          decision.reason === 'TOKEN_ASSERTION_CONFLICT' ||
          decision.reason === 'PRINCIPAL_SUSPENDED'
            ? 'tenant_not_granted'
            : 'action_not_granted',
      };
    }

    return this.repository.createProject(
      {
        ...command,
        principal,
        defaultEnvironmentId:
          command.initialEnvironmentId ?? PROJECT_ONBOARDING_POLICY.defaultEnvironmentId,
        creatorProjectActions: [
          ...PROJECT_ONBOARDING_POLICY.creatorWorkspaceActions,
          AUTHORIZATION_ACTION_NAME.projectUpdate,
        ],
        creatorWorkspaceActions: PROJECT_ONBOARDING_POLICY.creatorWorkspaceActions,
      },
      (effectiveAccess) =>
        this.accessDecisions.decideFromSnapshot(principal, effectiveAccess, requestedScope).ok
    );
  }
}
