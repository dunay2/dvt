/** Select a visible data or project panel through the workbench's own switcher. */
export function openExplorerPanel(panel: 'connections' | 'resources'): void {
  const button = `[data-slot="workbench-explorers"] [data-explorer-panel="${panel}Panel"]:visible`;
  cy.get(button, { timeout: 20_000 })
    .should('have.length', 1)
    .then(($panel) => {
      if ($panel.attr('aria-pressed') !== 'true') cy.wrap($panel).click();
    });
  cy.get(button).should('have.attr', 'aria-pressed', 'true');
}
