/** A sample is private to the original attempt and the currently authorized connection. */
import {
  dbtSampleBindingHash,
  DbtSampleIdentitySchema,
  StoredDbtTestFailureSampleSchema,
  type DbtTestFailureSample,
  type StoredDbtStepEvidence,
  type StoredDbtTestFailureSample,
} from '@dvt/contracts';

import { AUTHORIZATION_ACTION } from '../ports/accessDecision.js';
import type {
  DbtEvidenceAccess,
  DbtEvidenceQuery,
  DbtSampleAccess,
  IDbtStepEvidenceReader,
  IReadDbtTestFailureSample,
} from '../ports/dbtStepEvidence.js';
import type { IWarehouseConnectionCatalog } from '../ports/warehouseSourceImport.js';

import type { ReadDbtStepEvidence } from './readDbtStepEvidence.js';

function sameApplicant(logs: DbtEvidenceAccess, data: DbtSampleAccess): boolean {
  const { principal: a } = logs;
  const { principal: b } = data;
  return (
    logs.requestId === data.requestId &&
    a.principalId === b.principalId &&
    a.issuer === b.issuer &&
    a.subjectId === b.subjectId
  );
}
function authorizedTogether(logs: DbtEvidenceAccess, data: DbtSampleAccess): boolean {
  if (
    logs.action.name !== AUTHORIZATION_ACTION.runLogsView.name ||
    data.action.name !== AUTHORIZATION_ACTION.workspaceSourceImportView.name
  )
    return false;
  const a = logs.scope,
    b = data.scope;
  if (a.resource !== 'environment' || b.resource !== 'environment') return false;
  return (
    sameApplicant(logs, data) &&
    a.tenantId.value === b.tenantId.value &&
    a.projectId.value === b.projectId.value &&
    a.environmentId.value === b.environmentId.value
  );
}
function isFailedTest(evidence: StoredDbtStepEvidence): boolean {
  return (
    evidence.failureSampleAvailable === true &&
    evidence.command === 'test' &&
    evidence.outcome === 'FAILED' &&
    evidence.observations.result?.status === 'fail'
  );
}
function sameAttempt(evidence: StoredDbtStepEvidence, stored: StoredDbtTestFailureSample): boolean {
  return (
    stored.sample.invocationId === evidence.observations.invocationId &&
    DbtSampleIdentitySchema.keyof().options.every((key) => stored.identity[key] === evidence[key])
  );
}
export class ReadDbtTestFailureSample implements IReadDbtTestFailureSample {
  constructor(
    private readonly diagnostics: Pick<ReadDbtStepEvidence, 'readStored'>,
    private readonly artifacts: IDbtStepEvidenceReader | undefined,
    private readonly catalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>
  ) {}
  async execute(
    query: DbtEvidenceQuery,
    logs: DbtEvidenceAccess,
    data: DbtSampleAccess
  ): Promise<DbtTestFailureSample | null> {
    if (!this.artifacts || !authorizedTogether(logs, data)) return null;
    const evidence = await this.diagnostics.readStored(query, logs);
    if (!evidence?.failureSampleRef || !isFailedTest(evidence)) return null;
    try {
      const value = await this.artifacts.read(evidence.tenantId, evidence.failureSampleRef);
      const stored = StoredDbtTestFailureSampleSchema.parse(value);
      if (!sameAttempt(evidence, stored)) return null;
      return (await this.connectionMatches(stored)) ? stored.sample : null;
    } catch {
      return null;
    }
  }
  private async connectionMatches(stored: StoredDbtTestFailureSample): Promise<boolean> {
    const { tenantId, projectId, environmentId } = stored.identity;
    const { connectionId, bindingSha256 } = stored;
    const connection = await this.catalog.getConnection(
      { tenantId, projectId, environmentId },
      connectionId
    );
    if (connection.type !== 'postgres' || connection.id !== connectionId) return false;
    if (!connection.credentialRef) return false;
    return (
      dbtSampleBindingHash({
        connectionId,
        credentialRef: connection.credentialRef,
        database: connection.database,
      }) === bindingSha256
    );
  }
}
