/** Owns Model-scoped inspector presentation and the current operation's local fallback. */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';

const BeginOperationEdit = createContext<(() => boolean) | null>(null);

export function useBeginOperationEdit(relationId: string | null) {
  const start = useContext(BeginOperationEdit);
  const [, update, active] = useInspectorPresentation(relationId);
  if (!start || !active) return null;
  if (!relationId) return null;
  return () => {
    if (!start()) return false;
    update({ tab: 'properties', editing: true, selectedOnly: false });
    return true;
  };
}

export const CanvasOperationExpressionHost = createContext<Readonly<{
  host: HTMLDivElement | null;
  openProperties: () => void;
}> | null>(null);

type InspectorPresentation = Readonly<{ tab?: string; editing?: boolean; selectedOnly?: boolean }>;
type InspectorSelection = InspectorPresentation & Readonly<{ relationId: string }>;
type InspectorTabsValue = readonly [
  InspectorSelection | null,
  Dispatch<SetStateAction<InspectorSelection | null>>,
  boolean,
];

const InspectorTabs = createContext<InspectorTabsValue | null>(null);
export const CanvasOutputPresentation = createContext({
  editing: true,
  showExcluded: true,
  active: false,
});

export function useCanvasOutputPresentation() {
  return useContext(CanvasOutputPresentation);
}

export function CanvasOperationInspectorTabs({
  children,
  resetRevision = 0,
  startEdit,
  allowEdit = true,
  active = true,
}: Readonly<{
  children: ReactNode;
  startEdit?: () => boolean;
  allowEdit?: boolean;
  resetRevision?: number;
  active?: boolean;
}>): JSX.Element {
  const [selection, setSelection] = useState<InspectorSelection | null>(null);
  useEffect(() => {
    setSelection((current) =>
      current == null ? null : { ...current, editing: false, selectedOnly: false }
    );
  }, [resetRevision]);
  const value = useMemo(() => [selection, setSelection, active] as const, [selection, active]);
  return (
    <BeginOperationEdit.Provider value={allowEdit && startEdit ? startEdit : null}>
      <InspectorTabs.Provider value={value}>{children}</InspectorTabs.Provider>
    </BeginOperationEdit.Provider>
  );
}

function matchingSelection(selection: InspectorSelection | null, relationId: string) {
  return selection?.relationId === relationId ? selection : undefined;
}

function readPresentation(
  shared: InspectorTabsValue | null,
  relationId: string | null | undefined,
  local: InspectorPresentation
): InspectorPresentation {
  if (shared == null || relationId == null) return local;
  return matchingSelection(shared[0], relationId) ?? {};
}

export function useInspectorPresentation(relationId: string | null | undefined) {
  const shared = useContext(InspectorTabs);
  const select = shared?.[1];
  const [local, setLocal] = useState<InspectorPresentation>({});
  const update = useCallback(
    (changes: Partial<InspectorPresentation>) => {
      if (select == null || relationId == null) {
        setLocal((previous) => ({ ...previous, ...changes }));
        return;
      }
      select((previous) => ({
        ...matchingSelection(previous, relationId),
        relationId,
        ...changes,
      }));
    },
    [select, relationId]
  );
  return [readPresentation(shared, relationId, local), update, shared?.[2] ?? true] as const;
}

export function useCanvasInspectorEditing(relationId: string | null | undefined) {
  const [presentation, update] = useInspectorPresentation(relationId);
  const setEditing = useCallback(
    (editing: boolean) => update({ editing, selectedOnly: false }),
    [update]
  );
  return [presentation.editing ?? false, setEditing] as const;
}

/** Select the final Output tab without settling or replacing its edit transaction. */
export function useCanvasInspectorOutputSelection(
  relationId: string | null | undefined
): () => void {
  const [, update] = useInspectorPresentation(relationId);
  return useCallback(() => update({ tab: 'output' }), [update]);
}
