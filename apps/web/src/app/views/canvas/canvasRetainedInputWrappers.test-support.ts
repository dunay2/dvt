/** Build retained JOIN operands and assert the replayed field and function contracts. */
import { expect } from 'vitest';
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { SortField_SortDirection } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  indexSubstraitRelations,
  type IndexedRelation,
  type SubstraitDocument,
  type SubstraitRelationIndex,
} from '@dvt/substrait-analysis';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { graphJoin } from './canvasRelationGraph.test-support';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { applySelectedRelationSortFetch } from './canvasSelectedRelationSortFetch';
import { projectCanvasStagedDocument } from './canvasStagedOperationDocument';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { applySelectedRelationFilter } from './canvasSelectedRelationFilter';
import { canvasFilterComparison, type FilterComparisonOperator } from './canvasFilterComparison';
import { resolveFunctionReference } from '@dvt/postgres-projection';
type WrapperOperation = 'sort' | 'fetch' | FilterComparisonOperator;

export function index(document: SubstraitDocument): SubstraitRelationIndex {
  const result = indexSubstraitRelations(document);
  if (!result.ok) throw result.error;
  return result.index;
}

export async function wrap(
  document: SubstraitDocument,
  operations: readonly WrapperOperation[]
): Promise<SubstraitDocument> {
  const session = new CanvasRelationAnalysisSession('retained-input');
  // These fixture operands are raw Reads: drop unused JOIN declarations to exercise anchor collisions.
  const source = {
    ...document,
    plan: { ...document.plan, extensions: [], extensionUrns: [] },
  };
  session.receive(source);
  try {
    let result: SubstraitDocument = source;
    for (const operation of operations) {
      const schema = await session.query(session.rootId);
      const request = {
        intent: 'insert' as const,
        relationId: session.rootId,
        expectedRevision: session.revision,
      };
      if (operation !== 'sort' && operation !== 'fetch') {
        result = await applySelectedRelationFilter(session, {
          ...request,
          fieldId: schema.bindings[1]!.fieldId,
          capabilityId: canvasFilterComparison.capabilities.find(
            (capability) => capability.operator === operation
          )!.capabilityId,
          value: 'Selected only',
        });
        continue;
      }
      result = await applySelectedRelationSortFetch(session, {
        ...request,
        ...(operation === 'sort'
          ? ({
              operation: 'sort',
              keys: [
                {
                  fieldId: schema.bindings[0]!.fieldId,
                  direction: SortField_SortDirection.DESC_NULLS_FIRST,
                },
              ],
            } as const)
          : ({ operation: 'fetch', offset: 1n, count: 9n } as const)),
      });
    }
    return result;
  } finally {
    session.dispose();
  }
}

export async function scenario(
  port: number,
  operations: readonly WrapperOperation[] = ['sort', 'fetch']
): Promise<{
  document: SubstraitDocument;
  root: IndexedRelation;
  producers: SubstraitDocument[];
  operation: CanvasStagedOperation;
}> {
  const { document, session } = graphJoin();
  const root = session.locate(session.rootId, session.revision);
  session.dispose();
  const producers = root.inputs.map((id) => projectCanvasStagedDocument(document, id)!);
  producers[port] = await wrap(producers[port]!, operations);
  return {
    document,
    root,
    producers,
    operation: {
      id: root.binding.relationId,
      operation: 'inner_join' as const,
      inputs: producers.map((producer) => index(producer).rootId),
      configurationDocument: encodeDvtSubstraitSemanticDocument(document),
    },
  };
}

export type Scenario = Awaited<ReturnType<typeof scenario>>;

export function filterScalar(entry: IndexedRelation) {
  const filter = entry.relation.relType;
  if (filter.case !== 'filter') throw new Error('Expected Filter');
  const scalar = filter.value.condition!.rexType;
  if (scalar.case !== 'scalarFunction') throw new Error('Expected scalar Filter');
  return scalar.value;
}

function joinReference(entry: IndexedRelation) {
  const join = entry.relation.relType;
  if (join.case !== 'join') throw new Error('Expected JOIN');
  const scalar = join.value.expression!.rexType;
  if (scalar.case !== 'scalarFunction') throw new Error('Expected scalar JOIN');
  return scalar.value.functionReference;
}

export function expectAnchorCollision(sample: Scenario, port: number) {
  const filter = [...index(sample.producers[port]!).relations.values()].find(
    (entry) => entry.relation.relType.case === 'filter'
  );
  if (!filter) return false;
  const { outputType, functionReference } = filterScalar(filter);
  if (outputType?.kind.case !== 'bool') throw new Error('Expected boolean comparison');
  outputType.kind.value.nullability = Type_Nullability.REQUIRED;
  expect(functionReference).toBe(joinReference(sample.root));
  expect(resolveFunctionReference(sample.producers[port]!.plan, functionReference)).not.toEqual(
    resolveFunctionReference(sample.document.plan, functionReference)
  );
  return true;
}
