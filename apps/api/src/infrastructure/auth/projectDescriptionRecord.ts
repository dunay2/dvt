import { escapeIdentifier, type PoolClient } from 'pg';

import type {
  UpdateProjectDescriptionCommand,
  UpdateProjectDescriptionOutcome,
} from '../../application/ports/projectOnboarding.js';

export async function updateProjectDescriptionRecord(
  client: PoolClient,
  schema: string,
  command: UpdateProjectDescriptionCommand
): Promise<UpdateProjectDescriptionOutcome> {
  const table = `${escapeIdentifier(schema)}.projects`;
  const result = await client.query<{ description: string; metadata_revision: number }>(
    `UPDATE ${table} SET description = $3, metadata_revision = metadata_revision + 1
     WHERE tenant_id = $1 AND project_id = $2 AND metadata_revision = $4 RETURNING description, metadata_revision`,
    [command.tenantId, command.projectId, command.description, command.expectedRevision]
  );
  const row = result.rows[0];
  if (row)
    return {
      kind: 'updated',
      receipt: {
        tenantId: command.tenantId,
        projectId: command.projectId,
        description: row.description,
        metadataRevision: row.metadata_revision,
      },
    };
  const existing = await client.query(
    `SELECT 1 FROM ${table} WHERE tenant_id = $1 AND project_id = $2`,
    [command.tenantId, command.projectId]
  );
  return {
    kind: existing.rows.length === 0 ? 'project_not_found' : 'project_revision_conflict',
  };
}
