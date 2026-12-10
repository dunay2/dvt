/** Resolve a declared workspace file without manufacturing a path from a node name. */
import type { DbtNodeData } from '../../components/canvas/DbtNodeComponent';

export function isExternalDbtResource(metadata: DbtNodeData['metadata']): boolean {
  const editability = metadata?.visualEditability;
  if (editability == null || typeof editability !== 'object') return false;
  const reasons = Reflect.get(editability, 'reasons');
  return Array.isArray(reasons) && reasons.includes('external_package');
}

export function resolveWorkspaceFilePath(
  data: Pick<DbtNodeData, 'presentationTruth' | 'path'>
): string | null {
  const codeTruth = data.presentationTruth?.code;
  if (codeTruth?.kind === 'workspace-file') return codeTruth.path;
  return typeof data.path === 'string' && data.path.trim().length > 0 ? data.path : null;
}
