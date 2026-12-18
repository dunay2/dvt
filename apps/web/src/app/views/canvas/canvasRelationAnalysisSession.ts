/**
 * Owned concern: bridge document boundaries and commands to one revisioned analysis session.
 * @baseline GH-3596 / GH-3578: retained edits use canonical snapshots, not acknowledgement objects.
 * @decision Receive updates eligibility; restoring a rejected document preserves the current facts.
 * @consequence Equivalent ACKs preserve operand identity and rollback cannot relax output guards.
 * @version 1.3.0
 */
import {
  RelationAnalysisSession,
  SubstraitAnalysisError,
  indexSubstraitRelations,
  readRelationStructure,
  type SubstraitRelationIndex,
  type RelationAnalysisResult,
  type RelationChangeSet,
  type SubstraitDocument,
  type SchemaField,
} from '@dvt/substrait-analysis';
import type { ConnectedSourceRef, ConnectionRef } from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';
import { equals } from '@bufbuild/protobuf';
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { sourceOccurrenceAliases } from './relational-source-occurrence/sourceOccurrenceAlias';
import { CanvasRelationSources } from './canvasRelationSources';
import {
  canvasInputSchemaIsEligible,
  canvasRetainedOutputSchemaIsEligible,
} from './canvasInputFieldEligibility';

export function areCanvasRelationDocumentsEqual(
  left: SubstraitDocument | null,
  right: SubstraitDocument | null
): boolean {
  return (
    left === right ||
    (left != null &&
      right != null &&
      equals(PlanSchema, left.plan, right.plan) &&
      jcsCanonicalize(left.sidecar) === jcsCanonicalize(right.sidecar))
  );
}

type AnalysisRevision = RelationAnalysisSession['revision'];
type LocatedRelation = ReturnType<RelationAnalysisSession['locate']>;

/** A reference points outside its physical tree. Resolve it by identity in this revision. */
const sharedPlans = new WeakMap<SubstraitDocument, SubstraitRelationIndex>();

function sharedRelation(document: SubstraitDocument, { binding }: LocatedRelation) {
  let index = sharedPlans.get(document);
  if (index == null) {
    const indexed = indexSubstraitRelations(document);
    if (!indexed.ok) throw indexed.error;
    index = indexed.index;
    sharedPlans.set(document, index);
  }
  return index.relations.get(binding.relationId)?.relation;
}

function treeRelation(document: SubstraitDocument, { path }: LocatedRelation) {
  const root = document.plan.relations[0]?.relType;
  if (root?.case !== 'root') return undefined;
  let relation = root.value.input;
  for (const port of path) {
    if (relation == null) return undefined;
    relation = readRelationStructure(relation).inputs[port];
  }
  return relation;
}

export class CanvasRelationAnalysisSession {
  private analysis: RelationAnalysisSession | null = null;
  private accepted: SubstraitDocument | null = null;
  private readonly sources: CanvasRelationSources;
  private deniedInputs: ReadonlySet<string> = new Set();
  private disconnectedInputs: ReadonlySet<string> = new Set();

  constructor(
    private readonly scope: string,
    private readonly connection?: ConnectionRef
  ) {
    this.sources = new CanvasRelationSources(connection);
  }

  receive(
    document: SubstraitDocument | null,
    deniedInputs: ReadonlySet<string> = new Set(),
    disconnectedInputs: ReadonlySet<string> = new Set()
  ): void {
    this.deniedInputs = deniedInputs;
    this.disconnectedInputs = disconnectedInputs;
    // Full-document acknowledgements can allocate new objects without changing authority.
    // Local edits retain the identity fast path and the existing incremental change rail.
    if (this.hasDocument(document)) return;
    if (document == null) this.dispose();
    else if (this.analysis == null)
      this.analysis = new RelationAnalysisSession({ document, scope: this.scope });
    else this.analysis.replace(document, this.analysis.revision);
    this.accepted = document;
    this.reindexSources(document);
  }

  restoreDocument(document: SubstraitDocument): void {
    this.receive(document, this.deniedInputs, this.disconnectedInputs);
  }

  hasDocument(document: SubstraitDocument | null): boolean {
    return areCanvasRelationDocumentsEqual(document, this.accepted);
  }

  private reindexSources(document: SubstraitDocument | null): void {
    this.sources.clear();
    for (const binding of document?.sidecar.relations ?? []) this.sources.add(binding);
  }

