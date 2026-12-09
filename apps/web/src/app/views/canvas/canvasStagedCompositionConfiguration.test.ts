import { describe, expect, it } from 'vitest';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { configureCanvasStagedComposition } from './canvasStagedCompositionConfiguration';
import { configureTestJoin } from './stagedAnalysisContext.test-support';
import { decodeCanvasStagedOperation } from './canvasStagedOperationDocument';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { createSourceDocument } from './canvasSourceDocument';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { graphJoin, graphSource } from './canvasRelationGraph.test-support';
import { resolveCanvasDvtCompositionInputs } from './canvasDvtCompositionInputCatalog';
import { resolveCanvasStagedProducerDocument } from './canvasStagedOperationDocument';
import { placesInput as input } from './stagedAnalysisContext.test-support';

describe('staged composition configuration', () => {
  it('resolves the exact canonical subtree rather than copying its consumer or sibling', () => {
    const { document, session } = graphJoin();
    try {
      const relationId = session.locate(session.rootId, session.revision).inputs[0]!;
      const subtree = resolveCanvasStagedProducerDocument({
        relationId,
        canonical: document,
        operations: [],
        sources: [],
      });
      expect(subtree?.sidecar.relations.map((binding) => binding.relationId)).toEqual([relationId]);
      expect(subtree?.sidecar.fields.every((field) => field.relationId === relationId)).toBe(true);
    } finally {
      session.dispose();
    }
  });

  it.each(['duplicate', 'connection', 'set-schema'] as const)(
    'rejects %s operands without publishing partial semantics',
    (reason) => {
      const left = createPendingSourceOccurrence(input);
      const rightInput: CanvasDvtCompositionInput =
        reason === 'connection'
          ? {
              ...input,
              sourceRef: {
                ...input.sourceRef!,
                connectionRef: { ...input.sourceRef!.connectionRef, connectionId: 'other' },
              },
            }
          : reason === 'set-schema'
            ? { ...input, fields: input.fields.slice(0, 1) }
            : input;
      const right = reason === 'duplicate' ? left : createPendingSourceOccurrence(rightInput);
      const operation = {
        id: 'invalid',
        operation: reason === 'set-schema' ? ('union_all' as const) : ('inner_join' as const),
        inputs: [left.read.binding.relationId, right.read.binding.relationId],
      };
      expect(
        configureCanvasStagedComposition(operation, [input, rightInput], [left, right], [])
      ).toBe(operation);
    }
  );
  it('keeps two occurrences of the same producer distinct in a self-join', () => {
    const left = createPendingSourceOccurrence(input);
    const createdRight = createPendingSourceOccurrence(input);
    const right = {
      ...createdRight,
      read: {
        ...createdRight.read,
        binding: { ...createdRight.read.binding, displayName: 'places 2' },
      },
    };
    const configured = configureTestJoin(
      {
        id: 'pending-operation:self-join',
        operation: 'inner_join',
        inputs: [left.read.binding.relationId, right.read.binding.relationId],
      },
      [[input], [left, right], []]
    );
    const document = decodeCanvasStagedOperation(configured);
    const reads = document?.sidecar.relations.filter(
      (binding) => binding.sourceRef != null || binding.producerRef != null
    );

    expect(reads?.map((binding) => binding.relationId)).toEqual([
      left.read.binding.relationId,
      right.read.binding.relationId,
    ]);
    expect(reads?.map((binding) => binding.displayName)).toEqual(['places', 'places 2']);
    expect(document?.sidecar.relations.at(-1)?.relationId).toBe(configured.id);
  });

  it('drops stale semantics as soon as one Input is disconnected', () => {
    const pending = configureCanvasStagedComposition(
      {
        id: 'pending-operation:join',
        operation: 'inner_join',
        inputs: ['left', null],
        semanticDocument: {} as never,
      },
      [input],
      [],
      []
    );

    expect(pending.semanticDocument).toBeUndefined();
  });

  it('configures equality from one canonical Read and one pending producer', () => {
    const canonical = createPendingSourceOccurrence(input);
    const pending = createPendingSourceOccurrence(input);
    const document = createSourceDocument([canonical.read], canonical.read);
    const session = new CanvasRelationAnalysisSession('staged-join-test');
    session.receive(document);
    const configured = configureTestJoin(
      {
        id: 'pending-operation:mixed-join',
        operation: 'inner_join',
        inputs: [canonical.read.binding.relationId, pending.read.binding.relationId],
      },
      [[input], [pending], [], document]
    );

    expect(decodeCanvasStagedOperation(configured)).not.toBeNull();
    session.dispose();
  });

  it.each([0, 1] as const)(
    'configures a transformed producer on port %i without flattening its tree',
    async (richPort) => {
      const rich = graphJoin();
      const connectedSources = [...rich.sources, graphSource('next')];
      const inputs = resolveCanvasDvtCompositionInputs({
        targetNodeId: 'model',
        nodes: connectedSources,
        edges: connectedSources.map((node) => ({ sourceId: node.id, targetId: 'model' })),
      });
      expect(inputs.map((candidate) => candidate.nodeId)).toEqual(['left', 'right', 'next']);
      const nextInput = inputs.find((candidate) => candidate.nodeId === 'next')!;
      const pending = createPendingSourceOccurrence(nextInput);
      const operation = {
        id: `pending-operation:composed-${richPort}`,
        operation: 'inner_join' as const,
        inputs:
          richPort === 0
            ? [rich.session.rootId, pending.read.binding.relationId]
            : [pending.read.binding.relationId, rich.session.rootId],
      };
      const configured = configureTestJoin(operation, [
        inputs,
        [pending],
        [operation],
        rich.document,
      ]);
      const document = decodeCanvasStagedOperation(configured);

      expect(document?.sidecar.relations.at(-1)?.relationId).toBe(operation.id);
      expect(
        document?.sidecar.relations.some((relation) => relation.relationId === rich.session.rootId)
      ).toBe(true);
      expect(document?.sidecar.relations).toHaveLength(rich.document.sidecar.relations.length + 2);
      const unadmitted = configureCanvasStagedComposition(
        operation,
        [nextInput],
        [pending],
        [operation],
        rich.document
      );
      expect(unadmitted).toBe(operation);
      expect(unadmitted.semanticDocument).toBeUndefined();
      rich.session.dispose();
    }
  );
});
