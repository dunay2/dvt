/** Keep the same extension declaration set through inspection and edits. */
import type { Expression, Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { evaluateSubstraitExpression } from '@dvt/substrait-analysis';

function sameAnchors(declared: readonly number[], used: ReadonlySet<number>): boolean {
  return (
    declared.length === used.size &&
    new Set(declared).size === used.size &&
    declared.every((anchor) => used.has(anchor))
  );
}

export function hasExactProjectionExtensions(plan: Plan, anchors: ReadonlySet<number>): boolean {
  const functions = plan.extensions.flatMap(({ mappingType }) =>
    mappingType.case === 'extensionFunction' ? [mappingType.value] : []
  );
  const urns = new Set(functions.map(({ extensionUrnReference }) => extensionUrnReference));
  return (
    functions.length === plan.extensions.length &&
    sameAnchors(
      functions.map(({ functionAnchor }) => functionAnchor),
      anchors
    ) &&
    sameAnchors(
      plan.extensionUrns.map((entry) => entry.extensionUrnAnchor),
      urns
    )
  );
}

function usedFunctionAnchors(root: Rel | undefined): Set<number> {
  const anchors = new Set<number>();
  let relation = root?.relType;
  while (relation?.case === 'project') {
    for (const expression of relation.value.expressions) {
      evaluateSubstraitExpression(expression, (value) => collectFunctionAnchor(value, anchors));
    }
    relation = relation.value.input?.relType;
  }
  return anchors;
}

function collectFunctionAnchor({ rexType }: Expression, anchors: Set<number>): void {
  if (rexType.case === 'scalarFunction' || rexType.case === 'windowFunction')
    anchors.add(rexType.value.functionReference);
}

export function retainProjectionExtensions(plan: Plan, root: Rel | undefined): void {
  const anchors = usedFunctionAnchors(root);
  const urns = new Set<number>();
  plan.extensions = plan.extensions.filter(({ mappingType }) => {
    if (mappingType.case !== 'extensionFunction') return false;
    if (!anchors.has(mappingType.value.functionAnchor)) return false;
    urns.add(mappingType.value.extensionUrnReference);
    return true;
  });
  plan.extensionUrns = plan.extensionUrns.filter((urn) => urns.has(urn.extensionUrnAnchor));
}
