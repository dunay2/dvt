/** Persist one versioned GitHub binding per project and recheck grants before commit. */
import type { ProjectGitHubBinding } from '@dvt/contracts';
import type { Pool } from 'pg';

import type { PrincipalGrantSnapshot } from '../../application/ports/principalGrantRepository.js';
import {
  ProjectGitHubError,
  type IProjectGitHubBindingStore,
  type ProjectGitHubScope,
  type SaveProjectGitHubBinding,
} from '../../application/ports/projectGitHub.js';
import { EmbeddedPrincipalGrantRepository } from '../auth/embeddedPrincipalGrantRepository.js';

const columns =
  'installation_id AS "installationId", repository_id AS "repositoryId", full_name AS "fullName", branch, revision';

export class PostgresProjectGitHubBindingStore implements IProjectGitHubBindingStore {
  private readonly namespace: string;
  private readonly table: string;
  public constructor(
    private readonly pool: Pick<Pool, 'connect' | 'query'>,
    private readonly schema: string
  ) {
    this.namespace = '"' + schema.replaceAll('"', '""') + '"';
    this.table = this.namespace + '.project_github_bindings';
  }

  public async migrate(): Promise<void> {
    await this.pool.query(`CREATE TABLE IF NOT EXISTS ${this.table} (
      tenant_id TEXT NOT NULL, project_id TEXT NOT NULL, installation_id TEXT NOT NULL, repository_id TEXT NOT NULL,
      full_name TEXT NOT NULL, branch TEXT NOT NULL, revision INTEGER NOT NULL CHECK (revision > 0),
      PRIMARY KEY (tenant_id,project_id),
      FOREIGN KEY (tenant_id,project_id) REFERENCES ${this.namespace}.projects (tenant_id,project_id) ON DELETE CASCADE
    )`);
  }

  public async read(scope: ProjectGitHubScope): Promise<ProjectGitHubBinding | null> {
    const result = await this.pool.query<ProjectGitHubBinding>(
      `SELECT ${columns} FROM ${this.table} WHERE tenant_id=$1 AND project_id=$2`,
      [scope.tenantId, scope.projectId]
    );
    return result.rows[0] ?? null;
  }

  public async save(
    { scope, binding, expected, principal }: SaveProjectGitHubBinding,
    authorize: (snapshot: PrincipalGrantSnapshot | null) => boolean
  ): Promise<ProjectGitHubBinding> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const grants = new EmbeddedPrincipalGrantRepository(client, this.schema);
      if (!authorize(await grants.load(principal, { forUpdate: true })))
        throw new ProjectGitHubError('project_forbidden');
      const values = [
        scope.tenantId,
        scope.projectId,
        binding.installationId,
        binding.repositoryId,
        binding.fullName,
        binding.branch,
      ];
      const result =
        expected === 0
          ? await client.query<ProjectGitHubBinding>(
              `INSERT INTO ${this.table} (tenant_id,project_id,installation_id,repository_id,full_name,branch,revision) VALUES ($1,$2,$3,$4,$5,$6,1) ON CONFLICT DO NOTHING RETURNING ${columns}`,
              values
            )
          : await client.query<ProjectGitHubBinding>(
              `UPDATE ${this.table} SET installation_id=$3,repository_id=$4,full_name=$5,branch=$6,revision=revision+1 WHERE tenant_id=$1 AND project_id=$2 AND revision=$7 RETURNING ${columns}`,
              [...values, expected]
            );
      const saved = result.rows[0];
      if (!saved) throw new ProjectGitHubError('revision_conflict');
      await client.query('COMMIT');
      return saved;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
