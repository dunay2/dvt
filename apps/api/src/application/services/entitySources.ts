/** Project governed source definitions without exposing connection coordinates or Canvas instances. */
import {
  ConnectedSourceRefSchema,
  EntitySourceSchema,
  type EntityDefinition,
  type EntitySource,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { z } from 'zod';

const columnsSchema = z
  .array(z.object({ name: z.string() }).passthrough())
  .min(1)
  .max(512);

function sourceFrom(node: WorkspaceGraphAuthoringNode): EntitySource | undefined {
  if (node.kind !== 'dvt:source' || !node.metadata) return;
  // GetWorkspaceGraphDraft strips this field if the current scoped connection cannot be resolved.
  if (typeof node.metadata.connectionName !== 'string') return;
  const ref = ConnectedSourceRefSchema.safeParse(node.metadata.connectedSourceRef);
  const fields = columnsSchema.safeParse(node.metadata.columns);
  if (!ref.success || !fields.success) return;
  const columns = fields.data.map((field) => field.name);
  if (new Set(columns).size !== columns.length) return;
  const parsed = EntitySourceSchema.safeParse({
    sourceId: node.id,
    name: node.name,
    fingerprint: sha256HexUtf8(jcsCanonicalize([ref.data, fields.data])),
    columns,
  });
  return parsed.data;
}

export function entitySources(draft: WorkspaceGraphAuthoringDraft): EntitySource[] {
  const sources = new Map<string, EntitySource | null>();
  for (const canvas of draft.canvases ?? [draft]) {
    for (const node of canvas.nodes) {
      const source = sourceFrom(node);
      if (!source) continue;
      const previous = sources.get(node.id);
      if (previous === undefined) {
        sources.set(node.id, { ...source, name: source.name + ' · ' + canvas.canvas.title });
      } else if (previous?.fingerprint !== source.fingerprint) {
        sources.set(node.id, null);
      }
    }
  }
  return [...sources.values()].filter((item) => item !== null);
}

export function hasEntityMapping(definition: EntityDefinition, sources: EntitySource[]): boolean {
  const target = definition.source;
  if (!target) return false;
  const source = sources.find((item) => item.sourceId === target.sourceId);
  if (!source || source.fingerprint !== target.fingerprint) return false;
  return definition.attributes.every(
    (attribute) => attribute.column !== undefined && source.columns.includes(attribute.column)
  );
}
