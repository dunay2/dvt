/**
 * Owned concern: verify first project admission through the controlled API boundary.
 * @baseline GH-3578: project creation must not inject fixture graph nodes.
 * @decision Observe the existing viewport contract after the scoped creation request.
 * @consequence The typed Canvas is visible and genuinely empty after onboarding.
 * @version 1.0.0
 */
import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import {
  installE2eApiFetchStub,
  stubE2eApi,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import {
  E2E_PROJECT_WORKSPACE,
  E2E_WORKSPACE_SESSION,
  visitWithE2eWorkspaceSession,
  stubShellBootstrapApis,
} from '../../support/workspaceSession';

function stubRuntimeCapabilities(): void {
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: {
      dvt: { available: true },
    },
  });
}

function stubFirstUseProjectOnboardingApis(): void {
  let projectCreated = false;

  stubE2eApi('GET', '/workspace/context', () => {
    if (!projectCreated) {
      return {
        statusCode: 403,
        body: {
          error: {
            type: 'forbidden',
            reason: 'workspace_context_not_granted',
          },
        },
      };
    }

    return {
      body: {
        defaultWorkspace: E2E_PROJECT_WORKSPACE,
        availableWorkspaces: [E2E_PROJECT_WORKSPACE],
        deploymentScope: {
          targetAdapter: 'temporal',
          availableTargetAdapters: ['temporal'],
        },
      },
    };
  });

  stubE2eJsonApi('GET', '/projects', {
    tenants: [
      {
        tenantId: E2E_WORKSPACE_SESSION.tenantId,
        canCreateProject: true,
      },
    ],
    projects: [],
    integrityFindings: [],
  });

  stubE2eApi('POST', '/projects', ({ body, headers }) => {
    expect(headers).to.have.property('idempotency-key').and.to.not.equal('');
    expect(body).to.deep.equal({
      tenantId: E2E_WORKSPACE_SESSION.tenantId,
      name: 'Orders workspace',
    });
    projectCreated = true;

    return {
      statusCode: 201,
      body: {
        project: {
          tenantId: E2E_WORKSPACE_SESSION.tenantId,
          projectId: E2E_WORKSPACE_SESSION.projectId,
          name: 'Orders workspace',
          environmentIds: [E2E_WORKSPACE_SESSION.environmentId],
        },
        defaultWorkspace: E2E_PROJECT_WORKSPACE,
      },
    };
  });
}

function visitCanvasWithoutPersistedWorkspace(): void {
  cy.visit('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.clear();
      installE2eApiFetchStub(window);
    },
  });
}

describe('Project onboarding first-use flow', () => {
  beforeEach(() => {
    cy.viewport(1400, 900);
    stubShellBootstrapApis({
      scopes: [
        'workspace:graph-draft:view',
        'workspace:graph-draft:save',
        'plan:preview',
        'run:start',
      ],
    });
    stubRuntimeCapabilities();
    stubFirstUseProjectOnboardingApis();
    stubStatefulCanvasDraftAuthoring({ emptyCanvas: true, canvasKind: 'transformation' });
  });

  it('creates a project and opens an empty typed canvas without fixture nodes', () => {
    visitCanvasWithoutPersistedWorkspace();

    cy.contains(/Create a project|Crear un proyecto/, { timeout: 20_000 }).should('be.visible');
    cy.get('[data-slot="project-onboarding-form"]').within(() => {
      cy.get('select[name="tenantId"]').should('not.exist');
      cy.contains(E2E_WORKSPACE_SESSION.tenantId).should('be.visible');
      cy.get('input[name="initialEnvironmentId"]').should('have.value', 'dev');
      cy.get('input[name="projectName"]').type('Orders workspace');
      cy.contains('button', /Create project|Crear proyecto/).click();
    });

    waitForE2eApiCall('/projects', 'POST');
    waitForE2eApiCall('/workspace/context', 'GET');
    waitForE2eApiCall('/workspace/graph/draft', 'GET');

    cy.location('pathname').should('eq', '/canvas');
    cy.get('[data-testid="canvas-viewport"]', { timeout: 20_000 }).should('be.visible');
    cy.get('.react-flow__node').should('not.exist');
    cy.get('[data-slot="canvas-empty-state"]').should('not.exist');
    cy.contains('src_orders').should('not.exist');
    cy.contains('model_orders').should('not.exist');
    cy.contains('orders_dashboard').should('not.exist');
  });
});

