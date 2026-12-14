import { describe, expect, it } from 'vitest';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { inputFieldLabels } from './canvasInputFieldLabels';
import { selectedUnaryScenario } from './canvasSelectedUnary.test-support';
import { applySelectedRelationWindow } from './canvasSelectedRelationWindow';
import { applySelectedRelationAggregate } from './canvasSelectedRelationAggregate';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';

function readJoinReferences(
  session: ReturnType<typeof selectedUnaryScenario>['session']
): readonly (number | null)[] {
  const selected = session.locate(session.rootId, session.revision).relation.relType;
  if (selected.case !== 'join' || selected.value.expression?.rexType.case !== 'scalarFunction')
    throw new Error('Expected JOIN');
  return selected.value.expression.rexType.value.arguments.map((argument) =>
    argument.argType.case === 'value'
      ? dvtSubstraitExpression.fieldOrdinal(argument.argType.value)
      : null
  );
}

describe('schema-changing operations before a consumer', () => {
  it('resolves old duplicate sums by direct output lineage even after reordering', () => {
    const inputs = ['u', 'c'].map((fieldId, outputOrdinal) => ({
      fieldId,
      outputOrdinal,
      relationId: 'group',
      displayName: 'sum',
    }));
    const fields = [
      ...inputs,
      {
        fieldId: 's',
        sourceFieldId: 'c',
        relationId: 'sort',
        outputOrdinal: 1,
        displayName: 'sum',
      },
      {
        fieldId: 'amount',
        sourceFieldId: 's',
        relationId: 'root',
        outputOrdinal: 0,
        displayName: 'centimos',
      },
      {
        fieldId: 'qty',
        sourceFieldId: 'u',
        relationId: 'root',
        outputOrdinal: 1,
        displayName: 'unidades',
      },
    ];
    expect([...inputFieldLabels(inputs, fields, 'root')]).toEqual([
      ['u', 'unidades'],
      ['c', 'centimos'],
    ]);
    expect([...inputFieldLabels(inputs, inputs, 'root').values()]).toEqual(['sum · 1', 'sum · 2']);
  });

  it.each([0, 1])(
    'rebases JOIN port %i while preserving its output contract and sibling',
    async (port) => {
      const { session, root } = selectedUnaryScenario();
      const baseline = await session.query(session.rootId);
      const operand = await session.query(root.inputs[port]!);
      const sibling = session.locate(root.inputs[1 - port]!, session.revision);
      const next = await applySelectedRelationWindow(session, {
        intent: 'insert',
        relationId: operand.relationId,
        expectedRevision: session.revision,
        fieldId: operand.bindings[0]!.fieldId,
        alias: 'position',
      });
      expect((await session.query(session.rootId)).fields).toEqual(baseline.fields);
      expect(session.locate(sibling.binding.relationId, session.revision).relation).toEqual(
        sibling.relation
      );
      const references = readJoinReferences(session);
      expect(references).toEqual([0, port === 0 ? 4 : 3]);
      expect(deriveSubstraitSchemas(next).schemas.get(session.rootId)).toEqual(baseline.fields);
    }
  );

  it('rejects removal of a field still used by a consumer without publishing the aggregate', async () => {
    const { session, root } = selectedUnaryScenario();
    const before = await session.query(session.rootId);
    const input = await session.query(root.inputs[0]!);
    const revision = session.revision;
    await expect(
      applySelectedRelationAggregate(session, {
        intent: 'insert',
        relationId: input.relationId,
        expectedRevision: revision,
        fieldId: input.bindings[0]!.fieldId,
        alias: 'total',
      })
    ).rejects.toThrow();
    expect(session.revision).toBe(revision);
    expect(await session.query(session.rootId)).toEqual(before);
  });
});
