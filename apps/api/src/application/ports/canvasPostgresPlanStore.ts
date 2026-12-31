/** Keep the private target binding separate from inspectable PostgreSQL evidence. */
import type { CanvasPostgresPlanEvidence, WorkspaceGraphDraftScope } from '@dvt/contracts';

export type StoredCanvasPlan = Readonly<{
  bindingSha256: string;
  evidence: CanvasPostgresPlanEvidence;
}>;

export interface ICanvasPostgresPlanStore {
  find(scope: WorkspaceGraphDraftScope, requestId: string): Promise<StoredCanvasPlan | null>;
  /** Append once and return the winner when identical request keys race. */
  append(record: StoredCanvasPlan): Promise<StoredCanvasPlan>;
  list(
    scope: WorkspaceGraphDraftScope,
    bindingSha256: string
  ): Promise<readonly StoredCanvasPlan[]>;
}

export class CanvasPlanUnavailable extends Error {
  constructor(
    readonly reason:
      | 'access_denied'
      | 'binding_changed'
      | 'request_conflict'
      | 'planner_unavailable'
      | 'history_unavailable'
  ) {
    super(reason);
    this.name = 'CanvasPlanUnavailable';
  }
}
