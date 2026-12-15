/** Render existing JOIN stages and their input occurrences inside the parent card. */
import { joinPortLabel } from './canvasJoinGroupTopology';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { resolveCanvasRelationalNodeCopy } from './canvasRelationalNodePresentation';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import type { CanvasCompactJoinGroup } from './canvasCompactJoinGroups';
import styles from './CanvasRelationalTreeCard.module.css';

export function CanvasCompactJoinCard({
  group,
  copy,
  onToggle,
  onSelectMember,
}: Readonly<{
  group?: CanvasCompactJoinGroup;
  copy: CanvasRelationalTreeWorkbenchCopy;
  onToggle: () => void;
  onSelectMember?: (node: CanvasRelationalTreeNode) => void;
}>) {
  const language = useApplicationLanguageStore((state) => state.language);
  const labels = resolveCanvasSemanticEditorCopy(language).joinRecovery;
  const compact = group != null;
  const label = compact ? labels.expandInputs : labels.compactInputs;
  const Icon = compact ? Maximize2 : Minimize2;
  return (
    <>
      <button
        type="button"
        className={styles.compactToggle}
        data-slot="canvas-join-compact-toggle"
        title={label}
        aria-label={labels.compactInputs}
        aria-pressed={compact}
        onClick={onToggle}
      >
        <Icon aria-hidden="true" />
      </button>
      {group && <CompactJoinMembers group={group} copy={copy} onSelectMember={onSelectMember} />}
    </>
  );
}

function CompactJoinMembers({
  group,
  copy,
  onSelectMember,
}: Readonly<{
  group: CanvasCompactJoinGroup;
  copy: CanvasRelationalTreeWorkbenchCopy;
  onSelectMember?: (node: CanvasRelationalTreeNode) => void;
}>) {
  return (
    <div className={styles.compactMembers} data-slot="canvas-join-compact-members">
      {group.inputs.map((input, index) => {
        const { title: kind } = resolveCanvasRelationalNodeCopy(input, copy);
        const name = input.operator === 'reference' ? (input.displayName ?? kind) : kind;
        const title =
          group.inputs.length === 2 ? joinPortLabel(index, name) : `${index + 1} · ${name}`;
        return (
          <button
            key={`${index}:${input.locator}`}
            type="button"
            data-slot="canvas-join-compact-input"
            className={styles.compactInput}
            title={title}
            onClick={() => onSelectMember?.(input)}
          >
            {title}
          </button>
        );
      })}
      {group.stages.slice(0, -1).map((stage) => {
        const { title } = resolveCanvasRelationalNodeCopy(stage, copy);
        return (
          <button
            key={stage.locator}
            type="button"
            data-slot="canvas-join-compact-stage"
            className={styles.compactStage}
            title={title}
            onClick={() => onSelectMember?.(stage)}
          >
            {title}
          </button>
        );
      })}
    </div>
  );
}
