/** Resolve a named Read against the authorized physical or editable SQL namespace. */
import type { IndexedRelation } from '@dvt/substrait-analysis';

import { unsupported } from './scope.js';

export type SelectSource = Readonly<{ table: string; schema?: string; names: readonly string[] }>;
export type SelectTarget =
  Readonly<{ materializing: boolean }> | Readonly<{ logical: ReadonlyMap<string, SelectSource> }>;

export function sourceFor(entry: IndexedRelation, target: SelectTarget): SelectSource {
  if ('logical' in target) {
    return target.logical.get(entry.binding.relationId) ?? unsupported('Missing logical input.');
  }
  const read = entry.relation.relType;
  if (read.case !== 'read' || read.value.readType.case !== 'namedTable')
    return unsupported('Expected a physical input.');
  const [schema, table] = read.value.readType.value.names;
  return { schema: schema!, table: table!, names: read.value.baseSchema!.names };
}
