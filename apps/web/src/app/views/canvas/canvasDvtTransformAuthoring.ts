/** Own canonical Transform persistence; presentation hints never determine admissible tree shapes. */
import {
  CANVAS_AUTHORING_FIELD_LIMITS_V1,
  countUtf8Bytes,
  DVT_TRANSFORM_AUTHORING_MODE,
  DVT_TRANSFORM_AUTHORING_AUTHORITY_METADATA_KEY,
  DvtTransformResultTargetV1Schema,
  isWellFormedCanvasText,
} from '@dvt/contracts';
import { indexSubstraitRelations } from '@dvt/substrait-analysis';
import type { CanonicalNode } from '../../types/canonical';
import type {
  DvtNodeAuthoringMetadataErrors,
  DvtSubstraitTransformAuthoringMetadata,
  DvtUninitializedTransformAuthoringMetadata,
} from './canvasDvtAuthoringTypes';
import { decodeDvtSubstraitProjectionDocument } from './canvasDvtSubstraitProjection';
import {
  normalizeDvtIdentifier,
  readDvtNodeConfig,
  readDvtString,
  withDvtConfig,
} from './canvasDvtSourceAuthoring';
import {
  applyDvtSubstraitSemanticDocument,
  readDvtTransformAuthoringAuthority,
} from './canvasDvtTransformAuthoringAuthority';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { isCanvasCompositionOperation } from './canvasRelationalOperationChoices';
import { canvasPresentationOperationForRel } from './canvasRelationalOperationPresentation';
import { DVT_TRANSFORM_MATERIALIZATIONS } from './canvasDvtMaterializationPolicy';

type TransformMetadata =
  DvtUninitializedTransformAuthoringMetadata | DvtSubstraitTransformAuthoringMetadata;
type ResultTarget = NonNullable<TransformMetadata['resultTarget']>;

const DEFAULT_MATERIALIZATION = 'view';
const VALID_MATERIALIZATIONS = new Set<string>(DVT_TRANSFORM_MATERIALIZATIONS);

function normalizeMaterialized(value: string | undefined): string {
  const normalized = normalizeDvtIdentifier(value, DEFAULT_MATERIALIZATION);
  return VALID_MATERIALIZATIONS.has(normalized) ? normalized : DEFAULT_MATERIALIZATION;
}

function readMaterialized(node: CanonicalNode): string {
  return normalizeMaterialized(readDvtString(readDvtNodeConfig(node).materialized));
}

export function resolveDvtTransformAuthoringMetadata(
  node: CanonicalNode
):
  | Readonly<{ outcome: 'resolved'; metadata: TransformMetadata }>
  | Readonly<{ outcome: 'rejected'; reason: 'invalid_document' | 'unsupported_shape' }> {
  const config = readDvtNodeConfig(node);
  const disposition = {
    materialized: readMaterialized(node),
    ...(Object.hasOwn(config, 'resultTarget')
      ? { resultTarget: DvtTransformResultTargetV1Schema.parse(config.resultTarget) }
      : {}),
  };
  let authority: ReturnType<typeof readDvtTransformAuthoringAuthority>;
  try {
    authority = readDvtTransformAuthoringAuthority(node);
  } catch {
    return { outcome: 'rejected', reason: 'invalid_document' };
  }
  if (authority == null) {
    return {
      outcome: 'resolved',
      metadata: { kind: 'transform', mode: 'uninitialized', ...disposition },
    };
  }
  let projection: ReturnType<typeof decodeDvtSubstraitProjectionDocument>;
  try {
    projection = decodeDvtSubstraitProjectionDocument(authority.semanticDocument);
  } catch {
    return { outcome: 'rejected', reason: 'invalid_document' };
  }
  const indexed = indexSubstraitRelations(projection);
  if (!indexed.ok) return { outcome: 'rejected', reason: 'unsupported_shape' };
  let entry = indexed.index.relations.get(indexed.index.rootId)!;
  let shape: DvtSubstraitTransformAuthoringMetadata['shape'] = 'projection';
  while (entry.inputs.length === 1) {
    if (entry.relation.relType.case === 'aggregate') shape = 'pilot';
    entry = indexed.index.relations.get(entry.inputs[0]!)!;
  }
  const operation = canvasPresentationOperationForRel(entry.relation);
  if (isCanvasCompositionOperation(operation)) shape = operation;
  if (entry.relation.relType.case === 'read' && entry.binding.sourceRef == null) shape = 'pilot';
  return {
    outcome: 'resolved',
    metadata: fromDraft(authority.mode, disposition, shape, projection),
  };
}

