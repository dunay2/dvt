/** Owned concern: expose governed dbt YAML description transactions to web orchestration. */
import type {
  ApplyDbtYamlDescriptionEditRequest,
  DbtYamlDescriptionAppliedReceipt,
  DbtYamlDescriptionEditProposal,
  DbtYamlDescriptionRevertedReceipt,
  ProposeDbtYamlDescriptionEditRequest,
  RevertDbtYamlDescriptionEditRequest,
} from '@dvt/contracts';

export type DbtYamlDescriptionEditFailure =
  | 'revision-conflict'
  | 'proposal-conflict'
  | 'idempotency-conflict'
  | 'resource-unavailable'
  | 'resource-unsupported'
  | 'document-invalid'
  | 'authentication-required'
  | 'permission-denied'
  | 'connection-unavailable'
  | 'unknown';

export class DbtYamlDescriptionEditError extends Error {
  constructor(readonly reason: DbtYamlDescriptionEditFailure) {
    super(`dbt YAML description edit failed: ${reason}`);
    this.name = 'DbtYamlDescriptionEditError';
  }
}

/** Expected operation failures reject with a DbtYamlDescriptionEditError. */
export interface IDbtYamlDescriptionEditPort {
  propose(request: ProposeDbtYamlDescriptionEditRequest): Promise<DbtYamlDescriptionEditProposal>;
  apply(request: ApplyDbtYamlDescriptionEditRequest): Promise<DbtYamlDescriptionAppliedReceipt>;
  revert(request: RevertDbtYamlDescriptionEditRequest): Promise<DbtYamlDescriptionRevertedReceipt>;
}
