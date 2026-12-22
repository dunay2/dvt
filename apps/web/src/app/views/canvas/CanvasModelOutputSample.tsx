/** Display the existing selection's bounded sample without opening another pane. */
import { useContext, useId, useState } from 'react';
import { Table2 } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasModelDataPanel } from './CanvasModelDataPanel';
import { CanvasOperationPreviewContext } from './canvasOperationSample';
import { resolveModelOutputCopy } from './canvasModelOutputCopy';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { useCanvasRelationalOperationExecution } from './useCanvasRelationalOperationExecution';
import styles from './CanvasModelOutputInspection.module.css';

function useInspectorRows(root: CanvasRelationalTreeNode) {
  const [expanded, setExpanded] = useState(false);
  const context = useContext(CanvasOperationPreviewContext);
  const action = useCanvasRelationalOperationExecution(root, 'inspector');
  const current = context?.current;
  const data = current?.relationId === root.relationId ? current.data : null;
  function toggle() {
    setExpanded(!expanded || !data);
    if (!data) action?.onExecute();
  }
  return { action: context ? action : null, toggle, data: expanded ? data : null };
}

export function CanvasModelOutputSample({
  root,
  modelName,
}: Readonly<{ root: CanvasRelationalTreeNode; modelName: string }>) {
  const language = useApplicationLanguageStore((s) => s.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const labels = resolveModelOutputCopy(language);
  const { action, toggle, data } = useInspectorRows(root);
  const open = data != null;
  const id = useId();
  if (!action) return null;
  return (
    <div data-slot="model-values">
      <Button
        data-slot="model-values-toggle"
        size="sm"
        variant="outline"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={action.disabled}
        onClick={toggle}
      >
        <Table2 aria-hidden="true" size={14} />
        {open ? labels.hide : action.label}
      </Button>
      {action.disabled && <p className={styles.hint}>{action.title}</p>}
      {open && (
        <div id={id} className={styles.values}>
          <CanvasModelDataPanel
            nodeName={modelName}
            data={data}
            actions={{ load: data.load }}
            compact
            copy={copy}
          />
        </div>
      )}
    </div>
  );
}
