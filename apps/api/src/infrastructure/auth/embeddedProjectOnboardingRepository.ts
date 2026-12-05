/** Persist authorized project changes and serialize creation against the locked grants. */
import type { ProjectDescriptor, ProjectWorkspaceDescriptor } from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { escapeIdentifier, type Pool, type PoolClient } from 'pg';

import type {
  IPrincipalGrantRepository,
  PrincipalGrantSnapshot,
} from '../../application/ports/principalGrantRepository.js';
import type {
  CreateProjectEnvironmentCommand,
  CreateProjectEnvironmentOutcome,
  CreateProjectOutcome,
  GrantedProjectCatalog,
  IProjectOnboardingRepository,
  PersistProjectCreationCommand,
  UpdateProjectDescriptionCommand,
  UpdateProjectDescriptionOutcome,
} from '../../application/ports/projectOnboarding.js';
import { withPoolTransaction } from '../../db/withPoolTransaction.js';
import type { AuthenticatedPrincipal, PrincipalRef } from '../../domain/auth/types.js';

import { EmbeddedPrincipalGrantRepository } from './embeddedPrincipalGrantRepository.js';
import { readGrantedProjectCatalog } from './grantedProjectCatalogQuery.js';
import {
  hashCreateProjectRequest,
  loadIdempotency,
  saveIdempotency,
} from './projectCreationIdempotency.js';
import { updateProjectDescriptionRecord } from './projectDescriptionRecord.js';
import {
  createProjectEnvironmentRecord,
  insertProjectEnvironmentRecord,
} from './projectEnvironmentRecord.js';
import { migrateProjectOnboarding } from './projectOnboardingSchema.js';

export class EmbeddedProjectOnboardingRepository implements IProjectOnboardingRepository {
  private readonly principalGrants: IPrincipalGrantRepository;
  private readonly buildTransactionGrants: (client: PoolClient) => IPrincipalGrantRepository;

  public constructor(
    private readonly pool: Pick<Pool, 'query' | 'connect'>,
    private readonly schema: string = 'dvt',
    principalGrants?: IPrincipalGrantRepository,
    buildTransactionGrants?: (client: PoolClient) => IPrincipalGrantRepository
  ) {
    this.principalGrants =
      principalGrants ?? new EmbeddedPrincipalGrantRepository(this.pool, this.schema);
    this.buildTransactionGrants =
      buildTransactionGrants ??
      ((client) => new EmbeddedPrincipalGrantRepository(client, this.schema));
  }

  public migrate(): Promise<void> {
    return migrateProjectOnboarding(this.pool, this.schema);
  }

  public async listGrantedProjects(
    principal: AuthenticatedPrincipal
  ): Promise<GrantedProjectCatalog> {
    const snapshot = await this.principalGrants.load(principal);
    return readGrantedProjectCatalog(this.pool, this.schema, snapshot, principal);
  }

  public async createProject(
    command: PersistProjectCreationCommand,
    revalidateLockedGrants: (effectiveAccess: PrincipalGrantSnapshot) => boolean
  ): Promise<CreateProjectOutcome> {
    return withPoolTransaction(this.pool, (client) =>
      this.createProjectInTransaction(client, command, revalidateLockedGrants)
    );
  }

  public async updateProjectDescription(
    command: UpdateProjectDescriptionCommand & { principal: PrincipalRef },
    revalidateLockedGrants: (grants: PrincipalGrantSnapshot | null) => boolean
  ): Promise<UpdateProjectDescriptionOutcome> {
    return withPoolTransaction(this.pool, async (client) => {
      const grants = await this.buildTransactionGrants(client).load(command.principal, {
        forUpdate: true,
      });
      if (!revalidateLockedGrants(grants)) return { kind: 'forbidden' };
      return updateProjectDescriptionRecord(client, this.schema, command);
    });
  }

  public async createEnvironment(
    command: CreateProjectEnvironmentCommand & { principal: PrincipalRef },
    revalidateLockedGrants: (grants: PrincipalGrantSnapshot) => boolean
  ): Promise<CreateProjectEnvironmentOutcome> {
    return withPoolTransaction(this.pool, async (client) => {
      const repository = this.buildTransactionGrants(client);
      const grants = await repository.load(command.principal, { forUpdate: true });
      if (grants == null || !revalidateLockedGrants(grants)) return { kind: 'forbidden' };
      return createProjectEnvironmentRecord(client, this.schema, command, {
        grants,
        saveGrants: (next) => repository.save(next),
      });
    });
  }

