/** Verify the returned artifact belongs to the selected model and requested projection. */
import type {
  DbtSelectedModelAnalysis,
  DbtSelectedModelExecutionSqlSelection,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

import type { DbtSelectedModelAnalysisTarget } from '../../ports/dbtSelectedModelAnalysis';

export function assertSelectedAnalysis(
  analysis: DbtSelectedModelAnalysis,
  binding: DbtSelectedModelAnalysisTarget,
  selectedUniqueId: string
): void {
  const authority = analysis.authorityBinding.authority;
  if (authority.kind !== 'dbt-project-files')
    throw new Error('AnalyzeSelectedDbtModel returned different authority or model.');
  const facts = [
    [analysis.authorityBinding.canvasId, binding.canvasId],
    [analysis.selectedUniqueId, selectedUniqueId],
  ];
  if (binding.authority != null) facts.push([authority.projectRoot, binding.authority.projectRoot]);
  if (facts.some(([actual, expected]) => actual !== expected))
    throw new Error(
      'AnalyzeSelectedDbtModel returned analysis for a different authority or model.'
    );
}

export function assertSelectedSqlReceipt(
  analysis: DbtSelectedModelAnalysis,
  selection: DbtSelectedModelExecutionSqlSelection | undefined
): void {
  if (selection == null) return;
  if (selection.previewLimit != null) {
    assertSelectedRows(analysis, selection);
    return;
  }
  const sql = analysis.executionSql;
  if (sql == null)
    throw new Error('AnalyzeSelectedDbtModel did not return requested executable SQL.');
  const facts = [[sql.sqlSha256, sha256HexUtf8(sql.sql)]];
  if (selection.expectedProjectRevision != null)
    facts.push([sql.projectRevisionSha256, selection.expectedProjectRevision]);
  if (facts.some(([actual, expected]) => actual !== expected))
    throw new Error('AnalyzeSelectedDbtModel returned a changed executable SQL observation.');
}

function assertSelectedRows(
  analysis: DbtSelectedModelAnalysis,
  selection: DbtSelectedModelExecutionSqlSelection
): void {
  if (selection.previewLimit !== analysis.preview?.limit)
    throw new Error('AnalyzeSelectedDbtModel returned a different row preview limit.');
  const revision = selection.expectedProjectRevision;
  if (revision != null && revision !== analysis.projectRevision.contentSetSha256)
    throw new Error('AnalyzeSelectedDbtModel returned a changed row preview revision.');
}
