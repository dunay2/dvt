/** Present original/derived SQL and the server's actual trace without generating or rewriting SQL. */
import type { TransformSqlProjectionResponse } from '@dvt/contracts';
import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  inspectorVisualClasses,
  inspectorPropertyClasses,
} from '../../components/inspector/inspectorVisualTokens';
import { MonacoCodeViewer } from '../../components/monaco/MonacoCodeViewer';
import { monacoVisualClasses } from '../../components/monaco/monacoVisualTokens';
import { cn } from '../../components/ui/utils';
import { Button } from '../../components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';

import type { CanvasPlanActions } from './canvasDvtSubstraitOutputProjection';
import { CanvasPostgresExperiment } from './experiment/CanvasPostgresExperiment';
import { CanvasSqlPlanComparison } from './CanvasSqlPlanComparison';

type SqlPresentation = Pick<TransformSqlProjectionResponse, 'sql' | 'presentation'>;

export function CanvasSqlOutputViewer({
  result,
  plans,
  label,
  loadingLabel = label,
  fill = false,
}: Readonly<{
  result: SqlPresentation;
  plans?: CanvasPlanActions | undefined;
  label: string;
  loadingLabel?: string;
  fill?: boolean;
}>): JSX.Element {
  return (
    <CanvasSqlPresentationResult result={result} plans={plans}>
      {(sql) => (
        <MonacoCodeViewer
          ariaLabel={label}
          language="sql"
          loadingLabel={loadingLabel}
          containerClassName={cn(monacoVisualClasses.surface, fill && monacoVisualClasses.flexFill)}
          value={sql}
        />
      )}
    </CanvasSqlPresentationResult>
  );
}

export function CanvasSqlPresentationResult({
  result,
  plans,
  children,
}: Readonly<{
  result: SqlPresentation;
  plans?: CanvasPlanActions | undefined;
  children: (sql: string) => ReactNode;
}>): JSX.Element {
  const [original, setOriginal] = useState(false);
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasViewCopy(language);
  const presentation = result.presentation;
  const variant = sqlVariant(presentation);
  const displayed = original ? undefined : variant;
  const visiblePlans = plansForSelection(displayed, plans);
  return (
    <div
      data-slot="canvas-sql-presentation-result"
      className={cn(
        inspectorVisualClasses.inspectorField,
        inspectorPropertyClasses.contributionFill
      )}
    >
      {variant ? (
        <label className={inspectorVisualClasses.inspectorLabel}>
          <span>{copy.inspectorTransformOutputViewLabel}</span>
          <select
            data-slot="canvas-sql-presentation-selector"
            className={inspectorVisualClasses.inspectorSelectInput}
            value={original ? 'original' : 'readable'}
            onChange={(event) => setOriginal(event.currentTarget.value === 'original')}
          >
            <option value="readable">{copy.inspectorSqlReadableLabel}</option>
            <option value="original">{copy.inspectorSqlOriginalLabel}</option>
          </select>
        </label>
      ) : null}
      <p role="status" className={inspectorVisualClasses.contextPanelSectionDescription}>
        {sqlPresentationMessage(presentation, copy)}
      </p>
      {visiblePlans ? (
        <div className="flex flex-wrap items-center justify-between gap-1">
          <CanvasSqlTrace presentation={presentation} copy={copy} />
          <CanvasSqlPlanComparison
            plans={visiblePlans}
            paired={presentation?.status === 'rewritten'}
            copy={copy}
            language={language}
          />
          {visiblePlans.experiments && (
            <CanvasPostgresExperiment actions={visiblePlans.experiments} language={language} />
          )}
        </div>
      ) : (
        <CanvasSqlTrace presentation={presentation} copy={copy} />
      )}
      {children(displayed?.sql ?? result.sql)}
    </div>
  );
}

type SqlVariant = Extract<
  SqlPresentation['presentation'],
  { status: 'rewritten' | 'view_projection' }
>;

/** Only the original can open plan tools when its alternative is for display alone. */
function plansForSelection(
  displayed: SqlVariant | undefined,
  plans: CanvasPlanActions | undefined
): CanvasPlanActions | undefined {
  return displayed?.status === 'view_projection' ? undefined : plans;
}

