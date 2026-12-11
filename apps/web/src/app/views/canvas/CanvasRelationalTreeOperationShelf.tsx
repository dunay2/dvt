/** Owned concern: expose admitted operations for independent placement on the graph. */
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import { CanvasOperationMenu } from './operation-menu/CanvasOperationMenu';
import { buildCanvasOperationMenuItems } from './operation-menu/canvasOperationMenuModel';
import { resolveCanvasOperationMenuCopy } from './operation-menu/canvasOperationMenuCopy';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import {
  resolveCanvasRelationalProjectionChoice,
  resolveCanvasRelationalStagedOperationChoices,
} from './canvasRelationalOperationChoices';
import type { CanvasStagedOperationActions } from './canvasStagedOperationActions';
import { useContext, type ContextType } from 'react';
import { CanvasCardRemovalContext } from './CanvasCardRemovalContext';
import { CanvasCardRemovalBar } from './CanvasCardRemovalBar';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { resolveCanvasRelationalOperationPresentation } from './canvasRelationalOperationPresentation';
import type { CanvasRemovalCard } from './canvasCardRemoval';
import { useCanvasRelationalOperationMenu } from './operation-menu/CanvasRelationalOperationMenuContext';
import { useRelationalLayout } from './relational-layout/RelationalLayoutSession';
import styles from './CanvasRelationalTreeWorkbench.module.css';

type Removal = ContextType<typeof CanvasCardRemovalContext>;

export function CanvasRelationalTreeOperationShelf({
  copy,
  editable,
  onStageOperation,
}: Readonly<{
  copy: CanvasRelationalTreeWorkbenchCopy;
  editable: boolean;
  onStageOperation?: CanvasStagedOperationActions['stage'];
}>): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const removal = useContext(CanvasCardRemovalContext);
  const menuCopy = resolveCanvasOperationMenuCopy(language);
  const menu = useCanvasRelationalOperationMenu();
  const layout = useRelationalLayout();
  const canStage = editable && (menu?.enabled ?? true);
  const choices = [
    resolveCanvasRelationalProjectionChoice(!canStage),
    ...resolveCanvasRelationalStagedOperationChoices(!canStage),
  ];
  const items = buildCanvasOperationMenuItems({
    choices,
    editable: canStage,
    copy,
  });
  return (
    describeRemoval(removal, copy, language) ?? (
      <section data-slot="canvas-relational-tree-operation-shelf" className={styles.operationShelf}>
        <CanvasOperationMenu
          items={items}
          copy={menuCopy}
          onStage={(next) => {
            if (!canStage) return;
            const id = onStageOperation?.(next);
            if (id == null) return;
            layout.autoFit.current = false;
            const point = menu?.request?.canvasPosition;
            if (point == null) layout.pendingViewportPlacement.current = id;
            else layout.setPosition(id, point);
          }}
        />
      </section>
    )
  );
}

function describeRemoval(
  removal: Removal,
  copy: CanvasRelationalTreeWorkbenchCopy,
  language: string
): JSX.Element | null {
  if (removal == null) return null;
  const removalCopy = resolveCanvasSemanticEditorCopy(language).cardRemoval;
  if (removal.pending == null)
    return removal.error == null ? null : (
      <CanvasCardRemovalBar
        title={removalCopy.errors[removal.error]}
        cancelLabel={removalCopy.dismiss}
        confirmLabel={removalCopy.confirm}
        onCancel={removal.clearError}
      />
    );
  const name = (card: CanvasRemovalCard) =>
    card.displayName ?? copy[resolveCanvasRelationalOperationPresentation(card.operation).labelKey];
  const { target, dependents, disconnectsOutput } = removal.pending;
  const description =
    dependents.length > 0
      ? removalCopy.dependents.replace('{cards}', dependents.map(name).join(' · '))
      : disconnectsOutput
        ? removalCopy.output
        : removalCopy.preserve;
  return (
    <CanvasCardRemovalBar
      targetId={target.id}
      title={removalCopy.title.replace('{name}', name(target))}
      description={description}
      cancelLabel={removalCopy.cancel}
      confirmLabel={removalCopy.confirm}
      onCancel={removal.cancel}
      onConfirm={removal.confirm}
    />
  );
}
