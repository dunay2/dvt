/** Publish a real protected JOIN to the same atomic workspace as graph-authored dbt models. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  buildRelationalSourceObjectId,
  canvasPostgresPlanSubject,
  parseGraphDbtModelDivergenceMarker,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import { describe, expect, it, vi, type MockInstance, type TestContext } from 'vitest';
import { parse } from 'yaml';

import type { ICanvasAuthoringAuthorityStore } from '../../../../src/application/ports/canvasAuthoringAuthority.js';
import type { WorkspaceFileContent } from '../../../../src/application/ports/workspaceFiles.js';
import { CanvasAuthoringAuthorityPolicy } from '../../../../src/application/services/canvasAuthoringAuthorityPolicy.js';
import { NativeDbtPublication } from '../../../../src/application/services/graphDbtWorkspaceArtifactPublication/nativeDbtPublication.js';
import { verifiedDbtSources } from '../../../../src/application/services/graphDbtWorkspaceArtifactPublication/nativeDbtSourceCatalog.js';
import { renderNativeDbtSources } from '../../../../src/application/services/graphDbtWorkspaceArtifactPublication/nativeDbtSourceReferences.js';
import { PublishGraphDbtWorkspaceArtifactsCommand } from '../../../../src/application/services/graphDbtWorkspaceArtifactPublication/PublishGraphDbtWorkspaceArtifactsCommand.js';
import { parsePostgresTransformSqlStructure } from '../../../../src/application/services/postgresTransformSqlPolicy.js';
import { LocalWorkspaceFileBatchMutationGateway } from '../../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileBatchMutationGateway.js';
import { LocalWorkspaceFileRepository } from '../../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileRepository.js';
import { LocalWorkspaceRootInventory } from '../../../../src/infrastructure/workspaceFiles/LocalWorkspaceRootInventory.js';
import { context, draftFixture, harness } from '../../../fixtures/authorizedCanvasProjection.js';
import { worksheetCanvasHarness } from '../worksheetCanvasModel.fixtures.js';

const scope = { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' };
const modelPath = 'models/ventas/ventas.sql';
const schemaPath = 'models/ventas/schema.yml';
const rootPath = 'dbt_project.yml';

type Setup = Readonly<{
  publish: () => ReturnType<PublishGraphDbtWorkspaceArtifactsCommand['execute']>;
  command: PublishGraphDbtWorkspaceArtifactsCommand;
  input: {
    scope: typeof scope;
    context: typeof context;
    nativeModel: ReturnType<typeof canvasPostgresPlanSubject> & { name: string };
  };
  owner: ReturnType<typeof vi.fn>;
  files: LocalWorkspaceFileRepository;
  apply: MockInstance<LocalWorkspaceFileBatchMutationGateway['apply']>;
  resolve: ReturnType<typeof vi.spyOn>;
  h: ReturnType<typeof harness>;
  read: (path: string) => ReturnType<LocalWorkspaceFileRepository['getFileContent']>;
}>;
async function setup(t: TestContext): Promise<Setup> {
  const root = await mkdtemp(join(tmpdir(), 'dvt-dbt-publish-'));
  t.onTestFinished(() => rm(root, { recursive: true, force: true }));
  const h = harness(draftFixture());
  const description = await h.query.execute(h.request, context);
  const nativeModel = { ...canvasPostgresPlanSubject(description), name: 'ventas' };
  const owner = vi.fn().mockResolvedValue(null);
  const authority = new CanvasAuthoringAuthorityPolicy(
    {
      read: vi.fn().mockResolvedValue(null),
      readFileAuthorityByProjectRoot: owner,
      withGraphArtifactPublicationLock: async <T>(_key: unknown, run: () => Promise<T>) => run(),
    } as unknown as ICanvasAuthoringAuthorityStore,
    { read: h.read }
  );
  const files = new LocalWorkspaceFileRepository({ root });
  const batch = new LocalWorkspaceFileBatchMutationGateway({ root });
  const apply = vi.spyOn(batch, 'apply');
  const resolve = vi.spyOn(h.projection, 'execute');
  const command = new PublishGraphDbtWorkspaceArtifactsCommand(
    authority,
    files,
    batch,
    new NativeDbtPublication(h.projection, new LocalWorkspaceRootInventory(root))
  );
  const input = { scope, context, nativeModel };
  return {
    publish: () => command.execute(input),
    input,
    command,
    apply,
    resolve,
    owner,
    files,
    h,
    read: (path: string) => files.getFileContent(scope, path),
  };
}

describe('Publish a reviewed Canvas model', () => {
  it('projects both JOIN leaves to exact dbt sources and revalidates without another write', async (t) => {
    const { publish, read, apply } = await setup(t);
    const result = await publish();
    expect(result.kind).toBe('applied');
    expect(apply.mock.calls[0]![1].writes.map((write) => write.path).sort()).toEqual([
      rootPath,
      schemaPath,
      modelPath,
    ]);
    const sql = (await read(modelPath)).content;
    expect(parseGraphDbtModelDivergenceMarker(sql)?.valid).toBe(true);
    expect(sql).toContain('JOIN');
    const schema = parse((await read(schemaPath)).content);
    expect(schema.models[0].name).toBe('ventas');
    expect(schema.models[0].columns.length).toBeGreaterThan(0);
    expect(schema.sources).toHaveLength(1);
    const source = schema.sources[0];
    expect(source.schema).toBe('raw');
    expect(source.tables).toHaveLength(2);
    for (const table of source.tables) {
      expect(sql).toContain(`{{ source('${source.name}', '${table.name}') }}`);
      expect(sql).not.toContain('raw.' + table.identifier);
    }
    expect(parse((await read(rootPath)).content)).toMatchObject({
      name: 'analytics',
      'model-paths': ['models'],
    });
    await expect(publish()).resolves.toMatchObject({ kind: 'applied', writes: [] });
    expect(apply.mock.calls[1]![1].writes).toHaveLength(0);
  });

  for (const field of [
    'draftRevision',
    'semanticPlanSha256',
    'provenanceSha256',
    'sqlSha256',
  ] as const) {
    it('rejects outdated ' + field, async (t) => {
      const { input, command, apply } = await setup(t);
      await expect(
        command.execute({
          ...input,
          nativeModel: { ...input.nativeModel, [field]: 'e'.repeat(64) },
        })
      ).rejects.toMatchObject({ reason: 'canvas_changed' });
      expect(apply).not.toHaveBeenCalled();
    });
  }
  it('checks graph ownership before resolving the model', async (t) => {
    const { publish, owner, apply, resolve } = await setup(t);
    owner.mockResolvedValue({});
    await expect(publish()).resolves.toMatchObject({
      kind: 'authority_refused',
      reason: 'dbt_project_files_authority',
    });
    expect(resolve).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it('refuses another scope', async (t) => {
    const { command, input, apply } = await setup(t);
    await expect(
      command.execute({ ...input, scope: { ...scope, environmentId: 'prod' } })
    ).rejects.toMatchObject({ reason: 'canvas_changed' });
    expect(apply).not.toHaveBeenCalled();
  });

  it('shares the project root without overwriting an earlier model', async (t) => {
    const { command, input, publish, read, apply } = await setup(t);
    await publish();
    const before = (await read(modelPath)).content;
    const second = { ...input, nativeModel: { ...input.nativeModel, name: 'compras' } };
    await expect(command.execute(second)).resolves.toMatchObject({ kind: 'applied' });
    expect(apply.mock.calls[1]![1].writes.map((entry) => entry.path).sort()).toEqual([
      'models/compras/compras.sql',
      'models/compras/schema.yml',
    ]);
    expect((await read(modelPath)).content).toBe(before);
    await expect(publish()).resolves.toMatchObject({ kind: 'applied', writes: [] });
  });

  it.for([modelPath, schemaPath])(
    'refuses to take over a partial pair after deleting %s',
    async (path, t) => {
      const { publish, files, read, apply } = await setup(t);
      await publish();
      const file = await read(path);
      await files.deleteFileContent(scope, {
        path,
        expectedRevision: { kind: 'content_sha256', value: file.contentSha256 },
      });
      await expect(publish()).resolves.toMatchObject({ kind: 'conflict' });
      expect(apply).toHaveBeenCalledTimes(1);
    }
  );

  it('blocks a duplicate dbt model in another directory', async (t) => {
    const { publish, files, apply } = await setup(t);
    const path = 'models/legacy/ventas.sql';
    await files.saveFileContent(scope, {
      path,
      content: 'select 1',
      expectedRevision: { kind: 'absent' },
    });
    await expect(publish()).resolves.toMatchObject({ kind: 'conflict', conflicts: [{ path }] });
    expect(apply).not.toHaveBeenCalled();
  });
  for (const path of [modelPath, schemaPath, rootPath]) {
    it('never overwrites manual edits to ' + path, async (t) => {
      const { publish, read, apply, files } = await setup(t);
      await publish();
      const before = await read(path);
      await files.saveFileContent(scope, {
        path,
        content: 'manual',
        expectedRevision: { kind: 'content_sha256', value: before.contentSha256 },
      });
      await expect(publish()).resolves.toMatchObject({ kind: 'conflict' });
      expect((await read(path)).content).toBe('manual');
      expect(apply).toHaveBeenCalledTimes(1);
    });
  }
});
describe('Project source declarations', () => {
  const yaml =
    'version: 2\nsources:\n  - name: landing\n    database: demo\n    schema: raw\n    tables:\n      - name: cust\n        identifier: customers\n';
  const path = 'models/sources/src_raw.yml';
  const locator = {
    kind: 'relation',
    catalog: 'demo',
    schema: 'raw',
    name: 'customers',
    relationType: 'table',
  } as const;
  const ref = {
    schemaVersion: 'connected-source-ref.v1',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: 'warehouse',
      provider: 'postgres',
    },
    sourceObjectId: buildRelationalSourceObjectId(locator),
  } as const;
  const node = {
    ...draftFixture().nodes[0]!,
    path,
    metadata: {
      sourceName: 'landing',
      tableName: 'cust',
      database: locator.catalog,
      schema: locator.schema,
      tableIdentifier: locator.name,
      relationType: locator.relationType,
    },
  };
  function sourceFile(content: string): WorkspaceFileContent {
    return {
      path,
      name: 'src_raw.yml',
      language: 'yaml',
      content,
      contentSha256: sha256HexUtf8(content),
      lastModified: '2026-07-31T12:00:00.000Z',
    };
  }
  it('uses the single declared alias for two placements without producing another declaration', async () => {
    const read = vi.fn().mockResolvedValue(sourceFile(yaml));
    const bindings = await verifiedDbtSources(
      [
        { ref, node },
        { ref, node },
      ],
      read
    );
    expect(read).toHaveBeenCalledExactlyOnceWith(path);
    expect(bindings.files).toEqual([sourceFile(yaml)]);
    expect([...bindings.bindings.values()]).toEqual([
      { schema: 'raw', table: 'customers', sourceName: 'landing', tableName: 'cust' },
    ]);
  });
  it('refuses different aliases for the same relation in a single publication', async () => {
    const alias = { ...node, metadata: { ...node.metadata, tableName: 'customer_copy' } };
    const read = vi
      .fn()
      .mockResolvedValue(
        sourceFile(yaml + '      - name: customer_copy\n        identifier: customers\n')
      );
    await expect(
      verifiedDbtSources(
        [
          { ref, node },
          { ref, node: alias },
        ],
        read
      )
    ).rejects.toMatchObject({ reason: 'projection_unsupported' });
    expect(read).toHaveBeenCalledTimes(1);
  });
  it.each([
    null,
    yaml.replace('customers', 'other'),
    yaml.replace('raw', 'wrong'),
    yaml.replace('demo', 'secondary'),
    yaml.replace('cust\n', 'wrong\n'),
    yaml + '      - name: cust\n        identifier: customers\n',
    'sources: [',
  ])('refuses lost or conflicting YAML case %#', async (content) => {
    const read = vi.fn().mockResolvedValue(content ? sourceFile(content) : null);
    await expect(verifiedDbtSources([{ ref, node }], read)).rejects.toMatchObject({
      reason: 'projection_unsupported',
    });
  });
});

describe('Source reference safety', () => {
  it('binds the physical input once and preserves both references to the projected CTE', async () => {
    const worksheet = worksheetCanvasHarness();
    const sql =
      'WITH c AS (SELECT order_id FROM raw.orders) SELECT a.order_id FROM c a CROSS JOIN c b';
    const result = await worksheet.query.execute({ ...worksheet.input, sql }, worksheet.context);
    if (result.status !== 'valid') throw new Error(JSON.stringify(result));
    const saved = harness(result.draft, undefined, worksheet.input.modelId);
    const { projection } = await saved.projection.execute(saved.request, context);
    expect(projection.sql).toContain('raven_cte_');
    const rendered = await renderNativeDbtSources('ventas', projection);
    expect(rendered.sql.match(/\{\{ source\(/gu)).toHaveLength(1);
    expect(rendered.sql.replace(/\{\{ source\([^)]+\) \}\}/u, 'raw.orders')).toBe(projection.sql);
  });

  it('does not trust an unqualified range just because its name looks generated', async () => {
    const saved = harness(draftFixture());
    const { projection } = await saved.projection.execute(saved.request, context);
    const parsed = await parsePostgresTransformSqlStructure(
      'WITH raven_cte_0 AS (SELECT * FROM raw.orders) SELECT * FROM raven_cte_0 a CROSS JOIN raven_cte_1 b'
    );
    if (parsed.status !== 'valid') throw new Error('Expected valid SQL syntax');
    const source = { ...projection.sourceSchemas[0]!, schema: 'raw', table: 'orders' };
    await expect(
      renderNativeDbtSources('ventas', {
        ...projection,
        sourceSchemas: [source],
        sql: parsed.canonicalSql,
        ast: parsed.ast,
      })
    ).rejects.toMatchObject({ reason: 'projection_unsupported' });
  });
  it('retains the qualified name in a literal, deduplicates reads and leaves the plan intact', async (t) => {
    const { h } = await setup(t);
    const { projection } = await h.projection.execute(h.request, context);
    const [leaf] = projection.sourceSchemas;
    const table = {
      RangeVar: { schemaname: leaf!.schema, relname: leaf!.table, inh: true, relpersistence: 'p' },
    };
    const ast = {
      SelectStmt: {
        targetList: [{ ResTarget: { val: { A_Const: { sval: { sval: 'raw.orders' } } } } }],
        fromClause: [table, globalThis.structuredClone(table)],
      },
    };
    const original = globalThis.structuredClone(ast);
    const rendered = await renderNativeDbtSources('ventas', {
      ...projection,
      sourceSchemas: [leaf!, leaf!],
      ast,
    });
    expect(rendered.sql).toContain("'raw.orders'");
    expect(rendered.sql.match(/\{\{ source\(/gu)).toHaveLength(2);
    expect(rendered.sources[0]!.tables).toHaveLength(1);
    expect(ast).toEqual(original);
  });
  it('refuses template injection or leaves outside the authorized source schema', async (t) => {
    const { h } = await setup(t);
    const { projection } = await h.projection.execute(h.request, context);
    for (const invalid of [
      { sourceSchemas: [] },
      { sql: "select '{{ config() }}'" },
      { sql: "select '{% if true %}'" },
      { sql: "select '{# note #}'" },
    ]) {
      await expect(
        renderNativeDbtSources('ventas', { ...projection, ...invalid })
      ).rejects.toMatchObject({ reason: 'projection_unsupported' });
    }
  });
});
