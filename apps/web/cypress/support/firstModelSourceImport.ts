import {
  workspaceNodeDefinitionId,
  type RelationalSourceObject,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';

import type { ImportSourcesInput } from '../../src/app/ports/workspace';
import { buildGraphDraftSourceImportResult } from '../../src/testing/sourceImportTestFixtures';

import { stubStatefulCanvasDraftAuthoring } from './canvasDraftAuthoring';
import type { CanvasAuthoringDraft } from './canvasDrafts/scenario';
import { getE2eApiCalls, getLastE2eApiCall, stubE2eApi, stubE2eJsonApi } from './e2eApiStub';

const connection = {
  id: 'warehouse-proof',
  name: 'Postgres QA',
  type: 'postgres',
  database: 'dvt_demo',
};
const locator = {
  kind: 'relation',
  catalog: connection.database,
  schema: 'demo_sales_stage',
  name: 'staged_sales_lines',
  relationType: 'view',
} as const;
const objectId = `relation/${locator.catalog}/${locator.schema}/${locator.name}`;
const columns = [
  ['sales_line_id', 'integer'],
  ['order_id', 'integer'],
  ['order_line_number', 'integer'],
  ['order_date', 'date'],
  ['customer_id', 'integer'],
  ['product_id', 'integer'],
  ['quantity', 'integer'],
  ['unit_price', 'numeric(14,2)'],
  ['discount_amount', 'numeric(14,2)'],
  ['gross_amount', 'numeric(14,2)'],
  ['net_amount', 'numeric(14,2)'],
  ['sales_line_key', 'bigint'],
  ['order_key', 'bigint'],
  ['day_key', 'text'],
  ['customer_key', 'bigint'],
  ['product_key', 'bigint'],
  ['units', 'bigint'],
  ['net_cents', 'bigint'],
].map(([name, type]) => ({ name: name!, type: type!, nullable: true }));

const source: WorkspaceGraphAuthoringNode = {
  id: 'registered-staged-sales-lines',
  name: locator.name,
  pluginId: 'dvt.warehouse-source',
  kind: 'dvt:source',
  role: 'input',
  status: 'idle',
  tags: ['source'],
  metadata: {
    connectedSourceRef: {
      schemaVersion: 'connected-source-ref.v1',
      connectionRef: {
        schemaVersion: 'connection-ref.v1',
        connectionId: connection.id,
        provider: connection.type,
      },
      sourceObjectId: objectId,
    },
    schema: locator.schema,
    tableName: locator.name,
    columns,
  },
};

export function stubSourceCatalogue(columnCount = columns.length): WorkspaceGraphAuthoringNode {
  const object: RelationalSourceObject = {
    objectId,
    displayName: locator.name,
    locator,
    columns: columns.slice(0, columnCount),
    metricEvidence: {
      observedAt: '2026-12-11T00:00:00.000Z',
      observationScope: { kind: 'snapshot' },
      rowCount: { value: 42, provenance: 'measured', method: 'data-scan', confidence: 'exact' },
      byteSize: {
        value: 4096,
        provenance: 'measured',
        method: 'data-scan',
        confidence: 'exact',
        basis: 'logical-payload',
      },
    },
  };
  stubE2eJsonApi('GET', '/workspace/warehouse/connections', [connection]);
  stubE2eApi('GET', `/workspace/warehouse/connections/${connection.id}/objects`, ({ url }) => ({
    body:
      url.searchParams.get('kind') === 'schema-list'
        ? {
            kind: 'schema-list',
            schemas: [{ catalog: locator.catalog, schema: locator.schema, objectCount: 1 }],
            truncated: false,
          }
        : { kind: 'object-page', objects: [object], truncated: false },
  }));
  return source;
}

export function stubFirstModelSourceImport(): void {
  let pendingRevision: string | undefined;
  stubStatefulCanvasDraftAuthoring({
    emptyCanvas: true,
    readExternalUpdate(draft) {
      if (pendingRevision == null) return;
      const revision = pendingRevision;
      pendingRevision = undefined;
      return {
        revision,
        draft: {
          ...draft,
          nodes: [source],
          canvases: draft.canvases?.map((canvas) => ({ ...canvas, nodes: [source] })),
        },
      };
    },
  });
  stubSourceCatalogue();
  stubE2eApi('POST', '/workspace/sources/import', ({ body }) => {
    const command = body as ImportSourcesInput;
    expect(command.objects).to.deep.equal([{ objectId }]);
    expect(command.includeColumns).to.equal(true);
    pendingRevision = 'rev-e2e-model-source-import';
    return {
      body: buildGraphDraftSourceImportResult({
        canvasId: command.canvasId,
        idempotencyKey: command.idempotencyKey,
        draftRevision: pendingRevision,
        importedNodeIds: [source.id],
      }),
    };
  });
}

export function importFirstModelSource(): void {
  const dialog = '[role="dialog"]';
  cy.contains('[data-slot="source-import-connection-option"]', connection.name).click();
  cy.contains(`${dialog} [role="tab"]`, 'Explorar').click();
  cy.get('[data-slot="source-import-object-search"]').type(locator.name);
  cy.get(`[data-source-import-object-select="${objectId}"]`).click();
  cy.contains(`${dialog} button`, 'Añadir fuentes (1)').should('be.enabled').click();
  cy.contains(dialog, 'Orígenes importados').should('be.visible');
  cy.contains(`${dialog} button`, 'Terminar').click();
}

function createdModels(draft: CanvasAuthoringDraft): readonly WorkspaceGraphAuthoringNode[] {
  return draft.nodes.filter((node) => node.pluginId === 'dvt' && node.role === 'transform');
}

export function assertPrivateFirstModel(): void {
  cy.then(() => {
    const writes = getE2eApiCalls('/workspace/graph/draft', 'PUT');
    expect(
      writes.flatMap(({ body }) => createdModels((body as { draft: CanvasAuthoringDraft }).draft))
    ).to.have.length(0);
  });
}

export function assertImportedModelSaved(): Cypress.Chainable<string> {
  let instanceId: string;
  return cy
    .wrap(null, { timeout: 10000 })
    .should(() => {
      const request = getLastE2eApiCall('/workspace/graph/draft', 'PUT');
      expect(request, 'protected graph save').not.to.be.null;
      const { draft } = request!.body as { draft: CanvasAuthoringDraft };
      const models = createdModels(draft);
      expect(models).to.have.length(1);
      const instances = draft.nodes.filter((node) => workspaceNodeDefinitionId(node) === source.id);
      expect(instances).to.have.length(1);
      expect(draft.edges.find((edge) => edge.sourceId === instances[0]!.id)).to.have.property(
        'targetId',
        models[0]!.id
      );
      expect(draft.nodes.find((node) => node.id === source.id)?.metadata?.columns).to.have.length(
        18
      );
      instanceId = instances[0]!.id;
    })
    .then(() => instanceId);
}
