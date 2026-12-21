/**
 * Owned concern: navigate Canvas Properties and connect the semantic editor through user gestures.
 * @baseline GH-2524-LIVE-V1-CONSUMERS: prove current authoring before protected execution.
 * @decision Assert card geometry before gestures so a clipped model fails the journey.
 * @consequence No alternate editor, persistence or drag semantics live in a proof.
 * @version 1.0.1
 */
import { resolveCanvasSemanticEditorCopy } from '../../../src/app/views/canvas/canvasSemanticEditorCopy';
import { resolveCanvasViewCopy } from '../../../src/app/views/canvas/copy';
import { openCanvasNodeOperations } from '../canvasExecutionSelection';
import { getE2eApiCalls, waitForE2eApiCall } from '../e2eApiStub';
import { assertModelDraftIsDurable } from '../modelPersistence';
import { visitWithE2eWorkspaceSession } from '../workspaceSession';

import { workbenchOperation } from './operationMenu';
import { hoverWorkbenchCard, panWorkbenchViewport } from './pointer';

/** Reveal through keyboard focus and native background pan, preserving pending inspectors. */
export function revealWorkbenchCard(selector: string): void {
  cy.get(selector)
    .first()
    .then(($card) => {
      const focusable = 'button, input, select, textarea, [tabindex="0"], a[href]';
      const target = $card.is(focusable) ? $card : $card.find(focusable).first();
      expect(target.length, 'existing keyboard target on the card').to.equal(1);
      cy.wrap(target).focus();
      cy.press(Cypress.Keyboard.Keys.TAB);
      cy.wrap(target).focus().should('be.visible');
      // Focus reveals on the next frame; visibility alone can race the caller's drag baseline.
      cy.window({ log: false }).then(
        (window) =>
          new Cypress.Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
      );
    });
  cy.get(selector)
    .first()
    .then(($target) => {
      const target = $target[0]!;
      const bounds = target.getBoundingClientRect();
      const x = bounds.left + bounds.width / 2;
      const y = bounds.top + bounds.height / 2;
      const hit = target.ownerDocument.elementFromPoint(x, y);
      if (hit != null && target.contains(hit)) return;
      const viewport =
        '[data-slot="canvas-relational-tree-draft-viewport"], [data-slot="canvas-relational-tree-viewport"]';
      cy.get(viewport).then(($viewport) => {
        const frame = $viewport[0]!.getBoundingClientRect();
        panWorkbenchViewport(
          viewport,
          frame.left + frame.width / 2 - x,
          frame.top + frame.height / 2 - y
        );
      });
    });
  cy.get(selector)
    .first()
    .should(($target) => {
      const target = $target[0]!;
      const { left, top, width, height } = target.getBoundingClientRect();
      const hit = target.ownerDocument.elementFromPoint(left + width / 2, top + height / 2);
      expect(
        hit != null && target.contains(hit),
        'revealed card center receives the gesture'
      ).to.equal(true);
    });
}

export function visitWorkbenchCanvas(language: 'en' | 'es' = 'en'): void {
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language }, version: 0 })
      );
    },
  });
  waitForE2eApiCall('/workspace/graph/draft', 'GET');
  // A recorded GET is not a completed bootstrap; never send gestures through its covering screen.
  cy.get('#app-loading-screen').should('not.exist');
}

/** An editor journey must start on a reachable card, without correcting its camera. */
export function expectWorkbenchCardInFrame(nodeId: string): void {
  cy.get(`.react-flow__node[data-id="${nodeId}"] [data-slot="graph-node-card-title"]`).should(
    ($title) => {
      const title = $title[0]!;
      const graph = title.closest('.react-flow')!;
      const box = title.getBoundingClientRect();
      const frame = graph.getBoundingClientRect();
      expect(box.width, nodeId + ' title width').to.be.greaterThan(0);
      expect(box.left, nodeId + ' left').to.be.at.least(frame.left);
      expect(box.right, nodeId + ' right').to.be.at.most(frame.right);
      expect(box.top, nodeId + ' top').to.be.at.least(frame.top);
      expect(box.bottom, nodeId + ' bottom').to.be.at.most(frame.bottom);
    }
  );
}

export function openWorkbenchModel(nodeId = 'join-transform'): void {
  expectWorkbenchCardInFrame(nodeId);
  cy.get(`.react-flow__node[data-id="${nodeId}"] [data-slot="graph-node-card-title"]`)
    .should('be.visible')
    .dblclick({ scrollBehavior: false });
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
}

