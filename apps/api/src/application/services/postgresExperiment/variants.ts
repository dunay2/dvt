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

function prepareArtifact(
  probe: IPostgresExperimentProbe,
  model: DvtSubstraitSemanticDocumentV1,
  view: DvtPostgresTransformProjection
): PreviewArtifact {
  return {
    document: model,
    sql: view.sql,
    statement: probe.statement(view.sql, view.orderBy ?? undefined),
  };
}

function admittedJoin(closure: CanvasPostgresTarget['resolved']['closure']) {
  if (closure.documents.size !== 1 || closure.externalProducers.size > 0)
    throw new ExperimentUnavailable('variant_unavailable');
  const candidate = postgresJoinVariant(closure.semanticDocument);
  if (!candidate) throw new ExperimentUnavailable('variant_unavailable');
  return candidate;
}
export async function previewVariants(
  target: CanvasPostgresTarget,
  limit: number,
  probe: IPostgresExperimentProbe
): Promise<PreviewMeasurementInput> {
  const { closure, projection } = target.resolved;
  const { document, keys } = admittedJoin(closure);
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
  const A = prepareArtifact(probe, closure.semanticDocument, projection);
  const B = prepareArtifact(probe, document, reduced);
  return {
    ...target.binding,
    keys,
    limit,
    ordered: !!projection.orderBy?.length,
    variants: { A, B },
  };
}
