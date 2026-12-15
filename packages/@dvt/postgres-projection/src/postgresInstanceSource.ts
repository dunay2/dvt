/** Project one PostgreSQL table into an instance without changing the saved model or its field identities. */
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';
import {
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
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { resolvePostgresFieldType } from './postgresInputType.js';
import { hasSameConnectionRef } from './substraitJoinIdentity.js';

type Node = WorkspaceGraphAuthoringNode;
type Binding = NonNullable<Node['instanceSource']>;
type Column = Readonly<{ name: string; type: Type }>;
type Field = Readonly<{
  name: string;
  physical: string;
  problem?: 'missing' | 'type' | 'duplicate';
}>;
type Review = Readonly<{
  fields: readonly Field[];
  columns: readonly string[];
  problem?: 'connection' | 'contract' | 'fields';
  metadata?: Node['metadata'];
}>;

function column(candidate: unknown): Column | undefined {
  if (candidate == null || typeof candidate !== 'object') return;
  const field = candidate as Record<string, unknown>;
  const name = PostgresIdentifierV1Schema.safeParse(field['name']);
  const type = field['type'] ?? field['dataType'];
  if (!name.success) return;
  if (typeof type !== 'string' || typeof field['nullable'] !== 'boolean') return;
  return { name: name.data, type: resolvePostgresFieldType(type, field['nullable']) };
}

function readColumns(input: unknown) {
  if (!Array.isArray(input)) return;
  const columns = new Map<string, Type>();
  for (const raw of input) {
    const field = column(raw);
    if (!field || columns.has(field['name'])) return;
    columns.set(field['name'], field['type']);
  }
  return columns;
}

function checkField(
  expected: Type,
  actual: Type | undefined,
  duplicate: boolean
): Field['problem'] {
  if (duplicate) return 'duplicate';
  if (!actual) return 'missing';
  if (actual.kind.case === 'unbound' || !equals(TypeSchema, expected, actual)) return 'type';
  return undefined;
}

function matchFields(
  names: readonly string[],
  types: readonly Type[],
  columns: Map<string, Type>,
  binding: Binding
): Field[] {
  const mapping = new Map(Object.entries(binding.columns ?? {}));
  const used = new Set<string>();
  return names.map((name, index) => {
    const physical = mapping.get(name) ?? name;
    const problem = checkField(types[index]!, columns.get(physical), used.has(physical));
    used.add(physical);
    return problem ? { name, physical, problem } : { name, physical };
  });
}

function readModel(definition: Node) {
  const authoring = DvtTransformAuthoringAuthorityV1Schema.parse(
    definition.metadata?.['transformAuthoring']
  );
  const { semanticDocument } = authoring;
  const plan = decodeDvtSubstraitPlanV1(semanticDocument);
  const { index } = deriveSubstraitSchemas({ plan, sidecar: semanticDocument.sidecar });
  return { authoring, plan, index };
}

function physicalInput(definition: Node) {
  const { authoring, plan, index } = readModel(definition);
  const reads = [...index.relations.values()].filter(
    (entry) => entry.relation.relType.case === 'read'
  );
  if (reads.length !== 1) return;
  const entry = reads[0]!;
  if (!entry.binding.sourceRef) return;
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
    ref: entry.binding.sourceRef,
    relationId: entry.binding.relationId,
  };
}

type Input = NonNullable<ReturnType<typeof physicalInput>>;

function projectDocument(input: Input, source: Node, fields: readonly Field[]) {
  const { authoring, plan, base, table, ref, relationId } = input;
  const metadata = source.metadata!;
  const next = ConnectedSourceRefSchema.parse(metadata['connectedSourceRef']);
  table.names = [
    PostgresIdentifierV1Schema.parse(metadata['schema']),
    PostgresIdentifierV1Schema.parse(metadata['tableName']),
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
