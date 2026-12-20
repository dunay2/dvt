/** Protected Run event detail contracts. A client cannot supply an artifact location. */
import type { DbtStepEvidence } from '@dvt/contracts';

import type { AUTHORIZATION_ACTION } from './accessDecision.js';
import type { AuthorizedExecutionContext } from './auth.js';

export type DbtEvidenceQuery = Readonly<{ runId: string; runSeq: number }>;
export type DbtEvidenceAccess = AuthorizedExecutionContext<typeof AUTHORIZATION_ACTION.runLogsView>;
export interface IReadDbtStepEvidence {
  execute(query: DbtEvidenceQuery, context: DbtEvidenceAccess): Promise<DbtStepEvidence | null>;
}
export interface IDbtStepEvidenceReader {
  read(tenantId: string, ref: Readonly<{ sha256: string; sizeBytes: number }>): Promise<unknown>;
}
