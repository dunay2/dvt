/** Present one card's already projected semantic detail. */
import { Pencil, ChevronDown } from 'lucide-react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { useBeginOperationEdit } from './canvasOperationInspectorPresentation';
import { useId } from 'react';
import type { SemanticWorkbenchGraph } from './semanticWorkbenchProjection';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { CanvasRelationalScalarTree } from './CanvasRelationalScalarTree';
import styles from './CanvasRelationalTreeCard.module.css';

export function CanvasRelationalTreeCardDetail({
  node,
  label,
  graph,
  expanded,
  stagedOperation,
  onToggle,
  onEditSort,
}: Readonly<{
  node: CanvasRelationalTreeNode;
  label: string;
  graph?: SemanticWorkbenchGraph;
  expanded: boolean;
  stagedOperation?: CanvasStagedOperation;
  onToggle?: () => void;
  onEditSort?: (locator: string) => void;
}>): JSX.Element | null {
  const id = useId();
  const beginEdit = useBeginOperationEdit(node.relationId);
  const language = useApplicationLanguageStore((state) => state.language);
  if (graph == null) return null;
  const title = `${label}: ${node.operator.toUpperCase()}`;
  return (
    <>
      {expanded ? (
        <RelationalCardDetailBody
          id={id}
          relationId={node.relationId ?? undefined}
          label={label}
          graph={graph}
          stagedOperation={stagedOperation}
        />
      ) : null}
      {node.operator === 'sort' && onEditSort && beginEdit && (
        <button
          type="button"
          className={styles.compactToggle}
          title={resolveCanvasSemanticEditorCopy(language).edit}
          aria-label={resolveCanvasSemanticEditorCopy(language).edit}
          onClick={() => {
            if (beginEdit()) onEditSort(node.locator);
          }}
        >
          <Pencil aria-hidden="true" />
        </button>
      )}
      {onToggle == null ? null : (
        <button
          type="button"
          data-slot="canvas-relational-node-expand"
          aria-label={`${title} · ${node.displayName ?? ''}`}
          title={title}
          aria-expanded={expanded}
          aria-controls={expanded ? id : undefined}
          onClick={onToggle}
          className={styles.expand}
        >
          <ChevronDown aria-hidden="true" data-expanded={expanded} className={styles.expandIcon} />
        </button>
      )}
    </>
  );
}

function RelationalCardDetailBody({
  id,
  relationId,
  label,
  graph,
  stagedOperation,
}: Readonly<{
  id: string;
  relationId?: string;
  label: string;
  graph: SemanticWorkbenchGraph;
  stagedOperation?: CanvasStagedOperation;
}>): JSX.Element {
  const stagedFieldScope =
    stagedOperation?.semanticDocument == null
      ? undefined
      : {
          rootId: stagedOperation.id,
          producerPlanSha256: stagedOperation.semanticDocument.semanticPlan.sha256,
        };
  return (
    <div
      id={id}
      data-slot="canvas-relational-card-detail"
      data-relation-id={relationId}
      tabIndex={0}
      aria-label={label}
      className={styles.semanticDetail}
    >
      <CanvasRelationalScalarTree graph={graph} compact stagedFieldScope={stagedFieldScope} />
    </div>
  );
}
