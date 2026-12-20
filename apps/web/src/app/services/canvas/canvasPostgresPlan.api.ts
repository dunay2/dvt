/** Encode scoped plan identities and reject any receipt from another projection or workspace. */
import {
  CanvasPostgresPlanSubjectSchema,
  CanvasPostgresPlanEvidenceSchema,
  CanvasPostgresPlanHistorySchema,
  RecordCanvasPostgresPlanSchema,
  type CanvasPostgresPlanEvidence,
  type CanvasPostgresPlanSubject,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';
import {
  CanvasTransformSqlQueryError,
  type ICanvasPostgresPlanPort,
} from '../../ports/canvasTransformSql';
import type { ApiClient } from '../api/createApiClient';
import { readWorkspaceGraphDraftScope } from '../workspace/workspaceGraphDraftHttp';

type Scope = ReturnType<typeof readWorkspaceGraphDraftScope>;
type Path = Pick<CanvasPostgresPlanSubject, 'canvasId' | 'transformNodeId'>;

export function transformSqlPath({ canvasId, transformNodeId }: Path): string {
  return `/workspace/graph/canvases/${encodeURIComponent(canvasId)}/transforms/${encodeURIComponent(transformNodeId)}/sql`;
}

function verify(
  scope: Scope,
  subject: CanvasPostgresPlanSubject,
  rows: readonly CanvasPostgresPlanEvidence[]
): void {
  const expected = jcsCanonicalize({ scope, subject });
  if (jcsCanonicalize(scope) !== jcsCanonicalize(readWorkspaceGraphDraftScope()))
    throw new CanvasTransformSqlQueryError();
  if (rows.some((row) => jcsCanonicalize({ scope: row.scope, subject: row.subject }) !== expected))
    throw new CanvasTransformSqlQueryError();
}

export function createApiCanvasPostgresPlanPort(client: ApiClient): ICanvasPostgresPlanPort {
  return {
    async list(input) {
      const subject = CanvasPostgresPlanSubjectSchema.parse(input);
      const { canvasId, transformNodeId, ...selection } = subject;
      const scope = readWorkspaceGraphDraftScope();
      const params = new URLSearchParams(scope);
      for (const [key, value] of Object.entries(selection))
        if (value !== undefined) params.set(key, value);
      const data = await client.getJson(
        `${transformSqlPath({ canvasId, transformNodeId })}/plans?${params}`
      );
      const rows = CanvasPostgresPlanHistorySchema.parse(data);
      verify(scope, subject, rows);
      return rows;
    },
    async record(input) {
      const { requestId, ...subject } = RecordCanvasPostgresPlanSchema.parse(input);
      const { canvasId, transformNodeId, ...selection } = subject;
      const scope = readWorkspaceGraphDraftScope();
      const path = transformSqlPath({ canvasId, transformNodeId });
      const data = await client.postJson(`${path}/plans?${new URLSearchParams(scope)}`, {
        ...selection,
        requestId,
      });
      const receipt = CanvasPostgresPlanEvidenceSchema.parse(data);
      if (receipt.requestId !== requestId) throw new CanvasTransformSqlQueryError();
      verify(scope, subject, [receipt]);
      return receipt;
    },
  };
}
