/** Present a pending destination on its model, including when the inspector is closed. */
import { createContext, useContext } from 'react';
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
      type="button"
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
