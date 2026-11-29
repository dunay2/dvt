/**
 * Owned concern: expose one explicit SQL action while preserving protected projection and logical authoring.
 * Reason: one gesture prepares the readable inspection and opens the separate logical authoring buffer.
 * Corner invariant: local field editing and hidden retained workspaces cannot publish saved SQL.
 */
import { useContext, type ContextType } from 'react';
import { Code2, LoaderCircle, Pencil } from 'lucide-react';
import { inspectorVisualClasses } from '../../components/inspector/inspectorVisualTokens';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import type { DvtSubstraitTransformOutputProjectionArgs } from './canvasDvtSubstraitOutputProjection';
import { useCanvasOutputPresentation } from './CanvasRelationalTreeEditorFrame';
import { useCanvasTransformSqlOutput } from './useCanvasTransformSqlOutput';
import { CanvasSqlOutputViewer } from './CanvasSqlPresentationResult';
import { CanvasModelSqlEditorAction } from './model-sql/CanvasModelSqlEditorAction';
import { resolveModelSqlCopy } from './model-sql/modelSqlCopy';

export function CanvasModelSqlOutput(
  props: DvtSubstraitTransformOutputProjectionArgs
): JSX.Element | null {
  const { active, editing } = useCanvasOutputPresentation();
  return active && !editing ? <CanvasModelSqlOutputQuery {...props} /> : null;
}

function CanvasModelSqlOutputQuery(props: DvtSubstraitTransformOutputProjectionArgs): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasViewCopy(language);
  const sqlCopy = resolveModelSqlCopy(language);
  const editSql = useContext(CanvasModelSqlEditorAction);
  const { state, isCurrent, request } = useCanvasTransformSqlOutput(props);
  const projection = isCurrent ? state : undefined;
  const pending = projection?.status === 'loading';
  const available = props.codeProjection != null;
  return (
    <section
      data-slot="canvas-model-sql-output"
      className={inspectorVisualClasses.inspectorField}
      aria-busy={pending}
    >
      <div className={inspectorVisualClasses.inspectorActions}>
        <CanvasModelSqlAction
          editor={editSql}
          pending={pending}
          disabled={pending || (editSql == null && !available)}
          label={editSql == null ? copy.inspectorModelSqlGenerateAction : sqlCopy.edit}
          onClick={() => {
            if (available) request();
            editSql?.open();
          }}
        />
      </div>
      <CanvasModelSqlResult available={available} projection={projection} copy={copy} />
    </section>
  );
}

function CanvasModelSqlAction({
  editor,
  pending,
  disabled,
  label,
  onClick,
}: Readonly<{
  editor: ContextType<typeof CanvasModelSqlEditorAction>;
  pending: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}>): JSX.Element {
  const Icon = pending ? LoaderCircle : editor == null ? Code2 : Pencil;
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      data-slot={editor == null ? 'canvas-model-sql-generate' : 'canvas-model-sql-edit'}
      aria-controls={editor?.panelId}
      aria-expanded={editor?.expanded}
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
