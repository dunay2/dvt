/** Use the native model compiler and the saved Canvas sources for the measurement subject. */
import { randomUUID } from 'node:crypto';

import {
  TransformSqlProjectionRequestSchema,
  canvasPostgresPlanSubject,
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
  encodeDvtSubstraitPlanV1,
  type DvtSubstraitSemanticDocumentV1,
  type MeasureCanvasPostgresVariantsRequest,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { compileModelSqlSource, resolvePostgresFieldType } from '@dvt/postgres-projection';

import { parsePostgresTransformSqlStructure } from '../../../src/application/services/postgresTransformSqlPolicy.js';
import { ProjectCanvasTransformSqlQuery } from '../../../src/application/services/projectCanvasTransformSqlQuery.js';
import { buildDvtJoinPreviewDraft } from '../../fixtures/dvtJoinPreviewFixture.js';

import { fixtureProjection, presentationFixture } from './presentation.fixtures.js';

export const joinedSales =
  'SELECT c.country, o.order_id FROM client c LEFT JOIN orders o ON c.client_id=o.client_id ORDER BY c.country, o.order_id';

async function compileJoin(
  draft: WorkspaceGraphAuthoringDraft,
  sql: string
): Promise<DvtSubstraitSemanticDocumentV1> {
  const parsed = await parsePostgresTransformSqlStructure(sql);
  if (parsed.status !== 'valid') throw new Error('Invalid experiment SQL');
  const inputs = draft.nodes.slice(0, 2).map((node) => {
    const names = node.name === 'client' ? ['client_id', 'country'] : ['order_id', 'client_id'];
    return {
      nodeId: node.id,
      sqlName: node.name,
      columns: names.map((name) => ({
        id: name,
        name,
        type: resolvePostgresFieldType('text', true),
      })),
      source: {
        names: ['raw', node.name],
        sourceRef: {
          schemaVersion: 'connected-source-ref.v1' as const,
          connectionRef: {
            schemaVersion: 'connection-ref.v1' as const,
            connectionId: 'local-postgres-proof',
            provider: 'postgres',
          },
          sourceObjectId: 'raw.' + node.name,
        },
      },
    };
  });
  const { document } = compileModelSqlSource(parsed.ast, { inputs });
  return {
    schemaVersion: DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
    profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
    semanticPlan: encodeDvtSubstraitPlanV1(document.plan),
    sidecar: document.sidecar,
  };
}

export type ExperimentFixture = Pick<
  ReturnType<typeof presentationFixture>,
  'catalog' | 'presentation' | 'context'
> & {
  draft: WorkspaceGraphAuthoringDraft;
  projection: ReturnType<typeof fixtureProjection>;
  request: MeasureCanvasPostgresVariantsRequest;
};
export async function experimentFixture(
  url: string,
  sql = joinedSales
): Promise<ExperimentFixture> {
  const base = buildDvtJoinPreviewDraft(2);
  const semanticDocument = await compileJoin(base, sql);
  const transform = base.nodes.at(-1)!;
  const metadata = { transformAuthoring: { version: 'v1', mode: 'substrait', semanticDocument } };
  const draft = { ...base, nodes: [...base.nodes.slice(0, -1), { ...transform, metadata }] };
  const { context, catalog, presentation } = presentationFixture(url);
  const projection = fixtureProjection(draft, new Map());
  const query = new ProjectCanvasTransformSqlQuery({ projection, presentation });
  const subject = canvasPostgresPlanSubject(
    await query.execute(
      TransformSqlProjectionRequestSchema.parse({
        canvasId: draft.activeCanvasId ?? draft.canvas.id,
        transformNodeId: transform.id,
        semanticPlanSha256: semanticDocument.semanticPlan.sha256,
      }),
      context
    )
  );
  return {
    context,
    catalog,
    presentation,
    projection,
    draft,
    request: { subject, requestId: randomUUID(), limit: 3 },
  };
}
