import type {
  DbtSelectedModelAnalysis,
  DbtSelectedModelExecutionSqlSelection,
} from '@dvt/contracts';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import { CanvasModelSqlUnavailableError } from '../ports/canvasModelSql.js';
import { DbtModelProducerAccessDeniedError } from '../ports/dbtModelProducer.js';

import type { PreviewSelectedDbtRows } from './previewSelectedDbtRows.js';
import type {
  ResolveSelectedDbtModelAnalysisInput,
  SelectedDbtModelAnalysisResolver,
} from './selectedDbtModelAnalysisResolver.js';
import {
  assertProjectRevision,
  assertSelectedSqlScope,
  projectSelectedDbtModelExecutionSql,
  type SelectedDbtModelSqlDependencies,
} from './selectedDbtModelExecutionSql.js';

export type AnalyzeSelectedDbtModelInput = ResolveSelectedDbtModelAnalysisInput &
  Readonly<{ executionSql?: DbtSelectedModelExecutionSqlSelection }>;

export interface IAnalyzeSelectedDbtModelQuery {
  execute(
    input: AnalyzeSelectedDbtModelInput,
    context?: AuthorizedExecutionContext
  ): Promise<DbtSelectedModelAnalysis>;
}

export class AnalyzeSelectedDbtModelQuery implements IAnalyzeSelectedDbtModelQuery {
  public constructor(
    private readonly resolver: Pick<SelectedDbtModelAnalysisResolver, 'resolve'>,
    private readonly sql: SelectedDbtModelSqlDependencies,
    private readonly previewRows?: Pick<PreviewSelectedDbtRows, 'execute'>
  ) {}

  public async execute(
    input: AnalyzeSelectedDbtModelInput,
    context?: AuthorizedExecutionContext
  ): Promise<DbtSelectedModelAnalysis> {
    if (input.executionSql != null && context == null)
      throw new DbtModelProducerAccessDeniedError();
    if (context != null) assertSelectedSqlScope(input, context);
    const resolved = await this.resolver.resolve(input);
    if (input.executionSql == null || context == null) return resolved.selectedAnalysis;
    const limit = input.executionSql.previewLimit;
    if (limit !== undefined) return this.preview(input, resolved.selectedAnalysis, limit);
    const executionSql = await projectSelectedDbtModelExecutionSql(
      this.sql,
      { ...input, executionSql: input.executionSql },
      resolved,
      context
    );
    return { ...resolved.selectedAnalysis, executionSql };
  }

  private async preview(
    input: AnalyzeSelectedDbtModelInput,
    analysis: DbtSelectedModelAnalysis,
    limit: number
  ): Promise<DbtSelectedModelAnalysis> {
    if (analysis.status !== 'ready' || this.previewRows == null)
      throw new CanvasModelSqlUnavailableError('model_unavailable');
    const currentRevision = analysis.projectRevision.contentSetSha256;
    assertProjectRevision(
      currentRevision,
      input.executionSql?.expectedProjectRevision ?? currentRevision
    );
    const preview = await this.previewRows.execute(input, currentRevision, limit);
    return { ...analysis, preview };
  }
}
