/** Submit an explicit sale resource and verify every native step through the Runs workbench. */
import {
  clickButtonNatively,
  clickPreviewExecutionPlan,
  selectCanvasClosure,
} from '../canvasExecutionSelection';

import { inspectCommandRun, readCommandReceipt } from './commandRun';
import { visitObservedDbtProject } from './observedRun';

export const staging = 'model.raven_sales.stg_orders';
export const salesOrders = 'seed.raven_sales.sales_orders';
export const customerDirectory = 'seed.raven_sales.customer_directory';

type Resource = Readonly<{
  id: string;
  command: 'run' | 'seed' | 'test' | 'snapshot';
  readsStage?: boolean;
  fails?: boolean;
  beforeStart?: () => void;
}>;

function receipt(resource: Resource): void {
  const failed = resource.fails === true;
  readCommandReceipt({
    step: resource.id,
    command: resource.command,
    failed,
    check: (evidence) => {
      const { invocationId, result } = evidence.observations;
      expect(invocationId).to.match(/^[a-f0-9-]{36}$/u);
      if (resource.command === 'test') {
        expect(result?.status).to.equal(failed ? 'fail' : 'pass');
        expect(result?.failures).to.equal(failed ? 1 : 0);
      } else {
        expect(result?.status).to.equal(failed ? 'error' : 'success');
      }
    },
  });
}

function failedStep(resource: Resource): string | undefined {
  if (!resource.fails) return;
  return resource.command === 'test' ? 'dbt test failure count: 1' : 'DBT_CLI_EXIT_NON_ZERO';
}

export function executeSale(root: string, resource: Resource): void {
  const { id, readsStage } = resource;
  visitObservedDbtProject(root, root, []);
  cy.get('.react-flow__node[data-id="' + id + '"]', { timeout: 90_000 }).should('exist');
  selectCanvasClosure([id]);
  clickPreviewExecutionPlan();
  cy.get('[data-testid="plan-preview-modal"]', { timeout: 120_000 })
    .should('be.visible')
    .within(() => {
      cy.get('[aria-label="Requested resources"]').should('have.text', id);
      cy.get('[aria-label="Included dependencies"]').should(
        'have.text',
        readsStage ? staging : 'None'
      );
      cy.get('[aria-label="Project revision"]')
        .invoke('text')
        .should('match', /^[a-f0-9]{64}$/u);
      cy.get('[aria-label="Connection"]').should('have.text', 'postgres / local-postgres-proof');
    });
  resource.beforeStart?.();
  clickButtonNatively('Start Run');
  cy.location('pathname', { timeout: 30_000 })
    .should('match', /^\/runs\/[^/]+$/u)
    .then((path) => {
      inspectCommandRun(path, readsStage ? [staging, id] : [id], failedStep(resource));
      if (readsStage) receipt({ id: staging, command: 'run' });
      receipt(resource);
    });
}
