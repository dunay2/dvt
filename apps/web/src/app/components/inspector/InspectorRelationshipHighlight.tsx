/** A transient relationship belongs to one open inspector. Never write it into graph selection. */
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
  type ReactNode,
} from 'react';

import { Check } from 'lucide-react';
import { cn } from '../ui/utils';
import { inspectorPropertyClasses as styles } from './inspectorVisualTokens';

type Link = Readonly<{ id: string; source: string; target: string; ariaLabel?: string }>;
type Highlight = Readonly<{ owner: string; rowId: string; relatedId: string }>;
type Projection = Readonly<{
  owner: string;
  active: Highlight | null;
  link: Link | undefined;
  setActive: Dispatch<SetStateAction<Highlight | null>>;
}>;

const RelationshipContext = createContext<Projection | null>(null);

function findLink(edges: readonly Link[], nodeId: string, selection: Highlight) {
  const inbound = selection.rowId.startsWith('input:');
  const source = inbound ? selection.relatedId : nodeId;
  const target = inbound ? nodeId : selection.relatedId;
  return edges.find((edge) => edge.source === source && edge.target === target);
}

export function InspectorRelationshipHighlight({
  children,
  documentKey,
  inspectedId,
  edges,
}: Readonly<{
  documentKey: string;
  inspectedId: string | undefined;
  edges: readonly Link[];
  children: ReactNode;
}>): JSX.Element {
  const [active, setActive] = useState<Highlight | null>(null);
  const owner = JSON.stringify([documentKey, inspectedId]);
  const link =
    inspectedId && active?.owner === owner ? findLink(edges, inspectedId, active) : undefined;
  const value = useMemo(
    () => (inspectedId == null ? null : { owner, active, link, setActive }),
    [active, link, inspectedId, owner]
  );
  return <RelationshipContext.Provider value={value}>{children}</RelationshipContext.Provider>;
}

export function useHighlightedRelationship() {
  return useContext(RelationshipContext)?.link;
}

function activeRow(context: Projection | null, rowId: string, relatedId: string | undefined) {
  const selection = context?.active;
  if (!selection || selection.owner !== context?.owner) return null;
  return selection.rowId === rowId && selection.relatedId === relatedId ? selection : null;
}

function useClearOnExit(current: Highlight | null, setActive: Projection['setActive'] | undefined) {
  useLayoutEffect(() => {
    if (!current || !setActive) return;
    return () => setActive((active) => (active === current ? null : active));
  }, [current, setActive]);
}

function useInspectorRelationship(rowId: string, relatedId: string | undefined) {
  const context = useContext(RelationshipContext);
  const current = activeRow(context, rowId, relatedId);
  useClearOnExit(current, context?.setActive);
  if (!relatedId || !context) return undefined;
  return {
    pressed: current != null,
    label: current ? context.link?.ariaLabel : undefined,
    toggle: () => context.setActive(current ? null : { owner: context.owner, rowId, relatedId }),
  };
}

export function InspectorRelationshipAction({
  rowId,
  nodeId,
  activate,
  children,
}: Readonly<{
  rowId: string;
  nodeId: string | undefined;
  activate: () => void;
  children: ReactNode;
}>): JSX.Element {
  const highlight = useInspectorRelationship(rowId, nodeId);
  return (
    <button
      type="button"
      className={cn(
        styles.records.relationshipCard,
        'relative block w-full cursor-pointer text-left hover:bg-(--surface-selected) focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--focus-ring)',
        highlight &&
          'pr-7 aria-pressed:bg-(--surface-selected) aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-(--focus-ring)'
      )}
      aria-pressed={highlight?.pressed}
      onDoubleClick={activate}
      onClick={(event) => {
        if (highlight) highlight.toggle();
        else if (event.detail === 0) activate();
      }}
    >
      {children}
      {highlight?.pressed ? (
        <Check
          aria-hidden="true"
          className="absolute right-2 top-1/2 size-4 -translate-y-1/2 text-(--focus-ring)"
        />
      ) : null}
      {highlight && (
        <span role="status" className="sr-only">
          {highlight.label}
        </span>
      )}
    </button>
  );
}
