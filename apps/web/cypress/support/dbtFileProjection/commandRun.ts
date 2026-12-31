/** Drive one protected preview and read the native receipt through its Run, never via storage. */
import type { DbtFileOperation, DbtStepEvidence } from '@dvt/contracts';

import { clickButtonNatively, clickPreviewExecutionPlan } from '../canvasExecutionSelection';
import { readLiveRunEvents } from '../liveProtectedRuntime';

import { visitObservedDbtProject, type LiveRunEvents } from './observedRun';

type Request = Readonly<{
  root: string;
  canvas: string;
  operation: DbtFileOperation;
  dependencies?: readonly string[];
  checkPreview?: () => void;
}>;

export function previewDbtCommand(input: Request): void {
  const { command, resourceId } = input.operation;
  visitObservedDbtProject(input.root, input.canvas, []);
  cy.get('[data-slot="dbt-file-command"]', { timeout: 90_000 })
    .should('be.visible')
    .select(command);
  cy.get('[data-slot="shell-preview-command"]').should('be.disabled');
  cy.get('[data-slot="dbt-file-target"]').should('be.enabled').select(resourceId);
  clickPreviewExecutionPlan();
  cy.get('[data-testid="plan-preview-modal"]', { timeout: 90_000 })
    .should('be.visible')
    .within(() => {
      cy.get('[aria-label="Requested resources"]').should('have.text', resourceId);
      cy.get('[aria-label="Included dependencies"]').should(
        'have.text',
        input.dependencies?.join(', ') || 'None'
      );
      cy.contains('dbt ' + command).should('exist');
    });
  input.checkPreview?.();
}

export function submitDbtCommand(input: Request): Cypress.Chainable<string> {
  previewDbtCommand(input);
  clickButtonNatively('Start Run');
  return cy.location('pathname', { timeout: 30_000 }).should('match', /^\/runs\/[^/]+$/u);
}

export function inspectCommandRun(path: string, steps: readonly string[], failure?: string): void {
  const state = failure ? /^(failed|fallida)$/iu : /^(completed|completada)$/iu;
  cy.contains('[data-slot="run-detail-status"]', state, { timeout: 120_000 }).should('be.visible');
  readLiveRunEvents(path.slice('/runs/'.length)).then(({ body }) => {
    const ids = (body as LiveRunEvents).items?.map((item) => item.stepId).filter(Boolean);
    expect([...new Set(ids)]).to.deep.equal(steps);
  });
  cy.get('[data-slot="run-detail-diagnostics-tab"]').click();
  cy.get('[data-slot="run-event-timeline-table"] [data-slot="open-dbt-evidence"]', {
    timeout: 20_000,
  }).should('have.length', steps.length);
  if (failure) cy.contains(failure).scrollIntoView().should('be.visible');
}

type Receipt = Readonly<{
  step: string;
  command: DbtStepEvidence['command'];
  failed?: boolean;
  check?: (evidence: DbtStepEvidence) => void;
  checkView?: () => void;
}>;

export function readCommandReceipt(input: Receipt): Cypress.Chainable<string> {
  cy.get('[data-slot="run-event-timeline-table"] tr')
    .filter(':contains("' + (input.failed ? 'StepFailed' : 'StepCompleted') + '")')
    .filter(':contains("' + input.step + '")')
    .find('[data-slot="open-dbt-evidence"]')
    .should('have.length', 1)
    .click();
  cy.get('[data-slot="dbt-step-evidence"]')
    .should('be.visible')
    .and('contain.text', 'dbt ' + input.command);
  input.checkView?.();
  cy.press(Cypress.Keyboard.Keys.ESC);
  cy.get('[role="dialog"]').should('not.exist');
  return cy.wait('@stepEvidence').then(({ response }) => {
    expect(response?.statusCode).to.equal(200);
    const body = response?.body as DbtStepEvidence;
    expect(body.stepId).to.equal(input.step);
    expect(body.command).to.equal(input.command);
    expect(body.outcome).to.equal(input.failed ? 'FAILED' : 'COMPLETED');
    expect(Date.parse(body.finishedAt)).to.be.greaterThan(Date.parse(body.startedAt));
    expect(body.observations.events.length).to.be.greaterThan(0);
    expect(JSON.stringify(body)).not.to.match(
      /postgres:\/\/|profiles\.yml|select order_id|storageUri|password|\.dvt-run-/iu
    );
    input.check?.(body);
    return JSON.stringify(body);
  });
}
