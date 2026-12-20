/** Persist typed, content-checked planner receipts in Raven's database. */
import {
  CANVAS_POSTGRES_PLAN_HISTORY_LIMIT,
  CanvasPostgresPlanEvidenceSchema,
  type CanvasPostgresPlanEvidence,
} from '@dvt/contracts';
import type { Pool } from 'pg';

import {
  CanvasPlanUnavailable,
  type ICanvasPostgresPlanStore,
  type StoredCanvasPlan,
} from '../../application/ports/canvasPostgresPlanStore.js';

import { PostgresCanvasEvidenceStore } from './PostgresCanvasEvidenceStore.js';

export class PostgresCanvasPlanStore
  extends PostgresCanvasEvidenceStore<CanvasPostgresPlanEvidence>
  implements ICanvasPostgresPlanStore
{
  constructor(pool: Pool, schema: string) {
    super(pool, schema, {
      table: 'canvas_postgres_plans',
      index: 'canvas_postgres_plan_history',
      limit: CANVAS_POSTGRES_PLAN_HISTORY_LIMIT,
      parse: (input) => CanvasPostgresPlanEvidenceSchema.parse(input),
      id: (value) => value.requestId,
    });
  }

  async append(record: StoredCanvasPlan): Promise<StoredCanvasPlan> {
    const { scope, requestId } = record.evidence;
    const winner = (await this.insert(record)) ?? (await this.find(scope, requestId));
    if (!winner) throw new CanvasPlanUnavailable('history_unavailable');
    return winner;
  }
}
