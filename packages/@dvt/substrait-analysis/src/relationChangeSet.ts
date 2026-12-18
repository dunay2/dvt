/**
 * Owned concern: validate and atomically publish localized canonical relation changes.
 * @baseline ADR-0064: Canonical Plan messages remain the only semantic authority.
 * @decision Check complete authoring ownership against staged messages before publication.
 * @consequence A rejected group edit preserves the previous revision and queryable snapshot.
 * @version 1.0.0
 */
import type { Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { clone } from '@bufbuild/protobuf';
import {
  type DvtSubstraitFieldBindingV1,
  type DvtSubstraitRelationBindingV1,
  DvtSemanticFieldNameV1Schema,
  validateDvtSubstraitAuthoringGroupsV1,
} from '@dvt/contracts';

import { RelationChangeGraph } from './relationChangeGraph.js';
import {
  relationChangeOrder,
  invalid,
  validateConsumers,
  validateDefinitions,
} from './relationChangeOrder.js';
import { prepareFieldChanges, publishFieldChanges } from './relationFieldChanges.js';
import { fingerprintEnvironment, fingerprintRelation } from './relationFingerprint.js';
import { cloneLocalRelation } from './relationMessage.js';
import type { RelationSnapshot } from './relationSnapshot.js';

export type RelationChangeSet = Readonly<{
  expectedRevision: number;
  upserts: readonly Readonly<{
    relation: Rel;
    binding: DvtSubstraitRelationBindingV1;
    fields: readonly DvtSubstraitFieldBindingV1[];
  }>[];
  removed: readonly string[];
  rootId?: string;
  rootNames?: readonly string[];
  extensions?: Pick<Plan, 'extensionUrns' | 'extensions'>;
}>;

function prepareRevision(
  snapshot: RelationSnapshot,
  change: RelationChangeSet
): Readonly<{
  header: Plan;
  environment: string;
  rootId: string;
  rootNames: readonly string[];
  removed: ReadonlySet<string>;
  touched: ReadonlySet<string>;
}> {
  const header =
    change.extensions == null
      ? snapshot.header
      : clone(PlanSchema, {
          ...snapshot.header,
          extensionUrns: change.extensions.extensionUrns,
          extensions: change.extensions.extensions,
        });
  const environment =
    header === snapshot.header ? snapshot.environment : fingerprintEnvironment(header);
  const touched = new Set([
    ...change.removed,
    ...change.upserts.map((entry) => entry.binding.relationId),
  ]);
  if (touched.size !== change.removed.length + change.upserts.length)
    invalid('Repeated change identity.');
  const removed = new Set(change.removed);
  for (const id of removed) snapshot.get(id);
  const rootId = change.rootId ?? snapshot.rootId;
  const rootNames =
    change.rootNames?.map((name) => DvtSemanticFieldNameV1Schema.parse(name)) ?? snapshot.rootNames;
  return { header, environment, rootId, rootNames, removed, touched };
}

function changedRelations(
  snapshot: RelationSnapshot,
  change: RelationChangeSet,
  revision: ReturnType<typeof prepareRevision>
): Set<string> {
  const { environment, touched, rootId } = revision;
  const affected = new Set<string>();
  const pending = [
    ...(environment === snapshot.environment ? [] : snapshot.relations.keys()),
    ...touched,
    ...(change.rootNames != null || change.rootId != null ? [rootId, snapshot.rootId] : []),
  ];
  while (pending.length > 0) {
    const id = pending.pop()!;
    if (affected.has(id)) continue;
    affected.add(id);
    pending.push(...(snapshot.relations.get(id)?.consumers ?? []));
  }
  return affected;
}

function validateGroups(graph: RelationChangeGraph): void {
  const { snapshot, anchors, removed, staged, get } = graph;
  const groupBindings = new Map(snapshot.relations);
  for (const id of removed) groupBindings.delete(id);
  for (const [id, entry] of staged) groupBindings.set(id, entry);
  const groupIssue = validateDvtSubstraitAuthoringGroupsV1(
    [...groupBindings.values()].map((entry) => entry.binding),
    (anchor) => {
      const id = anchors.get(anchor) ?? snapshot.anchors.get(anchor);
      return id == null || removed.has(id) ? undefined : get(id).relation;
    }
  );
  if (groupIssue != null) invalid(groupIssue.message);
}

function prepareFingerprints(
  graph: RelationChangeGraph,
  revision: ReturnType<typeof prepareRevision>,
  order: readonly string[]
): Map<string, string> {
  const { snapshot, staged, get } = graph;
  const { environment, rootId, rootNames } = revision;
  const fingerprints = new Map<string, string>();
  for (const id of order) {
    const entry = get(id);
    const owned = {
      ...entry,
      relation: cloneLocalRelation(
        entry.relation,
        entry.inputs.map((input) => get(input).relation)
      ),
    };
    staged.set(id, owned);
    fingerprints.set(
      id,
      fingerprintRelation(
        owned,
        entry.inputs.map((input) => fingerprints.get(input) ?? snapshot.fingerprints.get(input)!),
        environment,
        id === rootId ? rootNames : undefined
      )
    );
  }
  return fingerprints;
}

function publishRelations(graph: RelationChangeGraph): void {
  const { snapshot, touched, removed, staged } = graph;
  for (const id of touched) {
    const old = snapshot.relations.get(id);
    if (old != null) snapshot.anchors.delete(old.binding.relAnchor);
  }
  for (const id of removed) {
    snapshot.relations.delete(id);
    snapshot.fingerprints.delete(id);
    snapshot.settled.delete(id);
  }
  for (const [id, entry] of staged) {
    snapshot.relations.set(id, entry);
    snapshot.anchors.set(entry.binding.relAnchor, id);
    snapshot.nextAnchor = Math.max(snapshot.nextAnchor, entry.binding.relAnchor + 1);
  }
}

export function applyRelationChanges(snapshot: RelationSnapshot, change: RelationChangeSet): void {
  const revision = prepareRevision(snapshot, change);
  const { header, environment, rootNames, rootId, touched, removed } = revision;
  const graph = new RelationChangeGraph(snapshot, touched, removed);
  const affected = changedRelations(snapshot, change, revision);
  graph.stage(change.upserts, affected);
  validateConsumers(graph, rootId);
  validateDefinitions(graph);
  const order = relationChangeOrder(affected, removed, graph.get);
  validateGroups(graph);
  const fields = prepareFieldChanges(snapshot, touched, graph.staged, rootId);
  const fingerprints = prepareFingerprints(graph, revision, order);
  // Publish only after all contract checks have succeeded.
  publishRelations(graph);
  publishFieldChanges(snapshot, fields);
  for (const [id, fingerprint] of fingerprints) {
    if (snapshot.fingerprints.get(id) !== fingerprint) snapshot.settled.delete(id);
    snapshot.fingerprints.set(id, fingerprint);
  }
  snapshot.rootId = rootId;
  snapshot.rootNames = rootNames;
  snapshot.header = header;
  snapshot.environment = environment;
  snapshot.work.fingerprinted += fingerprints.size;
  snapshot.work.visited += affected.size;
}
