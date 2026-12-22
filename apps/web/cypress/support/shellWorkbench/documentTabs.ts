/** Prove both tab groups stay operable in the real header after a resize. */
import { pressNativeKey } from '../nativeKeyboard';
import { openWorkbenchModel } from '../relationalWorkbench/navigation';

function expectReachableTab(element: HTMLElement): void {
  const box = element.getBoundingClientRect();
  for (const x of [box.left + 2, box.right - 2]) {
    const target = element.ownerDocument.elementFromPoint(x, box.top + box.height / 2);
    expect(element.contains(target), element.textContent ?? 'document control').to.equal(true);
  }
}

export function assertMixedDocumentTabs(): void {
  openWorkbenchModel();
  cy.get('[data-slot="left-navigation-rail"] [href="/sql"]').click();
  cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
  const strip = '[data-slot="workbench-document-strip"]';
  const model = strip + ' [data-slot="canvas-model-main-tab"]';
  for (const name of ['Consulta 1', 'Consulta 2']) {
    cy.get(strip + ' [data-slot="canvas-new"]')
      .should('have.length', 1)
      .click();
    cy.contains('[data-slot="document-choices"] button', /^SQL$/).click();
    cy.contains(strip + ' [aria-selected="true"]', name).should('be.visible');
  }
  cy.get('button[aria-label="Cerrar pestaña SQL · Editor SQL"]').click();
  cy.viewport(1150, 800);
  cy.get(strip + ' [role="tab"]').should(($tabs) => {
    expect($tabs).to.have.length(4);
    $tabs.toArray().forEach(expectReachableTab);
  });
  cy.get(strip + ' [data-slot="canvas-model-tab-close"]').should(($x) =>
    expectReachableTab($x[0]!)
  );
  cy.contains(strip + ' [aria-selected="true"]', 'Consulta 2').should('be.visible');
  cy.get(model).trigger('pointerover').should('not.have.attr', 'title');
  cy.get(strip + ' button[aria-label="Acciones de consulta"]').should('not.be.visible');
  for (const activity of ['Historial', 'Métricas']) {
    cy.get(strip + ` button[aria-label="${activity}"]`).should(($button) =>
      expectReachableTab($button[0]!)
    );
  }
  cy.get(strip).screenshot('workbench-mixed-tabs');
  cy.viewport(820, 720);
  cy.get(strip).should(($strip) => {
    const width = $strip[0]!.getBoundingClientRect().width;
    expect(width, 'compact document column').to.be.lessThan(704);
  });
  cy.get(model).trigger('pointerover').should('have.attr', 'title', 'Customer orders');
  const actions = strip + ' button[aria-label="Acciones de consulta"]';
  cy.get(actions).should('be.visible').focus();
  pressNativeKey('Enter');
  cy.get('[role="menuitem"]').should('have.length', 4);
  pressNativeKey('Escape');
  cy.get(actions).should('be.focused');
  cy.get('[data-slot="shell-workspace-project-context"]').should(($project) => {
    const name = $project[0]!;
    expect(name.clientWidth, 'readable project name').to.be.greaterThan(name.scrollWidth / 2);
  });
  cy.contains(strip + ' [aria-selected="true"]', 'Consulta 2').should(($tab) =>
    expectReachableTab($tab[0]!)
  );
  cy.get(strip + ' [data-slot="canvas-model-tab-close"]').should(($x) =>
    expectReachableTab($x[0]!)
  );
  cy.get(strip + ' [role="tab"]').should(($tabs) => $tabs.toArray().forEach(expectReachableTab));
  cy.get(strip).screenshot('workbench-compact-tabs');
  cy.get(model).click();
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.contains(strip + ' [role="tab"]', 'Consulta 2').focus();
  pressNativeKey('Enter');
  cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
  cy.viewport(1750, 800);
  cy.get(strip + ' button[aria-label="Historial"]').should('be.visible');
  cy.get(strip + ' button[aria-label="Métricas"]').should('be.visible');
  cy.get(model).trigger('pointerover').should('not.have.attr', 'title');
}
