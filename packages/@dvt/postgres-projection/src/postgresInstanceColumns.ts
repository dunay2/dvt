/** Match the physical PostgreSQL catalog to a model Read, preserving its field ordinals. */
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';
import { PostgresIdentifierV1Schema, type WorkspaceGraphAuthoringNode } from '@dvt/contracts';

import { resolvePostgresFieldType } from './postgresInputType.js';

type Binding = NonNullable<WorkspaceGraphAuthoringNode['instanceSource']>;
type Column = Readonly<{ name: string; type: Type }>;
export type Field = Readonly<{
  name: string;
  physical: string;
  problem?: 'missing' | 'type' | 'duplicate';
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

export function readColumns(input: unknown): Map<string, Type> | undefined {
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

export function matchFields(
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
