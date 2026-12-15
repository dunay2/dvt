/** Show output exclusions at the execution point and select the original draft card. */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { excludedCanvasOperations } from './canvasEdgeInsertion';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { resolveCanvasRelationalOperationPresentation } from './canvasRelationalOperationPresentation';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';

const Slot = createContext<{
  host: HTMLElement | null;
  attach: (node: HTMLElement | null) => void;
} | null>(null);

export function ModelExecutionSlot({ children }: { children: ReactNode }) {
  const [host, attach] = useState<HTMLElement | null>(null);
  return <Slot.Provider value={{ host, attach }}>{children}</Slot.Provider>;
}

export function ModelExecutionNotice() {
  const slot = useContext(Slot);
  return slot ? <span ref={slot.attach} className="empty:hidden" /> : null;
}

export function CanvasExcludedOperations({
  model,
  copy,
  openInspector,
  host,
}: Readonly<{
  model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
  copy: CanvasRelationalTreeWorkbenchCopy;
  openInspector: () => void;
  host?: HTMLElement | null;
}>) {
  const sql = useContext(Slot);
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = resolveCanvasSemanticEditorCopy(language).connections;
  const { staged, output } = model.session;
  const excluded = excludedCanvasOperations(staged.operations, output.relationId);
  if (!excluded.length) return null;
  const summary =
    excluded.length + ' ' + (excluded.length === 1 ? labels.excluded : labels.excludedMany);
  const notice = (
    <select
      data-slot="canvas-excluded-operations"
      aria-label={summary}
      value=""
      className="max-w-44 rounded border border-current bg-(--surface-panel) px-1 text-xs text-(--status-warning)"
      onChange={(event) => {
        staged.select(event.target.value);
        openInspector();
      }}
    >
      <option value="" disabled>
        {summary}
      </option>
      {excluded.map((operation, index) => (
        <option key={operation.id} value={operation.id}>
          {index + 1} ·{' '}
          {copy[resolveCanvasRelationalOperationPresentation(operation.operation).labelKey]}
        </option>
      ))}
    </select>
  );
  const target = sql?.host ?? host;
  return target ? createPortal(notice, target) : null;
}
