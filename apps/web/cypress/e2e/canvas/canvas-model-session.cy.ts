import { canvasModelWorkspaceTabIds } from '../../../src/app/views/canvas/canvasWorkspaceTabs';
import { registerCanvasDocumentFrames } from '../../support/canvasDocumentFrames';
import { revealCanvasSourceCard } from '../../support/canvasNodeInteraction';
import { getE2eApiCalls, installE2eApiFetchStub, stubE2eJsonApi } from '../../support/e2eApiStub';
import { registerEmptyModelDeletionJourney } from '../../support/emptyModelDeletion';
import {
  assertImportedModelSaved,
  assertPrivateFirstModel,
  importFirstModelSource,
  stubFirstModelSourceImport,
} from '../../support/firstModelSourceImport';
import { registerProjectDefinitionRemoval } from '../../support/projectDefinitionRemoval';
import { registerProjectFlowRemoval } from '../../support/projectFlowRemoval';
import { registerProjectFlowVersion } from '../../support/projectFlowVersion';
import {
  connectWorkbenchProducer,
  stageWorkbenchUnary,
  visitWorkbenchCanvas,
  setWorkbenchInputsOpen,
} from '../../support/relationalWorkbench/navigation';
import {
  workbenchOperation,
  closeWorkbenchOperations,
} from '../../support/relationalWorkbench/operationMenu';
import { form, openEditor } from '../../support/relationalWorkbench/operatorEditor';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';
import { openExplorerPanel } from '../../support/workbenchExplorer';
import { E2E_PROJECT_WORKSPACE, stubShellBootstrapApis } from '../../support/workspaceSession';

const canvasNavigation = '#shell-canvas-navigation';
const projectRow = (id: string): string =>
  `[data-slot="comparison-explorer"] [data-element-id="${id}"]`;

function visitEmptyProject(): void {
  stubShellBootstrapApis({
    scopes: [
      'workspace:graph-draft:view',
      'workspace:graph-draft:save',
      'workspace:files:view',
      'workspace:source-import:view',
      'workspace:warehouse-connections:view',
    ],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: { dvt: { available: true } },
  });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubFirstModelSourceImport();
  stubE2eJsonApi('GET', '/workspace/files', []);
  visitWorkbenchCanvas('es');
}

function enterSemantic(): void {
  cy.get('[data-slot="shell-model-semantic-command"]')
    .should('have.attr', 'aria-disabled', 'false')
    .click();
}

function assertModel(id: string, name: string): void {
  cy.get(`[id="${canvasModelWorkspaceTabIds(id).tabId}"]`).should(
    'have.attr',
    'aria-selected',
    'true'
  );
  cy.get('[data-slot="canvas-model-editor"]:visible')
    .should('have.attr', 'aria-label')
    .and('include', name);
}

function selectModelFromCanvas(id: string): void {
  cy.get(canvasNavigation).click();
  cy.get(projectRow(id)).click();
  enterSemantic();
}

