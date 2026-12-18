/** Assemble the canonical document once when creating a model from source occurrences. */
import { create } from '@bufbuild/protobuf';
import {
  PlanSchema,
  PlanRelSchema,
  type Plan,
} from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  DVT_SUBSTRAIT_AUTHORING_SIDECAR_SCHEMA_VERSION,
  DVT_SUBSTRAIT_SPEC_VERSION,
} from '@dvt/contracts';
import {
  deriveSubstraitSchemas,
  indexSubstraitRelations,
  selectDvtSubstraitRelation,
  SubstraitAnalysisError,
  type RelationChangeSet,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import {
  orderedDvtSubstraitFields,
  buildDvtSubstraitFieldTree,
  flattenDvtSubstraitFieldNames,
} from './canvasDvtSubstraitStructuredField';
import { nextSourceOccurrenceAlias } from './relational-source-occurrence/sourceOccurrenceAlias';

export function createSourcePlan(): Plan {
  const [majorNumber, minorNumber, patchNumber] = DVT_SUBSTRAIT_SPEC_VERSION.split('.').map(Number);
  return create(PlanSchema, {
    version: { majorNumber, minorNumber, patchNumber, producer: 'dvt-canvas' },
  });
}

/** Rebase shared definitions before attaching the draft root. Single trees have no ordinals. */
function selectCanvasSourceTree(
  document: SubstraitDocument,
  relationId: string
): SubstraitDocument | null {
  if (document.plan.relations.length === 1) return document;
  try {
    return selectDvtSubstraitRelation(document, relationId);
  } catch (error) {
    if (error instanceof SubstraitAnalysisError) return null;
    throw error;
  }
}

/** Project one owned subtree without changing expressions, aliases or stable field identities. */
export function projectCanvasStagedDocument(
  document: SubstraitDocument,
  relationId: string
): SubstraitDocument | null {
  const tree = selectCanvasSourceTree(document, relationId);
  if (tree == null) return null;
  const indexed = indexSubstraitRelations(tree);
  if (!indexed.ok) return null;
  const root = indexed.index.relations.get(relationId);
  if (root == null) return null;
  const reachable = new Set([relationId]);
  for (const id of reachable)
    for (const input of indexed.index.relations.get(id)!.inputs) reachable.add(input);
  return createSourceDocument(
    indexed.index.postorder
      .filter((id) => reachable.has(id))
      .map((id) => indexed.index.relations.get(id)!),
    root,
    tree.plan
  );
}

export function createSourceDocument(
  entries: RelationChangeSet['upserts'],
  root: RelationChangeSet['upserts'][number],
  plan = createSourcePlan()
): SubstraitDocument {
  const aliases = new Set<string>();
  const relations = entries.map(({ binding }) => {
    if (binding.sourceRef == null && binding.producerRef == null) return binding;
    const displayName = nextSourceOccurrenceAlias(binding.displayName!, aliases);
    aliases.add(displayName);
    return { ...binding, displayName };
  });
  const names = flattenDvtSubstraitFieldNames(
    orderedDvtSubstraitFields(root.fields, root.binding.relationId).map((field) =>
      buildDvtSubstraitFieldTree(field, root.fields)
    )
  );
  const document: SubstraitDocument = {
    plan: {
      ...plan,
      relations: [
        create(PlanRelSchema, {
          relType: { case: 'root', value: { input: root.relation, names } },
        }),
        ...plan.relations.slice(1),
      ],
    },
    sidecar: {
      schemaVersion: DVT_SUBSTRAIT_AUTHORING_SIDECAR_SCHEMA_VERSION,
      semanticPlanSha256: '0'.repeat(64),
      relations,
      fields: entries.flatMap((entry) => entry.fields),
    },
  };
  deriveSubstraitSchemas(document);
  return document;
}
