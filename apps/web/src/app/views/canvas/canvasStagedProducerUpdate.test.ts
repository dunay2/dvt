import { expect, it } from 'vitest';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { connectedNamesProjectionDraft } from './canvasProjectionCommand.test-support';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { configureCanvasStagedTransform } from './canvasStagedTransformConfiguration';
import { changeSelectedRelationOutputs } from './canvasSelectedRelationOutputs';
import { applySelectedRelationDerivedOutput } from './canvasSelectedRelationDerivedOutput';
import { resolveDvtSubstraitColumnFunctions } from '@dvt/postgres-projection';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { decodeCanvasStagedOperation } from './canvasStagedOperationDocument';
import {
  resolveCanvasStagedEditingDocument,
  resolveCanonicalEditingDocument,
} from './canvasConfiguredConsumers';
import { actionsFor } from './canvasStagedOperationActions.test-support';

async function stagedProducerAndConsumer(): Promise<{
  session: CanvasRelationAnalysisSession;
  state: { operations: CanvasStagedOperation[] };
  producer: CanvasStagedOperation;
  consumer: CanvasStagedOperation;
  producerId: string;
}> {
  const document = connectedNamesProjectionDraft();
  const session = new CanvasRelationAnalysisSession('staged-chain');
  session.receive(document);
  const producerId = session.rootId;
  const producer: CanvasStagedOperation = {
    id: producerId,
    operation: 'field_transform',
    inputs: session.locate(producerId, session.revision).inputs,
    semanticDocument: encodeDvtSubstraitSemanticDocument(document),
  };
  const consumer = await configureCanvasStagedTransform(
    { id: 'pending-operation:consumer', operation: 'field_transform', inputs: [producerId] },
    document
  );
  session.receive(decodeCanvasStagedOperation(consumer));
  await changeSelectedRelationOutputs(session, {
    relationId: consumer.id,
    expectedRevision: session.revision,
    outputs: [0, 1].map((slot) => ({ slot, alias: `retained_${slot}` })),
  });
  const capability = resolveDvtSubstraitColumnFunctions({
    dataTypes: ['string'],
    provider: 'postgres',
    resolution: 'complete',
  }).find((entry) => entry.name === 'upper')!;
  const configured = await applySelectedRelationDerivedOutput(session, {
    relationId: consumer.id,
    expectedRevision: session.revision,
    intent: 'edit',
    alias: 'retained_derived',
    capabilityIds: [capability.capabilityId],
    operandFieldIds: [(await session.query(consumer.id)).bindings[0]!.fieldId],
  });
  const state = {
    operations: [
      producer,
      { ...consumer, semanticDocument: encodeDvtSubstraitSemanticDocument(configured) },
    ],
  };
  return { session, state, producer, consumer, producerId };
}

it('refuses a configured consumer which still embeds another producer revision', async () => {
  const { session, state, producer, producerId } = await stagedProducerAndConsumer();
  const base = decodeCanvasStagedOperation(producer)!;
  expect(resolveCanonicalEditingDocument(base, state.operations)).toBeTruthy();
  session.receive(base);
  const renamed = await changeSelectedRelationOutputs(session, {
    relationId: producerId,
    expectedRevision: session.revision,
    outputs: [0, 1].map((slot) => ({ slot, alias: 'renamed_' + slot })),
  });
  expect(resolveCanonicalEditingDocument(renamed, state.operations)).toBeNull();
  session.dispose();
});

it('edits a producer in its connected document without resetting consumer aliases', async () => {
  const { session, state, producer, consumer, producerId } = await stagedProducerAndConsumer();
  session.receive(resolveCanvasStagedEditingDocument(producer, state.operations));
  const renamed = await changeSelectedRelationOutputs(session, {
    relationId: producerId,
    expectedRevision: session.revision,
    outputs: [0, 1].map((slot) => ({ slot, alias: `renamed_${slot}` })),
  });
  actionsFor(state).updateConfiguration(producerId, {
    operation: 'field_transform',
    semanticDocument: encodeDvtSubstraitSemanticDocument(renamed),
  });
  const saved = decodeCanvasStagedOperation(state.operations[1]);
  expect(
    saved?.sidecar.fields
      .filter((field) => field.relationId === consumer.id)
      .map((field) => field.displayName)
  ).toEqual(['retained_0', 'retained_1', 'retained_derived']);
  session.receive(saved);
  expect(session.rootId).toBe(consumer.id);
  const accepted = state.operations;
  expect(
    actionsFor(state).updateConfiguration(producerId, {
      operation: 'field_transform',
      semanticDocument: producer.semanticDocument,
    })
  ).toBe(false);
  expect(state.operations).toBe(accepted);
  const revision = session.revision;
  await expect(
    changeSelectedRelationOutputs(session, {
      relationId: producerId,
      expectedRevision: revision,
      outputs: [{ slot: 0, alias: 'renamed_0' }],
    })
  ).rejects.toThrow();
  expect(session.revision).toBe(revision);
  session.dispose();
});
