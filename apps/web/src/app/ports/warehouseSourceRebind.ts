/** Existing graph command, guarded by the revision shown in the confirmation. */
import type { RebindWarehouseSourceRequest, RebindWarehouseSourceResult } from '@dvt/contracts';
import type { WorkspaceScope } from './sessionContext';

export type SourceRebindCommand = Readonly<{
  scope: Pick<WorkspaceScope, 'tenantId' | 'projectId' | 'environmentId'>;
  nodeId: string;
  expectedRevision: string;
  body: RebindWarehouseSourceRequest;
}>;

export type SourceRebindOutcome =
  | { kind: 'saved'; receipt: RebindWarehouseSourceResult }
  | { kind: 'unknown' | 'denied' | 'stale' | 'missing' | 'conflict' | 'incompatible' };
export type RebindWarehouseSource = (input: SourceRebindCommand) => Promise<SourceRebindOutcome>;
