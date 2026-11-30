/** Owned concern: render a graph node port handle with Canvas-owned presentation tokens. */
import { Handle, Position, useNodeConnections } from '@xyflow/react';
import { useId, type KeyboardEvent } from 'react';

import { canvasNodeEmbeddedControlProps } from './canvasNodeInteractionBoundary';
import styles from './CanvasNodePortHandle.module.css';

export type CanvasNodePortHandleKind = 'source' | 'target';
export type CanvasNodePortTone = 'source' | 'model' | 'test' | 'output' | 'control';
export type CanvasNodePortCompatibilityView = Readonly<{
  state: 'available' | 'blocked' | 'unavailable';
  compatibleNodeNames: readonly string[];
  description: string;
}>;

type CanvasNodePortHandleProps = Readonly<{
  nodeId: string;
  kind: CanvasNodePortHandleKind;
  id: string;
  tone?: CanvasNodePortTone;
  label?: string;
  compatibility?: CanvasNodePortCompatibilityView;
  variant?: 'node' | 'column';
  active?: boolean;
  onActivate?: () => void;
}>;

function activatePort(event: KeyboardEvent<HTMLDivElement>, onActivate?: () => void): void {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  event.stopPropagation();
  if (onActivate) onActivate();
  else event.currentTarget.click();
}

export function CanvasNodePortHandle({
  nodeId,
  kind,
  id,
  tone = 'control',
  label,
  compatibility,
  variant = 'node',
  active = false,
  onActivate,
}: CanvasNodePortHandleProps): JSX.Element {
  const connections = useNodeConnections({ id: nodeId, handleId: id, handleType: kind });
  const generatedHintId = useId();

  return (
    <>
      <Handle
        id={id}
        type={kind}
        position={kind === 'source' ? Position.Right : Position.Left}
        data-slot="canvas-node-port-handle"
        data-connected={connections.length > 0}
        {...canvasNodeEmbeddedControlProps}
        data-port={kind}
        data-port-variant={variant}
        data-tone={tone}
        data-port-compatibility={compatibility?.state}
        role="button"
        aria-label={label}
        aria-describedby={compatibility && generatedHintId}
        aria-pressed={variant === 'column' ? active : undefined}
        tabIndex={0}
        title={compatibility?.description}
        onKeyDown={(event) => activatePort(event, onActivate)}
        className={styles.portHandle}
      />
      {compatibility && (
        <span
          id={generatedHintId}
          data-slot="canvas-node-port-compatibility-hint"
          data-port={kind}
          data-port-compatibility={compatibility.state}
          className={styles.portCompatibilityHint}
        >
          {compatibility.compatibleNodeNames.join(', ') || compatibility.description}
        </span>
      )}
    </>
  );
}
