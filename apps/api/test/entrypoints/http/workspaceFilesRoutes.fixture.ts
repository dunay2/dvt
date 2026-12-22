import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, vi } from 'vitest';

import { DeleteFlowViewUseCase } from '../../../src/application/services/deleteFlowViewUseCase.js';
import { GetWorkspaceFileContentUseCase } from '../../../src/application/services/getWorkspaceFileContentUseCase.js';
import { ListWorkspaceFilesUseCase } from '../../../src/application/services/listWorkspaceFilesUseCase.js';
import { SaveWorkspaceFileContentUseCase } from '../../../src/application/services/saveWorkspaceFileContentUseCase.js';
import { registerWorkspaceFilesRoutes } from '../../../src/entrypoints/http/workspaceFilesRoutes.js';
import { LocalWorkspaceFileRepository } from '../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileRepository.js';
import { resolveWorkspaceScopeStorageRoot } from '../../../src/infrastructure/workspaceFiles/workspaceScopeStoragePath.js';

export const SCOPE_QUERY = 'tenantId=tenant-a&projectId=project-a&environmentId=env-a';
export const ROUTE_SCOPE = {
  tenantId: 'tenant-a',
  projectId: 'project-a',
  environmentId: 'env-a',
} as const;

function principal(): Record<string, unknown> {
  return {
    principalId: 'user-1',
    subjectId: 'user-1',
    issuer: 'issuer',
    audience: 'audience',
    principalType: 'user',
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    rawScopes: [],
    assertedTenantIds: ['tenant-a'],
    assertedProjectIds: ['project-a'],
  };
}

type Options = {
  readonly authenticated?: boolean;
  readonly authorized?: boolean;
  readonly denied?: string;
  readonly maxFileBytes?: number;
};
export type WorkspaceFilesTestApp = {
  readonly app: FastifyInstance;
  readonly root: string;
  readonly repository: LocalWorkspaceFileRepository;
  readonly authorize: ReturnType<typeof vi.fn>;
  readonly resolveFileContext: ReturnType<typeof vi.fn>;
};
export function useWorkspaceFilesFixture(): Readonly<{
  getScopeRoot: () => string;
  buildApp: (options?: Options) => WorkspaceFilesTestApp;
}> {
  let root: string;
  let scopeRoot: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'dvt-workspace-files-'));
    scopeRoot = resolveWorkspaceScopeStorageRoot(root, ROUTE_SCOPE);
    await mkdir(path.join(scopeRoot, 'models', 'staging'), { recursive: true });
    await writeFile(path.join(scopeRoot, 'README.md'), '# Workspace', 'utf8');
    await writeFile(
      path.join(scopeRoot, 'models', 'staging', 'stg_orders.sql'),
      'select * from orders',
      'utf8'
    );
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  function buildApp(options: Options = {}): WorkspaceFilesTestApp {
    const app = Fastify({ logger: false });
    const repository = new LocalWorkspaceFileRepository({
      root,
      ...(options.maxFileBytes === undefined ? {} : { maxFileBytes: options.maxFileBytes }),
    });
    const authorize = vi
      .fn()
      .mockImplementation((_principal: unknown, requested: { action: { name: string } }) =>
        options.authorized === false || requested.action.name === options.denied
          ? { ok: false, reason: 'ACTION_NOT_GRANTED' }
          : {
              ok: true,
              context: {
                principal: principal(),
                scope: { resource: 'environment', tenantId: { value: 'tenant-a' } },
                action: requested.action,
                requestId: 'req-1',
                authorizedAt: new Date('2026-05-04T00:00:00Z'),
              },
            }
      );
    const resolveFileContext = vi.fn().mockResolvedValue({
      kind: 'resolved',
      binding: {
        schemaVersion: 'canvas-authoring-authority-binding.v1',
        canvasId: 'orders-canvas',
        authority: { kind: 'dbt-project-files', projectRoot: '.' },
      },
    });

    registerWorkspaceFilesRoutes(app, {
      authenticator: {
        authenticateBearerToken: vi.fn().mockResolvedValue(
          options.authenticated === false
            ? { ok: false, code: 'missing_token' }
            : {
                ok: true,
                principal: principal(),
              }
        ),
      } as never,
      authorizer: { authorize } as never,
      getUseCase: new GetWorkspaceFileContentUseCase(repository, { resolveFileContext }),
      listUseCase: new ListWorkspaceFilesUseCase(repository),
      saveUseCase: new SaveWorkspaceFileContentUseCase(repository),
      deleteFlowView: new DeleteFlowViewUseCase(repository),
      rateLimit: { max: 100, timeWindow: 60_000 },
    });

    return { app, authorize, resolveFileContext, root, repository };
  }

  return { buildApp, getScopeRoot: () => scopeRoot };
}
