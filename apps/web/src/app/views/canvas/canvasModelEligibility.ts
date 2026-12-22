/** One eligibility rule for a persisted document member and the active graph. */
import { readWorkspaceDbtModelReference } from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';

export function canOpenCanvasRelationalTreeWorkbench(node: CanonicalNode): boolean {
  if (node.pluginId !== 'dvt' || node.kind !== 'dvt:transform') return false;
  if (node.role !== 'transform' || node.metadata?.authority === 'dbt-project-files') return false;
  return readWorkspaceDbtModelReference(node) == null;
}
