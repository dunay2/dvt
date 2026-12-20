/** Protected Run event detail contracts. A client cannot supply an artifact location. */
import type { DbtStepEvidence, DbtTestFailureSample } from '@dvt/contracts';

import type { AUTHORIZATION_ACTION } from './accessDecision.js';
import type { AuthorizedExecutionContext } from './auth.js';

export type DbtEvidenceQuery = Readonly<{ runId: string; runSeq: number }>;
export type DbtEvidenceAccess = AuthorizedExecutionContext<typeof AUTHORIZATION_ACTION.runLogsView>;
export interface IReadDbtStepEvidence {
  execute(query: DbtEvidenceQuery, context: DbtEvidenceAccess): Promise<DbtStepEvidence | null>;
}
export type DbtSampleAccess = AuthorizedExecutionContext<
  typeof AUTHORIZATION_ACTION.workspaceSourceImportView
>;
export interface IReadDbtTestFailureSample {
  execute(
    query: DbtEvidenceQuery,
    logs: DbtEvidenceAccess,
    data: DbtSampleAccess
  ): Promise<DbtTestFailureSample | null>;
}
export interface IDbtStepEvidenceReader {
  read(tenantId: string, ref: Readonly<{ sha256: string; sizeBytes: number }>): Promise<unknown>;
}
