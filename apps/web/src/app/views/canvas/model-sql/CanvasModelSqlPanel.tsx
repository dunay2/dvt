/** Compose SQL source, diagnostics and the existing data drawer without another save controller. */
import { forwardRef, useImperativeHandle, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { MODEL_SQL_MAX_LENGTH } from '@dvt/contracts';
import { useOptionalCanvasModelSqlQueryPort } from '../../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import type { CanonicalNode } from '../../../types/canonical';
import { CanvasModelDataPanel } from '../CanvasModelDataPanel';
import { resolveCanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';
import type { CanvasModelPreviewPreparation } from '../canvasDraftLifecycle.types';
import type {
  CanvasRelationalTreeAuthoringContract,
  CanvasModelLayoutCapture,
} from '../canvasRelationalTreeWorkbench.types';
import type { CanvasRelationalTreeWorkbenchHandle } from '../useCanvasRelationalTreeWorkbenchHandle';
import { CanvasModelSqlMessages } from './CanvasModelSqlMessages';
import { CanvasModelSqlToolbar } from './CanvasModelSqlToolbar';
import { CanvasModelSqlPreparedSource } from './CanvasModelSqlPreparedSource';
import { resolveModelSqlCopy } from './modelSqlCopy';
import { CanvasModelSqlEditorContents } from './CanvasModelSqlEditorContents';
import { useCanvasModelSql } from './useCanvasModelSql';
import styles from './CanvasModelSqlPanel.module.css';

type CanvasModelSqlPanelProps = Readonly<{
  canvasId: string;
  panelId: string;
  inspectionHost?: HTMLDivElement | null;
  node: CanonicalNode;
  revision: string;
  scopeKey?: string;
  open: boolean;
  active: boolean;
  onClose: () => void;
  visual: RefObject<CanvasRelationalTreeWorkbenchHandle>;
  authoring?: CanvasRelationalTreeAuthoringContract;
  preparePreview?: CanvasModelPreviewPreparation;
  dataHost?: HTMLDivElement | null;
  ownsData: boolean;
  onOpenData: () => void;
  onApplyingChange?: (applying: boolean) => void;
  captureGeneratedLayout?: CanvasModelLayoutCapture;
}>;
type CanvasModelSqlState = ReturnType<typeof useCanvasModelSql>;

export const CanvasModelSqlPanel = forwardRef<
  CanvasRelationalTreeWorkbenchHandle,
  CanvasModelSqlPanelProps
>(function CanvasModelSqlPanel(props, ref) {
  const language = useApplicationLanguageStore((value) => value.language);
  const copy = resolveModelSqlCopy(language);
  const dataCopy = resolveCanvasSemanticEditorCopy(language);
  const query = useOptionalCanvasModelSqlQueryPort();
  const model = useCanvasModelSql({ ...props, query, open: props.open && props.active });
  useImperativeHandle(ref, () =>
    modelSqlDraftHandle(model, query != null && props.authoring?.canEditNode === true)
  );
  const diagnostics = model.diagnostics;
  const { tooLong, ready } = modelSqlPanelReadiness(model.state, query != null);
  return (
    <section
      id={props.panelId}
      data-slot="canvas-model-sql"
      hidden={!props.open}
      aria-label={copy.editor}
      className={styles.panel}
    >
      <CanvasModelSqlPreparedSource
        host={props.inspectionHost}
        context={model.state.context}
        canvasId={props.canvasId}
        nodeId={props.node.id}
        copy={copy}
      />
      {tooLong ? (
        <p role="alert" className={`${styles.message} ${styles.error}`}>
          {copy.tooLong}
        </p>
      ) : null}
      <CanvasModelSqlToolbar
        copy={copy}
        pending={model.pending}
        ready={ready}
        dirty={model.dirty}
        valid={model.analysis?.status === 'valid'}
        editable={props.authoring?.canEditNode === true}
        actions={{
          validate: () => void model.validate(),
          execute: () => void model.execute(),
          generate: () => void model.generate(),
          refresh: () => void model.loadContext(),
          close: props.onClose,
          cancel: model.cancel,
          discard: model.discard,
        }}
      />
      {props.open ? (
        <CanvasModelSqlEditorContents
          node={props.node}
          canvasId={props.canvasId}
          scopeKey={props.scopeKey}
          model={model}
          copy={copy}
        />
      ) : null}
      <CanvasModelSqlMessages
        failure={model.state.failure}
        failureDetails={model.state.failureDetails}
        sql={model.state.sql}
        problem={model.problem}
        pending={model.pending}
        hasContext={model.state.context != null}
        diagnostics={diagnostics}
        copy={copy}
      />
      <CanvasModelSqlData
        active={props.active}
        ownsData={props.ownsData}
        dataHost={props.dataHost}
        nodeName={props.node.name}
        model={model}
        ready={ready}
        copy={copy}
        dataCopy={dataCopy}
      />
    </section>
  );
});

function CanvasModelSqlData({
  active,
  ownsData,
  dataHost,
  nodeName,
  model,
  ready,
  copy,
  dataCopy,
}: Pick<CanvasModelSqlPanelProps, 'active' | 'ownsData' | 'dataHost'> &
  Readonly<{
    nodeName: string;
    model: Pick<CanvasModelSqlState, 'state' | 'pending' | 'staleData' | 'execute'>;
    ready: boolean;
    copy: ReturnType<typeof resolveModelSqlCopy>;
    dataCopy: ReturnType<typeof resolveCanvasSemanticEditorCopy>;
  }>): React.ReactPortal | null {
  return active && ownsData && dataHost != null
    ? createPortal(
        <CanvasModelDataPanel
          compact
          nodeName={`${nodeName} · ${copy.data}`}
          copy={{
            ...dataCopy,
            previewHint: copy.dataHint,
            stale: copy.staleDataTitle,
            staleHint: copy.staleData,
          }}
          data={{
            sample: model.state.data?.result.sample ?? null,
            loading: model.pending === 'execute',
            error: null,
            available: ready && model.pending == null,
            stale: model.staleData || model.state.failure != null,
          }}
          actions={{
            load: async () => {
              await model.execute();
            },
          }}
        />,
        dataHost
      )
    : null;
}

function modelSqlDraftHandle(
  model: CanvasModelSqlState,
  editable: boolean
): CanvasRelationalTreeWorkbenchHandle {
  return {
    hasUnappliedChanges: model.dirty || model.pending === 'generate',
    canApply: editable && model.state.sql.trim().length > 0 && model.pending == null,
    applying: model.pending === 'generate',
    applyRejection: null,
    apply: async () =>
      (await model.generate()) ?? { outcome: 'rejected', reason: 'command_unavailable' },
    cancel: model.discard,
  };
}

function modelSqlPanelReadiness(
  state: CanvasModelSqlState['state'],
  available: boolean
): Readonly<{ tooLong: boolean; ready: boolean }> {
  const tooLong = state.sql.length > MODEL_SQL_MAX_LENGTH;
  return {
    tooLong,
    ready: available && state.context != null && state.sql.trim().length > 0 && !tooLong,
  };
}
