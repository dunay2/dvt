/** Apply the plugin checks to a semantic edit, using only the supplied workspace scope. */
import { DvtRelationalAuthoringDraftV1Schema } from '@dvt/contracts';
import type { CanonicalNode, CanonicalEdge } from '../../types/canonical';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftErrors,
} from './canvasInspectorAuthoring.types';
import { validateDvtNodeAuthoringMetadata } from './canvasDvtAuthoringModel';
import { validateDbtInspectorSelection } from './canvasDbtInspectorValidation';
import {
  OBJECT_FILE_POSTGRES_AUTHORING_ERROR,
  validateObjectFilePostgresAuthoringDraft,
} from './objectFilePostgresAuthoringModel';
import {
  HTTP_JSON_AUTHORING_ERROR,
  validateHttpJsonArtifactAuthoringDraft,
} from './httpJsonArtifactAuthoringModel';
export type CanvasInspectorNodeDraftValidationContext = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  workspaceScope?: WorkspaceScope;
}>;

function validateSemanticFields(
  draft: CanvasInspectorNodeDraft,
  context?: CanvasInspectorNodeDraftValidationContext
): CanvasInspectorNodeDraftErrors | undefined {
  if (
    draft.relationalAuthoringDraft != null &&
    !DvtRelationalAuthoringDraftV1Schema.safeParse(draft.relationalAuthoringDraft).success
  )
    return { relationalAuthoringDraft: 'dvt_relational_authoring_draft_invalid' };
  const dbtErrors = validateDbtInspectorSelection(draft, context);
  if (dbtErrors) return dbtErrors;

  if (draft.dvt) {
    const dvtErrors = validateDvtNodeAuthoringMetadata(draft.dvt);
    if (Object.keys(dvtErrors).length > 0) {
      return {
        dvt: dvtErrors,
      };
    }
  }
}

function checkObjectFile(
  draft: CanvasInspectorNodeDraft['objectFilePostgres'],
  scope?: WorkspaceScope
): CanvasInspectorNodeDraftErrors | undefined {
  if (!draft) return;
  if (!scope)
    return { objectFilePostgres: { storageUri: OBJECT_FILE_POSTGRES_AUTHORING_ERROR.storageUri } };
  const result = validateObjectFilePostgresAuthoringDraft(draft, scope);
  if (!result.ok) return { objectFilePostgres: result.errors };
}

function checkHttpJson(
  draft: CanvasInspectorNodeDraft['httpJsonArtifact'],
  scope?: WorkspaceScope
): CanvasInspectorNodeDraftErrors | undefined {
  if (!draft) return;
  if (!scope) return { httpJsonArtifact: { storageUri: HTTP_JSON_AUTHORING_ERROR.storageUri } };
  const result = validateHttpJsonArtifactAuthoringDraft(draft, scope);
  if (!result.ok) return { httpJsonArtifact: result.errors };
}

export function validateInspectorPlugin(
  draft: CanvasInspectorNodeDraft,
  context?: CanvasInspectorNodeDraftValidationContext
): CanvasInspectorNodeDraftErrors {
  return (
    validateSemanticFields(draft, context) ??
    checkObjectFile(draft.objectFilePostgres, context?.workspaceScope) ??
    checkHttpJson(draft.httpJsonArtifact, context?.workspaceScope) ??
    {}
  );
}
