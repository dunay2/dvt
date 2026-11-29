/** Merge owned operand trees without changing stable identities or expression meaning. */
import { clone } from '@bufbuild/protobuf';
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  deriveSubstraitSchemas,
  indexSubstraitRelations,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import { resolveFunctionReference } from '@dvt/postgres-projection';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { createSourcePlan } from './canvasSourceDocument';
import { visitCanvasPlanAnchors } from './canvasPlanAnchors';

function mergeCompositionFunctions(target: Plan, source: Plan): ReadonlyMap<number, number> {
  const anchors = new Map<number, number>();
  for (const extension of source.extensions) {
    if (extension.mappingType.case !== 'extensionFunction')
      throw new Error('Unsupported composition extension.');
    const anchor = extension.mappingType.value.functionAnchor;
    const identity = resolveFunctionReference(source, anchor);
    if (!identity.ok) throw new Error('Ambiguous or dangling composition function.');
    anchors.set(
      anchor,
      dvtSubstraitExpression.ensureScalarFunction(target, identity.value).functionAnchor
    );
  }
  return anchors;
}

function cloneOperandPlan(
  source: Plan,
  target: Plan,
  relations: ReadonlyMap<number, number>
): Plan {
  const cloned = clone(PlanSchema, source);
  const anchors = { function: mergeCompositionFunctions(target, source), relation: relations };
  visitCanvasPlanAnchors(cloned, (kind, previous) => {
    const mapped = anchors[kind].get(previous);
    if (mapped == null) throw new Error('Unbound composition anchor.');
    return mapped;
  });
  return cloned;
}

export function readCanvasCompositionOperand(document: SubstraitDocument) {
  const { index, schemas } = deriveSubstraitSchemas(document);
  const root = index.relations.get(index.rootId)!;
  return { document, root, schema: schemas.get(index.rootId)! };
}

export function mergeCanvasCompositionOperands(documents: readonly SubstraitDocument[]) {
  return mergePreparedCanvasCompositionOperands(documents.map(readCanvasCompositionOperand));
}

export function mergePreparedCanvasCompositionOperands(
  inputs: readonly ReturnType<typeof readCanvasCompositionOperand>[]
) {
  const plan = createSourcePlan();
  const identities = new Set<string>();
  let nextAnchor = 1;
  const operands = inputs.map(({ document, schema }) => {
    const anchors = new Map<number, number>();
    for (const binding of document.sidecar.relations) {
      if (identities.has(binding.relationId))
        throw new Error('A producer occurrence cannot be consumed twice.');
      identities.add(binding.relationId);
      anchors.set(binding.relAnchor, nextAnchor++);
    }
    const cloned = cloneOperandPlan(document.plan, plan, anchors);
    const indexed = indexSubstraitRelations({
      plan: cloned,
      sidecar: {
        ...document.sidecar,
        relations: document.sidecar.relations.map((binding) => ({
          ...binding,
          relAnchor: anchors.get(binding.relAnchor)!,
        })),
      },
    });
    if (!indexed.ok) throw indexed.error;
    const root = indexed.index.relations.get(indexed.index.rootId)!;
    return {
      root,
      schema,
      entries: indexed.index.postorder.map((id) => indexed.index.relations.get(id)!),
    };
  });
  return { plan, operands, nextAnchor };
}
