/** Wait until the active Model toolbar confirms there is no outstanding draft write. */
export function assertModelDraftIsDurable(): void {
  cy.get('[data-slot="canvas-model-toolbar"]:visible').should(($toolbar) => {
    const label = $toolbar.find('[data-slot="canvas-model-save-status"]').text();
    expect($toolbar.attr('data-persistence'), `Model draft status (${label})`).to.equal('durable');
  });
}
