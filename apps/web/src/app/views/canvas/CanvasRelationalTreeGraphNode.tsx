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
import { CanvasCompactJoinCard } from './CanvasCompactJoinCard';
import type { CanvasCompactJoinGroup } from './canvasCompactJoinGroups';
import styles from './CanvasRelationalTreeCard.module.css';

type RelationalGraphNodeProps = Readonly<{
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
  compactGroup?: CanvasCompactJoinGroup;
  onToggleCompactJoin?: (id: string) => void;
  onSelectGroupMember?: (node: CanvasRelationalTreePlacedNode['node']) => void;
}>;

export function CanvasRelationalTreeGraphNode(props: RelationalGraphNodeProps): JSX.Element {
  const {
    placed,
    selected,
    copy,
    onSelect,
    onExpand,
    onRemove,
    movable,
    pending = false,
    stagedOperation,
    compactGroup,
  } = props;
  const removalImpact = useRelationalRemovalImpact(placed.node.relationId);
  const { operator, relationId } = placed.node;
  const joinId = operator === 'join' || operator === 'cross' ? relationId : null;
  const detailed = props.expanded && props.semanticGraph != null;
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
        data-relational-card-drop-id={joinId ?? undefined}
        data-compact-join={compactGroup != null || undefined}
      >
        <CanvasRelationalTreeNodeButton
          placed={placed}
          selected={selected}
          copy={copy}
          onSelect={onSelect}
          onExpand={onExpand}
          onDelete={cardDeleteAction(relationId, onRemove)}
          detailed={detailed || compactGroup != null}
          movable={movable}
          stagedOperation={stagedOperation}
          pending={pending}
          missingInput={stagedOperation?.inputs.includes(null)}
          hideDetail={stagedOperation != null && !pending}
        />
        <CanvasJoinDiagnosticNotice node={placed.node} onSelect={onSelect} onExpand={onExpand} />
        <RelationalCardPorts {...props} />
        <RelationalCardExecution node={placed.node} />
        <RelationalCardDetails {...props} joinId={joinId} />
      </li>
    </CanvasRelationalTreeCardMenu>
  );
}

function cardDeleteAction(
  relationId: string | null,
  onRemove: RelationalGraphNodeProps['onRemove']
) {
  return onRemove == null || relationId == null ? undefined : () => onRemove(relationId);
}

function RelationalCardPorts({
  placed,
  stagedOperation,
  copy,
  selectedConnectionSource,
  onSelectConnectionSource,
  onConnectOperation,
}: RelationalGraphNodeProps) {
  if (onSelectConnectionSource == null || onConnectOperation == null) return null;
  return (
    <CanvasRelationalOperationPorts
      node={placed.node}
      staged={stagedOperation}
      copy={copy}
      selectedSource={selectedConnectionSource ?? null}
      onSelectSource={onSelectConnectionSource}
      onConnect={onConnectOperation}
    />
  );
}

function RelationalCardDetails({
  placed,
  copy,
  expanded,
  semanticGraph,
  stagedOperation,
  onToggleDetail,
  compactGroup,
  onToggleCompactJoin,
  onSelectGroupMember,
  joinId,
}: RelationalGraphNodeProps & { joinId: string | null }) {
  const canToggle = joinId != null && onToggleCompactJoin != null;
  return (
    <>
      {compactGroup == null && (
        <CanvasRelationalTreeCardDetail
          node={placed.node}
          label={copy.relationalTreeDetailLabel}
          graph={semanticGraph}
          expanded={expanded}
          stagedOperation={stagedOperation}
          onToggle={onToggleDetail}
        />
      )}
      {canToggle && (
        <CanvasCompactJoinCard
          group={compactGroup}
          copy={copy}
          onToggle={() => onToggleCompactJoin(joinId)}
          onSelectMember={onSelectGroupMember}
        />
      )}
    </>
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
