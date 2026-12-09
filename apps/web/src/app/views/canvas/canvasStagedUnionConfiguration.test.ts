import { describe, expect, it } from 'vitest';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { configureCanvasStagedComposition } from './canvasStagedCompositionConfiguration';
import { decodeCanvasStagedOperation } from './canvasStagedOperationDocument';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { createSourceDocument } from './canvasSourceDocument';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from './canvasDvtSubstraitSemanticDocument';
import { indexSubstraitRelations, SubstraitAnalysisError } from '@dvt/substrait-analysis';
import { mergeCanvasCompositionOperands } from './canvasCompositionOperands';
import { rebindCanvasUnionComposition } from './canvasRetainedUnionComposition';
import { changeSelectedRelationOutputs } from './canvasSelectedRelationOutputs';
import {
  connectCanvasStagedOperation,
  disconnectCanvasStagedOperation,
} from './canvasStagedOperation';
import { assignCanvasStagedRoot } from './canvasStagedOperationDocument';
import { placesInput as input } from './stagedAnalysisContext.test-support';

describe('staged UNION configuration', () => {
  it.each(['identity', 'schema'] as const)(
    'rejects retained UNION with incompatible %s without publishing partial semantics',
    (reason) => {
      const thirdInput: CanvasDvtCompositionInput =
        reason === 'schema'
          ? {
              ...input,
              fields: [
                { ...input.fields[0]!, dataType: 'text', joinDataType: 'string' },
                input.fields[1]!,
              ],
            }
          : input;
      const sources = [input, input, thirdInput].map(createPendingSourceOccurrence);
      const ids = sources.map((source) => source.read.binding.relationId);
      const configured = configureCanvasStagedComposition(
        { id: 'union', operation: 'union_all', inputs: ids.slice(0, 2) },
        [input],
        sources,
        []
      );
      expect(configured.semanticDocument).toBeDefined();
      let pending = connectCanvasStagedOperation(configured, 2, ids[2]!);
      if (reason === 'identity') {
        pending = {
          ...pending,
          configurationDocument: encodeDvtSubstraitSemanticDocument(
            assignCanvasStagedRoot(
              decodeDvtSubstraitSemanticDocument(pending.configurationDocument!),
              'another-union'
            )
          ),
        };
        const merged = mergeCanvasCompositionOperands(
          sources.map((source) => createSourceDocument([source.read], source.read))
        );
        const rebind = (): ReturnType<typeof rebindCanvasUnionComposition> =>
          rebindCanvasUnionComposition(pending, merged);
        expect(rebind).toThrowError(SubstraitAnalysisError);
        expect(rebind).toThrowError(
          expect.objectContaining({
            code: 'invalid_binding',
            relationId: pending.id,
          })
        );
      }
      const before = JSON.stringify({ pending, sources });
      expect(configureCanvasStagedComposition(pending, [input, thirdInput], sources, [])).toBe(
        pending
      );
      expect(pending.semanticDocument).toBeUndefined();
      expect(JSON.stringify({ pending, sources })).toBe(before);
    }
  );
  it.each(['union_all', 'union_distinct'] as const)(
    'retains selected output identity and aliases when extending and reducing %s',
    async (operation) => {
      const sources = Array.from({ length: 4 }, () => createPendingSourceOccurrence(input));
      const ids = sources.map((source) => source.read.binding.relationId);
      let configured = configureCanvasStagedComposition(
        { id: 'union', operation, inputs: ids.slice(0, 2) },
        [input],
        sources,
        []
      );
      const session = new CanvasRelationAnalysisSession('union');
      try {
        session.receive(decodeCanvasStagedOperation(configured)!);
        const selected = await changeSelectedRelationOutputs(session, {
          relationId: 'union',
          expectedRevision: session.revision,
          outputs: [{ slot: 1, alias: 'selected_parent' }],
        });
        configured = {
          ...configured,
          semanticDocument: encodeDvtSubstraitSemanticDocument(selected),
        };
        const field = selected.sidecar.fields.find((entry) => entry.relationId === 'union')!;
        for (const port of [2, 3]) {
          configured = configureCanvasStagedComposition(
            connectCanvasStagedOperation(configured, port, ids[port]!),
            [input],
            sources,
            []
          );
          expect(configured.semanticDocument).toBeDefined();
        }
        configured = configureCanvasStagedComposition(
          disconnectCanvasStagedOperation(configured, 1),
          [input],
          sources,
          []
        );
        const document = decodeCanvasStagedOperation(configured)!;
        const indexed = indexSubstraitRelations(document);
        expect(indexed.ok && indexed.index.relations.get('union')?.inputs).toEqual([
          ids[0],
          ids[2],
          ids[3],
        ]);
        const outputs = document.sidecar.fields.filter((entry) => entry.relationId === 'union');
        expect(outputs).toHaveLength(1);
        expect(outputs[0]).toMatchObject({
          fieldId: field.fieldId,
          displayName: 'selected_parent',
        });
        expect(outputs[0]!.operandFieldIds).toEqual(
          [sources[0], sources[2], sources[3]].map((source) => source!.read.fields[1]!.fieldId)
        );
      } finally {
        session.dispose();
      }
    }
  );
  it.each([
    ['union_all', 'shared'],
    ['union_all', 'distinct'],
    ['union_distinct', 'shared'],
    ['union_distinct', 'distinct'],
  ] as const)(
    'configures one %s with three ordered occurrences of %s physical sources',
    (operation, provenance) => {
      const inputs = Array.from({ length: 3 }, (_, ordinal) =>
        provenance === 'shared'
          ? input
          : {
              ...input,
              nodeId: `places-${ordinal}`,
              table: `places_${ordinal}`,
              sourceRef: { ...input.sourceRef!, sourceObjectId: `public.places_${ordinal}` },
            }
      );
      const sources = inputs.map(createPendingSourceOccurrence);
      const ids = sources.map((source) => source.read.binding.relationId);
      const configured = configureCanvasStagedComposition(
        { id: 'union', operation, inputs: ids },
        inputs,
        sources,
        []
      );
      const document = decodeCanvasStagedOperation(configured);
      expect(document).not.toBeNull();
      const indexed = indexSubstraitRelations(document!);
      expect(indexed.ok && indexed.index.relations.get('union')?.inputs).toEqual(ids);
      expect(document!.sidecar.relations).toHaveLength(4);
      expect(
        document!.sidecar.relations
          .filter((binding) => binding.sourceRef != null)
          .map((binding) => binding.sourceRef)
      ).toEqual(inputs.map((entry) => entry.sourceRef));
    }
  );
});