describe('model-session', () => {
  registerProjectFlowRemoval();
  registerProjectDefinitionRemoval();
  registerProjectFlowVersion();
  registerCanvasDocumentFrames();
  registerEmptyModelDeletionJourney();
  afterEach(() => {
    // A failed assertion must not leave this test's dirty Model blocking the next navigation.
    const discard = '[data-slot="canvas-draft-discard"]';
    const model = '[data-slot="canvas-model-editor"]:visible';
    cy.get('body').then(($body) => {
      if ($body.find(discard).length > 0) {
        cy.get(discard).should('be.enabled').click();
        cy.get(model).should('not.exist');
      } else if ($body.find(model).length > 0) {
        cy.get(canvasNavigation).click();
        cy.get('body')
          .should(($current) => {
            expect($current.find(model).length === 0 || $current.find(discard).length > 0).to.equal(
              true
            );
          })
          .then(($current) => {
            if ($current.find(discard).length > 0) cy.get(discard).should('be.enabled').click();
          });
        cy.get(model).should('not.exist');
      }
    });
  });
  it('retains the first Model privately until explicitly adding it to the project', () => {
    visitEmptyProject();

    const count = '[data-slot="canvas-explorer-model-count"]:visible';
    const draft = '[data-slot="canvas-first-model-draft"]';
    const title = '[data-slot="canvas-first-model-name"]';
    cy.get(count).should('have.text', '0');
    enterSemantic();
    cy.get(draft).should('be.visible');
    cy.get(title)
      .should('have.attr', 'placeholder', 'Modelo sin título')
      .type('Ventas provisionales');
    cy.get(canvasNavigation).click();
    cy.get(count).should('have.text', '0');
    cy.get(draft).should('not.exist');
    enterSemantic();
    cy.get(title).should('have.value', 'Ventas provisionales');
    cy.contains(draft + ' button', 'Añadir fuente').click();
    importFirstModelSource();
    cy.contains(draft + ' li', 'staged_sales_lines').should('be.visible');
    cy.get(canvasNavigation).click();
    cy.get('[data-explorer-panel="connectionsPanel"]:visible').should(
      'have.attr',
      'aria-pressed',
      'true'
    );
    cy.contains('[data-slot="canvas-explorer-sources"] button', 'staged_sales_lines').should(
      'be.visible'
    );
    openExplorerPanel('resources');
    cy.get(count).should('have.text', '0');
    enterSemantic();
    cy.contains(draft + ' li', 'staged_sales_lines').should('be.visible');
    cy.get(title).should('have.value', 'Ventas provisionales');
    assertPrivateFirstModel();
    cy.contains(draft + ' button', 'Incorporar al proyecto').click();
    cy.get('[data-slot="canvas-model-editor"]:visible')
      .should('have.attr', 'aria-label')
      .and('include', 'Ventas provisionales');
    assertImportedModelSaved().as('savedSource', { type: 'static' });
    cy.get(canvasNavigation).click();
    cy.get(count).should('have.text', '1');
    cy.on('window:before:load', installE2eApiFetchStub);
    cy.reload();
    enterSemantic();
    cy.contains('[data-slot="canvas-model-inputs"] button', 'staged_sales_lines').should(
      'be.visible'
    );
    cy.get(canvasNavigation).click();
    cy.get<string>('@savedSource').then((id) => revealCanvasSourceCard(id));
    cy.contains('.react-flow__node', 'staged_sales_lines').should('contain.text', 'Columnas (18)');
  });

  it('opens the first Model and restores the last chosen Model after route exit and reload', () => {
    stubWorkbenchScenario('generated', { includeLooseNode: true });
    const inspector = '[data-slot="canvas-node-workbench-overlay"]:visible';

    visitWorkbenchCanvas();
    enterSemantic();
    assertModel('dvt-transform-1', 'Transform 1');
    cy.get(canvasNavigation).click();
    cy.get(projectRow('dvt-transform-1')).click();
    cy.get(inspector).should('contain.text', 'Transform 1');
    enterSemantic();
    assertModel('dvt-transform-1', 'Transform 1');
    selectModelFromCanvas('orphan-transform-1');
    assertModel('orphan-transform-1', 'Orphan transform');
    const modelTabs = '[data-slot="canvas-model-main-tab"]';
    cy.get(modelTabs).should('have.length', 2);
    cy.contains(modelTabs, 'Transform 1').click();
    assertModel('dvt-transform-1', 'Transform 1');
    cy.contains(modelTabs, 'Orphan transform').click();
    assertModel('orphan-transform-1', 'Orphan transform');
    cy.get('[data-slot="shell-more-navigation"]').click();
    cy.get('[data-slot="left-navigation-link"][href="/admin"]').click();
    cy.location('pathname').should('eq', '/admin');
    cy.get(canvasNavigation).click();
    enterSemantic();
    assertModel('orphan-transform-1', 'Orphan transform');
    selectModelFromCanvas('dvt-transform-1');
    assertModel('dvt-transform-1', 'Transform 1');
    selectModelFromCanvas('orphan-transform-1');
    assertModel('orphan-transform-1', 'Orphan transform');
    cy.on('window:before:load', installE2eApiFetchStub);
    cy.reload();
    enterSemantic();
    assertModel('orphan-transform-1', 'Orphan transform');
    const models = '[data-slot="comparison-explorer"] [data-slot="canvas-explorer-models"]';
    cy.get(models)
      .find('[data-element-id="orphan-transform-1"]')
      .should('have.attr', 'aria-pressed', 'true');
    const search =
      '[data-slot="comparison-explorer"] [data-slot="canvas-explorer-catalogue-search"]';
    cy.get(search).type('Transform 1');
    cy.get(models).find('[data-element-id="orphan-transform-1"]').should('not.exist');
    cy.get(models).find('[data-element-id="dvt-transform-1"]').click();
    assertModel('dvt-transform-1', 'Transform 1');
    cy.get(search).clear();
    cy.get(models).find('[data-element-id="orphan-transform-1"]').click();
    assertModel('orphan-transform-1', 'Orphan transform');
    cy.get('[data-slot="canvas-workspace-tab"]').click();
    cy.get('[data-slot="shell-model-semantic-command"]').should(
      'have.attr',
      'aria-pressed',
      'false'
    );
    openExplorerPanel('connections');
    cy.get(projectRow('source-1')).should('be.visible').click();
    cy.get(inspector).should('contain.text', 'Source 1');
    enterSemantic();
    assertModel('orphan-transform-1', 'Orphan transform');
    openExplorerPanel('connections');
    cy.get(projectRow('source-1'))
      .should('be.visible')
      .and('not.have.attr', 'draggable', 'true')
      .click();
    cy.get(inspector).should('contain.text', 'Source 1');
    enterSemantic();
    assertModel('orphan-transform-1', 'Orphan transform');
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
  });
  it('keeps editing or applies local composition changes before closing the Model', () => {
    openEditor();
    cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').should('be.visible');
    let initialWrites = 0;
    cy.then(() => {
      initialWrites = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      expect(initialWrites, 'opening a hydrated Model is read-only').to.equal(0);
    });
    stageWorkbenchUnary({
      operation: 'aggregate',
      producer: '[data-operator="join"]',
      disconnectOutput: true,
    });
    cy.get(form).find('button[type="submit"]').click();
    cy.get('[data-operator="aggregate"]').closest('li').as('aggregate');
    connectWorkbenchProducer({
      producer: '@aggregate',
      consumer: '[data-slot="canvas-relational-output-input-port"]',
      port: null,
    });
    cy.get('[data-operator="aggregate"]').should('have.length', 1);

    cy.get('[data-slot="canvas-model-tab-close"]').click();
    cy.get('[role="alertdialog"]').should('be.visible');
    cy.contains('[role="alertdialog"] button', 'Keep editing').click();
    cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
    cy.get('[data-operator="aggregate"]').should('have.length', 1);

    cy.get('[data-slot="canvas-model-tab-close"]').click();
    cy.contains('[role="alertdialog"] button', 'Save and continue')
      .should(($button) => {
        const button = $button[0]!;
        const document = button.ownerDocument;
        const bounds = button.getBoundingClientRect();
        const hit = document.elementFromPoint(
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2
        );
        const layers = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-slot="alert-dialog-overlay"], [data-slot="alert-dialog-content"]'
          )
        ).map((element) => ({
          slot: element.dataset.slot,
          id: element.id,
          state: element.dataset.state,
          ariaHidden: element.getAttribute('aria-hidden'),
          pointerEvents: getComputedStyle(element).pointerEvents,
          zIndex: getComputedStyle(element).zIndex,
          parent: element.parentElement?.dataset.slot ?? element.parentElement?.tagName,
        }));
        expect(
          hit === button || button.contains(hit),
          `Modal hit test: ${JSON.stringify({ layers, modelEditors: document.querySelectorAll('[data-slot="canvas-model-editor"]').length, hit: hit?.outerHTML.slice(0, 300) })}`
        ).to.equal(true);
      })
      .click();
    cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
    cy.get('[data-slot="canvas-model-main-tab"]').should('not.exist');
    cy.wrap(null).should(() =>
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(initialWrites + 1)
    );
  });
  it('discards local composition changes before closing the Model', () => {
    openEditor();
    cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').should('be.visible');
    let initialWrites = 0;
    cy.then(() => {
      initialWrites = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      expect(initialWrites, 'opening a hydrated Model is read-only').to.equal(0);
    });
    stageWorkbenchUnary({
      operation: 'aggregate',
      producer: '[data-operator="join"]',
      disconnectOutput: true,
    });
    cy.get(form).find('button[type="submit"]').click();
    cy.get('[data-operator="aggregate"]').closest('li').as('aggregate');
    connectWorkbenchProducer({
      producer: '@aggregate',
      consumer: '[data-slot="canvas-relational-output-input-port"]',
      port: null,
    });
    cy.get('[data-operator="aggregate"]').should('have.length', 1);

    cy.get('[data-slot="canvas-model-tab-close"]').click();
    cy.get('[role="alertdialog"]').should('be.visible');
    cy.contains('[role="alertdialog"] button', 'Discard changes').click();
    cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
    cy.get('[data-slot="canvas-model-main-tab"]').should('not.exist');
    cy.then(() =>
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(initialWrites)
    );
  });
  it('does not enable mutations for a read-only model', () => {
    openEditor(false, true);
    workbenchOperation('aggregate').should('have.attr', 'aria-disabled', 'true');
    closeWorkbenchOperations();
    workbenchOperation('window').should('have.attr', 'aria-disabled', 'true');
    closeWorkbenchOperations();
    cy.get('[data-slot="canvas-relational-tree-apply"]').should('not.exist');
    cy.get('[data-operator="join"]').click();
    cy.get('[data-slot="canvas-relational-tree-inline-editor"]:visible').then(($editor) => {
      const properties = $editor[0]!.getBoundingClientRect();
      const dock = $editor.closest('[data-slot="canvas-model-inspector-dock"]');
      const panel = dock[0]!.getBoundingClientRect();
      const inputs = dock.find('[data-slot="canvas-model-inputs"]')[0]!.getBoundingClientRect();
      expect(properties.top).to.be.at.least(inputs.bottom - 1);
      expect(properties.left).to.be.closeTo(panel.left, 2);
      expect(dock.find('[data-slot="source-occurrence-add"]')).to.have.length(0);
      cy.get('[data-slot="canvas-relational-tree-viewport"]').should(($viewport) => {
        const tree = $viewport[0]!.getBoundingClientRect();
        expect(properties.left).to.be.at.least(tree.right - 1);
        expect(Math.abs(panel.top - tree.top)).to.be.lessThan(2);
        expect(Math.abs(panel.bottom - tree.bottom)).to.be.lessThan(2);
      });
    });
    setWorkbenchInputsOpen(true);
    cy.get('[data-slot="canvas-relational-tree-source"]').should('have.attr', 'draggable', 'false');
    setWorkbenchInputsOpen(false);
    cy.get('[data-slot="canvas-model-tab-close"]').click();
    cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
    cy.get('[data-slot="canvas-model-main-tab"]').should('not.exist');
    cy.get('[data-slot="canvas-workspace-tab"]').should('have.attr', 'aria-selected', 'true');
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
  });
});
