import { API_ACKNOWLEDGEMENT_TIMEOUT_MS } from './apiAcknowledgement';
import { buildDraftReadUrl } from './liveProtectedRequest';
import { resolveLiveWorkspaceSession } from './liveProtectedRuntime';

// Reads carry a scope query. Only writes use the unqualified draft URL.
export function assertDraftWrites(
  expected: number,
  timeout = API_ACKNOWLEDGEMENT_TIMEOUT_MS
): void {
  const url = new URL(buildDraftReadUrl(resolveLiveWorkspaceSession()));
  url.search = '';
  cy.window({ timeout }).should(({ performance }) => {
    const writes = performance.getEntriesByName(url.href, 'resource');
    expect(writes, 'Completed draft writes in this document').to.have.length(expected);
  });
}

/** Wait until the active Model toolbar confirms there is no outstanding draft write. */
export function assertModelDraftIsDurable(): void {
  cy.get('[data-slot="canvas-model-toolbar"]:visible', {
    timeout: API_ACKNOWLEDGEMENT_TIMEOUT_MS,
  }).should(($toolbar) => {
    const label = $toolbar.find('[data-slot="canvas-model-save-status"]').text();
    expect($toolbar.attr('data-persistence'), `Model draft status (${label})`).to.equal('durable');
  });
}
