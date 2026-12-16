/** Project one PostgreSQL table into an instance without changing the saved model or its field identities. */
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import {
  type DvtTransformAuthoringAuthorityV1,
  ConnectedSourceRefSchema,
  DvtTransformAuthoringAuthorityV1Schema,
  PostgresIdentifierV1Schema,
  canonicalizeDvtSubstraitSemanticDocumentV1,
  decodeDvtSubstraitPlanV1,
  encodeDvtSubstraitPlanV1,
  rebindDvtSubstraitSemanticSourceRefV1,
  isWorkspaceInstanceSourcePair,
  resolveWorkspaceNodeInstances,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { deriveSubstraitSchemas, type IndexedRelation } from '@dvt/substrait-analysis';

import { matchFields, readColumns, type Field } from './postgresInstanceColumns.js';
import { hasSameConnectionRef } from './substraitJoinIdentity.js';

type Node = WorkspaceGraphAuthoringNode;
type Binding = NonNullable<Node['instanceSource']>;
type Review = Readonly<{
  fields: readonly Field[];
  columns: readonly string[];
  problem?: 'connection' | 'contract' | 'fields';
  metadata?: Node['metadata'];
}>;

type Model = Readonly<{
  authoring: DvtTransformAuthoringAuthorityV1;
  plan: ReturnType<typeof decodeDvtSubstraitPlanV1>;
  entry: IndexedRelation;
  ref: NonNullable<IndexedRelation['binding']['sourceRef']>;
}>;
type Input = Omit<Model, 'entry'> &
  Readonly<{
    base: { names: string[] };
    types: readonly Type[];
    table: { names: string[] };
    relationId: string;
  }>;

function readModel(definition: Node): Model | undefined {
  const authoring = DvtTransformAuthoringAuthorityV1Schema.parse(
    definition.metadata?.['transformAuthoring']
  );
  const { semanticDocument } = authoring;
  const plan = decodeDvtSubstraitPlanV1(semanticDocument);
  const { index } = deriveSubstraitSchemas({ plan, sidecar: semanticDocument.sidecar });
  const reads = [...index.relations.values()].filter(
    (entry) => entry.relation.relType.case === 'read'
  );
  if (reads.length !== 1) return;
  const entry = reads[0]!;
  const ref = entry.binding.sourceRef;
  if (!ref) return;
  return { authoring, plan, entry, ref };
}

function physicalInput(definition: Node): Input | undefined {
  const model = readModel(definition);
  if (!model) return;
  const { authoring, plan, entry, ref } = model;
  const rel = entry.relation.relType;
  if (rel.case !== 'read' || rel.value.readType.case !== 'namedTable') return;
  const base = rel.value.baseSchema;
  if (!base?.struct) return;
  return {
    authoring,
    plan,
    base,
    types: base.struct.types,
    table: rel.value.readType.value,
    ref,
    relationId: entry.binding.relationId,
  };
}

function projectDocument(
  input: Input,
  source: Node,
  fields: readonly Field[]
): DvtTransformAuthoringAuthorityV1 {
  const { authoring, plan, base, table, ref, relationId } = input;
  const metadata = source.metadata!;
  const next = ConnectedSourceRefSchema.parse(metadata['connectedSourceRef']);
  // Only legacy sources without a physical identifier use the dbt table name.
  const { tableIdentifier = metadata['tableName'] } = metadata;
  table.names = [
    PostgresIdentifierV1Schema.parse(metadata['schema']),
    PostgresIdentifierV1Schema.parse(tableIdentifier),
  ];
  base.names = fields.map((f) => f.physical);
  const semanticPlan = encodeDvtSubstraitPlanV1(plan);
  const doc = rebindDvtSubstraitSemanticSourceRefV1(authoring.semanticDocument, ref, next);
  const sidecar = {
    ...doc.sidecar,
    semanticPlanSha256: semanticPlan.sha256,
    fields: doc.sidecar.fields.map((field) =>
      field.relationId === relationId
        ? { ...field, displayName: base.names[field.outputOrdinal]! }
        : field
    ),
  };
  return {
    ...authoring,
    semanticDocument: canonicalizeDvtSubstraitSemanticDocumentV1({ ...doc, semanticPlan, sidecar }),
  };
}

const invalid: Review = { problem: 'contract', fields: [], columns: [] };

export function inspectPostgresInstanceSource(
  definition: Node,
  source: Node,
  binding: Binding
): Review {
  try {
    if (source.id !== binding.nodeId || !isWorkspaceInstanceSourcePair(definition, source))
      return invalid;
    const input = physicalInput(definition);
    const ref = ConnectedSourceRefSchema.parse(source.metadata?.['connectedSourceRef']);
    if (!input) return invalid;
    if (
      ref.connectionRef.provider !== 'postgres' ||
      !hasSameConnectionRef(input.ref.connectionRef, ref.connectionRef)
    ) {
      return { ...invalid, problem: 'connection' };
    }
    return projectSource(definition, source, binding, input);
  } catch {
    return invalid;
  }
}

function projectSource(definition: Node, source: Node, binding: Binding, input: Input): Review {
  const available = readColumns(source.metadata?.['columns']);
  if (!available) return invalid;
  const fields = matchFields(input.base.names, input.types, available, binding);
  const columns = [...available.keys()];
  if (fields.some((field) => field.problem)) return { problem: 'fields', fields, columns };
  const transformAuthoring = projectDocument(input, source, fields);
  return { fields, columns, metadata: { ...definition.metadata, transformAuthoring } };
}

export function resolvePostgresWorkspaceNodeInstances<T extends Node>(nodes: readonly T[]): T[] {
  return resolveWorkspaceNodeInstances(
    nodes,
    (definition, source, binding) =>
      inspectPostgresInstanceSource(definition, source, binding).metadata
  );
}