/** Enter the visible owning inspector's Edit mode without toggling an active edit. */
export function editWorkbenchInspector(inspectorSelector: string): void {
  const control = '[data-slot="canvas-relational-edit"]';
  cy.get(inspectorSelector)
    .filter(':visible')
    .should('have.length', 1)
    .find(control)
    .should('have.length', 1)
    .and('be.visible')
    .and('be.enabled')
    .should(($edit) => {
      const copy = resolveCanvasSemanticEditorCopy($edit[0]!.ownerDocument.documentElement.lang);
      expect($edit.text(), 'inspector edit action').to.equal(copy.edit);
      expect($edit.attr('aria-pressed'), 'explicit inspector Edit mode').to.be.oneOf([
        'true',
        'false',
      ]);
    })
    .then(($edit) => {
      if ($edit.attr('aria-pressed') === 'false') {
        cy.get(inspectorSelector)
          .filter(':visible')
          .should('have.length', 1)
          .find(control)
          .should('have.attr', 'aria-pressed', 'false')
          .click();
      }
    });
  cy.get(inspectorSelector)
    .filter(':visible')
    .should('have.length', 1)
    .find(control)
    .should('have.attr', 'aria-pressed', 'true');
}

/** Properties is a contextual action; Model double-click belongs to the semantic editor. */
export function openWorkbenchProperties(nodeId: string): void {
  const node = `.react-flow__node[data-id="${nodeId}"]`;
  // The icon owns identity selection; use the shared title gesture for node commands.
  openCanvasNodeOperations(nodeId);
  cy.document().then((document) => {
    cy.contains(
      '[data-slot="canvas-node-context-menu-item"]',
      resolveCanvasViewCopy(document.documentElement.lang).canvasNodeContextPropertiesLabel
    ).click();
  });
  cy.get('[data-slot="canvas-node-context-menu"]').should('not.exist');
  cy.get('body').should('not.have.css', 'pointer-events', 'none');
  // Source identity owns focus; a normal title delegates focus to its card shell.
  cy.get(node)
    .find<HTMLElement>(
      '[data-slot="graph-node-card-title"], [data-slot="graph-node-source-identity-trigger"]'
    )
    .should('have.length', 1)
    .closest<HTMLElement>('[tabindex="0"]')
    .should('have.length', 1)
    .and('be.focused');
  cy.get('[data-slot="canvas-node-workbench-overlay"]', { timeout: 20_000 }).should('be.visible');
}

/** Close each saved Model through the public tab controls, then require a fresh Canvas GET. */
export function revisitWorkbenchCanvas(navigate: () => void = visitWorkbenchCanvas): void {
  cy.get('body').then(($body) => {
    const tabs = $body.find('[data-slot="canvas-model-main-tab"]').toArray();
    for (const tab of tabs) {
      const selector = `[id="${tab.id}"]`;
      cy.get(selector).click().should('have.attr', 'aria-selected', 'true');
      assertModelDraftIsDurable();
      cy.get(selector).focus();
      cy.press(Cypress.Keyboard.Keys.DELETE);
      // A genuine unsaved transaction must still block closing this tab.
      cy.get(selector).should('not.exist');
    }
    cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
  });
  cy.then(() => {
    const previous = getE2eApiCalls('/workspace/graph/draft', 'GET').length;
    navigate();
    cy.get('body', { timeout: 20_000 }).should(($body) => {
      const failure = $body.find('#app-loading-screen[data-state="error"] #app-loading-detail');
      expect(failure.length, `Canvas startup failed: ${failure.text()}`).to.equal(0);
      expect(getE2eApiCalls('/workspace/graph/draft', 'GET').length).to.be.greaterThan(previous);
      expect($body.find('#app-loading-screen'), 'Canvas startup finished').to.have.length(0);
    });
  });
}

function expectPointerAccess(card: HTMLElement): void {
  const bounds = card.getBoundingClientRect();
  const target = card.ownerDocument.elementFromPoint(
    bounds.left + bounds.width / 2,
    bounds.top + bounds.height / 2
  );
  expect(card.contains(target), 'card receives pointer at center').to.be.true;
}

function checkSampleButton($action: JQuery<HTMLElement>): void {
  const action = $action[0]!;
  const bounds = action.getBoundingClientRect();
  const surface = action.closest('.react-flow')!.getBoundingClientRect();
  expect(bounds.left, 'sample left').to.be.at.least(surface.left);
  expect(bounds.right, 'sample right').to.be.at.most(surface.right);
  expect(bounds.top, 'sample top').to.be.at.least(surface.top);
  expect(bounds.bottom, 'sample bottom').to.be.at.most(surface.bottom);
  expectPointerAccess(action);
}

