/** Present the formula editor label and its accessible inspector width toggle. */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../components/ui/button';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';

export function FormulaEditorHeading({
  copy,
  expanded,
  editorId,
  onToggle,
}: Readonly<{
  copy: CanvasSemanticEditorCopy['derivedOutput'];
  expanded: boolean;
  editorId: string;
  onToggle: () => void;
}>): JSX.Element {
  const ResizeIcon = expanded ? ChevronRight : ChevronLeft;
  const label = expanded ? copy.restoreEditorWidth : copy.expandEditor;
  return (
    <div className="formula-editor-heading">
      <div className="formula-heading-label">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-6"
          data-slot="formula-width-toggle"
          aria-label={label}
          title={label}
          aria-expanded={expanded}
          aria-controls={editorId}
          onClick={onToggle}
        >
          <ResizeIcon aria-hidden="true" className="size-4" />
        </Button>
        <span>{copy.formulaLabel}</span>
      </div>
      <small>{copy.completionHint}</small>
    </div>
  );
}
