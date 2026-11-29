/** Format one Model Apply rejection consistently in the editor and navigation dialog. */
import { formatCanvasModelOutputDependencyRejection } from './canvasCopyFormatting';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { RelationalApplyRejection } from './canvasRelationalTreeWorkbench.types';

export function formatCanvasDraftApplyRejection(
  rejection: RelationalApplyRejection,
  copy: CanvasSemanticEditorCopy,
  language?: string
): string {
  switch (rejection.reason) {
    case 'model_output_required':
    case 'model_output_dependency_unavailable':
      return formatCanvasModelOutputDependencyRejection(rejection, language);
    case 'source_output_unavailable':
      return copy.fieldSelectionRejected;
    case 'node_unavailable':
      return copy.applyNodeUnavailable;
    default:
      return copy.applyRejected;
  }
}
