/** Only a reservation can start a measurement. Terminal results and earlier attempts are immutable. */
import {
  CanvasPostgresExperimentSchema,
  POSTGRES_EXPERIMENT_HISTORY_LIMIT,
  type CanvasPostgresExperiment,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';
import type { Pool } from 'pg';

import {
  ExperimentUnavailable,
  type ICanvasExperimentStore,
  type StoredExperiment,
} from '../../../application/ports/canvasPostgresExperiment.js';
import { PostgresCanvasEvidenceStore } from '../PostgresCanvasEvidenceStore.js';

function prefix(record: CanvasPostgresExperiment, previous: CanvasPostgresExperiment): string {
  const {
    status: _status,
    endedAt: _ended,
    elapsedMs: _elapsed,
    attempts,
    observation,
    ...identity
  } = record;
  return jcsCanonicalize([
    identity,
    previous.observation ? observation : null,
    attempts.slice(0, previous.attempts.length),
  ]);
}

export class PostgresCanvasExperimentStore
  extends PostgresCanvasEvidenceStore<CanvasPostgresExperiment>
  implements ICanvasExperimentStore
{
  constructor(pool: Pool, schema: string) {
    super(pool, schema, {
      table: 'canvas_postgres_experiments',
      index: 'canvas_postgres_experiment_history',
      limit: POSTGRES_EXPERIMENT_HISTORY_LIMIT,
      parse: (input) => CanvasPostgresExperimentSchema.parse(input),
      id: (value) => value.request.requestId,
    });
  }

  async reserve(record: StoredExperiment): Promise<boolean> {
    if (record.evidence.status !== 'reserved')
      throw new ExperimentUnavailable('storage_unavailable');
    return (await this.insert(record)) !== null;
  }

  async advance(previous: StoredExperiment, next: CanvasPostgresExperiment): Promise<void> {
    const before = previous.evidence;
    if (before.endedAt || next.status === 'reserved')
      throw new ExperimentUnavailable('storage_unavailable');
    if (prefix(next, before) !== prefix(before, before))
      throw new ExperimentUnavailable('storage_unavailable');
    await this.replace(previous, next);
  }
}
