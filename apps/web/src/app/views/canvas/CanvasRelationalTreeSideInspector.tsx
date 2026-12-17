/**
 * Owned concern: compose the single inspector for the applied relational tree.
 * @baseline GH-3596: only retained final JOIN Output selection survives disconnection.
 * @decision Read the narrow permission from the existing canonical session.
 * @consequence General editor and Source controls keep their existing authoring guards.
 * @version 1.1.0
 */
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { CanvasTransformSqlQueryBinding } from '../../ports/canvasTransformSql';
import { CanvasModelSqlOutput } from './CanvasModelSqlOutput';
import { useState } from 'react';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';
import { CanvasModelOutputInspector } from './CanvasModelOutputInspector';
import { RelationalInspectionPanel } from './relational-inspection/RelationalInspectionPanel';
import { RelationalInspectionBranches } from './relational-inspection/RelationalInspectionBranches';
import { resolveRelationalInspection } from './relational-inspection/inspectionModel';
import { CanvasTransformInspector } from './CanvasTransformInspector';
import { CanvasSourceOccurrenceOutputSelection } from './CanvasSourceOccurrenceOutputSelection';
import type { CanvasRelationalTreeAuthoringContract } from './canvasRelationalTreeWorkbench.types';
import { useCanvasInspectorEditing } from './canvasOperationInspectorPresentation';

export type CanvasModelOutputInspectorState = Readonly<{
  open: boolean;
  setOpen: (open: boolean) => void;
  setPending: (pending: boolean) => void;
}>;

export function useCanvasModelOutputInspectorState(): CanvasModelOutputInspectorState &
  Readonly<{ pending: boolean }> {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  return { open, setOpen, pending, setPending };
}

export function CanvasRelationalTreeSideInspector({
  model,
  authoring,
  transformNode,
  nodes,
  edges,
  codeProjection,
  copy,
  expanded,
  onExpandedChange,
  modelOutput,
}: Readonly<{
  model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
  authoring?: CanvasRelationalTreeAuthoringContract;
  transformNode: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  codeProjection?: CanvasTransformSqlQueryBinding;
  copy: CanvasRelationalTreeWorkbenchCopy;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  modelOutput: CanvasModelOutputInspectorState;
}>): JSX.Element | null {
  const [, setEditing] = useCanvasInspectorEditing(model.selectedNode?.relationId);
  if (model.projection == null) return null;
  const analysis = model.session.analysis;
  const retainedOutputEditable =
    authoring?.canEditNode === true &&
    !model.session.restorationUnavailable &&
    analysis?.document != null &&
    analysis.error == null &&
    analysis.session.canEditRetainedJoinOutput(model.projection.root.relationId ?? '');
  const sqlProjection = {
    transformNode,
    nodes,
    edges,
    codeProjection: model.session.active ? undefined : codeProjection,
  };
  if (modelOutput.open)
    return (
      <CanvasModelOutputInspector
        modelName={transformNode.name}
        sqlOutput={<CanvasModelSqlOutput {...sqlProjection} />}
        root={model.projection.root}
        copy={copy}
        editable={(model.authoringAvailable || retainedOutputEditable) && !model.session.active}
        onOutputChange={model.session.applyOutputOrder}
        onPendingOutputChange={modelOutput.setPending}
        onClose={() => modelOutput.setOpen(false)}
      />
    );
  if (!expanded) return null;
  if (model.selectedNode?.operator === 'project' && model.selectedNode.relationId != null)
    return (
      <CanvasTransformInspector
        key={model.selectedNode.relationId}
        relationId={model.selectedNode.relationId}
        transformNode={transformNode}
        sqlOutput={
          <CanvasModelSqlOutput {...sqlProjection} relationId={model.selectedNode.relationId} />
        }
        onChange={model.authoringAvailable ? model.session.applyOutputOrder : undefined}
        onClose={() => onExpandedChange(false)}
        onPendingChange={modelOutput.setPending}
      />
    );
  const inspection = resolveRelationalInspection(model.selectedNode, model.projection.root);
  const selectedProducerId = model.projection.inputs.find(
    (input) => input.relationId === inspection?.relationId
  )?.sourceNodeId;
  const sourceInput = model.inputs.find((input) => input.nodeId === selectedProducerId);
  const publishedFieldNames =
    (inspection?.relationId == null
      ? undefined
      : model.sourceOutputFieldsByRelationId.get(inspection.relationId)) ?? [];
  return (
    <RelationalInspectionPanel
      key={inspection?.relationId ?? inspection?.operation}
      inspection={inspection}
      branches={
        <RelationalInspectionBranches
          root={model.projection.root}
          selected={model.selectedNode}
          copy={copy}
        />
      }
      sqlOutput={
        inspection?.relationId == null || inspection.kind === 'unsupported' ? undefined : (
          <CanvasModelSqlOutput {...sqlProjection} relationId={inspection.relationId} />
        )
      }
      sourceOutput={
        inspection?.kind === 'source' && sourceInput != null ? (
          <CanvasSourceOccurrenceOutputSelection
            relationId={inspection.relationId!}
            input={sourceInput}
            publishedFieldNames={publishedFieldNames}
          />
        ) : undefined
      }
      transformNode={transformNode}
      copy={copy}
      onClose={() => onExpandedChange(false)}
      onEdit={
        model.authoringAvailable
          ? () => {
              setEditing(true);
              model.session.start();
            }
          : undefined
      }
    />
  );
}
