import {
  PROJECT_ONBOARDING_DEFAULT_ENVIRONMENT_ID,
  type ProjectDescriptor,
  type ProjectWorkspaceDescriptor,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { escapeIdentifier, type PoolClient } from 'pg';

import type { PersistProjectCreationCommand } from '../../application/ports/projectOnboarding.js';
import type { PrincipalRef } from '../../domain/auth/types.js';

interface IdempotencyRow {
  request_hash: string;
  response_json: {
    readonly project: ProjectDescriptor;
    readonly defaultWorkspace: ProjectWorkspaceDescriptor;
  };
}

export async function loadIdempotency(
  client: PoolClient,
  schema: string,
  principal: PrincipalRef,
  idempotencyKey: string
): Promise<IdempotencyRow | null> {
  const result = await client.query<IdempotencyRow>(
    `SELECT request_hash, response_json
       FROM ${escapeIdentifier(schema)}.project_creation_idempotency
      WHERE principal_id = $1
        AND principal_type = $2
        AND idempotency_key = $3
      LIMIT 1`,
    [principal.principalId, principal.principalType, idempotencyKey]
  );
  return result.rows[0] ?? null;
}

export async function saveIdempotency(
  client: PoolClient,
  schema: string,
  principal: PrincipalRef,
  idempotencyKey: string,
  requestHash: string,
  response: IdempotencyRow['response_json']
): Promise<void> {
  await client.query(
    `INSERT INTO ${escapeIdentifier(schema)}.project_creation_idempotency
      (principal_id, principal_type, idempotency_key, request_hash, response_json)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [
      principal.principalId,
      principal.principalType,
      idempotencyKey,
      requestHash,
      JSON.stringify(response),
    ]
  );
}

export function hashCreateProjectRequest(command: PersistProjectCreationCommand): string {
  return sha256HexUtf8(
    jcsCanonicalize({
      tenantId: command.tenantId,
      name: command.name,
      ...(command.description ? { description: command.description } : {}),
      ...(command.defaultEnvironmentId === PROJECT_ONBOARDING_DEFAULT_ENVIRONMENT_ID
        ? {}
        : { initialEnvironmentId: command.defaultEnvironmentId }),
    })
  );
}
