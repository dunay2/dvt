/**
 * Owned concern: keep abandoned session responses from replacing current route admission.
 * @baseline GH-3678: route cleanup must also invalidate browser projection publication.
 * @decision Delay the first workspace delivery or its JSON read across a public route transition.
 * @consequence A transport that ignores abort cannot restore obsolete workspace grants.
 */
import type { WorkspaceContextResponse } from '@dvt/contracts';

import { stubCanvasDraftRead } from '../../support/canvasDraftAuthoring';
import {
  getE2eApiCalls,
  stubE2eApi,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import {
  E2E_WORKSPACE_SESSION,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

const CURRENT_SCOPE = {
  ...E2E_WORKSPACE_SESSION,
  projectId: 'current-project',
};
const CURRENT_WORKSPACE = {
  ...CURRENT_SCOPE,
  projectName: 'Current project',
};
const OBSOLETE_WORKSPACE = {
  ...E2E_WORKSPACE_SESSION,
  projectId: 'obsolete-project',
  projectName: 'Obsolete project',
};

function workspaceResponse(workspace: typeof CURRENT_WORKSPACE): {
  body: WorkspaceContextResponse;
} {
  return {
    body: {
      defaultWorkspace: workspace,
      availableWorkspaces: [workspace],
      deploymentScope: {
        targetAdapter: 'temporal',
        availableTargetAdapters: ['temporal'],
      },
    },
  };
}

type Delay = 'transport' | 'decoding';

type Access = 'granted' | 'denied';

interface ResponseProbe {
  install: (window: Cypress.AUTWindow) => void;
  state: {
    waiting: boolean;
    returned: boolean;
    cancelled: boolean;
    reading: boolean;
    read: boolean;
  };
}

function observeFirstResponse(delay: Delay, gate: Promise<void>): ResponseProbe {
  const state = { waiting: false, returned: false, cancelled: false, reading: false, read: false };

  async function pause(): Promise<void> {
    state.waiting = true;
    await gate;
  }

  function install(window: Cypress.AUTWindow): void {
    const fetch = window.fetch.bind(window);
    let observedWorkspace = false;
    window.fetch = async (input, init) => {
      const request = new window.Request(input, init);
      if (observedWorkspace || new URL(request.url).pathname !== '/workspace/context') {
        return fetch(input, init);
      }
      observedWorkspace = true;
      const response = await fetch(input, init);
      const readJson = response.json.bind(response);
      response.json = async () => {
        state.reading = true;
        if (delay === 'decoding') await pause();
        state.cancelled = request.signal.aborted;
        const body: unknown = await readJson();
        state.read = true;
        return body;
      };
      if (delay === 'transport') await pause();
      state.returned = true;
      state.cancelled = request.signal.aborted;
      return response;
    };
  }
  return { install, state };
}

function stubAccess(currentAccess: Access): void {
  cy.viewport(1400, 900);
  stubShellBootstrapApis({
    projectIds: [CURRENT_WORKSPACE.projectId, OBSOLETE_WORKSPACE.projectId],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: { dvt: { available: true } },
  });
  stubE2eJsonApi('GET', '/projects', {
    tenants: [{ tenantId: E2E_WORKSPACE_SESSION.tenantId, canCreateProject: true }],
    projects: [],
    integrityFindings: [],
  });
  stubCanvasDraftRead({ emptyCanvas: true, canvasKind: 'transformation' }, CURRENT_SCOPE);
  stubE2eApi('GET', '/workspace/context', () => {
    if (getE2eApiCalls('/workspace/context', 'GET').length === 1) {
      return workspaceResponse(OBSOLETE_WORKSPACE);
    }
    return currentAccess === 'granted'
      ? workspaceResponse(CURRENT_WORKSPACE)
      : {
          statusCode: 403,
          body: {
            error: { type: 'forbidden', reason: 'workspace_context_not_granted' },
          },
        };
  });
}

function assertCurrentAccess(
  currentAccess: Access,
  persistedBeforeAdmission: () => string | null
): void {
  cy.window().should((window) => {
    const persisted = window.localStorage.getItem('dvt-web-session');
    if (currentAccess === 'granted') {
      expect(JSON.parse(persisted ?? 'null').state).to.deep.include(CURRENT_SCOPE);
    } else {
      expect(persisted).to.equal(persistedBeforeAdmission());
      expect(getE2eApiCalls('/workspace/graph/draft', 'GET')).to.have.length(0);
    }
  });
  cy.location('pathname').should('eq', '/canvas');
  cy.contains(OBSOLETE_WORKSPACE.projectName).should('not.exist');
  if (currentAccess === 'granted') {
    cy.get('[data-testid="canvas-viewport"]').should('be.visible');
  } else {
    cy.get('[data-slot="project-onboarding-root"]').should('be.visible');
    cy.get('[data-testid="canvas-viewport"]').should('not.exist');
  }
}

describe('Session publication across public route navigation', () => {
  let releasePrevious: (() => void) | undefined;

  afterEach(() => {
    releasePrevious?.();
    releasePrevious = undefined;
  });

  for (const delay of ['transport', 'decoding'] as const) {
    for (const currentAccess of ['granted', 'denied'] as const) {
      it(`discards the abandoned response during ${delay} after current access is ${currentAccess}`, () => {
        stubAccess(currentAccess);
        const gate = new Promise<void>((resolve) => {
          releasePrevious = resolve;
        });
        const previous = observeFirstResponse(delay, gate);
        let persistedBeforeAdmission: string | null = null;
        visitWithE2eWorkspaceSession('/login?returnTo=%2Fcanvas', {
          onBeforeLoad: previous.install,
        });
        cy.contains('Login required').should('be.visible');
        cy.window().then((window) => {
          persistedBeforeAdmission = window.localStorage.getItem('dvt-web-session');
        });
        cy.contains('a', 'Retry protected route').click();
        waitForE2eApiCall('/workspace/context', 'GET');
        cy.get('[data-testid="canvas-viewport"]').should('not.exist');
        cy.wrap(null).should(() => expect(previous.state.waiting).to.equal(true));
        cy.go('back');
        cy.contains('Login required').should('be.visible');
        cy.contains('a', 'Retry protected route').click();

        if (currentAccess === 'granted') {
          waitForE2eApiCall('/workspace/graph/draft', 'GET');
          cy.get('[data-testid="canvas-viewport"]').should('be.visible');
        } else {
          cy.get('[data-slot="project-onboarding-root"]').should('be.visible');
        }
        cy.then(() => {
          expect(getE2eApiCalls('/workspace/context', 'GET')).to.have.length(2);
          expect(releasePrevious).to.be.a('function');
          releasePrevious!();
        });
        // The client rejects an aborted transport before parsing. A read already
        // in progress must finish before we verify that it cannot publish.
        cy.wrap(null).should(() => {
          expect(previous.state).to.deep.equal({
            waiting: true,
            returned: true,
            cancelled: true,
            reading: delay === 'decoding',
            read: delay === 'decoding',
          });
        });
        assertCurrentAccess(currentAccess, () => persistedBeforeAdmission);
      });
    }
  }
});
