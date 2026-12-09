/** Owned concern: compose one relational card, contextual actions and semantic detail. */
import { useContext } from 'react';
import { CanvasCardRemovalContext } from './CanvasCardRemovalContext';
import { CanvasNodeDataAction } from '../../components/canvas/CanvasNodeDataAction';
import { useCanvasRelationalOperationExecution } from './useCanvasRelationalOperationExecution';
import { CanvasRelationalTreeCardMenu } from './CanvasRelationalTreeCardMenu';
import { CanvasRelationalTreeCardDetail } from './CanvasRelationalTreeCardDetail';
import { CanvasRelationalTreeNodeButton } from './CanvasRelationalTreeNodeButton';
import type { SemanticWorkbenchGraph } from './semanticWorkbenchProjection';
import type { CanvasRelationalTreePlacedNode } from './canvasRelationalTreeGeometry';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { CanvasRelationalOperationPorts } from './CanvasRelationalOperationPorts';
import { CanvasJoinDiagnosticNotice } from './CanvasPendingJoinDiagnostics';
import styles from './CanvasRelationalTreeCard.module.css';

export function CanvasRelationalTreeGraphNode({
  placed,
  selected,
  copy,
  onSelect,
  onExpand,
  onRemove,
  semanticGraph,
  expanded,
  onToggleDetail,
  movable,
  pending = false,
  stagedOperation,
  selectedConnectionSource,
  onSelectConnectionSource,
  onConnectOperation,
}: Readonly<{
  placed: CanvasRelationalTreePlacedNode;
  selected: boolean;
  copy: CanvasRelationalTreeWorkbenchCopy;
  onSelect: (locator: string) => void;
  onExpand?: (locator: string) => void;
  onRemove?: (relationId: string) => void;
  semanticGraph?: SemanticWorkbenchGraph;
  expanded: boolean;
  onToggleDetail?: () => void;
  movable: boolean;
  pending?: boolean;
  stagedOperation?: CanvasStagedOperation;
  selectedConnectionSource?: string | null;
  onSelectConnectionSource?: (relationId: string) => void;
  onConnectOperation?: (operationId: string, port: number, relationId: string) => void;
}>): JSX.Element {
  const removalImpact = useRelationalRemovalImpact(placed.node.relationId);
  const detailed = expanded && semanticGraph != null;
  return (
    <CanvasRelationalTreeCardMenu node={placed.node} onRemove={onRemove} onExpand={onExpand}>
      <li
        role="none"
        data-slot="canvas-relational-card"
        className={styles.card}
        data-removal-impact={removalImpact}
        style={{ left: placed.x, top: placed.y, width: placed.width, height: placed.height }}
        data-parent-locator={placed.parentLocator ?? undefined}
        data-pending-operation={stagedOperation == null ? undefined : true}
      >
        <CanvasRelationalTreeNodeButton
          placed={placed}
          selected={selected}
          copy={copy}
          onSelect={onSelect}
          onExpand={onExpand}
          onDelete={
            onRemove == null || placed.node.relationId == null
              ? undefined
              : () => onRemove(placed.node.relationId!)
          }
          detailed={detailed}
          movable={movable}
          stagedOperation={stagedOperation}
          pending={pending}
          missingInput={stagedOperation?.inputs.includes(null)}
          hideDetail={stagedOperation != null && !pending}
        />
        <CanvasJoinDiagnosticNotice node={placed.node} onSelect={onSelect} onExpand={onExpand} />
        {onSelectConnectionSource == null || onConnectOperation == null ? null : (
          <CanvasRelationalOperationPorts
            node={placed.node}
            staged={stagedOperation}
            copy={copy}
            selectedSource={selectedConnectionSource ?? null}
            onSelectSource={onSelectConnectionSource}
            onConnect={onConnectOperation}
          />
        )}
        <RelationalCardExecution node={placed.node} />
        <CanvasRelationalTreeCardDetail
          node={placed.node}
          label={copy.relationalTreeDetailLabel}
          graph={semanticGraph}
          expanded={detailed}
          stagedOperation={stagedOperation}
          onToggle={onToggleDetail}
        />
      </li>
    </CanvasRelationalTreeCardMenu>
  );
}

function useRelationalRemovalImpact(relationId: string | null): true | undefined {
  const pending = useContext(CanvasCardRemovalContext)?.pending;
  if (pending == null || relationId == null) return undefined;
  return pending.affectedIds.includes(relationId) || undefined;
}

function RelationalCardExecution({
  node,
}: Readonly<{ node: CanvasRelationalTreePlacedNode['node'] }>) {
  const execution = useCanvasRelationalOperationExecution(node);
  if (execution == null) return null;
  return (
    <div className={styles.execution}>
      <CanvasNodeDataAction {...execution} />
      {execution.disabledReason == null ? null : (
        <p data-slot="canvas-operation-preview-reason" className={styles.previewReason}>
          {execution.disabledReason}
        </p>
      )}
    </div>
  );
}
