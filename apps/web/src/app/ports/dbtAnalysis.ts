/** Read SQL compiled from a saved analysis without acquiring plan or run capabilities. */
import type { CompiledDbtAnalysis, DbtCompileAnalysisRequest } from '@dvt/contracts';

export type DbtAnalysisRead =
  | Readonly<{ status: 'compiled'; result: CompiledDbtAnalysis }>
  | Readonly<{ status: 'invalid' | 'denied' | 'stale' | 'unavailable' }>;

export interface IDbtAnalysisQueryPort {
  compile(request: DbtCompileAnalysisRequest): Promise<DbtAnalysisRead>;
}
