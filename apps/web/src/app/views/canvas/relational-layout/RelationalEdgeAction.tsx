/** Accessible selection and contextual removal shared by editable relation lines. */
import { useEdgeGesture } from './useEdgeGesture';
import type { CanvasConnection } from '../canvasEdgeInsertion';
import { RelationalConnectionMenu } from './RelationalConnectionMenu';

export function RelationalEdgeAction({
  connection,
  path,
  removeLabel,
  slot,
  port,
  onSelect,
  onDisconnect,
}: Readonly<{
  connection?: CanvasConnection;
  path: string;
  removeLabel: string;
  slot: string;
  port?: number;
  onSelect?: () => void;
  onDisconnect?: () => void;
}>): JSX.Element | null {
  const { insert, handlers } = useEdgeGesture({ connection, onSelect, onDisconnect, removeLabel });
  if (!insert && !onDisconnect) return null;
  return (
    <g className="group/relational-edge">
      <RelationalConnectionMenu
        removeLabel={removeLabel}
        onInsert={insert}
        onDisconnect={onDisconnect}
      >
        <path
          data-slot={slot}
          data-insert-producer={insert ? connection?.producer : undefined}
          data-insert-consumer={insert ? connection?.consumer : undefined}
          data-port={port}
          d={path}
          fill="none"
          stroke="transparent"
          strokeWidth="14"
          pointerEvents="stroke"
          className="pointer-events-auto cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          {...handlers}
        />
      </RelationalConnectionMenu>
    </g>
  );
}
