/**
 * Owned concern: verify a server-owned dbt profile against the authorized workspace catalog.
 * @baseline StartRun binds execution credentials to the authorized workspace connection.
 * @decision Prefer the configured connection and require a unique verified match when it is absent.
 * @consequence Projection and Run resolve the same connection identity before using it.
 * @version 1.0.0
 */
import type { DbtExecutionTargetIdentity } from '@dvt/contracts';

import type { IDbtExecutionConnectionBindingVerifier } from '../ports/dbtExecutionTarget.js';
import {
  WarehouseConnectionNotFoundError,
  type IWarehouseConnectionCatalog,
  type WarehouseConnectionCatalogEntry,
} from '../ports/warehouseSourceImport.js';
import type { WorkspaceStorageScope } from '../ports/workspaceFiles.js';

type ConnectionCatalog = Pick<IWarehouseConnectionCatalog, 'getConnection' | 'listConnections'>;
type ConnectionLookups = Map<string, ReturnType<ConnectionCatalog['getConnection']>>;

type BindingRequest = Readonly<{
  catalog: ConnectionCatalog;
  verifier: IDbtExecutionConnectionBindingVerifier;
  scope: WorkspaceStorageScope;
  target: DbtExecutionTargetIdentity;
  connectionLookups?: ConnectionLookups;
}>;

type VerifiedBinding = Readonly<{
  kind: 'verified';
  target: DbtExecutionTargetIdentity;
  database: string;
  credentialRef: string;
}>;

type Candidate = VerifiedBinding | Readonly<{ kind: 'missing' | 'invalid' | 'profile_mismatch' }>;
export type DbtExecutionConnectionBinding = Candidate | Readonly<{ kind: 'ambiguous' }>;

export async function resolveDbtExecutionConnectionBinding(
  input: BindingRequest
): Promise<DbtExecutionConnectionBinding> {
  const preferred = input.target.connectionRef;
  const configured = await verifyCandidate(input, preferred.connectionId);
  if (configured.kind !== 'missing') return configured;

  const candidates = await input.catalog.listConnections(input.scope);
  let match: VerifiedBinding | undefined;
  for (const { id, type } of candidates) {
    if (type !== preferred.provider || id === preferred.connectionId) continue;
    const candidate = await verifyCandidate(input, id);
    if (candidate.kind !== 'verified') continue;
    if (match !== undefined) return { kind: 'ambiguous' };
    match = candidate;
  }
  return match ?? configured;
}

async function verifyCandidate(input: BindingRequest, connectionId: string): Promise<Candidate> {
  const connection = await findWorkspaceConnection(input, connectionId);
  if (connection === undefined) return { kind: 'missing' };
  const expected = input.target.connectionRef;
  if (connection.id !== connectionId || connection.type !== expected.provider) {
    return { kind: 'invalid' };
  }
  const { credentialRef, database } = connection;
  if (
    credentialRef === undefined ||
    !(await input.verifier.verify({
      runtimeCredentialRef: input.target.credentialRef,
      targetProfile: input.target.targetName,
      connectionCredentialRef: credentialRef,
    }))
  ) {
    return { kind: 'profile_mismatch' };
  }
  return {
    kind: 'verified',
    target: { ...input.target, connectionRef: { ...expected, connectionId } },
    database,
    credentialRef,
  };
}

async function findWorkspaceConnection(
  { scope, catalog, connectionLookups }: BindingRequest,
  connectionId: string
): Promise<WarehouseConnectionCatalogEntry | undefined> {
  try {
    return await getCatalogConnection(connectionId, scope, catalog, connectionLookups);
  } catch (error) {
    if (error instanceof WarehouseConnectionNotFoundError) return undefined;
    throw error;
  }
}

export function getCatalogConnection(
  connectionId: string,
  scope: WorkspaceStorageScope,
  catalog: Pick<ConnectionCatalog, 'getConnection'>,
  connectionLookups?: ConnectionLookups
): ReturnType<ConnectionCatalog['getConnection']> {
  const cached = connectionLookups?.get(connectionId);
  if (cached !== undefined) return cached;
  const lookup = catalog.getConnection(scope, connectionId);
  connectionLookups?.set(connectionId, lookup);
  return lookup;
}
