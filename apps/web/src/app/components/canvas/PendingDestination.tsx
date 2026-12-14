/** Present a pending destination on its model, including when the inspector is closed. */
import { createContext, useContext } from 'react';
import { canvasNodeEmbeddedControlProps } from './canvasNodeInteractionBoundary';
export const PendingDestinations = createContext<Readonly<{
  ids: ReadonlySet<string>;
  label: string;
  review: string;
  open: (id: string) => void;
}> | null>(null);

export function PendingDestination({ id }: { id: string }) {
  const pending = useContext(PendingDestinations);
  if (!pending?.ids.has(id)) return null;
  return (
    <button
      {...canvasNodeEmbeddedControlProps}
      type="button"
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      className="nodrag nopan"
      data-slot="pending-destination"
      onClick={(event) => {
        event.stopPropagation();
        pending.open(id);
      }}
    >
      {pending.label} · {pending.review}
    </button>
  );
}
