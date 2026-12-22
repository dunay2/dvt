/** Owned concern: assert saved canonical documents and bind controlled samples to their revision. */
import { asIsoUtcString } from '@dvt/contracts';
import { deriveSubstraitSchemas, type IndexedRelation } from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { getE2eApiCalls, stubE2eApi } from '../e2eApiStub';

export const semanticWrites = (targetNodeId: string): ReturnType<typeof getE2eApiCalls> =>
  getE2eApiCalls('/workspace/graph/draft', 'PUT').filter((call) => {
    const body = call.body as {
      draft: { nodes: Array<{ id: string; metadata?: Record<string, unknown> }> };
    };
    return body.draft.nodes.some(
      (node) => node.id === targetNodeId && node.metadata?.transformAuthoring != null
    );
  });

export function semanticDocumentFromWrite(
  call: ReturnType<typeof getE2eApiCalls>[number],
  targetNodeId = 'join-transform'
): unknown {
  const body = call.body as {
    draft: { nodes: Array<{ id: string; metadata?: Record<string, unknown> }> };
  };
  const transform = body.draft.nodes.find((node) => node.id === targetNodeId);
  return (transform?.metadata?.transformAuthoring as { semanticDocument?: unknown } | undefined)
    ?.semanticDocument;
}

type Document = ReturnType<typeof decodeDvtSubstraitSemanticDocument>;

type JoinRelation = Extract<IndexedRelation['relation']['relType'], { case: 'join' }>;
type SavedJoin = Readonly<{
  id: string;
  outputs: IndexedRelation['fields'];
  structure: {
    inputs: IndexedRelation['inputs'];
    condition: JoinRelation['value']['expression'];
    reads: readonly { relationId: string; relation: IndexedRelation['relation'] }[];
  };
}>;
export function savedJoin(document: Document, relationId?: string): SavedJoin {
  const { index } = deriveSubstraitSchemas(document);
  const id = relationId ?? index.rootId;
  const join = index.relations.get(id)!;
  if (join.relation.relType.case !== 'join') throw new Error('Expected saved JOIN');
  const outputs = document.sidecar.fields
    .filter((field) => field.relationId === id && field.parentFieldId == null)
    .sort((left, right) => left.outputOrdinal - right.outputOrdinal);
  const reads = [...index.relations.values()]
    .filter((relation) => relation.relation.relType.case === 'read')
    .map(({ binding, relation }) => ({ relationId: binding.relationId, relation }));
  return {
    id,
    outputs,
    structure: { inputs: join.inputs, condition: join.relation.relType.value.expression, reads },
  };
}

export function stubSavedWorkbenchSample(): void {
  stubE2eApi(
    'GET',
    /\/workspace\/graph\/canvases\/[^/]+\/transforms\/join-transform\/data-sample/,
    ({ url }) => {
      const lastWrite = semanticWrites('join-transform').at(-1);
      expect(lastWrite, 'preview uses an applied and saved semantic document').not.to.equal(
        undefined
      );
      const document = semanticDocumentFromWrite(lastWrite!) as {
        semanticPlan: { sha256: string };
      };
      return {
        body: {
          contractVersion: 1,
          canvasId: url.pathname.split('/')[4],
          transformNodeId: 'join-transform',
          draftRevision: 'preview-e2e-revision',
          semanticPlanSha256: document.semanticPlan.sha256,
          ...(url.searchParams.get('relationId') == null
            ? {}
            : { relationId: url.searchParams.get('relationId')! }),
          columns: [{ name: 'customer_id', type: 'string', nullable: false }],
          rows: [{ values: ['C-001'] }],
          limit: Number(url.searchParams.get('limit')),
          truncated: false,
          provenance: {
            mode: 'live' as const,
            sourceRefs: [
              {
                schemaVersion: 'connected-source-ref.v1' as const,
                connectionRef: {
                  schemaVersion: 'connection-ref.v1' as const,
                  connectionId: 'local-postgres-proof',
                  provider: 'postgres',
                },
                sourceObjectId: 'relation/dvt/public/orders',
              },
            ],
            queriedAt: asIsoUtcString('2026-09-17T10:00:00.000Z'),
            limit: 20,
            navigation: 'bounded-first-page' as const,
          },
        },
      };
    }
  );
}
