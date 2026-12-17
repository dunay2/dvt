/** Decide which published dbt identity can satisfy a literal reference.
 * Callers supply the authorized catalog or the owning file's native dependencies.
 */
export type DbtLiteralReference =
  | Readonly<{ kind: 'ref'; name: string; packageName?: string }>
  | Readonly<{ kind: 'source'; name: string; sourceName: string }>;

type Candidate = Readonly<{
  resourceType: string;
  name: string;
  packageName: string;
  sourceName?: string | undefined;
}>;

export function isDbtRefTarget(resourceType: string): boolean {
  return resourceType === 'model' || resourceType === 'seed' || resourceType === 'snapshot';
}

export function matchesDbtReference(ref: DbtLiteralReference, node: Candidate): boolean {
  if (ref.name !== node.name) return false;
  if (ref.kind === 'source')
    return node.resourceType === 'source' && node.sourceName === ref.sourceName;
  if (!isDbtRefTarget(node.resourceType)) return false;
  return ref.packageName === undefined || ref.packageName === node.packageName;
}
