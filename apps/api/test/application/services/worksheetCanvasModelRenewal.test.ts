import { readWorkspaceDbtModelReference } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { DbtModelProducerAccessDeniedError } from '../../../src/application/ports/dbtModelProducer.js';

import { worksheetRenewalHarness } from './worksheetCanvasModelRenewal.fixtures.js';

describe('explicit worksheet reselection of a retained file Model', () => {
  it('renews only the owner after reauthorization and keeps both placed instances', async () => {
    const { h, input, file, retained, instances, previous, current } =
      await worksheetRenewalHarness();
    await expect(file.resolver.resolve([retained.node], h.context)).rejects.toThrow(
      'observation has changed'
    );
    const proposal = await h.query.execute(input, h.context);
    if (proposal.status !== 'valid') throw new Error('Expected the refreshed proposal.');
    const owner = proposal.draft.nodes.find(({ id }) => id === retained.node.id)!;
    expect(readWorkspaceDbtModelReference(owner)).toEqual(current);
    expect(proposal.draft.nodes.filter(({ definitionId }) => definitionId === owner.id)).toEqual(
      instances
    );
    expect(readWorkspaceDbtModelReference(retained.node)?.observedOutput).toEqual(previous);
    expect(proposal.draft.edges).toContainEqual(
      expect.objectContaining({ sourceId: 'first', targetId: input.modelId })
    );
    expect(h.save).not.toHaveBeenCalled();
  });

  it('checks current file access before renewing an authorized selection', async () => {
    const { h, input, file } = await worksheetRenewalHarness();
    file.authorize.mockResolvedValue({ ok: false });
    await expect(h.query.execute(input, h.context)).rejects.toBeInstanceOf(
      DbtModelProducerAccessDeniedError
    );
    expect(h.save).not.toHaveBeenCalled();
  });

  it.each(['name', 'type', 'order'] as const)(
    'rejects a changed %s in the selected file publication',
    async (change) => {
      const { h, input, current, selection } = await worksheetRenewalHarness();
      const fields = current.fields.map((field) => ({ ...field }));
      if (change === 'order') fields.reverse();
      if (change === 'name') fields[0]!.name = 'renamed';
      if (change === 'type') fields[0]!.dataType = 'integer';
      const { observedOutput: _omitted, ...declared } = current;
      const changed = { ...selection, reference: { ...declared, fields } };
      await expect(
        h.query.execute({ ...input, models: [changed] }, h.context)
      ).rejects.toMatchObject({ code: 'stale_context' });
      expect(h.save).not.toHaveBeenCalled();
    }
  );

  it('rejects changed native evidence even when the file declaration still agrees', async () => {
    const { h, input, file } = await worksheetRenewalHarness();
    file.describeOutput.mockResolvedValue(
      new Map([
        ['client_id', 'text'],
        ['country', 'integer'],
      ])
    );
    await expect(h.query.execute(input, h.context)).rejects.toMatchObject({
      code: 'stale_context',
    });
    expect(h.save).not.toHaveBeenCalled();
  });

  it('rejects a stale reselection despite the unchanged field names and types', async () => {
    const { h, input, selection, previous } = await worksheetRenewalHarness();
    const stale = { ...selection, projectRevisionSha256: previous.projectRevisionSha256 };
    await expect(h.query.execute({ ...input, models: [stale] }, h.context)).rejects.toMatchObject({
      code: 'stale_context',
    });
    expect(h.save).not.toHaveBeenCalled();
  });
});
