import type { DbtProjectAnalysis } from '../../application/ports/dbtProjectAnalysis.js';

import type { DbtCompiledAnalysisCache } from './dbtCompiledAnalysisCache.js';

export type DbtAnalysisReuseDisposition =
  'executed' | 'joined' | 'reused' | 'restored' | 'bypassed';

type AcquiredAnalysis = Readonly<{
  serialized: string;
  disposition: 'executed' | 'restored';
}>;

/** Instance-local, bounded evidence retention; authorization stays with each caller. */
export class DbtAnalysisReuse {
  private readonly completed = new Map<string, string>();
  private readonly pending = new Map<string, Promise<AcquiredAnalysis>>();
  private retainedBytes = 0;

  public constructor(
    private readonly maxEntries = 8,
    private readonly maxBytes = 16_000_000
  ) {
    for (const limit of [maxEntries, maxBytes]) {
      if (!Number.isSafeInteger(limit) || limit < 0) {
        throw new RangeError('dbt analysis reuse limits must be nonnegative safe integers.');
      }
    }
  }

  public async getOrAnalyze(
    key: string,
    analyze: () => Promise<DbtProjectAnalysis>,
    cache?: DbtCompiledAnalysisCache
  ): Promise<Readonly<{ analysis: DbtProjectAnalysis; disposition: DbtAnalysisReuseDisposition }>> {
    const retained = this.completed.get(key);
    if (retained !== undefined) {
      this.completed.delete(key);
      this.completed.set(key, retained);
      return { analysis: JSON.parse(retained) as DbtProjectAnalysis, disposition: 'reused' };
    }
    const pending = this.pending.get(key);
    if (pending !== undefined) {
      return {
        analysis: JSON.parse((await pending).serialized) as DbtProjectAnalysis,
        disposition: 'joined',
      };
    }
    if (this.pending.size >= this.maxEntries) {
      return { analysis: await analyze(), disposition: 'bypassed' };
    }
    const computation = Promise.resolve()
      .then(() => this.acquire(key, analyze, cache))
      .finally(() => {
        this.pending.delete(key);
      });
    this.pending.set(key, computation);
    const { serialized, disposition } = await computation;
    return {
      analysis: JSON.parse(serialized) as DbtProjectAnalysis,
      disposition,
    };
  }

  private async acquire(
    key: string,
    analyze: () => Promise<DbtProjectAnalysis>,
    cache: DbtCompiledAnalysisCache | undefined
  ): Promise<AcquiredAnalysis> {
    const restored = await cache?.read(key);
    if (restored !== undefined && isValidEvidence(restored)) {
      this.retain(key, restored);
      return { serialized: restored, disposition: 'restored' };
    }
    const analysis = await analyze();
    const serialized = JSON.stringify(analysis);
    if (analysis.status === 'valid') {
      this.retain(key, serialized);
      if (cache !== undefined && analysis.resources.some(({ compiledSql }) => compiledSql?.trim()))
        await cache.write({ reuseKey: key, payload: serialized });
    }
    return { serialized, disposition: 'executed' };
  }

  private retain(key: string, serialized: string): void {
    const bytes = Buffer.byteLength(key) + Buffer.byteLength(serialized);
    if (bytes > this.maxBytes) return;
    while (this.completed.size >= this.maxEntries || this.retainedBytes + bytes > this.maxBytes) {
      const oldest = this.completed.entries().next().value;
      if (oldest === undefined) return;
      this.completed.delete(oldest[0]);
      this.retainedBytes -= Buffer.byteLength(oldest[0]) + Buffer.byteLength(oldest[1]);
    }
    this.completed.set(key, serialized);
    this.retainedBytes += bytes;
  }
}

function isValidEvidence(serialized: string): boolean {
  try {
    const analysis = JSON.parse(serialized) as Partial<DbtProjectAnalysis> | null;
    return (
      analysis?.status === 'valid' &&
      typeof analysis.analysisSha256 === 'string' &&
      analysis.projectRevision != null &&
      Array.isArray(analysis.resources) &&
      Array.isArray(analysis.dependencies) &&
      Array.isArray(analysis.diagnostics) &&
      analysis.semanticEvidence != null
    );
  } catch {
    return false;
  }
}
