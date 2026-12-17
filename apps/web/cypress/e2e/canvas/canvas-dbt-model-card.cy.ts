/** Prove compact dbt dependencies and their real file-inspection entry point. */
import { DbtProjectGraphProjectionSchema, type DbtProjectGraphProjection } from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

import type { FileContent } from '../../../src/app/ports/workspace';
import { revealCanvasSourceCard } from '../../support/canvasNodeInteraction';
import { stubContextualCodeWorkbenchApis } from '../../support/codeWorkbench/bootstrap';
import { getE2eApiCalls, stubE2eJsonApi } from '../../support/e2eApiStub';
import { visitWithE2eWorkspaceSession } from '../../support/workspaceSession';

const root = 'card_dbt';
const binding = {
  schemaVersion: 'canvas-authoring-authority-binding.v1',
  canvasId: 'dbt-model-cards',
  authority: { kind: 'dbt-project-files', projectRoot: root },
} as const;
const modelId = `model.${root}.sales`;
const ordersId = `model.${root}.orders`;
const customersId = `source.${root}.raw.customers`;
const sharedId = `source.${root}.raw.regions`;
const modelPath = `${root}/models/sales.sql`;
const sql = "select customer_id from {{ source('raw', 'customers') }}";

function node(
  uniqueId: string,
  resourceType: 'source' | 'model',
  name: string
): DbtProjectGraphProjection['nodes'][number] {
  return {
    uniqueId,
    resourceType,
    name,
    packageName: root,
    ...(resourceType === 'source'
      ? { sourceName: 'raw', originalFilePath: 'models/sources.yml' }
      : { originalFilePath: `models/${name}.sql`, materialized: 'view' }),
    columns: [{ name: 'customer_id', dataType: 'integer' }],
    tags: [],
    visualEditability: { status: 'code_only', reasons: ['File authority'] },
  };
}

function dependency(
  sourceUniqueId: string,
  targetUniqueId: string
): DbtProjectGraphProjection['edges'][number] {
  return {
    id: `${sourceUniqueId}->${targetUniqueId}`,
    sourceUniqueId,
    targetUniqueId,
    relation: 'dependency',
  };
}

function project(): DbtProjectGraphProjection {
  return DbtProjectGraphProjectionSchema.parse({
    schemaVersion: 'dbt-project-graph-projection.v1',
    authorityBinding: binding,
    freshness: 'fresh',
    analysisSha256: '1'.repeat(64),
    projectRevision: {
      projectRoot: root,
      projectName: root,
      contentSetSha256: '2'.repeat(64),
      analyzedAt: '2026-12-10T00:00:00.000Z',
      analyzerVersion: 'native-dbt',
    },
    nodes: [
      node(modelId, 'model', 'sales'),
      node(ordersId, 'model', 'orders'),
      node(customersId, 'source', 'customers'),
      node(sharedId, 'source', 'regions'),
    ],
    edges: [
      dependency(customersId, modelId),
      dependency(ordersId, modelId),
      dependency(sharedId, modelId),
      dependency(sharedId, ordersId),
    ],
    diagnostics: [],
    capabilities: { canPreview: false, canRun: false, codeOnlyResourceCount: 4 },
  });
}

function file(path: string, content: string, language: FileContent['language']): FileContent {
  return {
    path,
    name: path.split('/').at(-1)!,
    language,
    content,
    contentSha256: sha256HexUtf8(content),
    lastModified: '2026-12-10T00:00:00.000Z',
    authoringAuthority: { kind: 'resolved', binding },
  };
}

describe('Canvas dbt Model card', () => {
  it('discloses inputs, restores compact sources and opens the original dbt file', () => {
    stubContextualCodeWorkbenchApis([
      file(`${root}/dbt_project.yml`, `name: ${root}`, 'yaml'),
      file(modelPath, sql, 'sql'),
    ]);
    stubE2eJsonApi('GET', '/workspace/dbt/graph', project());
    cy.viewport(1500, 900);
    visitWithE2eWorkspaceSession(
      `/canvas?authority=dbt-project-files&canvasId=${binding.canvasId}&projectRoot=${root}`
    );

    const nodeSelector = (id: string): string => `.react-flow__node[data-id="${id}"]`;
    const model = nodeSelector(modelId);
    const compact = `${model} [data-slot="graph-node-compact-sources"]`;
    const line = `.react-flow__edge[data-id="${customersId}->${modelId}"]`;
    const editor =
      '[data-slot="canvas-node-workbench-panel"] [data-slot="workspace-file-code-editor"]';

    cy.get(model).should('be.visible');
    // Fit the whole graph in detail mode before compacting only exclusive dbt sources.
    cy.get(`[data-slot="graph-node-grouped-sources"] [data-source-id="${sharedId}"]`).should(
      'have.length',
      2
    );
    cy.get('[data-slot="canvas-card-density"]').should('have.attr', 'aria-pressed', 'true').click();
    revealCanvasSourceCard(sharedId);
    cy.get('[data-testid="canvas-viewport"]:visible').should('not.have.attr', 'data-overview');
    cy.get(compact).should('have.attr', 'aria-pressed', 'false').click();
    cy.get(compact).should('have.attr', 'aria-pressed', 'true');
    cy.get(model)
      .find('[data-slot="graph-node-input-resources"]')
      .should('contain.text', 'card_dbt.orders');
    cy.get(nodeSelector(sharedId)).should('be.visible');
    cy.get(nodeSelector(customersId)).should('not.exist');
    cy.get(line).should('not.exist');
    cy.get(model)
      .contains('button', 'raw.customers')
      .should('have.attr', 'aria-expanded', 'false')
      .click();
    cy.get(model)
      .find('[data-slot="graph-node-column-list"]')
      .should('contain.text', 'customer_id')
      .and('contain.text', 'integer');
    cy.get(compact).should('have.attr', 'aria-pressed', 'true').click();
    cy.get(compact).should('have.attr', 'aria-pressed', 'false');
    cy.get(nodeSelector(customersId)).should('exist');
    cy.get(line).should('exist');
    cy.get(compact).click();
    cy.get(nodeSelector(sharedId)).should('be.visible');
    cy.get(nodeSelector(customersId)).should('not.exist');
    cy.get(line).should('not.exist');

    cy.get(model).find('[data-slot="graph-node-card-code"]').click();
    cy.get('[data-slot="canvas-node-workbench-tab-code"]').should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.get(editor).should('have.attr', 'data-file-path', modelPath);
    cy.get(`${editor} .view-lines`).should(($lines) => {
      expect($lines.text().replaceAll('\u00a0', ' ')).to.contain(sql);
    });
    cy.then(() => expect(getE2eApiCalls('/workspace/files', 'POST')).to.have.length(0));
  });
});
