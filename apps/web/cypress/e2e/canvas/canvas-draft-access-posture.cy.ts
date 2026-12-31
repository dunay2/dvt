/** Owned concern: prove Canvas draft access fail-closed posture in browser. */
import type { WorkspaceGraphDraftReadResponse } from '@dvt/contracts';

import { resolveShellTopBarCopy } from '../../../src/app/components/shell/copy';
import { buildDraftReadDeniedResponse } from '../../../src/app/services/workspace/workspaceGraphDraftProtocol.test.fixtures';
import { resolveCanvasViewCopy, type CanvasViewCopy } from '../../../src/app/views/canvas/copy';
import { buildCanvasDraftReadResponse } from '../../support/canvasDraftAuthoring';
import {
  getE2eApiCalls,
  stubE2eApi,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import {
  E2E_PROJECT_WORKSPACE,
  E2E_WORKSPACE_SESSION,
  type E2eWorkspaceSession,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

type DraftDeniedReason = 'unauthenticated' | 'workspace_scope_denied';
type DraftReadScenario = Readonly<{
  statusCode: 200 | 401 | 403;
  body: WorkspaceGraphDraftReadResponse;
}>;
type CanvasDraftAccessCopyKey = keyof Pick<
  CanvasViewCopy,
  | 'draftSessionRequiredTitle'
  | 'draftForbiddenScopeTitle'
  | 'draftReadOnlyTitle'
  | 'refreshSessionActionLabel'
  | 'changeScopeActionLabel'
  | 'draftSyncedLabel'
>;

function stubRuntimeCapabilities(): void {
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '1.0.0',
    plugins: {
      dvt: { available: true },
    },
  });
}

function assertDraftReadScope(url: URL, scope: E2eWorkspaceSession = E2E_WORKSPACE_SESSION): void {
  expect(Object.fromEntries(url.searchParams.entries())).to.deep.include({
    tenantId: scope.tenantId,
    projectId: scope.projectId,
    environmentId: scope.environmentId,
  });
}

function buildDeniedDraftReadResponse(
  reason: DraftDeniedReason
): ReturnType<typeof buildDraftReadDeniedResponse> {
  return buildDraftReadDeniedResponse(E2E_WORKSPACE_SESSION, {
    capability: {
      scope: E2E_WORKSPACE_SESSION,
      mode: 'forbidden',
      canRead: false,
      canWrite: false,
      reason,
    },
  });
}

function stubDraftReadResponse(response: () => DraftReadScenario): void {
  stubE2eApi('GET', '/workspace/graph/draft', ({ url }) => {
    assertDraftReadScope(url);
    return response();
  });
}

function stubUnexpectedDraftSave(): void {
  stubE2eApi('PUT', '/workspace/graph/draft', () => {
    throw new Error('Canvas draft access posture must block draft saves in this scenario.');
  });
}

function visitCanvasWithDraftRead(response: () => DraftReadScenario): void {
  stubShellBootstrapApis();
  stubRuntimeCapabilities();
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubDraftReadResponse(response);
  stubUnexpectedDraftSave();

  visitWithE2eWorkspaceSession('/canvas');
  waitForE2eApiCall('/workspace/graph/draft', 'GET');
}

function assertUnsafeCanvasCommandsAreDisabled(): void {
  cy.window({ log: false }).then((window) => {
    const locale = window.navigator.language || window.document.documentElement.lang;
    const copy = resolveCanvasViewCopy(locale);
    const shellCopy = resolveShellTopBarCopy(locale);

    for (const label of [copy.operationalDrawerPreviewAction, shellCopy.runCommand]) {
      cy.get('body').then(($body) => {
        const matchingButton = [...$body.find('button')].find((button) =>
          button.textContent?.includes(label)
        );

        if (matchingButton != null) {
          cy.wrap(matchingButton).should('be.disabled');
        }
      });
    }
  });

  cy.then(() => {
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
  });
}

function assertCanvasCopyVisible(copyKey: CanvasDraftAccessCopyKey): void {
  cy.window({ log: false }).then((window) => {
    const copy = resolveCanvasViewCopy(
      window.navigator.language || window.document.documentElement.lang
    );

    cy.contains(copy[copyKey]).should('be.visible');
  });
}

function assertCanvasButtonVisible(copyKey: CanvasDraftAccessCopyKey): void {
  cy.window({ log: false }).then((window) => {
    const copy = resolveCanvasViewCopy(
      window.navigator.language || window.document.documentElement.lang
    );

    cy.contains('button', copy[copyKey]).should('be.visible').and('be.enabled').as('recoverAccess');
  });
}

function assertDraftSyncedCopyIsHidden(): void {
  cy.window({ log: false }).then((window) => {
    const copy = resolveCanvasViewCopy(
      window.navigator.language || window.document.documentElement.lang
    );

    cy.get('body').invoke('text').should('not.contain', copy.draftSyncedLabel);
  });
}

describe('Canvas draft access posture', () => {
  const deniedReads = [
    {
      scenario:
        'shows session recovery and disables unsafe Canvas actions when draft access is unauthenticated',
      statusCode: 401,
      reason: 'unauthenticated',
      title: 'draftSessionRequiredTitle',
      action: 'refreshSessionActionLabel',
    },
    {
      scenario: 'shows forbidden-scope recovery when workspace scope is denied',
      statusCode: 403,
      reason: 'workspace_scope_denied',
      title: 'draftForbiddenScopeTitle',
      action: 'changeScopeActionLabel',
    },
  ] as const;

  for (const { scenario, statusCode, reason, title, action } of deniedReads) {
    it(scenario, () => {
      let read: DraftReadScenario = { statusCode, body: buildDeniedDraftReadResponse(reason) };
      visitCanvasWithDraftRead(() => read);
      assertCanvasCopyVisible(title);
      assertCanvasButtonVisible(action);
      assertDraftSyncedCopyIsHidden();
      assertUnsafeCanvasCommandsAreDisabled();

      if (reason === 'unauthenticated') {
        cy.then(() => {
          read = { statusCode: 200, body: buildCanvasDraftReadResponse(E2E_WORKSPACE_SESSION) };
        });
        cy.get('@recoverAccess').click();
        cy.get('[data-testid="canvas-viewport"]').should('be.visible');
        cy.get('[data-slot="canvas-recovery-banner"]').should('not.exist');
      } else {
        cy.get('@recoverAccess').click();
        cy.get('[data-slot="shell-workspace-scope-trigger"]').should('have.focus');
      }
      cy.then(() => {
        expect(getE2eApiCalls('/workspace/graph/draft', 'GET')).to.have.length(
          reason === 'unauthenticated' ? 2 : 1
        );
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
      });
    });
  }

  it('keeps inspection visible and graph mutation disabled for read-only drafts', () => {
    visitCanvasWithDraftRead(() => ({
      statusCode: 200,
      body: buildCanvasDraftReadResponse(E2E_WORKSPACE_SESSION, { readOnly: true }),
    }));

    cy.get('[data-slot="canvas-readonly-state"]').should('be.visible');
    cy.get('.react-flow').should('be.visible');
    assertDraftSyncedCopyIsHidden();
    assertUnsafeCanvasCommandsAreDisabled();

    cy.get('.react-flow__pane').rightclick(320, 260);
    cy.contains('[role="menuitem"]', 'Transform').should('not.exist');
    cy.contains('[role="menuitem"]', 'Add source').should('not.exist');
  });
});