const ALTERNATE_PROJECT = {
  ...E2E_PROJECT_WORKSPACE,
  projectId: 'inventory-project',
  projectName: 'Inventory workspace',
  environmentId: 'dev',
};

function stubProjectManagement(): void {
  stubShellBootstrapApis({
    projectIds: [E2E_PROJECT_WORKSPACE.projectId, ALTERNATE_PROJECT.projectId],
  });
  stubRuntimeCapabilities();
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [
      E2E_PROJECT_WORKSPACE,
      ALTERNATE_PROJECT,
      { ...ALTERNATE_PROJECT, environmentId: 'test' },
    ],
    deploymentScope: { targetAdapter: 'temporal', availableTargetAdapters: ['temporal'] },
  });
  stubE2eJsonApi('GET', '/projects', {
    tenants: [{ tenantId: E2E_WORKSPACE_SESSION.tenantId, canCreateProject: true }],
    projects: [
      {
        tenantId: E2E_PROJECT_WORKSPACE.tenantId,
        projectId: E2E_PROJECT_WORKSPACE.projectId,
        name: E2E_PROJECT_WORKSPACE.projectName,
        environmentIds: [E2E_PROJECT_WORKSPACE.environmentId],
      },
      {
        tenantId: ALTERNATE_PROJECT.tenantId,
        projectId: ALTERNATE_PROJECT.projectId,
        name: ALTERNATE_PROJECT.projectName,
        environmentIds: ['dev', 'test', 'prod'],
      },
    ],
    integrityFindings: [],
  });
  stubE2eJsonApi('GET', '/workspace/warehouse/connections', []);
  stubE2eJsonApi('GET', '/workspace/files', []);
  stubStatefulCanvasDraftAuthoring({ emptyCanvas: true, canvasKind: 'transformation' });
}

describe('Projects management', () => {
  it('inspects a new project without switching until a granted environment is opened', () => {
    cy.viewport(1400, 900);
    stubProjectManagement();
    visitWithE2eWorkspaceSession('/canvas');

    cy.get('[data-slot="left-navigation-rail"] a[href="/projects"]').should('be.visible').click();
    cy.location('pathname').should('eq', '/projects');

    cy.get('[data-slot="left-navigation-rail"] a[href="/projects"]').should(
      'have.attr',
      'aria-current',
      'page'
    );
    const screen = '[data-slot="projects-screen"]';
    cy.get(screen).find('[data-slot="projects-empty-connections"]').should('exist');
    cy.get(screen).contains('button', ALTERNATE_PROJECT.projectName).click();
    cy.get(screen).find('h2').should('have.text', ALTERNATE_PROJECT.projectName);
    cy.get(screen).should('contain.text', E2E_PROJECT_WORKSPACE.projectName);
    cy.get(screen).find('option[value="prod"]').should('not.exist');
    cy.get(screen).find('[data-slot="projects-empty-connections"]').should('not.exist');

    cy.get(screen).find('select').select('test');
    cy.get(screen)
      .contains('button', /(?:Open|Abrir) Inventory workspace (?:in|en) test/)
      .click();
    cy.location('pathname').should('eq', '/projects');
    cy.contains('[role="tab"]', /Connections|Conexiones/).click();
    cy.contains('[role="tabpanel"] button', /New connection|Nueva conexión/)
      .should('be.visible')
      .click();
    cy.get('[role="tabpanel"]').find('input').should('have.length.greaterThan', 0);
    cy.location('pathname').should('eq', '/projects');
    cy.get(screen).as('mountedProjects', { type: 'static' });
    cy.contains('[role="tab"]', /Documentation|Documentación/).click();
    cy.location('search').should('include', 'section=documentation');
    cy.contains('[role="tabpanel"] button', /New document|Nuevo documento/).should('be.visible');
    cy.get('@mountedProjects').should(($root) => expect($root[0]?.isConnected).to.equal(true));
    cy.go('back');
    cy.location('search').should('include', 'section=connections');
    cy.contains('[role="tab"]', /Connections|Conexiones/).should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.go('forward');
    cy.contains('[role="tab"]', /Documentation|Documentación/).should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.get('[data-slot="shell-workspace-scope-trigger"]')
      .invoke('attr', 'aria-label')
      .should('include', ALTERNATE_PROJECT.projectName);
  });
});
