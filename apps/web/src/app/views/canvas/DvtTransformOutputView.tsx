/** Owned concern: open authorized model SQL and keep the canonical Substrait view available. */
import { useEffect, useState, type ChangeEvent } from 'react';

import { inspectorVisualClasses } from '../../components/inspector/inspectorVisualTokens';
import { MonacoCodeViewer } from '../../components/monaco/MonacoCodeViewer';
import { monacoVisualClasses } from '../../components/monaco/monacoVisualTokens';
import { cn } from '../../components/ui/utils';
import type { CanvasViewCopy } from './canvasCopy.types';
import type { DvtSubstraitTransformOutputProjectionArgs } from './canvasDvtSubstraitOutputProjection';
import { useCanvasTransformSqlOutput } from './useCanvasTransformSqlOutput';
import { ProjectedModelPublication } from './CanvasDbtPublication';
import { CanvasSqlOutputViewer } from './CanvasSqlPresentationResult';

type TransformOutputViewId = 'substrait' | 'postgres-sql';

export type DvtTransformOutputViewProps = DvtSubstraitTransformOutputProjectionArgs &
  Readonly<{
    canonicalContent: string;
    copy: Pick<
      CanvasViewCopy,
      | 'inspectorTransformOutputViewLabel'
      | 'inspectorTransformOutputSubstraitLabel'
      | 'inspectorTransformOutputPostgresSqlLabel'
      | 'inspectorTransformOutputLoadingMessage'
      | 'inspectorTransformOutputErrorMessage'
    >;
  }>;

export function DvtTransformOutputView({
  canonicalContent,
  copy,
  ...input
}: DvtTransformOutputViewProps): JSX.Element {
  const { derivedSql, selectedView, selectOutputView } = useTransformOutputSelection(input);
  return (
    <div
      data-slot="dvt-transform-output-view"
      className={cn('flex min-h-0 flex-1 flex-col gap-2', inspectorVisualClasses.inspectorForm)}
    >
      <label className="flex min-w-0 shrink-0 items-center gap-2 text-xs text-(--text-muted)">
        <span
          className="max-w-[45%] shrink-0 truncate"
          title={copy.inspectorTransformOutputViewLabel}
        >
          {copy.inspectorTransformOutputViewLabel}
        </span>
        <select
          data-slot="dvt-transform-output-view-selector"
          className={cn(inspectorVisualClasses.inspectorSelectInput, 'min-w-0 flex-1 px-2')}
          value={selectedView}
          onChange={selectOutputView}
        >
          <option value="postgres-sql">{copy.inspectorTransformOutputPostgresSqlLabel}</option>
          <option value="substrait">{copy.inspectorTransformOutputSubstraitLabel}</option>
        </select>
      </label>

      {selectedView === 'postgres-sql' && <ProjectedModelPublication projection={derivedSql} />}
      <DvtTransformOutputContent
        view={selectedView}
        derivedSql={derivedSql}
        canonicalContent={canonicalContent}
        copy={copy}
      />
    </div>
  );
}

function useTransformOutputSelection(input: DvtSubstraitTransformOutputProjectionArgs) {
  const [activeView, setActiveView] = useState<TransformOutputViewId>(
    input.codeProjection == null ? 'substrait' : 'postgres-sql'
  );
  const { state: derivedSql, isCurrent, request } = useCanvasTransformSqlOutput(input);
  const idle = derivedSql.status === 'idle';
  const pending = isCurrent && derivedSql.status === 'loading';
  useEffect(() => {
    if (idle && activeView === 'postgres-sql') request();
  }, [activeView, idle, request]);

  function selectOutputView(event: ChangeEvent<HTMLSelectElement>): void {
    const nextView = event.currentTarget.value as TransformOutputViewId;
    setActiveView(nextView);
    if (nextView === 'postgres-sql' && !pending) request();
  }

  return {
    selectedView: isCurrent || idle ? activeView : 'substrait',
    derivedSql,
    selectOutputView,
  };
}

function DvtTransformOutputContent({
  view,
  derivedSql,
  canonicalContent,
  copy,
}: Readonly<{
  view: TransformOutputViewId;
  derivedSql: ReturnType<typeof useCanvasTransformSqlOutput>['state'];
  canonicalContent: string;
  copy: DvtTransformOutputViewProps['copy'];
}>): JSX.Element {
  if (view === 'substrait')
    return (
      <MonacoCodeViewer
        ariaLabel={copy.inspectorTransformOutputSubstraitLabel}
        language="json"
        loadingLabel={copy.inspectorTransformOutputSubstraitLabel}
        containerClassName={cn(monacoVisualClasses.surface, monacoVisualClasses.flexFill)}
        value={canonicalContent}
      />
    );
  if (derivedSql.status === 'ready')
    return (
      <CanvasSqlOutputViewer
        result={derivedSql.result}
        plans={derivedSql.plans}
        label={copy.inspectorTransformOutputPostgresSqlLabel}
        fill
      />
    );
  const failed = derivedSql.status === 'error';
  return (
    <p
      role={failed ? 'alert' : 'status'}
      className={
        failed ? inspectorVisualClasses.inspectorErrorText : inspectorVisualClasses.inspectorMuted
      }
    >
      {failed
        ? copy.inspectorTransformOutputErrorMessage
        : copy.inspectorTransformOutputLoadingMessage}
    </p>
  );
}