function sqlVariant(presentation: SqlPresentation['presentation']): SqlVariant | undefined {
  if (presentation?.status === 'rewritten') return presentation;
  if (presentation?.status === 'view_projection' && presentation.steps.length > 0)
    return presentation;
  return undefined;
}

function sqlPresentationMessage(
  presentation: SqlPresentation['presentation'],
  copy: ReturnType<typeof resolveCanvasViewCopy>
): string {
  switch (presentation?.status) {
    case 'rewritten':
      return copy.inspectorSqlRewrittenMessage.replace(
        '{count}',
        String(presentation.steps.length)
      );
    case 'view_projection':
      return presentation.steps.length
        ? copy.inspectorSqlViewFusionMessage
        : copy.inspectorSqlViewDirectMessage;
    case 'unchanged':
      return copy.inspectorSqlUnchangedMessage;
    case 'retained':
      return presentation.diagnostic?.code === 'view_definition_unsupported'
        ? copy.inspectorSqlViewReferenceMessage
        : copy.inspectorSqlRetainedMessage;
    default:
      return copy.inspectorSqlOriginalLabel;
  }
}

function CanvasSqlTrace({
  presentation,
  copy,
}: Readonly<{
  presentation: SqlPresentation['presentation'];
  copy: ReturnType<typeof resolveCanvasViewCopy>;
}>): JSX.Element | null {
  const content = sqlTraceContent(presentation, copy);
  if (content == null) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-slot="canvas-sql-trace-trigger"
          className={inspectorPropertyClasses.records.trigger}
        >
          <ChevronRight aria-hidden="true" className={inspectorPropertyClasses.records.arrow} />
          {copy.inspectorSqlTraceLabel}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        data-slot="canvas-sql-trace-content"
        aria-label={copy.inspectorSqlTraceLabel}
        align="start"
        className={inspectorPropertyClasses.records.region}
      >
        {content}
      </PopoverContent>
    </Popover>
  );
}

function sqlTraceContent(
  presentation: SqlPresentation['presentation'],
  copy: ReturnType<typeof resolveCanvasViewCopy>
): JSX.Element | null {
  const variant = sqlVariant(presentation);
  if (variant) {
    const ruleLabels = {
      'SQLREAD1.PROJECTION_FUSION': copy.inspectorSqlProjectionFusionLabel,
      'SQLREAD1.PREDICATE_PUSHDOWN': copy.inspectorSqlPredicatePushdownLabel,
      'SQLREAD1.COLUMN_PRUNING': copy.inspectorSqlColumnPruningLabel,
      'SQLREAD1.TRANSPARENT_SUBQUERY': copy.inspectorSqlTransparentSubqueryLabel,
    };
    return (
      <ol className={inspectorVisualClasses.contextPanelSectionDescription}>
        {variant.steps.map((step, index) => (
          <li key={index}>
            {index + 1}. {ruleLabels[step.rule]} <code>{step.path}</code>
          </li>
        ))}
      </ol>
    );
  }
  if (presentation?.status !== 'retained' || presentation.diagnostic === undefined) return null;
  const { diagnostic } = presentation;
  const diagnosticLabels: Readonly<Record<string, string>> = {
    metadata_permission_denied: copy.inspectorSqlMetadataDeniedMessage,
    metadata_unavailable: copy.inspectorSqlMetadataUnavailableMessage,
    relation_resolution_unavailable: copy.inspectorSqlRelationUnavailableMessage,
    native_validation_failed: copy.inspectorSqlNativeValidationMessage,
    missing_resolution: copy.inspectorSqlMissingResolutionMessage,
    unsupported_shape: copy.inspectorSqlUnsupportedShapeMessage,
    view_definition_unsupported: copy.inspectorSqlViewDefinitionMessage,
    unknown_reference: copy.inspectorSqlUnknownReferenceMessage,
    ambiguous_reference: copy.inspectorSqlAmbiguousReferenceMessage,
    duplicate_binding: copy.inspectorSqlDuplicateBindingMessage,
    invalid_resolution: copy.inspectorSqlInvalidResolutionMessage,
    resolution_limit: copy.inspectorSqlResolutionLimitMessage,
  };
  return (
    <p className={inspectorVisualClasses.contextPanelSectionDescription}>
      {diagnosticLabels[diagnostic.code] ?? copy.inspectorSqlRetainedMessage}{' '}
      <code>
        {diagnostic.code} · {diagnostic.path}
      </code>
    </p>
  );
}
