/** Stage identity and dependency changes privately before updating a session. */
import {
  DvtSubstraitFieldBindingV1Schema,
  DvtSubstraitRelationBindingV1Schema,
} from '@dvt/contracts';

import { invalid } from './relationChangeOrder.js';
import type { RelationChangeSet } from './relationChangeSet.js';
import type { IndexedRelation } from './relationIndex.js';
import type { RelationSnapshot } from './relationSnapshot.js';
import { readRelationStructure } from './relationStructure.js';

export class RelationChangeGraph {
  readonly staged = new Map<string, IndexedRelation>();
  readonly anchors = new Map<number, string>();
  constructor(
    readonly snapshot: RelationSnapshot,
    readonly touched: ReadonlySet<string>,
    readonly removed: ReadonlySet<string>
  ) {}

  readonly get = (id: string): IndexedRelation => {
    if (this.removed.has(id)) return invalid('Removed relation remains connected.');
    return this.staged.get(id) ?? this.snapshot.get(id);
  };

  stage(upserts: RelationChangeSet['upserts'], affected: ReadonlySet<string>): void {
    for (const entry of upserts) this.reserve(entry);
    for (const entry of upserts) this.upsert(entry);
    this.reconnect(upserts);
    for (const id of affected) {
      if (!this.removed.has(id)) this.staged.set(id, this.get(id));
    }
  }

  private reserve(entry: RelationChangeSet['upserts'][number]): void {
    const { snapshot, touched, anchors } = this;
    const binding = DvtSubstraitRelationBindingV1Schema.parse(entry.binding);
    const occupied = snapshot.anchors.get(binding.relAnchor);
    if (anchors.has(binding.relAnchor) || (occupied != null && !touched.has(occupied)))
      invalid('Duplicate relation anchor.');
    if (readRelationStructure(entry.relation).common?.relAnchor !== binding.relAnchor)
      invalid('Relation anchor and binding differ.');
    anchors.set(binding.relAnchor, binding.relationId);
  }

  private inputId(input: IndexedRelation['relation']): string {
    const { anchors, snapshot, removed } = this;
    const anchor = readRelationStructure(input).common?.relAnchor;
    const inputId =
      anchor == null ? undefined : (anchors.get(anchor) ?? snapshot.anchors.get(anchor));
    if (inputId == null || removed.has(inputId))
      return invalid('Input is outside the changed snapshot.');
    return inputId;
  }

  private dependencies(entry: RelationChangeSet['upserts'][number]): string[] {
    const rel = entry.relation;
    const variant = rel.relType;
    if (variant.case !== 'reference')
      return readRelationStructure(rel).inputs.map((input) => this.inputId(input));
    const id = this.snapshot.sharedIds[variant.value.subtreeOrdinal - 1];
    const previous = this.snapshot.relations.get(entry.binding.relationId)?.relation.relType;
    if (
      previous?.case !== 'reference' ||
      previous.value.subtreeOrdinal !== variant.value.subtreeOrdinal
    )
      return invalid('Reference changes require a complete definition list.');
    if (id == null) return invalid('Reference is outside the plan.');
    return [id];
  }

  private upsert(entry: RelationChangeSet['upserts'][number]): void {
    const { snapshot, staged } = this;
    const id = entry.binding.relationId;
    const inputs = this.dependencies(entry);
    if (new Set(inputs).size !== inputs.length)
      invalid('Each input occurrence requires its own identity.');
    const fields = entry.fields.map((field) => DvtSubstraitFieldBindingV1Schema.parse(field));
    if (fields.some((field) => field.relationId !== id))
      invalid('Field belongs to another relation.');
    staged.set(id, {
      relation: entry.relation,
      binding: globalThis.structuredClone(entry.binding),
      inputs,
      consumers: [...(snapshot.relations.get(id)?.consumers ?? [])],
      fields: fields.sort((a, b) => a.outputOrdinal - b.outputOrdinal),
    });
  }

  private reviseInputs(owner: IndexedRelation, add: boolean): void {
    const consumer = owner.binding.relationId;
    for (const input of owner.inputs) {
      if (this.removed.has(input)) continue;
      const entry = this.get(input);
      const consumers = new Set(entry.consumers);
      if (add) consumers.add(consumer);
      else consumers.delete(consumer);
      this.staged.set(input, { ...entry, consumers: [...consumers] });
    }
  }

  private reconnect(upserts: RelationChangeSet['upserts']): void {
    for (const id of this.touched) {
      const before = this.snapshot.relations.get(id);
      if (before) this.reviseInputs(before, false);
    }
    for (const { binding } of upserts) this.reviseInputs(this.get(binding.relationId), true);
  }
}
