/** Owned concern: render a graph node port handle with Canvas-owned presentation tokens. */
import { Handle, Position, useNodeConnections } from '@xyflow/react';
import { useId, useState, type KeyboardEvent } from 'react';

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

const idleNameLimit = 3;

function useCompatibilityHint(compatibility?: CanvasNodePortCompatibilityView) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  if (!compatibility) return undefined;
  const names = compatibility.compatibleNodeNames;
  const remaining = names.length - idleNameLimit;
  // An idle graph can have a compatible name for nearly every pair of ports.
  const summary =
    remaining > 0 && !focused && !hovered
      ? names.slice(0, idleNameLimit).join(', ') + ' (+' + remaining + ')'
      : undefined;
  return {
    title: summary ?? compatibility.description,
    text: summary ?? (names.join(', ') || compatibility.description),
    events:
      remaining > 0
        ? {
            onFocus: () => setFocused(true),
            onBlur: () => setFocused(false),
            onPointerEnter: () => setHovered(true),
            onPointerLeave: () => setHovered(false),
          }
        : undefined,
  };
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
  const hint = useCompatibilityHint(compatibility);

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
        title={hint?.title}
        {...hint?.events}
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
          {hint?.text}
        </span>
      )}
    </>
  );
}
