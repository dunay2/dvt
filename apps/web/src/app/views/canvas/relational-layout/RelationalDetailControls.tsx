/** Keep editing and disclosure controls usable independently of the graph scale. */
import { ListCollapse, Pencil } from 'lucide-react';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';
import { useBeginOperationEdit } from '../canvasOperationInspectorPresentation';
import { flattenCanvasRelationalTree } from '../canvasRelationalTreeWorkbenchModel';
import { CANVAS_RELATIONAL_DETAIL_ZOOM } from '../canvasRelationalTreeDetails';
import type { CanvasRelationalTreeNode } from '../canvasRelationalTreeProjection';
import { useRelationalLayout } from './RelationalLayoutSession';
import type { JoinScope } from './RelationalNavigationControls';

const control =
  'size-7 grid place-items-center rounded hover:bg-(--surface-subtle) aria-pressed:bg-(--surface-subtle)';
function SortAction({
  node,
  onExpand,
  label,
}: Readonly<{
  node: CanvasRelationalTreeNode;
  onExpand: (locator: string) => void;
  label: string;
}>) {
  const beginEdit = useBeginOperationEdit(node.relationId);
  if (!beginEdit) return null;
  return (
    <button
      type="button"
      className={control}
      data-slot="canvas-edit-sort"
      aria-label={label}
      title={label}
      onClick={() => {
        if (beginEdit()) onExpand(node.locator);
      }}
    >
      <Pencil className="size-4" aria-hidden="true" />
    </button>
  );
}

export function RelationalDetailControls({ root, onExpand }: JoinScope) {
  const { zoom, compact, toggleCompact } = useRelationalLayout();
  const auto = Math.round(zoom * 100) < CANVAS_RELATIONAL_DETAIL_ZOOM * 100;
  const folded = compact ?? auto;
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = resolveCanvasSemanticEditorCopy(language).connections;
  const sorts = root
    ? flattenCanvasRelationalTree(root).filter((node) => node.operator === 'sort')
    : [];
  return (
    <>
      <button
        className={control}
        type="button"
        data-slot="canvas-operation-density"
        title={folded ? labels.detail : labels.density}
        aria-label={labels.density}
        aria-pressed={folded}
        onClick={() => toggleCompact(folded === auto ? !folded : null)}
      >
        <ListCollapse aria-hidden="true" className="size-4" />
      </button>
      {onExpand &&
        sorts.map((node, index) => (
          <SortAction
            key={node.locator}
            node={node}
            onExpand={onExpand}
            label={sorts.length === 1 ? labels.editSort : labels.editSort + ' ' + (index + 1)}
          />
        ))}
    </>
  );
}
