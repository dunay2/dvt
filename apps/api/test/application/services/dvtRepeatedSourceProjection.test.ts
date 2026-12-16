import {
  DVT_POSTGRES_JOIN_PROFILE_ID,
  DvtTransformAuthoringAuthorityV1Schema,
} from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { projectDvtPostgresTransform } from '../../../src/application/services/dvtPostgresTransformProjection.js';
import { resolveDvtTerminalTransformClosure } from '../../../src/application/services/resolveDvtTerminalTransformClosure.js';
import { repeatedSourceInput, reboundOrders } from '../../fixtures/dvtRepeatedSourceFixture.js';
import { publisherHarness } from '../../fixtures/dvtRepeatedSourcePublisher.js';
import { buildDvtTerminalTransformPreviewDraft } from '../../fixtures/workspaceGraphDraftFixture.js';

describe('protected repeated-source projection', () => {
  it('resolves a new physical table without rewriting the saved semantic plan', async () => {
    const draft = buildDvtTerminalTransformPreviewDraft();
    const before = resolveDvtTerminalTransformClosure(repeatedSourceInput(draft));
    const after = resolveDvtTerminalTransformClosure(repeatedSourceInput(reboundOrders(draft)));
    const original = globalThis.structuredClone(after.documents);
    const selected = after.semanticDocument.sidecar.relations[0]!.relationId;
    const preview = await projectDvtPostgresTransform(after, selected);
    const publication = await projectDvtPostgresTransform(after);
    expect(preview.sql).toContain('recovery.orders_v2');
    expect(publication.sql).toContain('recovery.orders_v2');
    expect(publication.sourceSchemas).toMatchObject([{ schema: 'recovery', table: 'orders_v2' }]);
    expect(after.documents).toEqual(original);
    expect(after.semanticDocument.semanticPlan).toEqual(before.semanticDocument.semanticPlan);
    expect(after.semanticDocument.sidecar.fields).toEqual(before.semanticDocument.sidecar.fields);
  });

  it('never refreshes the digest of a stale plan when applying a new table', async () => {
    const closure = resolveDvtTerminalTransformClosure(repeatedSourceInput(reboundOrders()));
    const document = closure.documents.get(closure.transform.id)!;
    document.sidecar.semanticPlanSha256 = '1'.repeat(64);
    await expect(projectDvtPostgresTransform(closure)).rejects.toThrow();
  });

  it('rejects a physical table that disagrees with the verified catalog identity', async () => {
    const draft = reboundOrders();
    draft.nodes[0]!.metadata!.tableIdentifier = 'unrelated';
    const { publisher, publish } = publisherHarness();
    await expect(publisher.publish(repeatedSourceInput(draft))).rejects.toThrow();
    expect(publish).not.toHaveBeenCalled();
  });

  it('publishes one canonical self-JOIN with one physical dependency', async () => {
    const input = repeatedSourceInput();
    const before = globalThis.structuredClone(input);
    const { publisher, publish } = publisherHarness();
    const result = await publisher.publish(input);
    if (!result.ok) throw new Error(result.cause);
    expect(result.value.profileId).toBe(DVT_POSTGRES_JOIN_PROFILE_ID);
    expect(publish).toHaveBeenCalledTimes(1);
    const sql = Buffer.from(publish.mock.calls[0]![0].bytes).toString('utf8');
    expect(sql).toBe(
      (await projectDvtPostgresTransform(resolveDvtTerminalTransformClosure(input))).sql
    );
    expect(input).toEqual(before);
  });

  it('previews the selected JOIN without discarding its second logical use', async () => {
    const closure = resolveDvtTerminalTransformClosure(repeatedSourceInput());
    const relations = closure.semanticDocument.sidecar.relations;
    const projected = await projectDvtPostgresTransform(closure, relations[2]!.relationId);
    expect(projected.outputs.map((f) => f.name)).toEqual([
      'id',
      'parent_id',
      'related_id',
      'related_parent_id',
    ]);
    expect(projected.sql).toBe((await projectDvtPostgresTransform(closure)).sql);
  });

  it.each([
    'foreign use',
    'ambiguous dependency',
    'unused dependency',
    'wrong physical table',
    'missing edge',
  ])('rejects %s before publishing any SQL', async (corruption) => {
    const input = repeatedSourceInput();
    const source = input.draft.nodes[0]!;
    const transform = input.draft.nodes[1]!;
    if (corruption === 'foreign use') {
      const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
        transform.metadata!.transformAuthoring
      );
      authority.semanticDocument.sidecar.relations[1]!.sourceRef!.sourceObjectId = 'foreign';
      transform.metadata!.transformAuthoring = authority;
    }
    if (corruption === 'wrong physical table') source.metadata!.tableName = 'another_table';
    if (corruption === 'missing edge') input.draft.edges.length = 0;
    if (corruption === 'ambiguous dependency' || corruption === 'unused dependency') {
      const extra = globalThis.structuredClone(source);
      extra.id = 'extra-source';
      if (corruption === 'unused dependency') {
        extra.metadata!.connectedSourceRef = {
          ...(input.draft.nodes[0]!.metadata!.connectedSourceRef as object),
          sourceObjectId: 'unused',
        };
      }
      input.draft.nodes.push(extra);
      input.draft.nodeIds.push(extra.id);
      input.draft.nodePositions[extra.id] = { x: 0, y: 100 };
      input.draft.edges.push({
        id: 'extra-edge',
        sourceId: extra.id,
        targetId: transform.id,
        relation: 'lineage',
      });
    }
    const adjusted = {
      ...input,
      selectedNodeIds: input.draft.nodeIds,
      selectedEdgeIds: input.draft.edges.map((e) => e.id),
    };
    const { publisher, publish } = publisherHarness();
    await expect(publisher.publish(adjusted)).rejects.toThrow();
    expect(publish).not.toHaveBeenCalled();
  });
});
