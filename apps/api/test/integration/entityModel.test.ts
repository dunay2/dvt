/** Exercise the real append-only Entity store in a disposable product schema. */
import { randomUUID } from 'node:crypto';
import process from 'node:process';

import type { AcceptEntityIdentity } from '@dvt/contracts';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EntityModelService } from '../../src/application/services/entityModelService.js';
import type { AuthenticatedPrincipal } from '../../src/domain/auth/types.js';
import { PostgresCanvasAuthoringAuthorityStore } from '../../src/infrastructure/canvasAuthoringAuthority/PostgresCanvasAuthoringAuthorityStore.js';
import { PostgresEntityModelStore } from '../../src/infrastructure/postgres/PostgresEntityModelStore.js';
import { PostgresWorkspaceGraphDraftStore } from '../../src/infrastructure/workspaceGraphDraft/PostgresWorkspaceGraphDraftStore.js';
import {
  buildDvtTerminalTransformPreviewDraft,
  buildWorkspaceGraphDraftSaveRequest,
} from '../fixtures/workspaceGraphDraftFixture.js';

import {
  buildSemanticGetUseCase,
  buildSemanticSaveUseCase,
  writableSemanticDecision,
} from './workspaceGraphDraftSemanticPersistence.support.js';

const connectionString = process.env['DVT_PG_URL'] ?? process.env['DATABASE_URL'];
const schema = 'it_entity_' + randomUUID().replaceAll('-', '');
const scope = { tenantId: 'tenant', projectId: 'sales', environmentId: 'dev' };
const actor = 'author';
const principal: AuthenticatedPrincipal = {
  principalId: actor,
  principalType: 'user',
  subjectId: actor,
  issuer: 'test',
  audience: 'test',
  expiresAt: new Date(Date.now() + 60000),
  rawScopes: [],
  assertedTenantIds: [],
  assertedProjectIds: [],
};

function create(): AcceptEntityIdentity {
  const keys = [randomUUID(), randomUUID()];
  return {
    intentId: randomUUID(),
    expectedRevision: 0,
    definition: {
      id: randomUUID(),
      name: 'Order line',
      description: 'Invoice detail',
      grain: 'One line per order',
      attributes: keys.map((id, i) => ({ id, name: ['order', 'line'][i]! })),
      key: keys,
    },
  };
}

describe.skipIf(!connectionString)('Semantic Entity Model', () => {
  const pool = new Pool({ connectionString });
  const store = new PostgresEntityModelStore(pool, schema);

  const graph = new PostgresWorkspaceGraphDraftStore({ pool, schema });
  const service = new EntityModelService(
    store,
    buildSemanticGetUseCase(graph, {
      getConnection: async (_scope, id) => ({
        id,
        name: 'Sales',
        type: 'postgres',
        database: 'sales',
        sourceObjects: [],
      }),
    })
  );
  const access = { ...writableSemanticDecision(), principal };

  beforeAll(async () => {
    await store.migrate();
    await graph.migrate();
    await new PostgresCanvasAuthoringAuthorityStore({ pool, schema }).migrate();
  });
  afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    await pool.end();
  });

  it('refuses inaccessible reads and read-only writes before touching the model', async () => {
    const capability = { ...access.capability, canWrite: false };
    const denied = { ...access, capability: { ...capability, canRead: false } };
    expect(await service.get(denied)).toBeNull();
    expect(await service.accept({ ...access, capability }, create())).toBe('forbidden');
    expect(await service.accept(writableSemanticDecision(), create())).toBe('forbidden');
  });

  it('binds only declared columns of the current governed source and guards its revision', async () => {
    const draft = buildDvtTerminalTransformPreviewDraft();
    await buildSemanticSaveUseCase(graph).execute({
      request: buildWorkspaceGraphDraftSaveRequest({ draft }),
      decision: access,
    });
    const unavailable = new EntityModelService(store, buildSemanticGetUseCase(graph));
    expect((await unavailable.get(access))?.sources).toEqual([]);
    const model = await service.get(access);
    const target = model?.sources[0];
    if (!target) throw new Error('Expected the saved source');
    const input = create();
    const id = randomUUID();
    const source = { sourceId: target.sourceId, fingerprint: target.fingerprint };
    const bind = (column: string): AcceptEntityIdentity => ({
      ...input,
      definition: {
        ...input.definition,
        source,
        key: [id],
        attributes: [{ id, name: 'Order', column }],
      },
    });
    expect(await service.accept(access, bind('missing'))).toBeNull();
    const valid = bind('order_id');
    expect(await store.accept(access.scope, actor, valid, 'stale')).toBeNull();
    expect(await service.accept(access, valid)).toMatchObject({
      revision: 1,
      definition: valid.definition,
    });
    expect((await service.get(access))?.entities[0]?.definition).toEqual(valid.definition);
  });

  it('keeps the original receipt on retry and rejects a different payload or principal', async () => {
    const input = create();
    const saved = await store.accept(scope, actor, input);
    expect(saved).toMatchObject({ revision: 1, definition: input.definition, owner: actor });
    expect(await store.accept(scope, actor, input)).toEqual(saved);
    expect(await store.accept(scope, 'other', input)).toBeNull();
    expect(await store.accept(scope, actor, { ...input, expectedRevision: 1 })).toBeNull();
  });

  it('serializes competing edits, preserves the key and isolates the workspace', async () => {
    const input = create();
    const original = await store.accept(scope, actor, input);
    const definition = {
      ...input.definition,
      name: 'Line',
      attributes: [...input.definition.attributes].reverse(),
    };
    const edit = (): ReturnType<typeof store.accept> =>
      store.accept(scope, 'editor', { intentId: randomUUID(), expectedRevision: 1, definition });
    const results = await Promise.all([edit(), edit()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const records = await store.list(scope);
    expect(records.filter((row) => row.definition.id === definition.id)).toMatchObject([
      { revision: 2, owner: actor, author: 'editor', definition },
    ]);
    expect(await store.accept(scope, actor, input)).toEqual(original);
    for (const field of ['tenantId', 'projectId', 'environmentId']) {
      expect(await store.list({ ...scope, [field]: 'other' })).toEqual([]);
    }
  });
});
