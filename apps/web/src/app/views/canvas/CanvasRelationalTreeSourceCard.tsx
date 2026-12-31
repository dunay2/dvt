/** Owned concern: render one keyboard-accessible, draggable relational source reference. */
import { Check, Circle, Table2, TriangleAlert } from 'lucide-react';
import type {
  CanvasRelationalTreeCatalogueItem,
  CanvasRelationalTreeWorkbenchCopy,
} from './canvasRelationalTreeWorkbench.types';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasExplorerCopy } from './explorer/canvasExplorerCopy';
import { writeCanvasRelationalSourceDrag } from './canvasRelationalTreeDrag';

const stateClass = {
  participating: 'bg-(--surface-selected) text-(--text-muted)',
  pending: 'bg-(--surface-selected) text-(--status-warning)',
  missing: 'bg-(--surface-selected) text-(--status-danger)',
} as const;

export function CanvasRelationalTreeSourceCard({
  item,
  count,
  copy,
  draggable,
  onSelect,
}: Readonly<{
  item: CanvasRelationalTreeCatalogueItem;
  count: number;
  copy: CanvasRelationalTreeWorkbenchCopy;
  draggable: boolean;
  onSelect: (item: CanvasRelationalTreeCatalogueItem) => void;
}>): JSX.Element {
  const labels = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  const stateLabel = {
    participating: copy.relationalTreeParticipatingLabel,
    pending: copy.relationalTreePendingLabel,
    missing: copy.relationalTreeMissingLabel,
  } as const;
  const StatusIcon = { participating: Check, pending: Circle, missing: TriangleAlert }[item.state];
  const missing = item.state === 'missing' || !item.sourceNodeId;
  const canDrag = draggable && !missing;
  const hint = draggable ? copy.relationalTreeSourceActionHint : null;
  const title = [item.label, stateLabel[item.state], item.reason, hint].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      title={title}
      data-slot="canvas-relational-tree-source"
      data-node-id={item.sourceNodeId ?? undefined}
      aria-pressed={item.selected === true}
      draggable={canDrag}
      onDragStart={(event) => {
        if (!canDrag || !item.sourceNodeId) {
          event.preventDefault();
          return;
        }
        writeCanvasRelationalSourceDrag(event.dataTransfer, item.sourceNodeId);
      }}
      disabled={missing}
      onClick={() => {
        if (item.selectable !== false) onSelect(item);
      }}
      className="flex h-9 w-full items-center gap-2 rounded border border-(--border-subtle) bg-(--surface-panel) px-2 text-left enabled:cursor-grab enabled:hover:border-(--primary) enabled:active:cursor-grabbing aria-pressed:border-(--primary) aria-pressed:ring-1 aria-pressed:ring-(--primary) focus-visible:outline-[length:var(--focus-ring-width)] focus-visible:outline-(--focus-ring) focus-visible:outline-offset-[var(--focus-ring-offset)] disabled:cursor-default"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <Table2 aria-hidden="true" className="size-4 shrink-0 text-(--primary)" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[length:var(--text-body)] leading-(--text-body-line-height) font-medium text-(--text-strong)">
            {item.label}
          </span>
        </span>
      </span>
      <span
        title={stateLabel[item.state]}
        className={`inline-flex size-4 shrink-0 items-center justify-center rounded ${stateClass[item.state]}`}
      >
        <StatusIcon aria-hidden="true" className="size-3" />
        <span className="sr-only">{stateLabel[item.state]}</span>
      </span>
      <span
        className="shrink-0 rounded bg-(--surface-selected) px-1.5 font-mono text-xs tabular-nums text-(--text-strong)"
        title={labels.instanceCount}
      >
        <span className="sr-only">{labels.instanceCount} </span>
        <span data-slot="model-input-count">{count}</span>
      </span>
      {item.reason == null ? null : <span className="sr-only">{item.reason}</span>}
    </button>
  );
}
