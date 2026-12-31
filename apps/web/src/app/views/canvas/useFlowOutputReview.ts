/** Move the workbench to the reviewed Flow without implicitly changing the plan. */
import { createContext, useCallback, useContext, useState } from 'react';
import { WorkbenchActivation } from '../../components/shell/workbenchContext';
import type { CanvasInspectorCommand } from '../../stores/canvasInspectorTarget';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';

export const FlowOutputPickerContext = createContext<(() => void) | null>(null);

export function useFlowOutputReview({
  canvasId,
  readiness,
  showCanvas,
  inspect,
  models,
  activeModelId,
}: Readonly<{
  canvasId: string | null;
  readiness: PlanRunReadinessReadModel;
  models: ReadonlySet<string>;
  activeModelId?: string;
  showCanvas: () => void;
  inspect: CanvasInspectorCommand;
}>) {
  const activate = useContext(WorkbenchActivation);
  const [requested, setRequested] = useState<string | null>(null);
  const close = useCallback(() => setRequested(null), []);
  const count = readiness.diagnostic?.outputCandidates?.length;
  const multiple = count != null && count > 1;
  const model = activeModelId && models.has(activeModelId) ? activeModelId : onlyModel(models);
  const review = () =>
    activate('canvas', () => {
      showCanvas();
      const selected = readiness.outputReview?.selected;
      if (selected) {
        void inspect({ kind: 'canonical-node', nodeId: selected.modelId });
        return;
      }
      if (count === 0 && model) {
        void inspect({ kind: 'canonical-node', nodeId: model }, 'inputs-outputs');
        return;
      }
      if (multiple) {
        setRequested(canvasId);
        return;
      }
      focusAfterCanvasNavigation(
        '[data-slot="canvas-preview-output-choices"] :is(button, select), [data-slot="canvas-preview-output-choices"][tabindex]'
      );
    });
  const picker = multiple && requested != null && requested === canvasId ? close : null;
  return { review: count === 0 && !model ? undefined : review, picker };
}

function onlyModel(models: ReadonlySet<string>) {
  if (models.size === 1) return [...models][0];
  return undefined;
}