/** Request the model sample through the existing card action, not editor navigation. */
export function previewWorkbenchModel(nodeId = 'join-transform'): void {
  cy.get('[data-slot="canvas-workspace-tab"]').click();
  expectWorkbenchCardInFrame(nodeId);
  const card = `.react-flow__node[data-id="${nodeId}"] [data-slot="canvas-node-shell"]`;
  cy.get(card).should(($shell) => expectPointerAccess($shell[0]!));
  hoverWorkbenchCard(card);
  cy.get(`.react-flow__node[data-id="${nodeId}"] [data-slot="canvas-node-execute"]`)
    .should('be.visible')
    .should(checkSampleButton)
    .click({ scrollBehavior: false });
  cy.get(`[data-slot="bottom-operational-drawer-tab"][data-tab="data:${nodeId}"]`).should(
    'have.attr',
    'aria-selected',
    'true'
  );
}

export function dragWorkbenchSource(
  sourceLabel: string,
  dropOffset?: Readonly<{ x: number; y: number }>
): void {
  setWorkbenchInputsOpen(true);
  cy.window().then((window) => {
    const dataTransfer = new window.DataTransfer();
    cy.contains('[data-slot="canvas-relational-tree-source"]', sourceLabel).trigger('dragstart', {
      dataTransfer,
    });
    cy.get(
      '[data-slot="canvas-relational-tree-draft-viewport"], [data-slot="canvas-relational-tree-viewport"]'
    )
      .should('be.visible')
      .then(($viewport) => {
        const bounds = $viewport[0]!.getBoundingClientRect();
        const position =
          dropOffset == null
            ? {}
            : { clientX: bounds.left + dropOffset.x, clientY: bounds.top + dropOffset.y };
        cy.wrap($viewport)
          .trigger('dragover', { dataTransfer, ...position })
          .trigger('drop', { dataTransfer, ...position });
      });
  });
  setWorkbenchInputsOpen(false);
}

export function setWorkbenchInputsOpen(open: boolean): void {
  const trigger = '[data-slot="canvas-model-inputs"] button[aria-expanded]:visible';
  cy.get(trigger).then(($trigger) => {
    if ($trigger.attr('aria-expanded') !== String(open)) cy.wrap($trigger).click();
  });
  cy.get(trigger).should('have.attr', 'aria-expanded', String(open));
}

/** Connect an explicit producer output to one operation Input or the passive terminal. */
export function connectWorkbenchProducer({
  producer,
  consumer,
  port = 0,
}: Readonly<{ producer: string; consumer: string; port?: number | null }>): void {
  cy.window().then((window) => {
    const dataTransfer = new window.DataTransfer();
    cy.get(producer)
      .find('[data-slot="canvas-relational-output-port"]')
      .as('workbenchProducerPort');
    revealWorkbenchCard('@workbenchProducerPort');
    cy.get('@workbenchProducerPort').trigger('dragstart', { dataTransfer });
    const target =
      port == null
        ? cy.get(consumer)
        : cy.get(consumer).find('[data-slot="canvas-relational-input-port"]').eq(port);
    target.as('workbenchConsumerPort');
    revealWorkbenchCard('@workbenchConsumerPort');
    cy.get('@workbenchConsumerPort')
      .trigger('dragover', { dataTransfer })
      .trigger('drop', { dataTransfer });
  });
}

/** Stage a unary operation and explicitly connect its primary input. */
export function stageWorkbenchUnary({
  operation,
  producer,
  disconnectOutput = false,
}: Readonly<{ operation: string; producer: string; disconnectOutput?: boolean }>): void {
  const staged = `[data-pending-operation="true"] [data-operator="${operation}"]`;
  workbenchOperation(operation).should('have.attr', 'aria-disabled', 'false').click();
  cy.get(staged).should('exist').closest('li').as('stagedUnaryTarget');
  if (disconnectOutput) {
    cy.get('[data-slot="canvas-relational-output-input-port"]').focus().type('{del}');
    cy.get('[data-slot="canvas-relational-output-input-port"]').should(
      'not.have.attr',
      'data-connected'
    );
  }
  cy.get(producer).last().closest('li').as('stagedUnaryProducer');
  connectWorkbenchProducer({ producer: '@stagedUnaryProducer', consumer: '@stagedUnaryTarget' });
  cy.get(staged)
    .closest('li')
    .find('[data-slot="canvas-relational-input-port"]')
    .should('have.attr', 'data-connected', 'true');
}
