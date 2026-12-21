/**
 * Owned concern: expose one explicit SQL action while preserving protected projection and logical authoring.
 * Reason: the editable Model uses prepared inputs; execution inspection can expand upstream producers.
 * Corner invariant: local field editing and hidden retained workspaces cannot publish saved SQL.
 */
import { useContext } from 'react';
import { Code2, LoaderCircle } from 'lucide-react';
import { inspectorVisualClasses } from '../../components/inspector/inspectorVisualTokens';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import type { DvtSubstraitTransformOutputProjectionArgs } from './canvasDvtSubstraitOutputProjection';
import { useCanvasOutputPresentation } from './canvasOperationInspectorPresentation';
import { useCanvasTransformSqlOutput } from './useCanvasTransformSqlOutput';
import { CanvasDbtPublication } from './CanvasDbtPublication';
import { CanvasSqlOutputViewer } from './CanvasSqlPresentationResult';
import { CanvasModelSqlEditorAction } from './model-sql/CanvasModelSqlEditorAction';
import { CanvasModelSqlInspectionViews } from './model-sql/CanvasModelSqlInspectionViews';

export function CanvasModelSqlOutput(
  props: DvtSubstraitTransformOutputProjectionArgs
): JSX.Element | null {
  const { active, editing } = useCanvasOutputPresentation();
  return active && !editing ? <CanvasModelSqlOutputQuery {...props} /> : null;
}

function CanvasModelSqlOutputQuery(props: DvtSubstraitTransformOutputProjectionArgs): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasViewCopy(language);
  const editor = useContext(CanvasModelSqlEditorAction);
  const { state, isCurrent, request } = useCanvasTransformSqlOutput(props);
  const projection = isCurrent ? state : undefined;
  const pending = projection?.status === 'loading';
  const available = props.codeProjection != null;
  const execution = (
    <>
      <div className={inspectorVisualClasses.inspectorActions}>
        <CanvasModelSqlAction
          pending={pending}
          disabled={pending || !available}
          label={copy.inspectorModelSqlGenerateAction}
          onClick={request}
        />
        {projection?.status === 'ready' && props.relationId == null && (
          <CanvasDbtPublication result={projection.result} modelName={props.transformNode.name} />
        )}
      </div>
      <CanvasModelSqlResult available={available} projection={projection} copy={copy} />
    </>
  );
  return (
    <section
      data-slot="canvas-model-sql-output"
      className={inspectorVisualClasses.inspectorField}
      aria-busy={pending}
    >
      {editor != null && props.relationId == null ? (
        <CanvasModelSqlInspectionViews
          editor={editor}
          label={copy.inspectorTransformOutputViewLabel}
          language={language}
          inspect={() => {
            if (available && !isCurrent) request();
          }}
        >
          {execution}
        </CanvasModelSqlInspectionViews>
      ) : (
        execution
      )}
    </section>
  );
}

function CanvasModelSqlAction({
  pending,
  disabled,
  label,
  onClick,
}: Readonly<{
  pending: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}>): JSX.Element {
  const Icon = pending ? LoaderCircle : Code2;
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      data-slot="canvas-model-sql-generate"
      disabled={disabled}
      onClick={onClick}
    >
      <Icon
        aria-hidden="true"
        className={
          pending ? 'size-3.5 animate-spin' : inspectorVisualClasses.inspectorFieldInclusionIcon
        }
      />
      {label}
    </Button>
  );
}

function CanvasModelSqlResult({
  available,
  projection,
  copy,
}: Readonly<{
  available: boolean;
  projection: ReturnType<typeof useCanvasTransformSqlOutput>['state'] | undefined;
  copy: ReturnType<typeof resolveCanvasViewCopy>;
}>): JSX.Element {
  if (projection?.status === 'ready')
    return (
      <CanvasSqlOutputViewer
        result={projection.result}
        plans={projection.plans}
        label={copy.inspectorTransformOutputPostgresSqlLabel}
        loadingLabel={copy.inspectorTransformOutputLoadingMessage}
      />
    );
  const status = projection?.status ?? 'idle';
  const failed = status === 'error';
  const messages = {
    idle: copy.inspectorModelSqlIdleMessage,
    loading: copy.inspectorTransformOutputLoadingMessage,
    error: copy.inspectorTransformOutputErrorMessage,
  };
  return (
    <p
      role={failed ? 'alert' : 'status'}
      className={
        failed
          ? inspectorVisualClasses.inspectorErrorText
          : inspectorVisualClasses.contextPanelSectionDescription
      }
    >
      {available ? messages[status] : copy.inspectorModelSqlUnavailableMessage}
    </p>
  );
}
