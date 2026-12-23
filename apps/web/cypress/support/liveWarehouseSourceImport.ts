/**
 * Owned concern: drive real warehouse registration and independent Source-instance journeys.
 * @baseline GH-3610: file-backed creation returns to Browse after its asynchronous response.
 * @decision Await the creation form closing, then visit Connections before its assertions.
 * @decision Reuse the contract reference reader and scoped draft observation for placement.
 * @consequence Registration and placement retain distinct identities and real authority checks.
 * @version 1.0.3
 */
import {
  workspaceNodeDefinitionId,
  type WorkspaceGraphDraftScope,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

import { readLiveGraphDraft } from './liveProtectedRuntime';
import { openExplorerPanel } from './workbenchExplorer';

function toStableYamlIdentifierPart(part: string): string {
  const normalized = part
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return normalized.length > 0 ? normalized : 'unnamed';
}

export function livePostgresDatabaseName(): string {
  const name = Cypress.env('postgresDatabaseName');
  if (typeof name !== 'string' || !/^dvt_proof_[a-z0-9_]+$/.test(name)) {
    throw new Error('Live Source Import requires a run-scoped PostgreSQL database name');
  }
  return name;
}

export function expectedLivePostgresSourceName(connectionNameSuffix = ''): string {
  const runId = String(Cypress.env('firstAuthoringRunId') ?? 'source-import-live');
  const connectionId = ['live-postgres', runId, connectionNameSuffix].filter(Boolean).join('-');
  const name = [connectionId, livePostgresDatabaseName(), 'public']
    .map(toStableYamlIdentifierPart)
    .join('_');
  return name.length <= 63 ? name : `${name.slice(0, 50)}_${sha256HexUtf8(name).slice(0, 12)}`;
}

function createLivePostgresConnection(connectionNameSuffix = ''): void {
  const runId = String(Cypress.env('firstAuthoringRunId') ?? 'source-import-live');
  const connectionName = [`Live Postgres ${runId}`, connectionNameSuffix].filter(Boolean).join(' ');

  cy.contains('[role="dialog"] button', 'New connection').should('be.enabled').click();
  cy.get('[data-slot="source-import-create-connection-name"]')
    .should('be.visible')
    .clear()
    .type(connectionName);
  cy.get('[data-slot="source-import-create-connection-type"]').select('postgres');
  cy.get('[data-slot="source-import-create-connection-database"]')
    .clear()
    .type(livePostgresDatabaseName());
  cy.get('[data-slot="source-import-create-connection-credential-ref"]')
    .clear()
    .type('postgres:local-postgres-proof');
  cy.contains('[role="dialog"] button', 'Create connection').should('be.enabled').click();
  cy.get('[data-slot="source-import-create-connection-name"]').should('not.exist');
  cy.contains('[role="tab"]', 'Connections').click();
  cy.contains('[data-slot="source-import-connection-option"]', connectionName, {
    timeout: 30_000,
  })
    .should('be.visible')
    .and('have.attr', 'aria-pressed', 'true');
}

type ExpectedSourceImportAuthority =
  | Readonly<{ kind: 'graph-draft' }>
  | Readonly<{ kind: 'dbt-project-files'; expectedYamlPath: string }>;

export function importLivePostgresSource(
  expectedAuthority: ExpectedSourceImportAuthority = { kind: 'graph-draft' },
  connectionNameSuffix = ''
): void {
  cy.contains('[role="dialog"]', 'Add source', { timeout: 20_000 }).should('be.visible');
  createLivePostgresConnection(connectionNameSuffix);
  cy.contains('[role="dialog"] button', 'Test connection').should('be.enabled').click();
  cy.contains('[role="dialog"]', 'Connection passed', { timeout: 20_000 }).should('be.visible');
  cy.contains('[role="dialog"]', 'objects reachable').should('be.visible');

  if (expectedAuthority.kind === 'dbt-project-files') {
    cy.contains('[role="dialog"]', 'Selected: 1', { timeout: 20_000 }).should('be.visible');
    cy.contains('button', 'Add sources').should('be.enabled').click();
    cy.contains('[role="dialog"]', 'Sources imported', { timeout: 60_000 }).should('be.visible');
    cy.contains('[role="dialog"]', 'Source files updated').should('be.visible');
    cy.contains('[role="dialog"]', `[file] ${expectedAuthority.expectedYamlPath}`).should(
      'be.visible'
    );
    cy.contains('[role="dialog"]', 'file-backed graph projection will refresh').should(
      'be.visible'
    );
    cy.contains('[role="dialog"] button', 'Done').click();
    return;
  }

  selectPostgresSource();
}

function selectPostgresSource(): void {
  const databaseName = livePostgresDatabaseName();
  const sourceObjectId = `relation/${databaseName}/public/source_1`;
  cy.contains('[role="tab"]', 'Browse').click();
  cy.get('[data-slot="source-import-object-search"]', { timeout: 20_000 })
    .should('be.visible')
    .clear()
    .type('source_1');
  cy.contains('[role="dialog"]', 'Source metadata').should('be.visible');
  cy.contains('[role="dialog"]', databaseName, { timeout: 20_000 }).should('be.visible');
  cy.contains('[role="dialog"]', 'public').should('be.visible');
  cy.get('[role="dialog"][data-state="open"]')
    .last()
    .within(() => {
      for (const resizeKey of [null, Cypress.Keyboard.Keys.HOME, Cypress.Keyboard.Keys.END]) {
        if (resizeKey !== null) {
          cy.get('[role="separator"][aria-label="Resize catalogue and object details"]')
            .focus()
            .then(($separator) => {
              const previousSize = $separator.attr('aria-valuenow');
              cy.press(resizeKey);
              cy.wrap($separator).should('not.have.attr', 'aria-valuenow', previousSize);
            });
        }
        cy.get(`[data-source-import-object="${sourceObjectId}"]`, {
          timeout: 20_000,
        })
          .scrollIntoView()
          .within(() => {
            cy.get('button[aria-label^="Inspect source object"]')
              .scrollIntoView()
              .should('be.visible')
              .click();
          });
        cy.get<HTMLElement>(
          '[data-source-import-catalog-scroll] [data-slot="scroll-area-viewport"]'
        ).should(($viewport) => {
          const viewport = $viewport[0]!;
          expect(
            viewport.scrollWidth,
            'catalog content fits without horizontal scrolling'
          ).to.be.at.most(viewport.clientWidth);
        });
        cy.get(`[data-source-import-object-select="${sourceObjectId}"]`, {
          timeout: 20_000,
        })
          .scrollIntoView()
          .should('be.visible');
      }
      cy.get(`[data-source-import-object="${sourceObjectId}"]`)
        .dblclick()
        .find(`[data-source-import-object-select="${sourceObjectId}"]`)
        .should('have.attr', 'data-state', 'checked');
    });
  cy.contains('[role="dialog"]', 'Selected: 1').should('be.visible');
  cy.contains('[role="dialog"]', 'Selected sources').should('be.visible');
  cy.contains('[role="dialog"]', `${databaseName}.public.source_1`).should('be.visible');

  confirmSourceMetadata(sourceObjectId);
}

function confirmSourceMetadata(sourceObjectId: string): void {
  cy.contains('[role="tab"]', 'Metadata').click();
  cy.contains('[role="dialog"]', 'order_id', { timeout: 20_000 })
    .scrollIntoView()
    .should('be.visible');
  cy.contains('[role="dialog"]', '3 rows').should('be.visible');
  cy.contains('[role="dialog"]', '32 KB').should('be.visible');
  cy.contains('[role="dialog"]', 'customer').should('be.visible');
  cy.contains('[role="dialog"]', 'amount').should('be.visible');

  cy.contains('[role="tab"]', 'Selected').click();
  cy.get(`[data-source-import-review-object="${sourceObjectId}"]`, {
    timeout: 20_000,
  })
    .scrollIntoView()
    .should('be.visible')
    .and('contain.text', '3 rows')
    .and('contain.text', '32 KB')
    .and('contain.text', '3 columns');
  cy.contains('button', 'Add sources').should('be.enabled').click();

  cy.contains('[role="dialog"]', 'Sources imported', { timeout: 60_000 }).should('be.visible');

  cy.contains('[role="dialog"]', 'Sources are registered in the left catalogue').should(
    'be.visible'
  );
  cy.contains('[role="dialog"] button', 'Done').click();
}

function waitForPlacedSource(
  id: string,
  scope: WorkspaceGraphDraftScope,
  previousIds: readonly string[],
  attempts = 40
): Cypress.Chainable<string> {
  return readLiveGraphDraft(scope).then(({ body }) => {
    const draft = (body as { record: { draft: WorkspaceGraphAuthoringDraft } }).record.draft;
    const placed = draft.nodes.find(
      (node) =>
        workspaceNodeDefinitionId(node) === id &&
        draft.nodeIds.includes(node.id) &&
        !previousIds.includes(node.id)
    );
    if (placed != null) return cy.wrap(placed.id, { log: false });
    if (attempts === 0)
      throw new Error(`Source ${id} was not durably placed in ${scope.projectId}`);
    return cy.wait(250).then(() => waitForPlacedSource(id, scope, previousIds, attempts - 1));
  });
}

/** Placement is a drag gesture; an ordinary catalogue click belongs to inspection. */
export function placeRegisteredSource(
  id: string,
  scope: WorkspaceGraphDraftScope,
  {
    position = { x: 220, y: 160 },
    dropTarget,
  }: Readonly<{
    position?: Readonly<{ x: number; y: number }>;
    dropTarget?: HTMLElement;
  }> = {}
): Cypress.Chainable<string> {
  let previousIds: string[] = [];
  cy.then(() => readLiveGraphDraft(scope)).then(({ status, body }) => {
    expect(status).to.equal(200);
    previousIds = [
      ...(body as { record: { draft: WorkspaceGraphAuthoringDraft } }).record.draft.nodeIds,
    ];
  });
  openExplorerPanel('connections');
  const selector = `[data-slot="comparison-explorer"] [data-element-id="${id}"]:visible`;
  const dataTransfer = new DataTransfer();
  cy.get(selector).should('have.attr', 'draggable', 'true').trigger('dragstart', { dataTransfer });
  cy.get('[data-testid="canvas-viewport"] .react-flow__pane').then(($pane) => {
    const bounds = $pane[0]!.getBoundingClientRect();
    cy.wrap(dropTarget ?? $pane)
      .trigger('dragover', { dataTransfer })
      .trigger('drop', {
        dataTransfer,
        clientX: bounds.left + position.x,
        clientY: bounds.top + position.y,
      });
  });
  cy.get(selector).trigger('dragend', { dataTransfer });
  return cy.then(() => waitForPlacedSource(id, scope, previousIds));
}
