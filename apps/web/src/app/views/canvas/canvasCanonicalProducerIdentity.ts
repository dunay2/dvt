/**
 * Owned concern: compare producer semantics independently of local anchors and emitter labels.
 * @baseline ADR-0064: canonical relations, bindings and used functions own semantic identity.
 * @decision Normalize only Version.producer metadata in the disposable comparison plan.
 * @consequence Persisted plans, specification versions and semantic rejection checks stay intact.
 * @version 1.0.0
 */
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { visitCanvasPlanAnchors } from './canvasPlanAnchors';
import { indexSubstraitRelations, type SubstraitDocument } from '@dvt/substrait-analysis';
import { resolveFunctionReference } from '@dvt/postgres-projection';
import { jcsCanonicalize } from '@dvt/crypto';
import { mergeCanvasCompositionOperands } from './canvasCompositionOperands';
import { createSourceDocument } from './canvasSourceDocument';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';

function compareFunctionIdentity(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function usedFunctionExtensions(plan: Plan): Plan['extensions'] {
  const references = new Set<number>();
  visitCanvasPlanAnchors(plan, (kind, value) => {
    if (kind === 'function') references.add(value);
  });
  return plan.extensions
    .flatMap((extension) => {
      if (extension.mappingType.case !== 'extensionFunction')
        throw new Error('Unsupported producer extension.');
      const anchor = extension.mappingType.value.functionAnchor;
      if (!references.has(anchor)) return [];
      const identity = resolveFunctionReference(plan, anchor);
      if (!identity.ok) throw new Error('Unresolved producer function identity.');
      return [
        {
          extension,
          identity: jcsCanonicalize({ urn: identity.value.urn, name: identity.value.name }),
        },
      ];
    })
    .sort((left, right) => compareFunctionIdentity(left.identity, right.identity))
    .map(({ extension }) => extension);
}

export function canvasCanonicalProducerIdentity(document: SubstraitDocument): string | null {
  try {
    const indexed = indexSubstraitRelations(document);
    if (!indexed.ok) return null;
    const normalized = mergeCanvasCompositionOperands([
      {
        plan: { ...document.plan, extensions: usedFunctionExtensions(document.plan) },
        sidecar: {
          ...document.sidecar,
          relations: indexed.index.postorder.map((id) => indexed.index.relations.get(id)!.binding),
        },
      },
    ]);
    const operand = normalized.operands[0]!;
    const plan = {
      ...document.plan,
      version:
        document.plan.version == null ? undefined : { ...document.plan.version, producer: '' },
      extensions: normalized.plan.extensions,
      extensionUrns: normalized.plan.extensionUrns,
    };
    return jcsCanonicalize(
      encodeDvtSubstraitSemanticDocument(createSourceDocument(operand.entries, operand.root, plan))
    );
  } catch {
    return null;
  }
}
