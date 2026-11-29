/** Project the submitted draft and compare semantic edits independently of layout. */
import {
  DvtRelationalAuthoringDraftV1Schema,
  type DvtRelationalAuthoringDraftV1,
} from '@dvt/contracts';
import { indexSubstraitRelations, type SubstraitDocument } from '@dvt/substrait-analysis';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import {
  createCanvasInspectorNodeDraft,
  canonicalizeCanvasInspectorNodeDraft,
  areCanvasInspectorNodeDraftsEqual,
} from './canvasInspectorAuthoringModel';
import type { CanvasRelationalOperation } from './canvasRelationalOperationChoices';
import { createCanvasRelationalTreeNodeDraft } from './canvasRelationalTreeAuthoringModel';
import { decodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { canvasStagedOperationAppliedOperation } from './canvasStagedOperation';
import {
  createCanvasRelationalAuthoringDraft,
  retainIncompleteCanvasRelationalAuthoringDraft,
} from './canvasRelationalAuthoringDraft';

function semanticInspectorDraft(draft: CanvasInspectorNodeDraft): CanvasInspectorNodeDraft {
  const pending = draft.relationalAuthoringDraft;
  return pending == null
    ? draft
    : {
        ...draft,
        relationalAuthoringDraft: retainIncompleteCanvasRelationalAuthoringDraft({
          ...pending,
          positions: {},
        }),
      };
}

/** Decide what Apply means before a React coordinator dispatches the existing command. */
export function prepareCanvasRelationalTreeApply(
  args: Readonly<{
    transformNode: CanonicalNode;
    active: boolean;
    joinDraft: SubstraitDocument | null;
    operation: CanvasRelationalOperation | null;
    hasSelectedInputs: boolean;
    pending: Parameters<typeof createCanvasRelationalAuthoringDraft>[0];
    baselineOutputId: string | null;
    semanticRootId: string | null;
    baselineAuthoringDraft?: DvtRelationalAuthoringDraftV1;
    deferOutputPublication?: boolean;
  }>
) {
  const { pending } = args;
  const hasPendingRelations = pending.sources.length + pending.operations.length > 0;
  const cleared =
    args.active &&
    args.joinDraft == null &&
    args.operation == null &&
    !args.hasSelectedInputs &&
    !hasPendingRelations;
  const outputChanged = pending.outputRelationId !== args.baselineOutputId;
  const selectsSemanticRoot =
    pending.outputRelationId != null && pending.outputRelationId === args.semanticRootId;
  const hasIncompleteGraph = hasPendingRelations || (outputChanged && !selectsSemanticRoot);
  const request = {
    transformNode: args.transformNode,
    cleared,
    operation: args.operation,
    joinDraft: args.joinDraft,
    deferOutputPublication: args.deferOutputPublication ?? false,
    relationalAuthoringDraft: cleared
      ? null
      : hasIncompleteGraph
        ? createCanvasRelationalAuthoringDraft(pending)
        : undefined,
  };
  const draft = createCanvasRelationalTreeApplyDraft(request);
  const accepted = createCanvasInspectorNodeDraft(args.transformNode);
  const baseline = {
    ...accepted,
    relationalAuthoringDraft: args.baselineAuthoringDraft ?? accepted.relationalAuthoringDraft,
  };
  const current = canonicalizeCanvasInspectorNodeDraft(args.transformNode, draft);
  return {
    request,
    cleared,
    hasIncompleteGraph,
    hasOutputChanges:
      outputChanged ||
      !areCanvasInspectorNodeDraftsEqual(
        { ...baseline, relationalAuthoringDraft: undefined },
        { ...current, relationalAuthoringDraft: undefined }
      ),
    hasDraftChanges: !areCanvasInspectorNodeDraftsEqual(
      semanticInspectorDraft(baseline),
      semanticInspectorDraft(current)
    ),
  };
}

type AppliedSemantic = Readonly<{
  document: SubstraitDocument | null;
  operation: CanvasRelationalOperation | null;
}>;

function hasReadRoot(document: SubstraitDocument, relationId: string | null | undefined): boolean {
  const indexed = indexSubstraitRelations(document);
  if (!indexed.ok || indexed.index.rootId !== relationId) return false;
  return indexed.index.relations.get(indexed.index.rootId)?.relation.relType.case === 'read';
}

function resolveDirectSourceOutput(
  draft: DvtRelationalAuthoringDraftV1,
  document: SubstraitDocument | null
): AppliedSemantic | null {
  if (document == null) return null;
  const selectedSource = draft.sources.some(
    ({ relationId }) => relationId === draft.outputRelationId
  );
  if (!selectedSource || !hasReadRoot(document, draft.outputRelationId)) return null;
  return { document, operation: 'projection' };
}

function resolveStagedOperationOutput(
  draft: DvtRelationalAuthoringDraftV1,
  fallbackOperation: CanvasRelationalOperation | null
): AppliedSemantic | null {
  const output = draft.operations.find(
    ({ relationId, semanticDocument }) =>
      relationId === draft.outputRelationId && semanticDocument != null
  );
  if (output?.semanticDocument == null) return null;
  const operation = canvasStagedOperationAppliedOperation(output.operation, fallbackOperation);
  if (operation == null) return null;
  return { document: decodeDvtSubstraitSemanticDocument(output.semanticDocument), operation };
}

function resolveAppliedSemantic(args: {
  relationalAuthoringDraft?: DvtRelationalAuthoringDraftV1 | null;
  deferOutputPublication?: boolean;
  joinDraft: SubstraitDocument | null;
  operation: CanvasRelationalOperation | null;
}): AppliedSemantic {
  const fallback = { document: args.joinDraft, operation: args.operation };
  const draft = args.relationalAuthoringDraft;
  if (draft == null || args.deferOutputPublication === true) return fallback;
  return (
    resolveDirectSourceOutput(draft, args.joinDraft) ??
    resolveStagedOperationOutput(draft, args.operation) ??
    fallback
  );
}

function removeAppliedRelations(
  draft: DvtRelationalAuthoringDraftV1,
  document: SubstraitDocument | null
): DvtRelationalAuthoringDraftV1 | null {
  if (document == null) return draft;
  const indexed = indexSubstraitRelations(document);
  if (!indexed.ok) return draft;
  const appliedIds = new Set(indexed.index.relations.keys());
  return retainIncompleteCanvasRelationalAuthoringDraft(
    DvtRelationalAuthoringDraftV1Schema.parse({
      ...draft,
      sources: draft.sources.filter((source) => !appliedIds.has(source.relationId)),
      operations: draft.operations.filter((operation) => !appliedIds.has(operation.relationId)),
    })
  );
}

export function createCanvasRelationalTreeApplyDraft(args: {
  transformNode: CanonicalNode;
  relationalAuthoringDraft?: DvtRelationalAuthoringDraftV1 | null;
  deferOutputPublication?: boolean;
  joinDraft: SubstraitDocument | null;
  operation: CanvasRelationalOperation | null;
}): CanvasInspectorNodeDraft {
  const { transformNode, relationalAuthoringDraft } = args;
  if (relationalAuthoringDraft === null) {
    return {
      ...createCanvasRelationalTreeNodeDraft(transformNode, null, null),
      relationalAuthoringDraft: null,
    };
  }
  const applied = resolveAppliedSemantic(args);
  // A structured draft can be saved while its selected terminal is still unresolved.
  const semanticDraft =
    applied.operation != null && applied.document != null
      ? createCanvasRelationalTreeNodeDraft(transformNode, applied.operation, applied.document)
      : createUnpublishedInspectorDraft(transformNode, relationalAuthoringDraft, args.joinDraft);
  if (relationalAuthoringDraft == null) return semanticDraft;
  return {
    ...semanticDraft,
    relationalAuthoringDraft: removeAppliedRelations(relationalAuthoringDraft, applied.document),
  };
}

function createUnpublishedInspectorDraft(
  node: CanonicalNode,
  draft: DvtRelationalAuthoringDraftV1 | undefined,
  document: SubstraitDocument | null
): CanvasInspectorNodeDraft {
  if (draft != null && document == null)
    return createCanvasRelationalTreeNodeDraft(node, null, null);
  return createCanvasInspectorNodeDraft(node);
}
