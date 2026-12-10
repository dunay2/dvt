/** Publish the active SQL execution receipt in the existing Model data drawer. */
import { createPortal } from 'react-dom';
import type { ApplicationLanguage } from '../../../stores/applicationLanguageStore';
import { resolveSqlWorksheetCopy } from '../../sql/sqlWorksheetCopy';
import { SqlWorksheetExecutionDetails } from '../../sql/SqlWorksheetExecutionDetails';
import { SqlWorksheetResults } from '../../sql/SqlWorksheetResults';
import { CanvasModelDataPanel } from '../CanvasModelDataPanel';
import { resolveCanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';
import { resolveModelSqlCopy } from './modelSqlCopy';
import type { useCanvasModelSql } from './useCanvasModelSql';

export function CanvasModelSqlData({
  host,
  active,
  ownsData,
  nodeName,
  model,
  ready,
  language,
}: Readonly<{
  host?: HTMLDivElement | null;
  active: boolean;
  ownsData: boolean;
  nodeName: string;
  model: Pick<ReturnType<typeof useCanvasModelSql>, 'state' | 'pending' | 'staleData' | 'execute'>;
  ready: boolean;
  language: ApplicationLanguage;
}>): React.ReactPortal | null {
  if (host == null || !active || !ownsData) return null;
  const result = model.state.data?.result;
  const loading = model.pending === 'execute';
  const stale = model.staleData || model.state.failure != null;
  if (result?.schemaVersion === 'workspace-sql-execution-response.v1') {
    const copy = resolveSqlWorksheetCopy(language);
    return createPortal(
      <SqlWorksheetResults
        execution={result.execution}
        result={result.result ?? null}
        busy={loading}
        stale={stale}
        failure={null}
        copy={copy}
        executionDetails={
          <SqlWorksheetExecutionDetails
            key={result.execution.executionId}
            execution={result.execution}
            hasResult={result.result != null}
            copy={copy}
            locale={language}
          />
        }
      />,
      host
    );
  }

  const copy = resolveModelSqlCopy(language);
  return createPortal(
    <CanvasModelDataPanel
      compact
      nodeName={`${nodeName} · ${copy.data}`}
      copy={{
        ...resolveCanvasSemanticEditorCopy(language),
        previewHint: copy.dataHint,
        stale: copy.staleDataTitle,
        staleHint: copy.staleData,
      }}
      data={{
        sample: result?.sample ?? null,
        loading,
        error: null,
        available: ready && model.pending == null,
        stale,
      }}
      actions={{
        load: async () => {
          await model.execute();
        },
      }}
    />,
    host
  );
}
