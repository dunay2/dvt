/** Perform the public SQL-to-Flow gestures; receipts are checked by analyticalWorksheetProof. */
import {
  WorksheetCanvasModelProposalSchema,
  type ValidWorksheetCanvasModelProposal,
} from '@dvt/contracts';

import type { WorksheetCase } from './analyticalWorksheetExamples';
import {
  checkFullProjection,
  checkSample,
  readOriginal,
  readPersisted,
  readProposal,
  type SavedCase,
} from './analyticalWorksheetProof';
import { replaceNativeEditorText } from './nativeKeyboard';
import { createEmptyPostgresFlow, openLivePostgresImport } from './postgresPublicationInputs';
import { openWorkbenchProperties, previewWorkbenchModel } from './relationalWorkbench/navigation';

export function openWorksheetProject(label: string): Cypress.Chainable<string> {
  createEmptyPostgresFlow(label);
  return openLivePostgresImport().then((id) => {
    cy.contains('[role="dialog"] button', /^Cancel$/).click();
    cy.get('[role="dialog"]').should('not.exist');
    cy.intercept('POST', '**/workspace/sql/executions?*').as('worksheetQuery');
    cy.intercept('POST', '**/workspace/graph/canvases/*/sql-model-proposal*').as(
      'worksheetProposal'
    );
    return cy.wrap(id, { log: false });
  });
}

// Deliver one paste. Typing line breaks instead would ask Monaco to indent and close parentheses.
function pasteQuery(sql: string): void {
  const editor = '[data-slot="sql-worksheet-editor"] .monaco-editor:visible';
  replaceNativeEditorText(editor, '');
  cy.window().then((window) => {
    const clipboardData = new window.DataTransfer();
    clipboardData.setData('text/plain', sql);
    cy.get(editor)
      .find('textarea.inputarea')
      .should('be.focused')
      .then((input) => {
        input[0]!.dispatchEvent(
          new window.ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })
        );
      });
  });
}

function executeOriginal(example: WorksheetCase, connectionId: string): void {
  cy.get('[data-slot="left-navigation-rail"] [href="/sql"]').click();
  cy.get('[data-slot="sql-worksheet-connection"] select:visible', { timeout: 30000 }).select(
    connectionId
  );
  pasteQuery(example.sql);
  cy.get('button[aria-label="Run query"]:visible').should('be.enabled').click();
}

function prepareExample(example: WorksheetCase): void {
  cy.get('button[aria-label="Convert to model"]:visible').should('be.enabled').click();
  cy.get('[role="dialog"]').within(() => {
    cy.contains('label', 'Active Flow').find('input').check();
    cy.contains('label', 'Model name')
      .find('input')
      .clear()
      .type('sales_' + example.id);
    cy.contains('button', 'Prepare Flow Model').click();
  });
}

function confirmAndOpen(proposal: ValidWorksheetCanvasModelProposal): void {
  cy.contains('[role="dialog"] button', 'Confirm Flow Model').should('be.enabled').click();
  cy.wait('@worksheetProposal', { timeout: 30000 }).then(({ request, response }) => {
    expect(request.body.verifyContextSha256).to.equal(proposal.contextSha256);
    expect(WorksheetCanvasModelProposalSchema.parse(response?.body).status).to.equal('current');
  });
  cy.contains('[role="status"]', 'Created Flow Model', { timeout: 30000 }).should(
    'contain.text',
    proposal.name
  );
  cy.contains('a', 'Open model').click();
  cy.get('[data-slot="canvas-model-editor"]', { timeout: 30000 })
    .should('have.attr', 'aria-label')
    .and('contain', proposal.name);
  cy.contains('[data-slot="tooltip-content"]:visible', 'Convert to model').should('not.exist');
}

function inspectSavedCase(saved: SavedCase): void {
  const { modelId } = saved.proposal;
  cy.intercept('GET', '**/transforms/' + modelId + '/data-sample?*').as('worksheetSample');
  cy.intercept('GET', '**/transforms/' + modelId + '/sql?*').as('worksheetSql');
  previewWorkbenchModel(modelId);
  cy.wait('@worksheetSample', { timeout: 30000 }).then(({ response }) =>
    checkSample(saved, response?.body)
  );
  cy.location('search').should('not.include', 'fromWorksheet');
  openWorkbenchProperties(modelId);
  cy.get('[data-slot="canvas-node-workbench-tab-code"]').click();
  cy.wait('@worksheetSql', { timeout: 30000 }).then(({ response }) =>
    checkFullProjection(saved, response?.body)
  );
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
}

export function inspectReloadedModel(
  saved: SavedCase,
  inspect: 'reload' | ((saved: SavedCase) => void)
): void {
  cy.reload();
  cy.get('[data-slot="canvas-model-editor"]', { timeout: 30000 })
    .should('have.attr', 'aria-label')
    .and('contain', saved.proposal.name);
  if (typeof inspect === 'function') inspect(saved);
}

export function createWorksheetModel(
  example: WorksheetCase,
  connectionId: string,
  checkRows: ((rows: SavedCase['original']['rows']) => void) | undefined,
  onSaved: (saved: SavedCase) => void
): void {
  cy.log(example.id);
  executeOriginal(example, connectionId);
  readOriginal(example, connectionId).then((original) => {
    checkRows?.(original.rows);
    prepareExample(example);
    readProposal(example, original).then((proposal) => {
      expect(proposal.connectionRef.connectionId).to.equal(connectionId);
      confirmAndOpen(proposal);
      readPersisted(example.id, proposal, original).then(onSaved);
    });
  });
}

export function proveWorksheetExample(
  example: WorksheetCase,
  connectionId: string,
  checkRows?: (rows: SavedCase['original']['rows']) => void,
  reopen?: 'reload' | ((saved: SavedCase) => void)
): void {
  createWorksheetModel(example, connectionId, checkRows, (saved) => {
    if (reopen) inspectReloadedModel(saved, reopen);
    inspectSavedCase(saved);
  });
}
