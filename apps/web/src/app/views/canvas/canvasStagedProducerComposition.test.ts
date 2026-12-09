import type { CanvasStagedOperation } from './canvasStagedOperation';
import { configureTestJoin } from './stagedAnalysisContext.test-support';
import { isCanvasJoinOperation } from './canvasRelationalTreeJoinType';
import { configureCanvasStagedTransform } from './canvasStagedTransformConfiguration';
import { expect, it } from 'vitest';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { configureCanvasStagedComposition } from './canvasStagedCompositionConfiguration';
import { decodeCanvasStagedOperation } from './canvasStagedOperationDocument';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { createSourceDocument } from './canvasSourceDocument';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { indexSubstraitRelations } from '@dvt/substrait-analysis';
import {
  resolveDvtSubstraitColumnFunctions,
  resolveFunctionReference,
} from '@dvt/postgres-projection';
import { applySelectedRelationDerivedOutput } from './canvasSelectedRelationDerivedOutput';
import { readCanvasTransformDependencyModel } from './canvasTransformDependencyModel';
import { assignCanvasStagedRoot } from './canvasStagedOperationDocument';
import { placesInput as input } from './stagedAnalysisContext.test-support';

async function transformedProducers(
  textInput: CanvasDvtCompositionInput
): Promise<CanvasStagedOperation[]> {
  const capabilities = resolveDvtSubstraitColumnFunctions({
    dataTypes: ['string'],
    provider: 'postgres',
    resolution: 'complete',
  });
  return Promise.all(
    (['trim', 'upper'] as const).map(async (name) => {
      const pending = createPendingSourceOccurrence(textInput);
      const session = new CanvasRelationAnalysisSession(name);
      try {
        session.receive(createSourceDocument([pending.read], pending.read));
        const document = await applySelectedRelationDerivedOutput(session, {
          relationId: session.rootId,
          expectedRevision: session.revision,
          intent: 'insert',
          alias: name,
          capabilityIds: [capabilities.find((entry) => entry.name === name)!.capabilityId],
          operandFieldIds: [pending.read.fields[0]!.fieldId],
        });
        return {
          id: name,
          operation: 'field_transform' as const,
          inputs: [pending.read.binding.relationId],
          semanticDocument: encodeDvtSubstraitSemanticDocument(
            assignCanvasStagedRoot(document, name)
          ),
        };
      } finally {
        session.dispose();
      }
    })
  );
}

it.each([
  'inner_join',
  'left_join',
  'right_join',
  'full_outer_join',
  'left_semi_join',
  'right_semi_join',
  'left_anti_join',
  'right_anti_join',
  'cross_join',
  'union_all',
  'union_distinct',
  'intersect_distinct',
  'except_distinct',
  'intersect_all',
  'except_all',
] as const)('configures %s from two transformed producers', async (operation) => {
  const sources = [createPendingSourceOccurrence(input), createPendingSourceOccurrence(input)];
  const producers = await Promise.all(
    sources.map((pending, port) =>
      configureCanvasStagedTransform(
        {
          id: `pending-operation:transform-${port}`,
          operation: 'field_transform',
          inputs: [pending.read.binding.relationId],
        },
        createSourceDocument([pending.read], pending.read)
      )
    )
  );
  expect(producers.every((producer) => producer.semanticDocument != null)).toBe(true);
  const staged = {
    id: 'pending-operation:binary',
    operation,
    inputs: producers.map((producer) => producer.id),
  };
  const configured = isCanvasJoinOperation(operation)
    ? configureTestJoin(staged, [[input], sources, producers])
    : configureCanvasStagedComposition(staged, [input], sources, producers);
  const document = decodeCanvasStagedOperation(configured);
  expect(document).not.toBeNull();
  for (const producer of producers)
    expect(
      document?.sidecar.relations.some((relation) => relation.relationId === producer.id)
    ).toBe(true);
  expect(document?.sidecar.relations).toHaveLength(5);
  const indexed = indexSubstraitRelations(document!);
  expect(indexed.ok && indexed.index.relations.get(configured.id)?.inputs).toEqual(
    producers.map((producer) => producer.id)
  );
  expect(
    producers.map((producer) =>
      encodeDvtSubstraitSemanticDocument(decodeCanvasStagedOperation(producer)!)
    )
  ).toEqual(producers.map((producer) => producer.semanticDocument));
});
it('preserves different functions with colliding local anchors on both producers', async () => {
  const textInput: CanvasDvtCompositionInput = {
    ...input,
    fields: [
      { id: 'name', name: 'name', dataType: 'text', joinDataType: 'string', nullable: false },
    ],
  };
  const producers = await transformedProducers(textInput);
  const before = producers.map((producer) => JSON.stringify(producer.semanticDocument));
  const configured = configureCanvasStagedComposition(
    {
      id: 'joined-functions',
      operation: 'inner_join',
      inputs: producers.map((producer) => producer.id),
    },
    [textInput],
    [],
    producers
  );
  const document = decodeCanvasStagedOperation(configured)!;
  expect(document).not.toBeNull();
  const indexed = indexSubstraitRelations(document);
  if (!indexed.ok) throw indexed.error;
  for (const producer of producers) {
    const groupRoot = indexed.index.relations.get(producer.id)!;
    const model = readCanvasTransformDependencyModel(groupRoot, (id) =>
      indexed.index.relations.get(id)!
    );
    expect(model.definitions).toHaveLength(1);
    const expression = model.definitions[0]!.expression.rexType;
    if (expression.case !== 'scalarFunction')
      throw new Error('Expected preserved scalar expression.');
    const identity = resolveFunctionReference(document.plan, expression.value.functionReference);
    expect(identity.ok && identity.value.name).toBe(producer.id + ':str');
    expect(document.sidecar.fields.filter((field) => field.relationId === producer.id)).toEqual(
      decodeCanvasStagedOperation(producer)!.sidecar.fields.filter(
        (field) => field.relationId === producer.id
      )
    );
  }
  expect(producers.map((producer) => JSON.stringify(producer.semanticDocument))).toEqual(before);
});
