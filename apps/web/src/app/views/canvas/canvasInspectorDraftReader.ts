/** Read the selected node into the inspector without changing its authored metadata. */
import {
  DVT_RELATIONAL_AUTHORING_DRAFT_METADATA_KEY,
  DvtRelationalAuthoringDraftV1Schema,
} from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import { readInspectorMetadata } from './canvasInspectorMetadata';
import { retainIncompleteCanvasRelationalAuthoringDraft } from './canvasRelationalAuthoringDraft';
import {
  createDbtNodeAuthoringMetadata,
  hasDbtCompatibilityMetadata,
} from './canvasDbtAuthoringModel';
import { createDbtTestAuthoringMetadata } from './canvasDbtTestAuthoringModel';
import { resolveDvtNodeAuthoringMetadata } from './canvasDvtAuthoringModel';
import { createObjectFilePostgresAuthoringDraft } from './objectFilePostgresAuthoringModel';
import { createHttpJsonArtifactAuthoringDraft } from './httpJsonArtifactAuthoringModel';

function readAuthoringFields(node: CanonicalNode): Partial<CanvasInspectorNodeDraft> {
  if (node.pluginId === 'dbt' && node.kind === 'dbt:test')
    return { dbtTest: createDbtTestAuthoringMetadata(node) };
  if (hasDbtCompatibilityMetadata(node)) {
    return node.kind === 'dbt:test' ? {} : { dbt: createDbtNodeAuthoringMetadata(node) };
  }
  const resolution = resolveDvtNodeAuthoringMetadata(node);
  if (resolution.outcome === 'rejected') return { semanticAuthoringIssue: resolution.reason };
  return resolution.metadata ? { dvt: resolution.metadata } : {};
}

export function createCanvasInspectorNodeDraft(node: CanonicalNode): CanvasInspectorNodeDraft {
  const objectFilePostgres = createObjectFilePostgresAuthoringDraft(node);
  const httpJsonArtifact = createHttpJsonArtifactAuthoringDraft(node);
  const relational = DvtRelationalAuthoringDraftV1Schema.safeParse(
    node.metadata?.[DVT_RELATIONAL_AUTHORING_DRAFT_METADATA_KEY]
  );
  return {
    ...readInspectorMetadata(node),
    ...readAuthoringFields(node),
    ...(relational.success
      ? {
          relationalAuthoringDraft: retainIncompleteCanvasRelationalAuthoringDraft(relational.data),
        }
      : {}),
    ...(objectFilePostgres == null ? {} : { objectFilePostgres }),
    ...(httpJsonArtifact == null ? {} : { httpJsonArtifact }),
  };
}
