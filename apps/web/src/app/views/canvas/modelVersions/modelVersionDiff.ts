/** List only changed JSON fields. Object key order is irrelevant, array order is significant. */
export type FieldChange = Readonly<{ path: string; current: string; incoming: string }>;
function branches(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function display(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? '—';
}
function child(value: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(value, key) ? value[key] : undefined;
}
export function changedFields(current: unknown, incoming: unknown): FieldChange[] {
  const changes: FieldChange[] = [];
  function visit(path: string, left: unknown, right: unknown): void {
    if (left === right) return;
    const leaf = () => changes.push({ path, current: display(left), incoming: display(right) });
    if (!branches(left) || !branches(right)) {
      leaf();
      return;
    }
    if (Array.isArray(left) !== Array.isArray(right)) {
      leaf();
      return;
    }
    for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
      const segment = key.replaceAll('~', '~0').replaceAll('/', '~1');
      visit(path + '/' + segment, child(left, key), child(right, key));
    }
  }
  visit('', current, incoming);
  return changes;
}