export function createDvtTransformAuthoringMetadata(node: CanonicalNode): TransformMetadata {
  const resolution = resolveDvtTransformAuthoringMetadata(node);
  if (resolution.outcome === 'resolved') return resolution.metadata;
  throw new Error(
    resolution.reason === 'invalid_document'
      ? 'Invalid canonical Substrait document.'
      : 'Unsupported canonical Substrait relation shape.'
  );
}

function fromDraft(
  mode: typeof DVT_TRANSFORM_AUTHORING_MODE.substrait,
  disposition: Pick<TransformMetadata, 'materialized' | 'resultTarget'>,
  shape: DvtSubstraitTransformAuthoringMetadata['shape'],
  draft: Pick<DvtSubstraitTransformAuthoringMetadata, 'plan' | 'sidecar'>
): DvtSubstraitTransformAuthoringMetadata {
  return {
    kind: 'transform',
    mode,
    ...disposition,
    shape,
    plan: draft.plan,
    sidecar: draft.sidecar,
  };
}

export function validateDvtTransformAuthoringMetadata(
  metadata: TransformMetadata
): DvtNodeAuthoringMetadataErrors {
  const { materialized, resultTarget } = metadata;
  const errors: DvtNodeAuthoringMetadataErrors = {};
  if (!VALID_MATERIALIZATIONS.has(materialized.trim())) {
    errors.materialization = 'dvt_materialization_invalid';
  }
  if (resultTarget == null) return errors;
  if (materialized === 'ephemeral') errors.materialization = 'dvt_materialization_invalid';
  return { ...errors, ...validateResultTarget(resultTarget) };
}

function validateResultTarget(target: ResultTarget): DvtNodeAuthoringMetadataErrors {
  const parsed = DvtTransformResultTargetV1Schema.safeParse(target);
  if (parsed.success) return {};
  const errors: DvtNodeAuthoringMetadataErrors = {};
  for (const issue of parsed.error.issues) {
    switch (issue.path[0]) {
      case 'schema':
        errors.schema = destinationIdentifierError(target.schema, 'dvt_schema_required');
        break;
      case 'relation':
        errors.table = destinationIdentifierError(target.relation, 'dvt_table_required');
        break;
      default:
        errors.connectionRef = 'dvt_connection_required';
    }
  }
  return errors;
}

function destinationIdentifierError(
  value: string,
  requiredError: 'dvt_schema_required' | 'dvt_table_required'
): NonNullable<DvtNodeAuthoringMetadataErrors['schema']> {
  if (!isWellFormedCanvasText(value)) return 'dvt_identifier_invalid';
  const trimmed = value.trim();
  if (!trimmed) return requiredError;
  if (value !== trimmed) return 'dvt_identifier_whitespace';
  if (countUtf8Bytes(value) > CANVAS_AUTHORING_FIELD_LIMITS_V1.postgresIdentifierUtf8Bytes) {
    return 'dvt_identifier_too_long';
  }
  return 'dvt_identifier_invalid';
}

export function applyDvtTransformAuthoringMetadata(
  node: CanonicalNode,
  metadata: TransformMetadata
): CanonicalNode {
  const materialized = metadata.materialized.trim();
  if (Object.keys(validateDvtTransformAuthoringMetadata(metadata)).length > 0) return node;
  const withMaterialization = (updatedNode: CanonicalNode): CanonicalNode => {
    const config = { ...readDvtNodeConfig(updatedNode), materialized } as Record<string, unknown>;
    if (metadata.resultTarget === null) delete config.resultTarget;
    else if (metadata.resultTarget !== undefined) config.resultTarget = metadata.resultTarget;
    return withDvtConfig(updatedNode, config);
  };
  if (metadata.mode === 'uninitialized') {
    const { [DVT_TRANSFORM_AUTHORING_AUTHORITY_METADATA_KEY]: _authority, ...retained } =
      node.metadata ?? {};
    return withMaterialization({ ...node, metadata: retained });
  }
  const draft = { plan: metadata.plan, sidecar: metadata.sidecar };
  const indexed = indexSubstraitRelations(draft);
  if (!indexed.ok) throw indexed.error;
  return withMaterialization(
    applyDvtSubstraitSemanticDocument(node, encodeDvtSubstraitSemanticDocument(draft))
  );
}
