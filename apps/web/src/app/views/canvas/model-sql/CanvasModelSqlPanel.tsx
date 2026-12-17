/** Compose SQL source, diagnostics and the existing data drawer without another save controller. */
import { forwardRef, useImperativeHandle, type RefObject } from 'react';
import { MODEL_SQL_MAX_LENGTH } from '@dvt/contracts';
import {
  useOptionalCanvasModelSqlQueryPort,
  useOptionalSqlWorksheetPort,
} from '../../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import type { CanonicalNode } from '../../../types/canonical';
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
import { CanvasModelSqlData } from './CanvasModelSqlData';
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
  const query = useOptionalCanvasModelSqlQueryPort();
  const workspace = useOptionalSqlWorksheetPort();
  const model = useCanvasModelSql({ ...props, query, workspace, open: props.open && props.active });
  const diagnostics = model.diagnostics;
  const { tooLong, ready } = modelSqlPanelReadiness(model.state, query != null);
  useImperativeHandle(ref, () =>
    modelSqlDraftHandle(model, ready && props.authoring?.canEditNode === true)
  );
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
        scopeKey={props.scopeKey}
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
        hasContext={model.state.context != null}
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
        host={props.dataHost}
        active={props.active}
        ownsData={props.ownsData}
        nodeName={props.node.name}
        model={model}
        ready={ready}
        language={language}
      />
    </section>
  );
});

function modelSqlDraftHandle(
  model: CanvasModelSqlState,
  editable: boolean
): CanvasRelationalTreeWorkbenchHandle {
  return {
    hasUnappliedChanges: model.dirty || model.pending === 'generate',
    canApply: editable && model.pending == null,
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
