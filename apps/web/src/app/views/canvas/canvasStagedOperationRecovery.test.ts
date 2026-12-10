import { describe, expect, it } from 'vitest';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { decodeCanvasStagedOperation } from './canvasStagedOperationDocument';
import { compositionInput } from './stagedAnalysisContext.test-support';
import {
  createPendingSourceOccurrence,
  type PendingSourceOccurrence,
} from './relational-source-occurrence/pendingSourceOccurrence';
import { configureCanvasStagedComposition } from './canvasStagedCompositionConfiguration';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { actionsFor } from './canvasStagedOperationActions.test-support';

function replacedJoin(): Readonly<{
  inputs: readonly CanvasDvtCompositionInput[];
  sources: readonly PendingSourceOccurrence[];
  pending: CanvasStagedOperation;
  original: CanvasStagedOperation;
}> {
  const inputs = ['client', 'orders'].map((name) => {
    const source = compositionInput(name, false);
    return { ...source, fields: source.fields.filter((field) => field.name === 'customer_id') };
  });
  const [left, previousRight, right] = [inputs[0]!, inputs[0]!, inputs[1]!].map(
    createPendingSourceOccurrence
  );
  const original = configureCanvasStagedComposition(
    {
      id: 'pending-operation:join',
      operation: 'inner_join',
      inputs: [left!.read.binding.relationId, previousRight!.read.binding.relationId],
    },
    inputs,
    [left!, previousRight!],
    []
  );
  const pending: CanvasStagedOperation = {
    id: original.id,
    operation: original.operation,
    inputs: [left!.read.binding.relationId, right!.read.binding.relationId],
    configurationDocument: original.semanticDocument!,
  };
  return { inputs, sources: [left!, right!], pending, original };
}

describe('staged operation commands', () => {
  it('explicitly reconfigures replaced JOIN inputs through the existing update command', () => {
    const fixture = replacedJoin();
    const state = { operations: [fixture.pending] as readonly CanvasStagedOperation[] };
    const saved = JSON.stringify(fixture.pending);
    const actions = actionsFor(state, {
      configure: (operation) =>
        configureCanvasStagedComposition(operation, fixture.inputs, fixture.sources, []),
    });
    expect(actions.updateConfiguration(fixture.pending.id, 'reconfigure')).toBe(true);
    const next = state.operations[0]!;
    expect(next.id).toBe(fixture.pending.id);
    expect(next.inputs).toEqual(fixture.pending.inputs);
    expect(next.configurationDocument).toBeUndefined();
    const document = decodeCanvasStagedOperation(next)!;
    expect(
      document.sidecar.relations
        .filter((relation) => relation.sourceRef != null)
        .map((relation) => relation.relationId)
    ).toEqual(fixture.pending.inputs);
    expect(JSON.stringify(fixture.pending)).toBe(saved);
  });

  it.each([
    'read-only',
    'missing-input',
    'mixed-connections',
    'incompatible-fields',
    'stale-snapshot',
  ] as const)('preserves retained configuration on %s reconfiguration', (reason) => {
    const fixture = replacedJoin();
    const physicalRight = fixture.inputs[1]!;
    if (physicalRight.sourceRef == null) throw new Error('Expected a physical input.');
    const replacementInput: CanvasDvtCompositionInput =
      reason === 'mixed-connections'
        ? {
            ...physicalRight,
            sourceRef: {
              ...physicalRight.sourceRef,
              connectionRef: { ...physicalRight.sourceRef.connectionRef, connectionId: 'other' },
            },
          }
        : reason === 'incompatible-fields'
          ? {
              ...physicalRight,
              fields: [{ name: 'active', dataType: 'boolean', joinDataType: 'bool' }],
            }
          : physicalRight;
    const sources = [fixture.sources[0]!, createPendingSourceOccurrence(replacementInput)];
    const pending = {
      ...fixture.pending,
      inputs: sources.map((source) => source.read.binding.relationId),
    };
    const state = { operations: [pending] as readonly CanvasStagedOperation[] };
    const original = state.operations;
    const changed = [{ ...pending, inputs: [pending.inputs[0]!, null] }];
    const actions = actionsFor(state, {
      editable: reason !== 'read-only',
      configure: (operation) => {
        if (reason === 'stale-snapshot') state.operations = changed;
        return configureCanvasStagedComposition(
          operation,
          reason === 'missing-input' ? [] : [fixture.inputs[0]!, replacementInput],
          sources,
          []
        );
      },
    });
    actions.updateConfiguration(pending.id, 'reconfigure');
    expect(state.operations).toBe(reason === 'stale-snapshot' ? changed : original);
    expect(fixture.pending.configurationDocument).toBe(fixture.original.semanticDocument);
  });
});
