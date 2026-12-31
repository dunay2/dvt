/** Build island models through the protected worksheet service and save each acknowledged revision. */
import {
  WorksheetCanvasModelProposalSchema,
  WorksheetCanvasModelRequestSchema,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';

import { normalizeProjectCanvasDraft } from '../../src/app/views/canvas/canvasProjectCanvasLifecycle';

import { seedLiveSelectedClosureDraft } from './liveCanvasDraftAuthoring';
import {
  buildAuthorizationHeaders,
  buildBearerAuth,
  readRequiredEnv,
} from './liveProtectedRequest';
import { resolveLiveWorkspaceSession } from './liveProtectedRuntime';
import { liveTargetSchema } from './postgresPublicationFlow';

const island = (name: string): string => 'SELECT line_id, amount FROM pcv1.' + name;
const consolidated = (name: string): string =>
  'SELECT line_id, amount FROM ' + liveTargetSchema() + '.' + name;
const connectionRef = {
  schemaVersion: 'connection-ref.v1',
  connectionId: 'local-postgres-proof',
  provider: 'postgres',
} as const;
const gc = {
  id: 'gc',
  name: 'Gran Canaria',
  relation: 'sales_gc',
  sql: island('sales_gc'),
  rows: [
    ['1', '10'],
    ['2', '30'],
    ['3', '50'],
  ],
};
const tf = {
  id: 'tf',
  name: 'Tenerife',
  relation: 'sales_tf',
  sql: island('sales_tf'),
  rows: [
    ['4', '20'],
    ['5', '40'],
    ['6', '60'],
  ],
};

export function islandOutputs(): readonly Readonly<{
  id: string;
  name: string;
  relation: string;
  sql: string;
  rows: string[][];
}>[] {
  return [
    gc,
    tf,
    {
      id: 'total',
      name: 'Ventas Canarias',
      relation: 'sales_total',
      sql: consolidated(gc.relation) + ' UNION ALL ' + consolidated(tf.relation),
      rows: [...gc.rows, ...tf.rows],
    },
  ];
}

function publishableDraft(
  draft: WorkspaceGraphAuthoringDraft,
  modelId: string,
  relation: string
): WorkspaceGraphAuthoringDraft {
  const model = draft.nodes.find((node) => node.id === modelId);
  if (!model) throw new Error('Expected the proposed model in the saved graph');
  model.metadata = {
    ...model.metadata,
    config: {
      ...(model.metadata?.['config'] as Record<string, unknown>),
      materialized: 'table',
      resultTarget: {
        schemaVersion: 'dvt-transform-result-target.v1',
        connectionRef,
        schema: liveTargetSchema(),
        relation,
      },
    },
  };
  return normalizeProjectCanvasDraft(draft);
}

function propose(
  revision: string,
  output: ReturnType<typeof islandOutputs>[number]
): Cypress.Chainable<string> {
  const scope = resolveLiveWorkspaceSession();
  const canvasId = 'main-canvas';
  const request = WorksheetCanvasModelRequestSchema.parse({
    schemaVersion: 'worksheet-canvas-model-request.v1',
    canvasId,
    expectedRevision: revision,
    modelId: output.id,
    name: output.name,
    connectionRef,
    sql: output.sql,
    models: [],
  });
  const url =
    readRequiredEnv('apiBaseUrl') +
    '/workspace/graph/canvases/' +
    canvasId +
    '/sql-model-proposal?' +
    new URLSearchParams(scope);
  return cy
    .request({
      method: 'POST',
      url,
      auth: buildBearerAuth(),
      headers: buildAuthorizationHeaders(),
      body: request,
    })
    .then(({ body }) => {
      const proposal = WorksheetCanvasModelProposalSchema.parse(body);
      if (proposal.status !== 'valid')
        throw new Error('Rejected island proposal: ' + proposal.status);
      expect(proposal.modelId).to.equal(output.id);
      return seedLiveSelectedClosureDraft({
        draft: publishableDraft(proposal.draft, output.id, output.relation),
      });
    });
}

export function prepareIslands(): Cypress.Chainable<string> {
  let saved = seedLiveSelectedClosureDraft({ emptyCanvas: true, title: 'Ventas Canarias' });
  for (const output of [gc, tf]) {
    saved = saved.then((revision) => propose(revision, output));
  }
  return saved;
}

export function addConsolidation(revision: string): Cypress.Chainable<string> {
  return propose(revision, islandOutputs()[2]!);
}