  private async createProjectInTransaction(
    client: PoolClient,
    command: PersistProjectCreationCommand,
    revalidateLockedGrants: (effectiveAccess: PrincipalGrantSnapshot) => boolean
  ): Promise<CreateProjectOutcome> {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `${command.principal.principalType}:${command.principal.principalId}:${command.idempotencyKey}`,
    ]);
    const transactionGrants = this.buildTransactionGrants(client);
    const grants = await transactionGrants.load(command.principal, { forUpdate: true });
    if (grants === null || grants.suspended) {
      return { kind: 'tenant_not_granted' };
    }
    const tenant = grants.tenantAccess.find((grant) => grant.tenantId === command.tenantId);
    if (tenant === undefined) {
      return { kind: 'tenant_not_granted' };
    }
    if (!revalidateLockedGrants(grants)) {
      return { kind: 'action_not_granted' };
    }

    const requestHash = hashCreateProjectRequest(command);
    const replay = await loadIdempotency(
      client,
      this.schema,
      command.principal,
      command.idempotencyKey
    );
    if (replay !== null) {
      return replay.request_hash === requestHash
        ? {
            kind: 'replayed',
            project: replay.response_json.project,
            defaultWorkspace: replay.response_json.defaultWorkspace,
          }
        : { kind: 'idempotency_conflict' };
    }

    const project = await this.insertProject(client, command);
    if (project === null) return { kind: 'duplicate_project_name' };

    const defaultWorkspace: ProjectWorkspaceDescriptor = {
      tenantId: project.tenantId,
      projectId: project.projectId,
      projectName: project.name,
      environmentId: command.defaultEnvironmentId,
    };
    await insertProjectEnvironmentRecord(client, this.schema, defaultWorkspace);
    await transactionGrants.save(addProjectGrant(grants, command, project));
    await saveIdempotency(
      client,
      this.schema,
      command.principal,
      command.idempotencyKey,
      requestHash,
      {
        project,
        defaultWorkspace,
      }
    );

    return { kind: 'created', project, defaultWorkspace };
  }

  private async insertProject(
    client: PoolClient,
    command: PersistProjectCreationCommand
  ): Promise<ProjectDescriptor | null> {
    const project: ProjectDescriptor = {
      tenantId: command.tenantId,
      projectId: buildProjectId(command),
      name: command.name,
      environmentIds: [command.defaultEnvironmentId],
      ...(command.description === undefined
        ? {}
        : { description: command.description, metadataRevision: 0 }),
    };
    const inserted = await client.query<{ project_id: string }>(
      `INSERT INTO ${escapeIdentifier(this.schema)}.projects
        (tenant_id, project_id, name, created_by_id, created_by_type, description)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING
       RETURNING project_id`,
      [
        project.tenantId,
        project.projectId,
        project.name,
        command.principal.principalId,
        command.principal.principalType,
        command.description ?? '',
      ]
    );
    return inserted.rows.length === 0 ? null : project;
  }
}

function addProjectGrant(
  snapshot: PrincipalGrantSnapshot,
  command: PersistProjectCreationCommand,
  project: ProjectDescriptor
): PrincipalGrantSnapshot {
  return {
    ...snapshot,
    tenantAccess: snapshot.tenantAccess.map((tenant) =>
      tenant.tenantId === project.tenantId
        ? {
            ...tenant,
            projectAccess: [
              ...tenant.projectAccess,
              {
                projectId: project.projectId,
                allowedActions: command.creatorProjectActions,
                environmentAccess: [
                  {
                    environmentId: command.defaultEnvironmentId,
                    allowedActions: command.creatorWorkspaceActions,
                  },
                ],
              },
            ],
          }
        : tenant
    ),
  };
}

function buildProjectId(command: PersistProjectCreationCommand): string {
  const slug = command.name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '')
    .slice(0, 32);
  const suffix = sha256HexUtf8(
    jcsCanonicalize({
      tenantId: command.tenantId,
      name: command.name,
      idempotencyKey: command.idempotencyKey,
    })
  ).slice(0, 8);
  return `${slug || 'project'}-${suffix}`;
}
