/** Share one current JOIN diagnosis between the card action and Properties. */
import { CircleAlert } from 'lucide-react';
import { createContext, useContext, useId, useMemo, type ReactNode } from 'react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { CanvasRelationalTreeAuthoringDto } from './canvasRelationalTreeAuthoringView';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import {
  inspectCanvasPendingJoin,
  type CanvasStagedJoinBlocker,
} from './canvasStagedCompositionConfiguration';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';
import styles from './CanvasRelationalTreeCard.module.css';

const PendingJoinDiagnosticsContext = createContext<Readonly<{
  targetId: string;
  blockers: ReadonlyMap<string, CanvasStagedJoinBlocker>;
}> | null>(null);

export function CanvasPendingJoinDiagnostics({
  data: { draft, inputs, pendingSources, stagedOperations },
  children,
}: Readonly<{ data: CanvasRelationalTreeAuthoringDto; children: ReactNode }>): JSX.Element {
  const targetId = useId();
  const value = useMemo(() => {
    const blockers = new Map<string, CanvasStagedJoinBlocker>();
    for (const operation of stagedOperations) {
      const blocker = inspectCanvasPendingJoin(
        operation,
        inputs,
        pendingSources,
        stagedOperations,
        draft
      );
      if (blocker != null) blockers.set(operation.id, blocker);
    }
    return { targetId, blockers };
  }, [targetId, draft, inputs, pendingSources, stagedOperations]);
  return (
    <PendingJoinDiagnosticsContext.Provider value={value}>
      {children}
    </PendingJoinDiagnosticsContext.Provider>
  );
}

export function useCanvasPendingJoinDiagnostic(operationId: string | null) {
  const diagnostics = useContext(PendingJoinDiagnosticsContext);
  if (operationId == null || diagnostics == null) return null;
  const blocker = diagnostics.blockers.get(operationId);
  return blocker == null ? null : { blocker, targetId: diagnostics.targetId };
}

export function CanvasPendingJoinNotice({
  node,
  onSelect,
}: Readonly<{
  node: Pick<CanvasRelationalTreeNode, 'locator' | 'relationId'>;
  onSelect: (locator: string) => void;
}>): JSX.Element | null {
  const diagnostic = useCanvasPendingJoinDiagnostic(node.relationId);
  const language = useApplicationLanguageStore((state) => state.language);
  if (diagnostic == null) return null;
  const label = resolveCanvasSemanticEditorCopy(language).joinRecovery.showProblem;
  return (
    <button
      type="button"
      data-slot="canvas-relational-join-diagnostic"
      className={styles.diagnostic}
      aria-label={label}
      title={label}
      onClick={() => {
        onSelect(node.locator);
        focusAfterCanvasNavigation(`[id="${diagnostic.targetId}"]`);
      }}
    >
      <CircleAlert aria-hidden="true" />
    </button>
  );
}
