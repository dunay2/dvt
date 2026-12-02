/** Select the existing draft operation or Source inspector for the active card. */
import { useMemo } from 'react';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import type {
  CanvasRelationalTreeAuthoringDto,
  CanvasRelationalTreeAuthoringActions,
} from './canvasRelationalTreeAuthoringView';
import { CanvasRelationalTreeInlineEditor } from './CanvasRelationalTreeInlineEditor';
import { CanvasStagedOperationInspector } from './CanvasStagedOperationInspector';
import { CanvasPendingSourceInspector } from './CanvasPendingSourceOutputs';
import { prepareCanvasStagedJoinFormula } from './canvasStagedJoinFormula';
import { resolveCanvasReadFieldEligibility } from './canvasInputFieldEligibility';
import {
  resolveCanvasStagedProducerDocument,
  resolveCanvasStagedEditingDocument,
} from './canvasStagedOperationDocument';

export type CanvasRelationalOperationDraftInspectorProps = Readonly<{
  data: CanvasRelationalTreeAuthoringDto;
  actions: CanvasRelationalTreeAuthoringActions;
  copy: CanvasRelationalTreeWorkbenchCopy;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onPendingConditionChange: (pending: boolean) => void;
  sourceOutputFieldsByRelationId: ReadonlyMap<string, readonly string[]>;
}>;

export function CanvasRelationalOperationDraftInspector({
  data,
  actions,
  copy,
  expanded,
  onExpandedChange,
  onPendingConditionChange,
  sourceOutputFieldsByRelationId,
}: CanvasRelationalOperationDraftInspectorProps): JSX.Element {
  const { selectedPendingId: pendingId, selectedStagedOperationId: stagedId } = data;
  const { draft, pendingSources: sources, stagedOperations: operations } = data;
  const { inputs, nodes, edges, transformNode } = data;
  const pending = sources.find((item) => item.read.binding.relationId === pendingId);
  const staged = operations.find((operation) => operation.id === stagedId);
  const { editingDocument, producerDocument } = useMemo(
    () => ({
      editingDocument:
        staged == null ? null : resolveCanvasStagedEditingDocument(staged, operations),
      producerDocument: resolveCanvasStagedProducerDocument({
        relationId: staged?.inputs[0] ?? null,
        canonical: draft,
        operations,
        sources,
      }),
    }),
    [staged, draft, operations, sources]
  );
  const pendingFormula = useMemo(
    () =>
      staged == null
        ? null
        : prepareCanvasStagedJoinFormula(staged, [inputs, sources, operations, draft], (document) =>
            resolveCanvasReadFieldEligibility({ document, nodeId: transformNode.id, nodes, edges })
          ),
    [staged, inputs, sources, operations, draft, transformNode.id, nodes, edges]
  );
  if (staged != null)
    return (
      <CanvasStagedOperationInspector
        binding={data.analysisBinding}
        staged={staged}
        editingDocument={editingDocument}
        producerDocument={producerDocument}
        pendingFormula={pendingFormula}
        transformNode={data.transformNode}
        copy={copy}
        onClose={actions.clearStagedOperationSelection}
        onPendingChange={onPendingConditionChange}
        onUpdate={(update) => actions.updateStagedOperation(staged.id, update)}
        onReconfigure={() => actions.updateStagedOperation(staged.id, 'reconfigure')}
        onDisconnectInput={(port) => actions.disconnectStagedOperation(staged.id, port)}
      />
    );
  if (pending != null)
    return (
      <CanvasPendingSourceInspector
        key={pending.read.binding.relationId}
        data={data}
        actions={actions}
        occurrence={pending}
        publishedFieldNames={
          sourceOutputFieldsByRelationId.get(pending.read.binding.relationId) ?? []
        }
        onClose={() => {
          actions.selectRelation(null);
          onExpandedChange(false);
        }}
        onPendingChange={onPendingConditionChange}
      />
    );
  return (
    <CanvasRelationalTreeInlineEditor
      sourceInputRecovery={data.sourceInputRecovery}
      sourceOutputFieldsByRelationId={sourceOutputFieldsByRelationId}
      reservedAliases={data.pendingSources.map((item) => item.read.binding.displayName)}
      copy={copy}
      joinDraft={data.draft}
      operation={data.operation}
      onChangeJoinDraft={actions.changeDraft}
      onSelectRelation={actions.reconcileSelection}
      onPendingConditionChange={onPendingConditionChange}
      selectedRelationId={data.selectedRelationId}
      transformNode={data.transformNode}
      expanded={expanded}
      onClose={() => onExpandedChange(false)}
    />
  );
}
