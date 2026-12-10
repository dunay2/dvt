import { describe, expect, it } from 'vitest';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { connectedNamesProjectionDraft } from './canvasProjectionCommand.test-support';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { configureCanvasStagedTransform } from './canvasStagedTransformConfiguration';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { actionsFor } from './canvasStagedOperationActions.test-support';

describe('staged operation commands', () => {
  it('does not publish another graph for a repeated connection', () => {
    const operations: readonly CanvasStagedOperation[] = [
      { id: 'first', operation: 'field_transform', inputs: ['left'] },
    ];
    const state = { operations };
    actionsFor(state).connect('first', 0, 'left');
    expect(state.operations).toBe(operations);
  });

  it('does not invalidate configured consumers when a disconnect is rejected', async () => {
    const document = connectedNamesProjectionDraft();
    const session = new CanvasRelationAnalysisSession('invalid-disconnect');
    try {
      session.receive(document);
      const producer: CanvasStagedOperation = {
        id: session.rootId,
        operation: 'field_transform',
        inputs: session.locate(session.rootId, session.revision).inputs,
        semanticDocument: encodeDvtSubstraitSemanticDocument(document),
      };
      const consumer = await configureCanvasStagedTransform(
        { id: 'consumer', operation: 'field_transform', inputs: [producer.id] },
        document
      );
      expect(consumer.semanticDocument).toBeDefined();
      const operations = [producer, consumer];
      const state = { operations };
      const actions = actionsFor(state);
      for (const port of [-1, NaN, 0.5, 1]) {
        actions.disconnect(producer.id, port);
        expect(state.operations).toBe(operations);
        expect(state.operations[1]).toBe(consumer);
      }
      actions.disconnect('missing', 0);
      expect(state.operations).toBe(operations);
    } finally {
      session.dispose();
    }
  });

  it('connects both JOIN ports atomically in either order', () => {
    const state = {
      operations: [
        { id: 'join', operation: 'inner_join', inputs: [null, null] },
      ] satisfies readonly CanvasStagedOperation[],
    };
    const actions = actionsFor(state);

    actions.connect('join', 1, 'right');
    actions.connect('join', 0, 'left');

    expect(state.operations[0]?.inputs).toEqual(['left', 'right']);
  });

  it('fills only the first free JOIN input on a card drop', () => {
    const state = {
      operations: [
        { id: 'join', operation: 'left_join', inputs: [null, null] },
      ] satisfies readonly CanvasStagedOperation[],
    };
    expect(actionsFor(state).connect('join', 'join-body', 'left')).toBe(true);
    expect(state.operations[0]?.inputs).toEqual(['left', null]);
    expect(actionsFor(state).connect('join', 'join-body', 'right')).toBe(true);
    expect(actionsFor(state).connect('join', 'join-body', 'first')).toBe(false);
    expect(state.operations[0]?.inputs).toEqual(['left', 'right']);
  });

  it('refuses body drops when the producer already has a consumer', () => {
    const state = {
      operations: [
        { id: 'join', operation: 'inner_join', inputs: [null, 'right'] },
      ] satisfies readonly CanvasStagedOperation[],
      consumedProducerIds: ['left'],
    };
    const initial = state.operations;
    expect(actionsFor(state).connect('join', 'join-body', 'left')).toBe(false);
    expect(actionsFor(state).connect('join', 'join-body', 'right')).toBe(false);
    expect(state.operations).toBe(initial);
    state.consumedProducerIds = [];
    expect(actionsFor(state).connect('join', 'join-body', 'left')).toBe(true);
    expect(state.operations[0]?.inputs).toEqual(['left', 'right']);
  });

  it('requires separate instances for the two JOIN ports', () => {
    const state = {
      operations: [
        { id: 'join', operation: 'inner_join', inputs: [null, null] },
      ] satisfies readonly CanvasStagedOperation[],
    };
    const actions = actionsFor(state);

    actions.connect('join', 1, 'left');
    actions.connect('join', 0, 'left');

    expect(state.operations[0]?.inputs).toEqual([null, 'left']);
    actions.connect('join', 0, 'right');
    expect(state.operations[0]?.inputs).toEqual(['right', 'left']);
  });

  it('rejects fan-out across operations and frees an instance on disconnect', () => {
    const state = {
      operations: [
        { id: 'first', operation: 'filter', inputs: [null] },
        { id: 'second', operation: 'aggregate', inputs: [null] },
      ] satisfies readonly CanvasStagedOperation[],
    };
    const actions = actionsFor(state);
    actions.connect('first', 0, 'left');
    actions.connect('second', 0, 'left');
    expect(state.operations.map((operation) => operation.inputs)).toEqual([['left'], [null]]);
    actions.disconnect('first', 0);
    actions.connect('second', 0, 'left');
    expect(state.operations.map((operation) => operation.inputs)).toEqual([[null], ['left']]);
  });

  it('reserves instances consumed by the canonical tree or terminal Output', () => {
    const state = {
      operations: [
        { id: 'join', operation: 'inner_join', inputs: [null, null] },
      ] satisfies readonly CanvasStagedOperation[],
      consumedProducerIds: ['left'],
    };
    actionsFor(state).connect('join', 0, 'left');
    expect(state.operations[0]?.inputs).toEqual([null, null]);
    state.consumedProducerIds = [];
    actionsFor(state).connect('join', 0, 'left');
    expect(state.operations[0]?.inputs).toEqual(['left', null]);
  });

  it('preserves an occupied port and rejects a cycle', () => {
    const state = {
      operations: [
        { id: 'first', operation: 'filter', inputs: ['left'] },
        { id: 'second', operation: 'aggregate', inputs: ['first'] },
      ] satisfies readonly CanvasStagedOperation[],
    };
    const actions = actionsFor(state);

    actions.connect('first', 0, 'right');
    actions.connect('first', 0, 'second');

    expect(state.operations).toEqual([
      { id: 'first', operation: 'filter', inputs: ['left'] },
      { id: 'second', operation: 'aggregate', inputs: ['first'] },
    ]);
  });
});
