import {
  readWorkspaceDbtModelReference,
  WorksheetCanvasModelRequestSchema,
  type WorkspaceDbtModelReference,
} from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { appendWorksheetFileModel } from '../../../src/application/services/worksheetCanvasFileModel.js';

import { fileWorksheetModelHarness } from './worksheetCanvasModel.fixtures.js';

describe('ProposeWorksheetCanvasModel with a dbt file Model', () => {
  it('retains a real file-owned producer and revalidates its project/analysis without inventing native semantics', async () => {
    const h = await fileWorksheetModelHarness();
    const result = await h.query.execute(h.input, h.context);
    if (result.status !== 'valid') throw new Error('Expected complete file producer proposal');
    const file = result.draft.nodes.find((node) => node.metadata?.['dbtModelReference'] != null)!;
    expect(file.metadata).not.toHaveProperty('transformAuthoring');
    expect(
      result.draft.edges.some(
        (edge) => edge.sourceId === file.id && edge.targetId === h.input.modelId
      )
    ).toBe(true);
    expect(h.modelProducers.resolve).toHaveBeenCalledTimes(2);
    expect(h.save).not.toHaveBeenCalled();
  });
  it('refuses a stale file-model project digest before proposing any graph', async () => {
    const h = await fileWorksheetModelHarness();
    const models = h.input.models.map((model) =>
      model.kind === 'dbt-model' ? { ...model, projectRevisionSha256: 'd'.repeat(64) } : model
    );
    await expect(
      h.query.execute(WorksheetCanvasModelRequestSchema.parse({ ...h.input, models }), h.context)
    ).rejects.toMatchObject({ code: 'stale_context' });
    expect(h.draft.nodes).toEqual([]);
  });
  it('reuses an existing file publication while preserving its assigned canonical IDs', async () => {
    const h = await fileWorksheetModelHarness(),
      observed = h.input.models[0]!;
    if (observed.kind !== 'dbt-model') throw new Error('Expected file observation');
    const canonical = {
      ...observed.reference,
      relationId: 'already-published',
      fields: observed.reference.fields.map((field) => ({
        ...field,
        fieldId: 'already-' + field.fieldId,
      })),
    };
    const first = appendWorksheetFileModel(h.draft, canonical);
    const reused = appendWorksheetFileModel(first.draft, observed.reference);
    expect(reused.draft).toBe(first.draft);
    expect(reused.node.id).toBe(first.node.id);
    expect(reused.node.metadata?.['dbtModelReference']).toEqual(canonical);
  });
  it.each([false, true])(
    'binds the verified output to the retained placement (request includes descriptor: %s)',
    async (hasRequestedDescriptor) => {
      const h = await fileWorksheetModelHarness();
      const observed = h.input.models[0]!;
      if (observed.kind !== 'dbt-model') throw new Error('Expected file observation');
      const placed = appendWorksheetFileModel(h.draft, observed.reference);
      const instance = { ...placed.node, id: 'existing-placement', definitionId: placed.node.id };
      delete instance.metadata;
      const existing = {
        ...placed.draft,
        nodes: [placed.node, instance],
        nodeIds: [instance.id],
        nodePositions: { [instance.id]: { x: 25, y: 80 } },
      };
      h.record.draftPayload = existing;
      const descriptor = h.producer.observedOutput!;
      const reference: WorkspaceDbtModelReference = {
        ...observed.reference,
        relationId: 'selection-relation-id',
        fields: observed.reference.fields.map((field) => ({
          ...field,
          fieldId: 'selection-field-id',
        })),
        ...(hasRequestedDescriptor ? { observedOutput: descriptor } : {}),
      };
      const result = await h.query.execute(
        { ...h.input, models: [{ ...observed, reference }] },
        h.context
      );
      if (result.status !== 'valid') throw new Error('Expected complete file producer proposal');
      const owner = result.draft.nodes.find((node) => node.id === placed.node.id)!;
      expect(readWorkspaceDbtModelReference(owner)).toEqual({
        ...observed.reference,
        observedOutput: descriptor,
      });
      expect(result.draft.nodes.find((node) => node.id === instance.id)).toEqual(instance);
      expect(result.draft.edges).toContainEqual(
        expect.objectContaining({ sourceId: instance.id, targetId: h.input.modelId })
      );
      expect(readWorkspaceDbtModelReference(placed.node)?.observedOutput).toBeUndefined();
      expect(h.modelProducers.resolve).toHaveBeenCalledTimes(2);
      expect(h.save).not.toHaveBeenCalled();
    }
  );
  it('refuses to author a semantic dependency if the producer has no verified output', async () => {
    const h = await fileWorksheetModelHarness();
    const { observedOutput: _omitted, ...unobserved } = h.producer;
    h.modelProducers.resolve.mockImplementation((nodes) =>
      Promise.resolve(new Map(nodes.map((node) => [node.id, unobserved])))
    );
    await expect(h.query.execute(h.input, h.context)).rejects.toMatchObject({
      code: 'input_unavailable',
    });
    expect(h.save).not.toHaveBeenCalled();
  });

  it.each([
    { fields: [{ name: 'order_id', postgresType: 'integer' }] },
    { analysisSha256: 'f'.repeat(64) },
  ])('rejects a stale selected output observation: %j', async (change) => {
    const h = await fileWorksheetModelHarness();
    const observed = h.input.models[0]!;
    if (observed.kind !== 'dbt-model') throw new Error('Expected file observation');
    const stale = {
      ...observed.reference,
      observedOutput: { ...h.producer.observedOutput!, ...change },
    };
    const placed = appendWorksheetFileModel(h.draft, observed.reference);
    h.record.draftPayload = placed.draft;
    const request = WorksheetCanvasModelRequestSchema.parse({
      ...h.input,
      models: [{ ...observed, reference: stale }],
    });
    await expect(h.query.execute(request, h.context)).rejects.toMatchObject({
      code: 'stale_context',
    });
    expect(readWorkspaceDbtModelReference(placed.node)?.observedOutput).toBeUndefined();
    expect(h.save).not.toHaveBeenCalled();
  });
});
