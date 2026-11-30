/**
 * Owned concern: prove the latest Model output edit survives a delayed save acknowledgement.
 * @baseline GH-3578: a real second edit must not be replaced by the first saved snapshot.
 * @decision Hold only the post-PUT GET response while using current Output controls.
 * @consequence Both writes complete in order and the final selection survives reload.
 * @version 1.0.0
 */
import { API_ACKNOWLEDGEMENT_TIMEOUT_MS } from '../../support/apiAcknowledgement';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import {
  prepareFieldSelection,
  openModelOutputs,
  reloadFieldSelection,
} from '../../support/relationalWorkbench/fieldSelection';
import { semanticWrites } from '../../support/relationalWorkbench/persistence';
import { savedOutputs } from '../../support/relationalWorkbench/savedOutputs';

describe('card output edits during save acknowledgement', () => {
  let release: (() => void) | undefined;
  afterEach(() => release?.());
  for (const sourceCount of [2, 3] as const) {
    it(`persists the newest output selection with ${sourceCount} inputs`, () => {
      prepareFieldSelection(sourceCount);
      openModelOutputs();
      assertModelDraftIsDurable();
      const toggle =
        '[data-slot="canvas-model-output-inspector"] [data-slot="relation-output-toggle"][data-field-name="order_id"]';
      let acknowledgementHeld = false;
      let writesBefore = 0;
      cy.window().then((window) => {
        writesBefore = semanticWrites('join-transform').length;
        const fetch = window.fetch.bind(window);
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        const acknowledgement = ['PUT', 'GET'];
        window.fetch = async (input, init) => {
          const request = new window.Request(input, init);
          const response = await fetch(input, init);
          if (new URL(request.url).pathname !== '/workspace/graph/draft') return response;
          if (request.method !== acknowledgement[0]) return response;
          acknowledgement.shift();
          if (acknowledgement.length === 0) {
            acknowledgementHeld = true;
            await gate;
          }
          return response;
        };
      });
      cy.get(toggle).should('have.attr', 'data-included', 'true').and('be.enabled').click();
      cy.get(toggle).should('have.attr', 'data-included', 'false');
      cy.wrap(null, { timeout: API_ACKNOWLEDGEMENT_TIMEOUT_MS }).should(() =>
        expect(acknowledgementHeld).to.equal(true)
      );
      cy.get('[data-slot="canvas-model-toolbar"]:visible').should(
        'have.attr',
        'data-persistence',
        'pending'
      );
      cy.get('[data-slot="canvas-model-save-status"]:visible').should('have.text', 'Saving');
      cy.get(toggle).should('be.enabled').and('not.have.attr', 'aria-disabled', 'true').click();
      cy.get(toggle).should('have.attr', 'data-included', 'true');
      cy.then(() => release!());
      cy.wrap(null, { timeout: API_ACKNOWLEDGEMENT_TIMEOUT_MS }).should(() => {
        expect(semanticWrites('join-transform')).to.have.length(writesBefore + 2);
        expect(savedOutputs().outputs.map((field) => field.displayName)).to.include('order_id');
      });
      assertModelDraftIsDurable();
      cy.get(toggle).should('have.attr', 'data-included', 'true');
      reloadFieldSelection();
      cy.get(toggle).should('have.attr', 'data-included', 'true');
    });
  }
});
