import { DbtSelectedModelDataSampleSchema, type DbtSelectedModelDataSample } from '@dvt/contracts';

import { CanvasModelSqlUnavailableError } from '../ports/canvasModelSql.js';
import type { ICanvasTransformDataSampleProbe } from '../ports/canvasTransformDataSample.js';
import { DbtProjectImportProjectionError } from '../ports/dbtProjectImport.js';

import { compileDbtFileModels, readCompiledDbtModel } from './dbtFileModelCompilation.js';
import type { ResolveSelectedDbtModelAnalysisInput } from './selectedDbtModelAnalysisResolver.js';
import { assertProjectRevision } from './selectedDbtModelExecutionSql.js';

export class PreviewSelectedDbtRows {
  public constructor(
    private readonly compilation: Parameters<typeof compileDbtFileModels>[0],
    private readonly probe: ICanvasTransformDataSampleProbe
  ) {}

  public async execute(
    input: ResolveSelectedDbtModelAnalysisInput,
    expectedRevision: string,
    limit: number
  ): Promise<DbtSelectedModelDataSample> {
    try {
      return await this.sample(input, expectedRevision, limit);
    } catch (error) {
      if (error instanceof CanvasModelSqlUnavailableError) throw error;
      if (error instanceof DbtProjectImportProjectionError)
        throw new CanvasModelSqlUnavailableError('stale_context');
      throw new CanvasModelSqlUnavailableError('input_unavailable');
    }
  }

  private async sample(
    { scope, canvasId, selectedUniqueId }: ResolveSelectedDbtModelAnalysisInput,
    expectedRevision: string,
    limit: number
  ): Promise<DbtSelectedModelDataSample> {
    const { analysis, verifiedTarget, projection } = await compileDbtFileModels(
      this.compilation,
      scope,
      canvasId,
      [selectedUniqueId]
    );
    assertProjectRevision(projection.projectRevision.contentSetSha256, expectedRevision);
    if (verifiedTarget == null) throw new CanvasModelSqlUnavailableError('input_unavailable');
    const parsed = await readCompiledDbtModel(analysis, selectedUniqueId);
    const { queriedAt, navigation, ...result } = await this.probe.previewTransformRows({
      type: 'postgres',
      database: verifiedTarget.database,
      credentialRef: verifiedTarget.credentialRef,
      sql: parsed.canonicalSql,
      limit,
    });
    return DbtSelectedModelDataSampleSchema.parse({
      ...result,
      limit,
      compiledAnalysisSha256: projection.analysisSha256,
      provenance: { mode: 'live', sourceRefs: [], queriedAt, navigation, limit },
    });
  }
}
