/** Coordinate the selected node's inspector draft with its metadata and plugin rules. */
import { DVT_RELATIONAL_AUTHORING_DRAFT_METADATA_KEY } from '@dvt/contracts';

import type { CanonicalNode } from '../../types/canonical';
import { createCanvasInspectorNodeDraft } from './canvasInspectorDraftReader';
export { createCanvasInspectorNodeDraft } from './canvasInspectorDraftReader';
import { applyCanvasModelIconPreference } from './canvasModelIdentity';
import {
  metadataChanged,
  normalizedInspectorMetadata,
  validateInspectorMetadata,
} from './canvasInspectorMetadata';
import { hasSemanticDraftChanges } from './canvasInspectorDraftComparison';
export { areCanvasInspectorNodeDraftsEqual } from './canvasInspectorDraftComparison';
import { retainIncompleteCanvasRelationalAuthoringDraft } from './canvasRelationalAuthoringDraft';
import { applyDbtNodeAuthoringMetadata, retainDbtNamesOnRename } from './canvasDbtAuthoringModel';
import { applyDbtTestAuthoringMetadata } from './canvasDbtTestAuthoringModel';
import { applyDvtNodeAuthoringMetadata } from './canvasDvtAuthoringModel';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftErrors,
} from './canvasInspectorAuthoring.types';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { applyObjectFilePostgresAuthoringDraft } from './objectFilePostgresAuthoringModel';
import {
  validateInspectorPlugin,
  type CanvasInspectorNodeDraftValidationContext,
} from './canvasInspectorPluginValidation';
import { applyHttpJsonArtifactAuthoringDraft } from './httpJsonArtifactAuthoringModel';

export type { CanvasInspectorNodeDraftValidationContext } from './canvasInspectorPluginValidation';

function editKind(
  node: CanonicalNode,
  draft: CanvasInspectorNodeDraft
): 'metadata' | 'semantics' | 'unchanged' {
  const original = createCanvasInspectorNodeDraft(node);
  if (hasSemanticDraftChanges(original, draft)) return 'semantics';
  return metadataChanged(node, original, draft) ? 'metadata' : 'unchanged';
}

export function validateCanvasInspectorNodeDraft(
  draft: CanvasInspectorNodeDraft,
  context?: CanvasInspectorNodeDraftValidationContext
): CanvasInspectorNodeDraftErrors {
  const metadata = validateInspectorMetadata(draft, context?.node);
  if (metadata) return metadata;
  // Keep incomplete semantics untouched on a title, description, icon or tag edit.
  if (context && editKind(context.node, draft) === 'metadata') return {};
  return validateInspectorPlugin(draft, context);
}

export function hasCanvasInspectorNodeDraftChanges(
  node: CanonicalNode,
  draft: CanvasInspectorNodeDraft
): boolean {
  return editKind(node, draft) !== 'unchanged';
}

function applyAuthoringFields(
  base: CanonicalNode,
  original: CanonicalNode,
  draft: CanvasInspectorNodeDraft,
  scope?: WorkspaceScope
): CanonicalNode {
  if (draft.dbtTest) return applyDbtTestAuthoringMetadata(base, draft.dbtTest);
  if (draft.dbt) return applyDbtNodeAuthoringMetadata(base, draft.dbt);
  if (draft.dvt) return applyDvtNodeAuthoringMetadata(base, draft.dvt);
  if (draft.objectFilePostgres)
    return scope
      ? applyObjectFilePostgresAuthoringDraft(base, draft.objectFilePostgres, scope)
      : original;
  if (draft.httpJsonArtifact)
    return scope
      ? applyHttpJsonArtifactAuthoringDraft(base, draft.httpJsonArtifact, scope)
      : original;
  return base;
}

export function applyCanvasInspectorNodeDraft(
  node: CanonicalNode,
  draft: CanvasInspectorNodeDraft,
  workspaceScope?: WorkspaceScope
): CanonicalNode {
  const details = normalizedInspectorMetadata(draft);
  const base = applyCanvasModelIconPreference(
    { ...retainDbtNamesOnRename(node, details.name), ...details },
    draft.modelIcon ?? 'auto'
  );
  if (editKind(node, draft) === 'metadata') return base;

  const applied = applyAuthoringFields(base, node, draft, workspaceScope);
  if (draft.relationalAuthoringDraft === undefined) return applied;
  const metadata = { ...applied.metadata };
  const incomplete =
    draft.relationalAuthoringDraft == null
      ? null
      : retainIncompleteCanvasRelationalAuthoringDraft(draft.relationalAuthoringDraft);
  if (incomplete === null) delete metadata[DVT_RELATIONAL_AUTHORING_DRAFT_METADATA_KEY];
  else metadata[DVT_RELATIONAL_AUTHORING_DRAFT_METADATA_KEY] = incomplete;
  return { ...applied, metadata };
}

export function canonicalizeCanvasInspectorNodeDraft(
  node: CanonicalNode,
  draft: CanvasInspectorNodeDraft,
  workspaceScope?: WorkspaceScope
): CanvasInspectorNodeDraft {
  return createCanvasInspectorNodeDraft(applyCanvasInspectorNodeDraft(node, draft, workspaceScope));
}
