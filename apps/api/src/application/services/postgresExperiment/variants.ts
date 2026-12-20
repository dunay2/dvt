/** Derive both Preview statements from one protected closure without applying the candidate. */
import { decodeDvtSubstraitPlanV1, type DvtSubstraitSemanticDocumentV1 } from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';
import { postgresJoinVariant } from '@dvt/postgres-projection';

import {
  ExperimentUnavailable,
  type IPostgresExperimentProbe,
  type PreviewArtifact,
  type PreviewMeasurementInput,
} from '../../ports/canvasPostgresExperiment.js';
import {
  projectDvtPostgresTransform,
  type DvtPostgresTransformProjection,
} from '../dvtPostgresTransformProjection.js';
import type { CanvasPostgresTarget } from '../resolveCanvasPostgresTarget.js';

function outputIdentity(value: DvtPostgresTransformProjection): string {
  return jcsCanonicalize([value.outputs, value.orderBy, value.sourceRefs, value.sourceSchemas]);
}

export async function previewVariants(
  target: CanvasPostgresTarget,
  limit: number,
  probe: IPostgresExperimentProbe
): Promise<PreviewMeasurementInput> {
  const { closure, projection } = target.resolved;
  if (closure.documents.size !== 1 || closure.externalProducers.size > 0)
    throw new ExperimentUnavailable('variant_unavailable');
  const candidate = postgresJoinVariant(closure.semanticDocument);
  if (!candidate) throw new ExperimentUnavailable('variant_unavailable');
  const { document, keys } = candidate;
  const documents = new Map(closure.documents);
  documents.set(closure.transform.id, {
    plan: decodeDvtSubstraitPlanV1(document),
    sidecar: document.sidecar,
  });
  const reduced = await projectDvtPostgresTransform({
    ...closure,
    documents,
    semanticDocument: document,
  });
  if (outputIdentity(projection) !== outputIdentity(reduced) || projection.sql === reduced.sql)
    throw new ExperimentUnavailable('variant_unavailable');
  const artifact = (
    model: DvtSubstraitSemanticDocumentV1,
    view: DvtPostgresTransformProjection
  ): PreviewArtifact => ({
    document: model,
    sql: view.sql,
    statement: probe.statement(view.sql, view.orderBy ?? undefined),
  });
  const A = artifact(closure.semanticDocument, projection);
  const B = artifact(document, reduced);
  return {
    ...target.binding,
    keys,
    limit,
    ordered: !!projection.orderBy?.length,
    variants: { A, B },
  };
}
