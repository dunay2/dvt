/**
 * Owned concern: compose Model editing and retain inspector visibility across accepted saves.
 * @baseline ADR-0064: the accepted relation keeps its authoring identity.
 * @decision Transfer staged inspector selection on Apply without prolonging the draft transaction.
 * @consequence Properties stay open; explicit Close, Cancel and rejected writes keep their intent.
 * @version 1.1.0
 */
import { forwardRef, useEffect, useState } from 'react';
import { stagedAnalysisBinding } from './canvasRelationalTreeAuthoringView';
import { CanvasConnectionInsertion } from './CanvasConnectionInsertion';
import { CanvasModelLayoutSession } from './CanvasModelLayoutSession';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import type { CanvasRelationalTreeWorkbenchProps } from './canvasRelationalTreeWorkbench.types';
import { CanvasRelationalTreeSessionActions } from './CanvasRelationalTreeSessionActions';
import { CanvasCardRemovalContext } from './CanvasCardRemovalContext';
import { CanvasRelationalTreeContent } from './CanvasRelationalTreeContent';
import { CanvasRelationalExplorer } from './explorer/CanvasRelationalExplorer';
import { useCanvasRelationEditNavigation } from './useCanvasRelationEditNavigation';
import { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';
import { useCanvasWorkbenchFocusRecovery } from './useCanvasWorkbenchFocus';
import { useCanvasRelationalTreeSessionActions } from './useCanvasRelationalTreeSessionActions';
import { CanvasOperationPreviewProvider } from './CanvasOperationDataPreview';
import { CanvasOperationInspectorTabs } from './canvasOperationInspectorPresentation';
import {
  useModelOutputSelection,
  type CanvasModelOutputInspectorState,
} from './useModelOutputSelection';
import styles from './CanvasRelationalTreeWorkbench.module.css';
import { CanvasModelCompositionDropSurface } from './CanvasModelCompositionDropSurface';
import { useCanvasModelBrowserPresentation } from './CanvasModelBrowser';
import {
  useCanvasRelationalTreeWorkbenchHandle,
  type CanvasRelationalTreeWorkbenchHandle,
} from './useCanvasRelationalTreeWorkbenchHandle';
export type { CanvasRelationalTreeWorkbenchHandle } from './useCanvasRelationalTreeWorkbenchHandle';
export const CanvasRelationalTreeWorkbench = forwardRef<
  CanvasRelationalTreeWorkbenchHandle,
  CanvasRelationalTreeWorkbenchProps
>(function CanvasRelationalTreeWorkbench(props, ref) {
  const browser = useCanvasModelBrowserPresentation();
  return (
    <CanvasRelationalTreeWorkbenchSession
      key={JSON.stringify([props.layoutKey ?? props.transformNode.id, browser?.scopeKey])}
      {...props}
      ref={ref}
    />
  );
});
const CanvasRelationalTreeWorkbenchSession = forwardRef<
  CanvasRelationalTreeWorkbenchHandle,
  CanvasRelationalTreeWorkbenchProps
>(function CanvasRelationalTreeWorkbenchSession(props, ref) {
  const { transformNode, copy, authoring, actionsHost, preview, layoutKey } = props;
  const focus = useCanvasWorkbenchFocusRecovery();
  const model = useCanvasRelationalTreeWorkbenchModel(props);
  const inspector = useWorkbenchInspectors(model);
  const { pendingCondition, modelOutput } = inspector;
  const [presentationRevision, setPresentationRevision] = useState(0);
  const sessionHandle = useCanvasRelationalTreeWorkbenchHandle(ref, model, {
    pendingCondition,
    directEdit: { pending: modelOutput.pending, discard: () => modelOutput.setOpen(false) },
    onAppliedSelection: (relationId) => {
      model.retainAppliedSelection(relationId);
      inspector.setExpanded(true);
    },
    onSettled: () => setPresentationRevision((current) => current + 1),
  });
  const pending = pendingCondition || modelOutput.pending || sessionHandle.applying === true;
  const allowEdit = model.authoringAvailable && !pending;
  const navigation = useCanvasRelationEditNavigation({
    modelId: transformNode.id,
    editing: model.session.active,
    selectedRelationId: model.selectedRelationId,
    session: sessionHandle,
    onSelect: (id) => {
      modelOutput.setOpen(false);
      model.selectRelation(id);
    },
  });
  const appliedRootId = model.projection?.root.relationId;
  const sessionActions = useCanvasRelationalTreeSessionActions({
    active: model.session.active,
    session: sessionHandle,
    hasAppliedOutput: appliedRootId != null && appliedRootId === model.session.output.relationId,
    workspaceActive: props.active,
    navigation,
    copy,
  });
  return (
    <CanvasOperationPreviewProvider
      ports={preview}
      {...operationPreviewProps(model, transformNode, {
        select: navigation.select,
        pending,
        target: modelOutput.target,
      })}
    >
      <CanvasModelLayoutSession
        layoutKey={layoutKey}
        document={model.layoutDocument}
        initialPositions={model.session.positions}
        onPositionsChange={model.session.setPositions}
        transition={props.layoutTransition}
      >
        <div
          {...focus}
          tabIndex={-1}
          data-slot="canvas-relational-tree-workbench"
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          className={styles.workbench}
        >
          <CanvasRelationalTreeSessionActions {...sessionActions} host={actionsHost} />
          <CanvasConnectionInsertion
            analysisBinding={stagedAnalysisBinding({ model, transformNode, nodes: model.nodes })}
            model={model}
            copy={copy}
            enabled={allowEdit}
            openInspector={inspector.openInspector}
            host={actionsHost}
          >
            <CanvasRelationalExplorer model={model} copy={copy} pending={pending}>
              <CanvasCardRemovalContext.Provider value={model.session.removal}>
                <CanvasRelationAnalysisContext.Provider value={model.session.analysis}>
                  <CanvasOperationInspectorTabs
                    allowEdit={allowEdit}
                    startEdit={model.session.start}
                    resetRevision={presentationRevision}
                    active={props.active}
                  >
                    <CanvasModelCompositionDropSurface
                      enabled={allowEdit}
                      modelName={transformNode.name}
                      onCopy={model.modelComposition.copy}
                    >
                      <CanvasRelationalTreeContent
                        model={model}
                        authoring={authoring}
                        transformNode={transformNode}
                        nodes={model.nodes}
                        edges={model.edges}
                        copy={copy}
                        expanded={inspector.expanded}
                        onExpandedChange={inspector.setExpanded}
                        onPendingConditionChange={inspector.setPendingCondition}
                        pendingCondition={pending}
                        onSelectRelation={navigation.select}
                        modelOutput={modelOutput}
                        codeProjection={props.codeProjection}
                        sqlInspection={sessionActions.model.sqlInspection}
                      />
                    </CanvasModelCompositionDropSurface>
                  </CanvasOperationInspectorTabs>
                </CanvasRelationAnalysisContext.Provider>
              </CanvasCardRemovalContext.Provider>
            </CanvasRelationalExplorer>
          </CanvasConnectionInsertion>
        </div>
      </CanvasModelLayoutSession>
    </CanvasOperationPreviewProvider>
  );
});

function operationPreviewProps(
  model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>,
  transformNode: CanvasRelationalTreeWorkbenchProps['transformNode'],
  {
    select,
    pending,
    target,
  }: Readonly<{
    select: (id: string) => void;
    pending: boolean;
    target: CanvasModelOutputInspectorState['target'];
  }>
) {
  return {
    selection: { ...target, modelName: transformNode.name, select },
    scope: {
      sourceOutputFieldsByRelationId: model.sourceOutputFieldsByRelationId,
      connectedModelRelationIds: model.connectedModelRelationIds,
      inputRevision: model.inputRevision,
      unavailableRelationIds: model.unavailableRelationIds,
    },
    nodeId: transformNode.id,
    semanticDigest: model.projection?.semanticDigest ?? null,
    outputPlanRelationIds: model.outputPlanRelationIds,
    canEditModel: model.authoringAvailable,
    unapplied: pending || model.session.hasOutputChanges,
  };
}

function useWorkbenchInspectors(model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>) {
  const editing = model.session.active;
  const [pendingCondition, setPendingCondition] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const modelOutput = useModelOutputSelection(model, pendingCondition);
  useEffect(() => {
    if (editing) modelOutput.setOpen(false);
    else setPendingCondition(false);
  }, [editing, modelOutput.setOpen]);
  function openInspector() {
    modelOutput.setOpen(false);
    setExpanded(true);
  }
  return {
    pendingCondition,
    setPendingCondition,
    expanded,
    setExpanded,
    modelOutput,
    openInspector,
  };
}
