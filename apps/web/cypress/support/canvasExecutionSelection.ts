/**
 * Owned concern: provide the governed Cypress interaction seam for Canvas
 * selection and native button clicks used by selected-closure proof lanes.
 * @baseline GH-3610: a styled node can still lie outside the visible Canvas viewport.
 * @decision Use public Fit and focus before an unforced node context gesture.
 * @consequence Selection evidence retains actionability and restores focus to its real opener.
 * @version 1.0.1
 */
import type {
  CanvasContextMenuCanvasAction,
  CanvasContextMenuCatalogAction,
} from '../../src/app/views/canvas/canvasInteractionCommandSurface';

import { openCanvasNodeOperations } from './canvasNodeInteraction';
export { getVisibleCanvasNode, openCanvasNodeOperations } from './canvasNodeInteraction';

type CanvasMenuLabel = string | RegExp;

export function clickButtonNatively(label: string): void {
  cy.contains('button', label)
    .should('be.enabled')
    .then(($button) => {
      ($button.get(0) as HTMLButtonElement).click();
    });
}

export function openCanvasContextMenuAt(x = 96, y = 220): void {
  cy.get('body').type('{esc}', { force: true });
  cy.get('.react-flow__pane', { timeout: 20_000 }).should('be.visible').rightclick(x, y, {
    force: true,
  });
  cy.get('[data-slot="canvas-context-menu"]').should('be.visible');
}

export function clickCanvasContextMenuItem(label: CanvasMenuLabel): void {
  cy.contains(
    '[data-slot="canvas-context-menu"] [role="menuitem"], [data-slot="canvas-node-context-menu"] [role="menuitem"]',
    label
  )
    .should('be.visible')
    .should(($item) => {
      expect($item.attr('data-disabled')).to.be.undefined;
    })
    .click();
}

export function clickCanvasContextMenuAction(
  action: CanvasContextMenuCanvasAction['action']
): void {
  cy.get(`[data-slot="canvas-context-menu"] [data-menu-action="${action}"]`)
    .should('be.visible')
    .should(($item) => {
      expect($item.attr('data-disabled')).to.be.undefined;
    })
    .then(($item) => {
      ($item.get(0) as HTMLElement).click();
    });
}

export function clickCanvasAddCatalogAction(
  action: CanvasContextMenuCatalogAction['action'],
  registrationKind?: string
): void {
  const selector = registrationKind
    ? `[data-slot="canvas-context-menu-add-catalog-item"][data-menu-action="${action}"][data-registration-kind="${registrationKind}"]`
    : `[data-slot="canvas-context-menu-add-catalog-item"][data-menu-action="${action}"]`;

  cy.get(selector).scrollIntoView().should('be.visible');
  cy.get(selector)
    .filter(':visible')
    .then(($item) => {
      const item = $item.get(0) as HTMLButtonElement;
      expect(item.disabled).to.equal(false);
      item.click();
    });
}

export function revealOperationalDrawer(): void {
  cy.get('body').then(($body) => {
    if ($body.find('[data-slot="bottom-operational-drawer-tab"]').length > 0) {
      return;
    }

    cy.get('[data-slot="shell-menu-trigger"]').should('be.visible').click();
    cy.contains('[role="menuitemcheckbox"]', /^(Operations|Operaciones)$/)
      .should('be.visible')
      .then(($item) => {
        if ($item.attr('aria-checked') !== 'true') {
          ($item.get(0) as HTMLElement).click();
          return;
        }

        cy.get('body').type('{esc}', { force: true });
      });
  });

  cy.get('[role="menu"]', { timeout: 20_000 }).should('not.exist');
  cy.get('[data-slot="bottom-operational-drawer-tab"]', { timeout: 20_000 }).should('be.visible');
}

export function clickPreviewExecutionPlan(): void {
  cy.get('[data-slot="shell-preview-command"]').should('be.visible').and('be.enabled').click();
}

export function expectPreviewExecutionPlanUnavailableFromCanvasContextMenu(): void {
  openCanvasContextMenuAt();
  cy.get('[data-slot="canvas-context-menu"]').should(
    'not.contain.text',
    'Prepare execution preview'
  );
  cy.get('[data-slot="canvas-context-menu"]').should('not.contain.text', 'Preparar vista previa');
  cy.get('[data-slot="canvas-context-menu"]').should('not.contain.text', 'Preview execution plan');
  cy.get('[data-slot="canvas-context-menu"]').should('not.contain.text', 'Previsualizar plan');
  cy.get('body').type('{esc}', { force: true });
}

export function selectCanvasClosure(nodeNames: string[]): void {
  for (const nodeName of nodeNames) {
    openCanvasNodeOperations(nodeName);
    cy.get('[data-slot="canvas-node-context-menu"]').then(($menu) => {
      if ($menu.text().includes('Select for execution')) {
        cy.contains('[data-slot="canvas-node-context-menu-item"]', 'Select for execution').click();
        return;
      }

      if ($menu.text().includes('Select node')) {
        cy.contains('[data-slot="canvas-node-context-menu-item"]', 'Select node').click();
        return;
      }

      cy.get('body').type('{esc}');
    });
  }
}
