/** Present the connection and preview controls of a relational card. */
import { CanvasNodeDataAction } from '../../components/canvas/CanvasNodeDataAction';
import { CanvasRelationalOperationPorts } from './CanvasRelationalOperationPorts';
import type { CanvasRelationalTreePlacedNode } from './canvasRelationalTreeGeometry';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { useCanvasRelationalOperationExecution } from './useCanvasRelationalOperationExecution';
import styles from './CanvasRelationalTreeCard.module.css';

export type RelationalCardActionsProps = Readonly<{
  placed: CanvasRelationalTreePlacedNode;
  copy: CanvasRelationalTreeWorkbenchCopy;
  stagedOperation?: CanvasStagedOperation;
  selectedConnectionSource?: string | null;
  onSelectConnectionSource?: (relationId: string) => void;
  onConnectOperation?: (operationId: string, port: number, relationId: string) => void;
}>;

export function CanvasRelationalTreeCardActions({
  placed,
  copy,
  stagedOperation,
  selectedConnectionSource,
  onSelectConnectionSource,
  onConnectOperation,
}: RelationalCardActionsProps): JSX.Element {
  const { node } = placed;
  const execution = useCanvasRelationalOperationExecution(node);
  return (
    <>
      {onSelectConnectionSource != null && onConnectOperation != null ? (
        <CanvasRelationalOperationPorts
          node={node}
          staged={stagedOperation}
          copy={copy}
          selectedSource={selectedConnectionSource ?? null}
          onSelectSource={onSelectConnectionSource}
          onConnect={onConnectOperation}
        />
      ) : null}
      {execution == null ? null : (
        <div className={styles.execution}>
          <CanvasNodeDataAction {...execution} />
          {execution.disabledReason == null ? null : (
            <p data-slot="canvas-operation-preview-reason" className={styles.previewReason}>
              {execution.disabledReason}
            </p>
          )}
        </div>
      )}
    </>
  );
}
