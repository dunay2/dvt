/** Record each successful attempt before another can start. Failures close the same identity. */
import { performance } from 'node:perf_hooks';

import {
  asSha256HexString,
  CanvasPostgresExperimentSchema,
  type CanvasPostgresExperiment,
  type PostgresExperimentAttempt,
  type PostgresExperimentSnapshot,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import {
  ExperimentUnavailable,
  type ICanvasExperimentStore,
  type IPreviewMeasurementObserver,
  type StoredExperiment,
} from '../../ports/canvasPostgresExperiment.js';

import { estimatePreview, timedPreviews } from './statistics.js';

function contextKey(
  { bindingSha256, evidence }: StoredExperiment,
  snapshot: PostgresExperimentSnapshot
): string {
  const { version, sourcesSha256, settingsSha256, orderChecked } = snapshot;
  const {
    parametersSha256,
    variants,
    rule,
    profile,
    instrumentation,
    statementTimeoutMs,
    budgetMs,
  } = evidence;
  return sha256HexUtf8(
    jcsCanonicalize({
      bindingSha256,
      parametersSha256,
      variants,
      rule,
      profile,
      instrumentation,
      statementTimeoutMs,
      budgetMs,
      version,
      sourcesSha256,
      settingsSha256,
      orderChecked,
    })
  );
}

export class ExperimentJournal implements IPreviewMeasurementObserver {
  constructor(
    private readonly store: ICanvasExperimentStore,
    private current: StoredExperiment,
    private readonly start: number,
    private readonly prior: readonly CanvasPostgresExperiment[]
  ) {}

  async observe(snapshot: PostgresExperimentSnapshot): Promise<void> {
    const contextSha256 = asSha256HexString(contextKey(this.current, snapshot));
    const { targetVolume } = this.current.evidence.request;
    const forecast =
      targetVolume === undefined
        ? undefined
        : estimatePreview(timedPreviews(this.prior), contextSha256, targetVolume);
    const observation = { snapshot, contextSha256, ...(forecast ? { forecast } : {}) };
    if (snapshot.equivalence !== 'equal') {
      await this.end('different', { observation });
      return;
    }
    await this.advance({ ...this.current.evidence, observation, status: 'measuring' });
  }

  async record(attempt: PostgresExperimentAttempt): Promise<void> {
    const { evidence } = this.current;
    const attempts = [...evidence.attempts, attempt];
    if (attempt.status !== 'ok') {
      await this.end(attempt.status, { attempts });
      return;
    }
    await this.advance({ ...evidence, attempts });
  }

  async finish(
    status: 'completed' | 'different' | 'timeout' | 'failed'
  ): Promise<CanvasPostgresExperiment> {
    if (!this.current.evidence.endedAt) await this.end(status, {});
    return this.current.evidence;
  }

  private async end(
    status: CanvasPostgresExperiment['status'],
    facts: Partial<Pick<CanvasPostgresExperiment, 'observation' | 'attempts'>>
  ): Promise<void> {
    await this.advance({
      ...this.current.evidence,
      ...facts,
      status,
      endedAt: new Date().toISOString(),
      elapsedMs: performance.now() - this.start,
    });
  }

  private async advance(value: CanvasPostgresExperiment): Promise<void> {
    const next = CanvasPostgresExperimentSchema.parse(value);
    try {
      await this.store.advance(this.current, next);
    } catch {
      throw new ExperimentUnavailable('storage_unavailable');
    }
    this.current = { bindingSha256: this.current.bindingSha256, evidence: next };
  }
}