  matchingSources(ref: ConnectedSourceRef, expectedRevision: AnalysisRevision): readonly string[] {
    this.current().locate(this.rootId, expectedRevision);
    return this.sources.matching(ref);
  }

  matchingProducer(
    nodeId: string,
    connection: ConnectionRef,
    expectedRevision: AnalysisRevision
  ): readonly string[] {
    this.current().locate(this.rootId, expectedRevision);
    return this.sources.matchingProducer(nodeId, connection);
  }

  sourceAliases(
    expectedRevision: AnalysisRevision,
    exceptRelationId?: string
  ): ReadonlySet<string> {
    this.current().locate(this.rootId, expectedRevision);
    return sourceOccurrenceAliases(this.accepted!.sidecar.relations, exceptRelationId);
  }

  executionProvider(expectedRevision: AnalysisRevision): string {
    this.current().locate(this.rootId, expectedRevision);
    return this.sources.executionConnection().provider;
  }

  private current(): RelationAnalysisSession {
    if (this.analysis == null)
      throw new SubstraitAnalysisError('stale_document', 'No active model analysis.');
    return this.analysis;
  }

  get revision(): AnalysisRevision {
    return this.analysis?.revision ?? 0;
  }
  allowsInputSchema(field: SchemaField): boolean {
    return canvasInputSchemaIsEligible(field, this.deniedInputs);
  }
  canEditRetainedJoinOutput(relationId: string): boolean {
    return (
      this.disconnectedInputs.size > 0 &&
      relationId === this.rootId &&
      this.locate(relationId, this.revision).relation.relType.case === 'join'
    );
  }
  allowsOutputSchema(relationId: string, field: SchemaField): boolean {
    return this.canEditRetainedJoinOutput(relationId)
      ? canvasRetainedOutputSchemaIsEligible(field, this.deniedInputs, this.disconnectedInputs)
      : this.allowsInputSchema(field);
  }
  get work(): RelationAnalysisSession['work'] {
    return this.current().work;
  }

  get rootId(): string {
    return this.current().rootId;
  }

  locate(relationId: string, expectedRevision: AnalysisRevision) {
    const location = this.current().locate(relationId, expectedRevision);
    const document = this.accepted!;
    const relation =
      document.plan.relations.length === 1
        ? treeRelation(document, location)
        : sharedRelation(document, location);
    if (
      relation == null ||
      readRelationStructure(relation).common?.relAnchor !== location.binding.relAnchor
    )
      throw new SubstraitAnalysisError('stale_document', 'Command target and snapshot differ.');
    return { ...location, relation, plan: document.plan };
  }

  async query(relationId: string | null, signal?: AbortSignal): Promise<RelationAnalysisResult> {
    const analysis = this.current();
    return analysis.query(relationId ?? analysis.rootId, signal);
  }

  referencingFields(fieldIds: readonly string[], expectedRevision: AnalysisRevision) {
    return this.current().referencingFields(fieldIds, expectedRevision);
  }

  apply(change: RelationChangeSet): SubstraitDocument {
    const analysis = this.current();
    analysis.apply(change);
    for (const id of [
      ...change.removed,
      ...change.upserts.map((entry) => entry.binding.relationId),
    ])
      this.sources.remove(id);
    for (const entry of change.upserts) this.sources.add(entry.binding);
    // Existing draft/Apply boundary: explicitly materialize and hash the canonical document here.
    this.accepted = analysis.document();
    return this.accepted;
  }

  async transact(
    expectedRevision: AnalysisRevision,
    work: (staged: CanvasRelationAnalysisSession) => Promise<void>,
    signal?: AbortSignal
  ): Promise<SubstraitDocument> {
    signal?.throwIfAborted();
    this.locate(this.rootId, expectedRevision);
    const staged = new CanvasRelationAnalysisSession(`${this.scope}:staged`, this.connection);
    staged.receive(this.current().document(), this.deniedInputs, this.disconnectedInputs);
    try {
      await work(staged);
      signal?.throwIfAborted();
      const document = staged.current().document();
      this.current().replace(document, expectedRevision);
      this.accepted = this.current().document();
      this.reindexSources(this.accepted);
      return this.accepted;
    } finally {
      staged.dispose();
    }
  }

  dispose(): void {
    this.analysis?.dispose();
    this.analysis = null;
    this.accepted = null;
    this.sources.clear();
  }
}
