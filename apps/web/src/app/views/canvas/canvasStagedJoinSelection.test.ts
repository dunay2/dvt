import { expect, it } from 'vitest';

import { compositionInput } from './stagedAnalysisContext.test-support';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import {
  configureCanvasStagedComposition,
  inspectCanvasPendingJoin,
} from './canvasStagedCompositionConfiguration';
import { prepareCanvasStagedJoinFormula } from './canvasStagedJoinFormula';
import { decodeCanvasStagedOperation } from './canvasStagedOperationDocument';

it('preserves both Read occurrences until the author chooses the exact integer equality', () => {
  const inputs = ['lines', 'orders'].map((source) => ({
    ...compositionInput(source, false),
    fields: ['account_id', 'customer_id'].map((name) => ({
      name,
      dataType: 'integer',
      joinDataType: 'i32' as const,
    })),
  }));
  const sources = inputs.map(createPendingSourceOccurrence);
  const operation = {
    id: 'join',
    operation: 'inner_join' as const,
    inputs: sources.map((s) => s.read.binding.relationId),
  };
  expect(configureCanvasStagedComposition(operation, inputs, sources, [])).toBe(operation);
  const diagnostic = inspectCanvasPendingJoin(operation, inputs, sources, []);
  expect(diagnostic?.reason).toBe('choose-join-fields');
  expect(diagnostic?.inputFields?.map((side) => side.map(({ name }) => name))).toEqual([
    ['account_id', 'customer_id'],
    ['account_id', 'customer_id'],
  ]);
  const scope = prepareCanvasStagedJoinFormula(operation, [inputs, sources, []], () => ({
    denied: new Set(),
  }))!;
  const configured = scope.configure(scope.compile('"L.customer_id" = "R.account_id"'));
  const document = decodeCanvasStagedOperation(configured)!;
  expect(
    document.sidecar.relations
      .filter(({ sourceRef }) => sourceRef)
      .map(({ relationId }) => relationId)
  ).toEqual(operation.inputs);
  expect(configured.inputs).toEqual(operation.inputs);
  expect(inspectCanvasPendingJoin(configured, inputs, sources, [])).toBeUndefined();
});
