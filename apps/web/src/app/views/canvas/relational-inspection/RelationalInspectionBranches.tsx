/** Describe the visible branch labels from the existing typed relation projection. */
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';
import type { CanvasRelationalTreeNode } from '../canvasRelationalTreeProjection';
import type { CanvasRelationalTreeWorkbenchCopy } from '../canvasRelationalTreeWorkbench.types';
import { resolveCanvasRelationalNodeCopy } from '../canvasRelationalNodePresentation';
import { flattenCanvasRelationalTree } from '../canvasRelationalTreeWorkbenchModel';
import styles from './RelationalInspectionBranches.module.css';

export function RelationalInspectionBranches({
  root,
  selected,
  copy,
}: Readonly<{
  root: CanvasRelationalTreeNode;
  selected: CanvasRelationalTreeNode | null;
  copy: CanvasRelationalTreeWorkbenchCopy;
}>): JSX.Element | null {
  const language = useApplicationLanguageStore((state) => state.language);
  if (selected?.operator !== 'cross' && selected?.operator !== 'join') return null;
  const next = flattenCanvasRelationalTree(root).find((candidate) =>
    candidate.children.some(({ node }) => node.locator === selected.locator)
  );
  const semanticCopy = resolveCanvasSemanticEditorCopy(language);
  const labels = {
    left: copy.inspectorDvtRelationalLeftInput,
    right: copy.inspectorDvtRelationalRightInput,
  };
  return (
    <dl className={styles.branches} data-slot="canvas-relational-inspection-branches">
      {selected.children.map(({ role, node }) => {
        if (role !== 'left' && role !== 'right') return null;
        return (
          <div key={role}>
            <dt>{labels[role]}</dt>
            <dd>{resolveCanvasRelationalNodeCopy(node, copy).title}</dd>
            {node.physicalSource == null ? null : (
              <dd className={styles.physical}>{node.physicalSource.qualifiedName}</dd>
            )}
          </div>
        );
      })}
      {next == null ? null : (
        <div>
          <dt>{semanticCopy.nextOperation}</dt>
          <dd>{resolveCanvasRelationalNodeCopy(next, copy).title}</dd>
        </div>
      )}
    </dl>
  );
}
