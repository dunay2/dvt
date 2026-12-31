/** Model input actions and the selected inspector occupy one measured column. */
import { createContext, useContext, useState, type MouseEvent, type ReactNode } from 'react';
import { ModelLineageHighlight } from './ModelLineageHighlight';
import { isCanvasElement } from '../../components/canvas/canvasNodeInteractionBoundary';
import { isCanvasBackgroundTarget } from './canvasViewportInteraction';
import { useInspectorPresentation } from './canvasOperationInspectorPresentation';
import type { CanvasModelOutputInspectorState } from './useModelOutputSelection';
import { Settings2 } from 'lucide-react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import {
  CanvasExplorerSearch,
  CanvasExplorerSection,
} from './explorer/CanvasExplorerCatalog.templates';
import { resolveCanvasExplorerCopy } from './explorer/canvasExplorerCopy';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';
import { CanvasRelationalTreeSourceCatalogue } from './CanvasRelationalTreeSourceCatalogue';
import styles from './CanvasModelInspectorDock.module.css';

import { canvasModelInputInstances } from './canvasModelInputInstances';
import { useCanvasRelationalTreeCatalogue } from './useCanvasRelationalTreeCatalogue';
import type { CanvasRelationalTreeProjection } from './canvasRelationalTreeProjection';

type VisibleModel = CanvasRelationalTreeProjection | null;
const Inputs = createContext<ReturnType<typeof useModelInspection> | null>(null);
type Inspection = Readonly<{
  model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
  copy: CanvasRelationalTreeWorkbenchCopy;
  modelOutput: CanvasModelOutputInspectorState;
  pendingCondition: boolean;
  onExpandedChange: (expanded: boolean) => void;
}>;
function useModelInspection(props: Inspection) {
  const { model, modelOutput, onExpandedChange, pendingCondition } = props;
  const [, present] = useInspectorPresentation(
    model.session.active ? model.session.output.relationId : model.projection?.root.relationId
  );
  function showModel(): void {
    if (pendingCondition) return;
    onExpandedChange(false);
    modelOutput.inspect();
    present({ tab: 'properties', editing: false, selectedOnly: false });
  }
  function onBackground(event: MouseEvent): void {
    if (event.defaultPrevented || !isCanvasElement(event.target)) return;
    const viewport = event.target.closest(
      '[data-slot="canvas-relational-tree-viewport"],[data-slot="canvas-relational-tree-draft-viewport"]'
    );
    if (isCanvasBackgroundTarget(event.target, viewport)) showModel();
  }
  function showInput(): void {
    modelOutput.setOpen(false);
    onExpandedChange(true);
  }
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(true);
  return { inspection: props, showModel, showInput, onBackground, query, setQuery, open, setOpen };
}

export function CanvasModelInputProvider({
  inspection,
  children,
}: Readonly<{ inspection: Inspection; children: ReactNode }>): JSX.Element {
  const actions = useModelInspection(inspection);
  return (
    <Inputs.Provider value={actions}>
      <div
        data-slot="canvas-relational-tree-surface"
        onClick={actions.onBackground}
        data-inspecting-output={inspection.modelOutput.open || undefined}
        className={styles.surface}
      >
        <ModelLineageHighlight>{children}</ModelLineageHighlight>
      </div>
    </Inputs.Provider>
  );
}

export function useInspectModelInput() {
  const actions = useContext(Inputs);
  if (!actions) return null;
  const { model, pendingCondition, modelOutput } = actions.inspection;
  if (pendingCondition || modelOutput.pending) return null;
  return (id: string) => {
    model.selectRelation(id);
    actions.showInput();
  };
}

function ModelInputs({
  projection,
  actions,
}: Readonly<{
  projection: VisibleModel;
  actions: ReturnType<typeof useModelInspection>;
}>): JSX.Element {
  const {
    inspection,
    showModel: onModel,
    showInput: onInspect,
    open,
    setOpen,
    query,
    setQuery,
  } = actions;
  const { model, copy, pendingCondition: pending } = inspection;
  const labels = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  const writable = model.authoringAvailable && !pending;
  const { occurrences } = model.session;
  const catalogue = useCanvasRelationalTreeCatalogue({
    ...model.catalogueQuery,
    projection,
    occurrences,
    operations: model.session.staged.operations,
  });
  const instances = canvasModelInputInstances(
    projection?.inputs ?? [],
    occurrences.pending.map(({ sourceNodeId, read }) => ({
      sourceNodeId,
      relationId: read.binding.relationId,
    }))
  );
  const add = (id: string) => {
    if (occurrences.drop(id) != null) onInspect();
  };
  return (
    <div className={styles.inputs}>
      <CanvasExplorerSection
        title={labels.modelInputs}
        count={catalogue.length}
        slot="canvas-model-inputs"
        open={open}
        onOpenChange={setOpen}
        action={
          <button
            type="button"
            className={styles.properties}
            disabled={pending}
            onClick={onModel}
            data-slot="model-inspect"
            aria-label={labels.modelProperties}
            title={labels.modelProperties}
          >
            <Settings2 size={16} aria-hidden="true" />
          </button>
        }
      >
        <CanvasExplorerSearch
          slot="canvas-model-input-search"
          label={labels.searchInputs}
          clearLabel={labels.clearInputs}
          value={query}
          onChange={setQuery}
        />
        <CanvasRelationalTreeSourceCatalogue
          items={catalogue}
          query={query}
          copy={copy}
          draggable={writable}
          instances={instances}
          onSelect={(item) => {
            if (pending || item.sourceNodeId == null) return;
            if (model.selectCatalogueItem(item, instances.get(item.sourceNodeId) ?? []))
              onInspect();
          }}
          occurrences={writable ? { rejection: occurrences.rejection, add } : undefined}
        />
      </CanvasExplorerSection>
    </div>
  );
}

export function CanvasModelInspectorDock({
  children,
  projection,
}: Readonly<{ children?: ReactNode; projection: VisibleModel }>): JSX.Element {
  const inputs = useContext(Inputs);
  return (
    <aside data-slot="canvas-model-inspector-dock" className={styles.dock}>
      {inputs == null ? null : <ModelInputs projection={projection} actions={inputs} />}
      <div className={styles.inspector}>{children}</div>
    </aside>
  );
}
