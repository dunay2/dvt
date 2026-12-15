/** Owned concern: declare the semantic DTO and route-owned contract for Canvas Inspector authoring. */
import type { DbtNodeAuthoringMetadata } from './canvasDbtAuthoringModel';
import type {
  DbtTestAuthoringMetadata,
  DbtTestAuthoringMetadataErrors,
} from './canvasDbtTestAuthoringModel';
import type {
  DvtNodeAuthoringMetadata,
  DvtNodeAuthoringMetadataErrors,
} from './canvasDvtAuthoringModel';
import type { CanvasInspectorNodeDraftErrorCode } from './canvasInspectorAuthoringErrorCodes';
import type {
  ObjectFilePostgresAuthoringDraft,
  ObjectFilePostgresAuthoringErrors,
} from './objectFilePostgresAuthoringModel';
import type {
  HttpJsonArtifactAuthoringDraft,
  HttpJsonArtifactAuthoringErrors,
} from './httpJsonArtifactAuthoringModel';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type { CanvasDraftSession } from './canvasDraftSession';
import type { DvtRelationalAuthoringDraftV1 } from '@dvt/contracts';
import type { CanvasModelOutputDependencyRejection } from './canvasModelOutputDependencyPolicy';
import type { CanvasColumnMappingSource } from './canvasColumnMappingModel';
import type { CanvasModelIconPreference } from './canvasModelIdentity';
import type { CanvasModelCompositionCopy } from './canvasModelCompositionCandidate';

export type CanvasInspectorNodeDraft = Readonly<{
  name: string;
  description: string;
  tags: readonly string[];
  modelIcon?: CanvasModelIconPreference;
  dbt?: DbtNodeAuthoringMetadata;
  dbtTest?: DbtTestAuthoringMetadata;
  dvt?: DvtNodeAuthoringMetadata;
  semanticAuthoringIssue?: 'invalid_document' | 'unsupported_shape';
  relationalAuthoringDraft?: DvtRelationalAuthoringDraftV1 | null;
  objectFilePostgres?: ObjectFilePostgresAuthoringDraft;
  httpJsonArtifact?: HttpJsonArtifactAuthoringDraft;
}>;

export type CanvasInspectorNodeDraftErrors = Readonly<{
  name?: CanvasInspectorNodeDraftErrorCode;
  description?: CanvasInspectorNodeDraftErrorCode;
  tags?: CanvasInspectorNodeDraftErrorCode;
  modelIcon?: 'node_icon_incompatible';
  dbt?: Partial<Record<keyof DbtNodeAuthoringMetadata, CanvasInspectorNodeDraftErrorCode>>;
  dbtTest?: DbtTestAuthoringMetadataErrors;
  dvt?: DvtNodeAuthoringMetadataErrors;
  relationalAuthoringDraft?: CanvasInspectorNodeDraftErrorCode;
  objectFilePostgres?: ObjectFilePostgresAuthoringErrors;
  httpJsonArtifact?: HttpJsonArtifactAuthoringErrors;
}>;

export type CanvasInspectorNodeDraftApplyResult =
  | CanvasModelOutputDependencyRejection
  | Readonly<{ outcome: 'applied'; draftSession: CanvasDraftSession }>
  | Readonly<{ outcome: 'no_changes' }>
  | Readonly<{
      outcome: 'rejected';
      reason: 'node_unavailable' | 'invalid_draft';
      errors?: CanvasInspectorNodeDraftErrors;
    }>;

export type CanvasInspectorNodeDraftInputChanges = Readonly<{
  inputAdditions: readonly CanvasColumnMappingSource[];
  modelCopies?: readonly CanvasModelCompositionCopy[];
  signal?: AbortSignal;
}>;

export type CanvasApplyNodeDraft = {
  (nodeId: string, draft: CanvasInspectorNodeDraft): CanvasInspectorNodeDraftApplyResult;
  (
    nodeId: string,
    draft: CanvasInspectorNodeDraft,
    changes: CanvasInspectorNodeDraftInputChanges
  ): Promise<CanvasInspectorNodeDraftApplyResult>;
};

export type CanvasInspectorAuthoringContract = Readonly<{
  canEditNode: boolean;
  workspaceScope?: WorkspaceScope;
  onApplyNodeDraft: (draft: CanvasInspectorNodeDraft) => void;
  onSetInstanceSource?: (
    nodeId: string,
    binding: import('../../types/canonical').CanonicalNode['instanceSource']
  ) => CanvasInspectorNodeDraftApplyResult;
}>;
