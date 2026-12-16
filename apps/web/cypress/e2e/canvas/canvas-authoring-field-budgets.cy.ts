/**
 * Owned concern: prove Canvas authoring field budgets through current Properties controls.
 * @baseline GH-3578: invalid drafts remain visible and cannot reach persistence.
 * @decision Retain IME, locale, name and PostgreSQL identifier negatives on the real UI.
 * @consequence Corrected values must survive the stateful save and reopen boundary.
 * @version 1.0.0
 */
import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import { revealCanvasSourceCard } from '../../support/canvasNodeInteraction';
import { getE2eApiCalls, stubE2eJsonApi, waitForE2eApiCall } from '../../support/e2eApiStub';
import {
  openWorkbenchProperties,
  visitWorkbenchCanvas,
  revisitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { E2E_PROJECT_WORKSPACE, stubShellBootstrapApis } from '../../support/workspaceSession';

type CanvasDraftSaveRequestBody = {
  draft: {
    nodes: Array<{
      id: string;
      name: string;
      metadata?: { config?: { alias?: string; schema?: string } };
    }>;
  };
};

function stubRuntimeCapabilities(): void {
  stubShellBootstrapApis({
    scopes: ['workspace:graph-draft:view', 'workspace:graph-draft:save', 'run:start'],
  });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: {
      dbt: { available: true },
      dvt: { available: true },
    },
  });
  stubE2eJsonApi('GET', '/workspace/warehouse/connections', []);
}

function visitReadyCanvas(): void {
  visitWorkbenchCanvas();
  waitForE2eApiCall('/healthz', 'GET');
  waitForE2eApiCall('/capabilities', 'GET');
  cy.get('.react-flow__controls-fitview').click();
}

function checkComposedName(): void {
  const composed = 'Órdenes 😀';
  cy.get('input[name="node-name"]')
    .then(($input) => {
      const input = $input[0] as HTMLInputElement;
      const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      valueSetter?.call(input, composed);
      input.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          data: composed,
          inputType: 'insertCompositionText',
          isComposing: true,
        })
      );
      input.dispatchEvent(
        new CompositionEvent('compositionend', { bubbles: true, data: composed })
      );
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: composed }));
    })
    .should('have.value', composed)
    .and('not.have.attr', 'aria-invalid');
}

function correctOversizedName(): void {
  const oversized = 'x'.repeat(257);
  cy.get('input[name="node-name"]')
    .then(($input) => {
      const input = $input[0] as HTMLInputElement;
      const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      valueSetter?.call(input, oversized);
      input.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          data: oversized,
          inputType: 'insertFromPaste',
        })
      );
    })
    .should('have.value', oversized)
    .and('have.attr', 'aria-invalid', 'true');
  cy.contains('Node name is too long.').should('be.visible');
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Apply$/).should('be.disabled');
  cy.wrap(null).should(() => {
    const persistedOversizedName = getE2eApiCalls('/workspace/graph/draft', 'PUT')
      .map((call) => call.body as CanvasDraftSaveRequestBody)
      .some((body) =>
        body.draft.nodes.some(
          (candidate) => candidate.id === 'dvt-transform-1' && candidate.name === oversized
        )
      );
    expect(persistedOversizedName, 'oversized name was not persisted').to.equal(false);
  });

  cy.get('[data-slot="shell-menu-trigger"]').click();
  cy.get('[data-slot="shell-language-option-es"]').click();
  cy.get('html').should('have.attr', 'lang', 'es');
  cy.get('input[name="node-name"]').should('have.value', oversized);
  cy.contains('El nombre del nodo es demasiado largo.').should('be.visible');
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Aplicar$/).should(
    'be.disabled'
  );

  cy.get('[data-slot="shell-menu-trigger"]').click();
  cy.get('[data-slot="shell-language-option-en"]').click();
  cy.get('html').should('have.attr', 'lang', 'en');

  cy.get('input[name="node-name"]').clear().type('Orders 2026');
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Apply$/).click();
  cy.wrap(null).should(() => {
    const savedNode = getE2eApiCalls('/workspace/graph/draft', 'PUT')
      .map((call) => call.body as CanvasDraftSaveRequestBody)
      .map((body) => body.draft.nodes.find((candidate) => candidate.id === 'dvt-transform-1'))
      .find((node) => node?.name === 'Orders 2026');
    expect(savedNode, 'saved corrected name').to.not.be.undefined;
  });
}

function correctIdentifier(field: 'alias' | 'schema'): void {
  const source = field === 'alias';
  const id = source ? 'source-1' : 'sink-1';
  const input = source ? 'input[name=dvt-source-alias]' : 'input[name=dvt-sink-schema]';
  const value = source ? 'orders_source' : 'marts';
  const corrected = value + '_v2';
  if (source) revealCanvasSourceCard(id);
  else cy.get('.react-flow__controls-fitview').click();
  openWorkbenchProperties(id);
  if (!source) cy.get('[data-slot=canvas-node-workbench-tab-sink]').click();
  const invalid = ' ' + value + ' ';
  cy.get(input).clear();
  cy.get(input)
    .should('have.value', '')
    .type(invalid)
    .should('have.value', invalid)
    .and('have.attr', 'aria-invalid', 'true');
  cy.contains('PostgreSQL identifiers cannot start or end with whitespace.').should('be.visible');
  cy.contains('[data-slot=canvas-node-workbench-panel] button', /^Apply$/).should('be.disabled');
  cy.get(input).clear();
  cy.get(input).should('have.value', '').type(corrected);
  cy.contains('[data-slot=canvas-node-workbench-panel] button', /^Apply$/).click();
  cy.wrap(null).should(() => {
    const saved = getE2eApiCalls('/workspace/graph/draft', 'PUT')
      .map((call) => call.body as CanvasDraftSaveRequestBody)
      .some((body) =>
        body.draft.nodes.some(
          (node) => node.id === id && node.metadata?.config?.[field] === corrected
        )
      );
    expect(saved, 'corrected ' + field + ' persisted').to.equal(true);
  });
  cy.get('[data-slot=canvas-node-workbench-close]').click();
}

describe('Canvas authoring field budgets', () => {
  beforeEach(() => {
    stubRuntimeCapabilities();
  });

  it('retains an oversized name, blocks persistence, and saves the corrected value', () => {
    stubStatefulCanvasDraftAuthoring({
      authoringGenerated: true,
      title: 'Bounded authoring fields',
    });

    visitReadyCanvas();

    openWorkbenchProperties('dvt-transform-1');

    checkComposedName();
    correctOversizedName();
    cy.get('[data-slot="canvas-node-workbench-close"]').click();
    revisitWorkbenchCanvas(visitReadyCanvas);
    openWorkbenchProperties('dvt-transform-1');
    cy.get('input[name="node-name"]').should('have.value', 'Orders 2026');
    cy.get('[data-slot=canvas-node-workbench-close]').click();

    correctIdentifier('alias');
    correctIdentifier('schema');

    revisitWorkbenchCanvas(visitReadyCanvas);
    revealCanvasSourceCard('source-1');
    openWorkbenchProperties('source-1');
    cy.get('input[name=dvt-source-alias]').should('have.value', 'orders_source_v2');
    cy.get('[data-slot=canvas-node-workbench-close]').click();
    cy.get('.react-flow__controls-fitview').click();
    openWorkbenchProperties('sink-1');
    cy.get('[data-slot=canvas-node-workbench-tab-sink]').click();
    cy.get('input[name=dvt-sink-schema]').should('have.value', 'marts_v2');
  });
});
