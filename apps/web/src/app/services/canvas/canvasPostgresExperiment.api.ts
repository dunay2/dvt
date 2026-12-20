/** Map HTTP failures and discard results outside the requested revision, SQL or grant. */
import {
  CanvasPostgresExperimentSubjectSchema,
  CanvasPostgresExperimentSchema,
  CanvasPostgresExperimentHistorySchema,
  MeasureCanvasPostgresVariantsSchema,
  type CanvasPostgresExperiment,
  type CanvasPostgresExperimentHistory,
  type CanvasPostgresExperimentSubject,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import {
  CanvasExperimentError,
  type ICanvasExperimentPort,
} from '../../ports/canvasPostgresExperiment';
import { extractHttpErrorReason, extractHttpStatusCode } from '../api/classifyHttpError';
import type { ApiClient } from '../api/createApiClient';
import { readWorkspaceGraphDraftScope } from '../workspace/workspaceGraphDraftHttp';

import { transformSqlPath } from './canvasPostgresPlan.api';

function failure(error: unknown): CanvasExperimentError {
  const reason = extractHttpErrorReason(error);
  if (reason === 'postgres_experiment_variant_unavailable')
    return new CanvasExperimentError('unsupported');
  if (reason === 'postgres_experiment_artifact_unavailable')
    return new CanvasExperimentError('artifact');
  const status = extractHttpStatusCode(error);
  if (status === 401 || status === 403) return new CanvasExperimentError('denied');
  return new CanvasExperimentError(status === 409 ? 'stale' : 'unavailable');
}

function route(input: CanvasPostgresExperimentSubject) {
  const subject = CanvasPostgresExperimentSubjectSchema.parse(input);
  const scope = readWorkspaceGraphDraftScope();
  const { canvasId, transformNodeId, ...selection } = subject;
  const path = transformSqlPath({ canvasId, transformNodeId }) + '/experiments?';
  function verify(items: readonly CanvasPostgresExperiment[]): void {
    if (jcsCanonicalize(scope) !== jcsCanonicalize(readWorkspaceGraphDraftScope()))
      throw new CanvasExperimentError('stale');
    const expected = jcsCanonicalize([scope, subject]);
    for (const entry of items) {
      if (jcsCanonicalize([entry.scope, entry.request.subject]) !== expected)
        throw new CanvasExperimentError('stale');
    }
  }
  return {
    verify,
    selection,
    write: path + new URLSearchParams(scope),
    read: path + new URLSearchParams({ ...scope, ...selection }),
  };
}

function verifyStatements({ experiments, statements }: CanvasPostgresExperimentHistory): void {
  if (!experiments.length) return;
  if (!statements) throw new CanvasExperimentError('artifact');
  for (const key of ['A', 'B'] as const) {
    const digest = sha256HexUtf8(statements[key]);
    if (experiments.some((row) => digest !== row.variants[key].statement.sha256))
      throw new CanvasExperimentError('artifact');
  }
}
export function createApiPostgresExperimentPort(client: ApiClient): ICanvasExperimentPort {
  return {
    async list(input) {
      const target = route(input);
      const data = await client.getJson(target.read).catch((error) => {
        throw failure(error);
      });
      const result = CanvasPostgresExperimentHistorySchema.parse(data);
      target.verify(result.experiments);
      verifyStatements(result);
      return result;
    },
    async measure(input) {
      const request = MeasureCanvasPostgresVariantsSchema.parse(input);
      const { subject, ...options } = request;
      const target = route(subject);
      const data = await client
        .postJson(target.write, { subject: target.selection, ...options })
        .catch((error) => {
          throw failure(error);
        });
      const result = CanvasPostgresExperimentSchema.parse(data);
      target.verify([result]);
      if (jcsCanonicalize(result.request) !== jcsCanonicalize(request))
        throw new CanvasExperimentError('stale');
      return result;
    },
  };
}
