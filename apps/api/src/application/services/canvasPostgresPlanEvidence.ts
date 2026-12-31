/** Record and recover only immutable EXPLAIN observations for the active authorized SQL. */
import {
  CanvasPostgresPlanEvidenceSchema,
  CanvasPostgresPlanHistorySchema,
  CanvasPostgresPlanSubjectSchema,
  RecordCanvasPostgresPlanSchema,
  type CanvasPostgresPlanEvidence,
  type CanvasPostgresPlanSubject,
  type RecordCanvasPostgresPlanRequest,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import {
  CanvasPlanUnavailable,
  type ICanvasPostgresPlanStore,
  type StoredCanvasPlan,
} from '../ports/canvasPostgresPlanStore.js';

import {
  resolveCanvasPostgresTarget,
  resolveTargetSqlVariant,
  type CanvasPostgresTarget,
  type CanvasPostgresTargetPorts,
} from './resolveCanvasPostgresTarget.js';
import type { ValidatePostgresTransformSqlUseCase } from './validatePostgresTransformSqlUseCase.js';

type Dependencies = CanvasPostgresTargetPorts &
  Readonly<{
    validator: Pick<ValidatePostgresTransformSqlUseCase, 'execute'>;
    store: ICanvasPostgresPlanStore;
  }>;

export class CanvasPostgresPlanEvidenceService {
  constructor(private readonly deps: Dependencies) {}

  async record(
    input: RecordCanvasPostgresPlanRequest,
    context: AuthorizedExecutionContext
  ): Promise<CanvasPostgresPlanEvidence> {
    const { requestId, ...subject } = RecordCanvasPostgresPlanSchema.parse(input);
    const target = await resolveCanvasPostgresTarget(this.deps, subject, context);
    const previous = await this.deps.store.find(target.resolved.scope, requestId);
    if (previous) return receipt(previous, target, requestId);
    const evidence = await this.observe(target, requestId, context);
    const saved = await this.deps.store.append({ bindingSha256: target.bindingSha256, evidence });
    return receipt(saved, target, requestId);
  }

  async list(
    input: CanvasPostgresPlanSubject,
    context: AuthorizedExecutionContext
  ): Promise<readonly CanvasPostgresPlanEvidence[]> {
    const subject = CanvasPostgresPlanSubjectSchema.parse(input);
    const target = await resolveCanvasPostgresTarget(this.deps, subject, context);
    const records = await this.deps.store.list(target.resolved.scope, target.bindingSha256);
    return CanvasPostgresPlanHistorySchema.parse(records.map((record) => receipt(record, target)));
  }

  private async observe(
    target: CanvasPostgresTarget,
    requestId: string,
    context: AuthorizedExecutionContext
  ): Promise<CanvasPostgresPlanEvidence> {
    const { scope, closure, projection } = target.resolved;
    const readable = await resolveTargetSqlVariant(this.deps.presentation, target, context);
    const checked = await this.deps.validator.execute({
      scope,
      connectionRef: closure.connectionRef,
      sql: projection.sql,
      comparison: {
        ...target.binding,
        sources: projection.sourceSchemas.map((source) => source.table),
        ...(readable === undefined ? {} : { sql: readable }),
      },
    });
    if (checked.status !== 'valid' || !checked.observation)
      throw new CanvasPlanUnavailable('planner_unavailable');
    const evidence = CanvasPostgresPlanEvidenceSchema.safeParse({
      schemaVersion: 'canvas-postgres-plan.v1',
      subject: target.subject,
      scope,
      connectionRef: closure.connectionRef,
      requestId,
      explain: 'FORMAT JSON',
      observation: checked.observation,
    });
    if (!evidence.success) throw new CanvasPlanUnavailable('planner_unavailable');
    return evidence.data;
  }
}

function receipt(
  record: StoredCanvasPlan,
  target: CanvasPostgresTarget,
  requestId?: string
): CanvasPostgresPlanEvidence {
  if (record.bindingSha256 !== target.bindingSha256)
    throw new CanvasPlanUnavailable('request_conflict');
  const { evidence } = record;
  if (requestId !== undefined && requestId !== evidence.requestId)
    throw new CanvasPlanUnavailable('history_unavailable');
  const { scope, closure } = target.resolved;
  const expected = [scope, closure.connectionRef, target.subject];
  const actual = [evidence.scope, evidence.connectionRef, evidence.subject];
  if (jcsCanonicalize(expected) !== jcsCanonicalize(actual))
    throw new CanvasPlanUnavailable('history_unavailable');
  return CanvasPostgresPlanEvidenceSchema.parse(evidence);
}
