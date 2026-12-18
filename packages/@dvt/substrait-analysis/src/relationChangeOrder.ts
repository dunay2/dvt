/** Topological order for the affected region only; unaffected inputs are already settled. */
import { SubstraitAnalysisError } from './document.js';
import type { RelationChangeGraph } from './relationChangeGraph.js';
import type { IndexedRelation } from './relationIndex.js';

export function relationChangeOrder(
  affected: ReadonlySet<string>,
  removed: ReadonlySet<string>,
  get: (id: string) => IndexedRelation
): string[] {
  const order: string[] = [];
  const done = new Set<string>();
  const visiting = new Set<string>();
  for (const start of affected) {
    if (removed.has(start) || done.has(start)) continue;
    const stack: { id: string; exit: boolean }[] = [{ id: start, exit: false }];
    while (stack.length > 0) {
      const { id, exit } = stack.pop()!;
      if (done.has(id)) continue;
      if (exit) {
        visiting.delete(id);
        done.add(id);
        order.push(id);
        continue;
      }
      if (visiting.has(id)) throw new SubstraitAnalysisError('invalid_binding', 'Relation cycle.');
      visiting.add(id);
      stack.push({ id, exit: true });
      for (const input of get(id).inputs) {
        if (affected.has(input)) stack.push({ id: input, exit: false });
      }
    }
  }
  return order;
}

export function invalid(message: string): never {
  throw new SubstraitAnalysisError('invalid_binding', message);
}

export function validateConsumers(graph: RelationChangeGraph, rootId: string): void {
  const { staged, snapshot, removed, get } = graph;
  const shared = new Set(snapshot.sharedIds);
  if (shared.has(rootId)) invalid('A shared definition cannot replace the main root.');
  get(rootId);
  for (const id of [rootId, snapshot.rootId, ...staged.keys()]) {
    if (removed.has(id)) continue;
    const entry = get(id);
    const expected = id === rootId ? 0 : 1;
    if (!shared.has(id) && entry.consumers.length !== expected)
      invalid('Change disconnects or shares a relation occurrence.');
    for (const input of entry.inputs) get(input);
  }
}

/** Definition ordinals stay fixed for local edits. Physical inputs still have one owner. */
export function validateDefinitions(graph: RelationChangeGraph): void {
  const { snapshot, get } = graph;
  for (const [index, id] of snapshot.sharedIds.entries()) {
    const entry = get(id);
    if (!entry.consumers.length) invalid('Shared definition is unreachable.');
    const matches = entry.consumers.every((consumer) => {
      const rel = get(consumer).relation.relType;
      return rel.case === 'reference' && rel.value.subtreeOrdinal === index + 1;
    });
    if (!matches) invalid('A shared definition requires an explicit matching reference.');
  }
}
