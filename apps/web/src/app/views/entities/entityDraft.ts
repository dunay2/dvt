/** Local edits retain semantic identities independently of labels and field positions. */
import type {
  AcceptEntityIdentity,
  EntityDefinition,
  EntityRevision,
  EntitySource,
} from '@dvt/contracts';

export function beginEntity(record?: EntityRevision): AcceptEntityIdentity {
  return {
    intentId: crypto.randomUUID(),
    expectedRevision: record?.revision ?? 0,
    definition: record?.definition ?? {
      id: crypto.randomUUID(),
      name: '',
      description: '',
      grain: '',
      attributes: [{ id: crypto.randomUUID(), name: '' }],
      key: [],
    },
  };
}

export function assignSource(
  definition: EntityDefinition,
  source?: EntitySource
): EntityDefinition {
  const { id, name, description, grain } = definition;
  const base = { id, name, description, grain, key: [] };
  if (!source) return { ...base, attributes: [{ id: crypto.randomUUID(), name: '' }] };
  return {
    ...base,
    name: name || source.name,
    source: { sourceId: source.sourceId, fingerprint: source.fingerprint },
    attributes: source.columns.map((column) => ({ id: crypto.randomUUID(), name: column, column })),
  };
}

export function removeAttribute(definition: EntityDefinition, id: string): EntityDefinition {
  return {
    ...definition,
    attributes: definition.attributes.filter((item) => item.id !== id),
    key: definition.key.filter((key) => key !== id),
  };
}

export function toggleKey(key: string[], id: string): string[] {
  return key.includes(id) ? key.filter((item) => item !== id) : [...key, id];
}

export function boundSource(definition: EntityDefinition, sources: EntitySource[]) {
  const binding = definition.source;
  return sources.find(
    (source) => source.sourceId === binding?.sourceId && source.fingerprint === binding.fingerprint
  );
}
