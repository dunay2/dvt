/**
 * Owned concern: preserve shell geometry and selected semantics across local layout changes.
 * @baseline GH-3578: operation expressions live in the Model inspector, not a retired dock tab.
 * @decision Resize the existing operational drawer while retaining the selected JOIN expression.
 * @consequence Pointer and keyboard layout gestures never remount semantics or save the graph.
 * @version 1.0.0
 */
import type { CanvasModelView } from '../../../src/app/views/canvas/canvasWorkspaceMenuContributionStore';
import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import { revealOperationalDrawer } from '../../support/canvasExecutionSelection';
import {
  getE2eApiCalls,
  installE2eApiFetchStub,
  stubE2eApi,
  stubE2eJsonApi,
} from '../../support/e2eApiStub';
import { stubSourceCatalogue } from '../../support/firstModelSourceImport';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import { pressNativeKey } from '../../support/nativeKeyboard';
import { openWorkbenchModel } from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import { hoverWorkbenchCard } from '../../support/relationalWorkbench/pointer';
import { assertCanvasSelectionLog } from '../../support/shellWorkbench/canvasSelectionLog';
import {
  E2E_PROJECT_WORKSPACE,
  E2E_WORKSPACE_SESSION,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

function stubShellApis(additionalScopes: string[] = []): void {
  stubShellBootstrapApis({
    scopes: [
      'workspace:graph-draft:view',
      'workspace:graph-draft:save',
      'plan:preview',
      'run:start',
      ...additionalScopes,
    ],
  });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: {
      cost: { available: true },
      dbt: { available: true },
      dvt: { available: true },
      monitoring: { available: true },
    },
  });
  stubE2eJsonApi('GET', '/cost/attribution-summary', {
    tenantId: E2E_WORKSPACE_SESSION.tenantId,
    projectId: E2E_WORKSPACE_SESSION.projectId,
    environmentId: E2E_WORKSPACE_SESSION.environmentId,
    runCount: 0,
    completedStepCount: 0,
    failedStepCount: 0,
    totalStepDurationMs: 0,
    totalCostAmount: null,
    currency: null,
    costCaptureStatus: 'unavailable',
    observedWindow: {
      firstEventAt: null,
      lastEventAt: null,
    },
    runs: [],
    steps: [],
    nextCursor: null,
  });
}

function visitShellRouteWithUiLayout(path: string, partialState?: Record<string, unknown>): void {
  visitWithE2eWorkspaceSession(path, {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
      if (partialState) {
        window.localStorage.setItem(
          'dvt-web-ui-layout',
          JSON.stringify({
            state: {
              inspectorPanelWidth: 380,
              inspectorPanelVisible: false,
              bottomDrawerHeight: 0,
              bottomDrawerVisible: false,
              focusMode: false,
              gridSize: 20,
              ...partialState,
            },
            version: 0,
          })
        );
      }
    },
  });

  cy.get('[data-slot="app-shell-outlet"]').should('exist');
}

function assertShellCanvasEntries(
  activeSurface: 'canvas' | 'code' | CanvasModelView = 'canvas'
): void {
  cy.get('a[data-slot="left-navigation-link"][href="/canvas"]')
    .should('have.length', 1)
    .and('be.visible')
    .and('have.attr', 'aria-current', 'page');
  cy.get('[data-slot="canvas-explorer-elements-toggle"]').should('not.exist');
  cy.get('[data-slot="canvas-activity-rail-host"]').should('not.exist');
  cy.get('[data-slot="shell-project-code-command"]')
    .should('have.length', 1)
    .and('be.visible')
    .and('have.attr', 'href', '/canvas')
    .and(($entry) => {
      const entry = $entry[0]!;
      expect(entry.closest('[hidden], [inert], [aria-hidden="true"]')).to.be.null;
      expect(entry.getAttribute('aria-expanded')).to.be.oneOf(['true', 'false']);
      expect(
        entry.getAttribute('aria-current'),
        'Code disclosure is not route identity'
      ).not.to.equal('page');
      expect(
        Array.from(entry.ownerDocument.querySelectorAll('[id]')).filter(
          (node) => node.id === entry.id
        ),
        'one shell control identity'
      ).to.have.length(1);
      if (entry.getAttribute('aria-expanded') === 'true') {
        expect(entry.ownerDocument.getElementById(entry.getAttribute('aria-controls')!)).not.to.be
          .null;
      }
    })
    .focus()
    .should('be.focused');
  cy.get('[data-slot="canvas-explorer"]')
    .find('[data-slot="canvas-explorer-elements-toggle"], [data-slot="canvas-explorer-git-toggle"]')
    .should('not.exist');
  assertSelectedNavigation(activeSurface);
}

function assertSelectedNavigation(
  activeSurface: 'canvas' | 'code' | 'cost' | 'log' | CanvasModelView
): void {
  const destination = {
    canvas: '[data-slot="left-navigation-link"][href="/canvas"]',
    code: '[data-slot="shell-project-code-command"]',
    cost: '[data-slot="left-navigation-link"][href="/cost"]',
    log: '#shell-operational-log',
    semantic: '[data-slot="shell-model-semantic-command"]',
    sql: '[data-slot="shell-model-sql-command"]',
  }[activeSurface];
  cy.get<HTMLElement>('[data-slot="left-navigation-rail"]').should(($rail) => {
    const rail = $rail[0]!;
    const selected = Array.from(rail.querySelectorAll('a, button')).filter(
      (control) => getComputedStyle(control, '::before').content !== 'none'
    );
    if (activeSurface === 'log') {
      expect(selected).to.have.length(0);
      const log = rail.ownerDocument.querySelector(destination)!;
      expect(log.getAttribute('aria-pressed')).to.equal('true');
      expect(getComputedStyle(log).borderTopWidth).to.equal('2px');
      return;
    }
    expect(selected, 'one destination with a selection mark').to.have.length(1);
    expect(selected[0]).to.equal(rail.querySelector(destination));
    const marker = getComputedStyle(selected[0]!, '::before');
    expect(marker.borderInlineStartWidth, 'visible stroke').to.equal('2px');
    expect(marker.insetInlineStart, 'mark at the inline start').to.equal('0px');
  });
}

// React Flow explicitly sets visibility on measured nodes. Checking the pane alone misses them.
function canvasCardsPainted(document: Document): boolean {
  const cards = document.querySelectorAll(
    '[data-slot="canvas-workspace-surface"] .react-flow__node'
  );
  return Array.from(cards).some((card) =>
    card.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  );
}

function enterSemanticWithoutCanvas(): void {
  const semantic = '[data-slot="shell-model-semantic-command"]';
  const canvasPane = '[data-slot="canvas-workspace-surface"][aria-hidden="false"]';
  const canvasRail = '#shell-canvas-navigation:is(.pending, [data-active="true"])';
  const selectedCanvasTab = '[data-slot="canvas-workspace-tab"][aria-selected="true"]';
  const intermediate = new Set<string>();
  let observer: MutationObserver;
  cy.document().then((document) => {
    observer = new MutationObserver(() => {
      if (canvasCardsPainted(document)) intermediate.add('Canvas cards');
      if (document.querySelector(canvasPane)) intermediate.add('Canvas panel');
      if (document.querySelector(canvasRail)) intermediate.add('Canvas shortcut');
      if (document.querySelector(selectedCanvasTab)) intermediate.add('Canvas tab');
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-hidden', 'data-active', 'aria-selected', 'class', 'style'],
    });
  });
  cy.get(semantic).click();
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.get(semantic).should('have.attr', 'aria-pressed', 'true');
  cy.then(() => {
    observer.disconnect();
    expect([...intermediate], 'Canvas must stay out of the foreground').to.deep.equal([]);
  });
}
function assertNavigationTargetGeometry(): void {
  // Measure the actual hit target and glyph, not class strings or mocked rectangles.
  cy.get('[data-slot="left-navigation-rail"]')
    .should('be.visible')
    .and(($rail) => expect($rail[0]!.getBoundingClientRect().width).to.be.closeTo(52, 1));
  cy.get('[data-slot="left-navigation-rail"] a, [data-slot="left-navigation-rail"] button').each(
    ($control) => {
      const control = $control[0]!;
      const rect = control.getBoundingClientRect();
      const rail = control.closest('[data-slot="left-navigation-rail"]')!.getBoundingClientRect();
      const icon = control.querySelector('svg')!;
      const glyph = icon.getBoundingClientRect();
      expect(rect.width, 'navigation hit width').to.be.closeTo(44, 1);
      expect(rect.height, 'navigation hit height').to.be.closeTo(44, 1);
      expect(rect.left - rail.left, 'outline clearance').to.be.closeTo(4, 1);
      expect(glyph.width).to.be.closeTo(24, 0.5);
      expect(glyph.height).to.be.closeTo(24, 0.5);
      expect(glyph.left + glyph.width / 2).to.be.closeTo(rect.left + rect.width / 2, 0.5);
      expect(glyph.top + glyph.height / 2).to.be.closeTo(rect.top + rect.height / 2, 0.5);
      expect(icon.getAttribute('aria-hidden')).to.equal('true');
      if (control.getAttribute('href') === '/local-data')
        expect(icon.querySelector('image')?.getAttribute('href'))
          .to.be.a('string')
          .and.not.equal('');
      else expect(parseFloat(getComputedStyle(icon).strokeWidth)).to.equal(2);
      expect(getComputedStyle(icon).color, 'glyph inherits the control foreground').to.equal(
        getComputedStyle(control).color
      );
      expect(control.getAttribute('aria-label')).to.be.a('string').and.not.equal('');
    }
  );
}

function assertShellDestinationLabels(): void {
  cy.get('[data-slot="left-navigation-nav"] [aria-label]')
    .filter('a, button')
    .should(($links) => {
      const labels = $links.toArray().map((link) => link.getAttribute('aria-label'));
      expect(labels.map((label) => label?.replace(/\s+\(\d+\)$/, ''))).to.deep.equal([
        'Flow',
        'Model',
        'SQL',
        'Runs',
        'Entities',
        'Local data',
        'More',
      ]);
    });
  cy.get('[data-slot="shell-operational-bar"] button').should((controls) =>
    expect(
      Array.from(controls, (c) => c.getAttribute('aria-label')?.replace(/\s+\(\d+\)$/, ''))
    ).to.deep.equal(['Log', 'Problems'])
  );
  cy.get('[data-slot="left-navigation-nav"] [data-slot="shell-project-code-command"]').should(
    'not.exist'
  );
}

function assertRailFillsShell(): void {
  cy.window().then((window) => {
    const body = window.document.querySelector('[data-slot="app-shell-body"]');
    const wrapper = window.document.querySelector('[data-slot="app-shell-left-navigation"]');
    const rail = window.document.querySelector('[data-slot="left-navigation-rail"]');
    const nav = window.document.querySelector('[data-slot="left-navigation-nav"]');
    const links = Array.from(
      window.document.querySelectorAll<HTMLElement>('[data-slot="left-navigation-link"]')
    );

    expect(body, 'shell body').to.not.be.null;
    expect(wrapper, 'rail wrapper').to.not.be.null;
    expect(rail, 'left navigation rail').to.not.be.null;
    expect(nav, 'left navigation nav').to.not.be.null;
    expect(links.length, 'navigation link count').to.be.greaterThan(2);

    const bodyRect = body!.getBoundingClientRect();
    const wrapperRect = wrapper!.getBoundingClientRect();
    const railRect = rail!.getBoundingClientRect();
    const about = window.document.querySelector('[data-slot="shell-about-command"]')!;
    const aboutRect = about.getBoundingClientRect();

    expect(
      Math.abs(wrapperRect.height - bodyRect.height),
      'wrapper stretches to body height'
    ).to.be.lessThan(2);
    expect(
      Math.abs(railRect.height - wrapperRect.height),
      'rail stretches to wrapper height'
    ).to.be.lessThan(2);
    expect(
      railRect.bottom - aboutRect.bottom,
      'About stays pinned near the rail bottom'
    ).to.be.within(0, 12);
    expect(links.at(-1)!.getBoundingClientRect().bottom).to.be.at.most(aboutRect.top);
  });
}

function captureSessionRevalidation(): {
  assertRetained: () => void;
  releaseSession: () => void;
  holdSession: () => void;
  sessionRequestCount: () => number;
} {
  let frame: HTMLElement;
  let rail: HTMLElement;
  let canvas: HTMLElement;
  let git: HTMLElement;
  let hold = false;
  let sessionRequests = 0;
  const releases: Array<() => void> = [];
  cy.get('[data-slot="app-shell-frame"]').then(($node) => {
    frame = $node[0]!;
  });
  cy.get('[data-slot="left-navigation-rail"]').then(($node) => {
    rail = $node[0]!;
  });
  cy.get('[data-slot="left-navigation-link"][href="/canvas"]').then(($node) => {
    canvas = $node[0]!;
  });
  cy.get('[data-slot="shell-project-code-command"]').then(($node) => {
    git = $node[0]!;
  });
  cy.window().then((window) => {
    const fetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const requestUrl =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (new URL(requestUrl, window.location.href).pathname === '/session') {
        sessionRequests += 1;
        if (hold)
          await new Promise<void>((resolve) => {
            releases.push(resolve);
          });
      }
      return fetch(input, init);
    };
  });
  const assertRetained = (): void => {
    cy.get('[data-slot="app-shell-frame"]').should(($node) => expect($node[0]).to.equal(frame));
    cy.get('[data-slot="left-navigation-rail"]')
      .should('be.visible')
      .and(($node) => expect($node[0]).to.equal(rail));
    cy.get('[data-slot="left-navigation-link"][href="/canvas"]')
      .should('be.visible')
      .and(($node) => expect($node[0]).to.equal(canvas));
    cy.get('[data-slot="shell-project-code-command"]')
      .should('be.visible')
      .and(($node) => expect($node[0]).to.equal(git));
  };
  const releaseSession = (): void => {
    cy.then(() => {
      hold = false;
      expect(releases.length, 'a real session request is waiting').to.be.greaterThan(0);
      releases.splice(0).forEach((release) => release());
    });
  };
  return {
    assertRetained,
    releaseSession,
    holdSession: () => {
      hold = true;
    },
    sessionRequestCount: () => sessionRequests,
  };
}

function stubShellRetainedFile(): void {
  stubE2eJsonApi('GET', '/workspace/files', [{ path: 'notes.md', name: 'notes.md', kind: 'file' }]);
  stubE2eJsonApi('GET', '/workspace/files/notes.md', {
    path: 'notes.md',
    name: 'notes.md',
    language: 'markdown',
    content: '# Rail session',
    contentSha256: 'a'.repeat(64),
    lastModified: '2026-10-28T00:00:00Z',
  });
  stubE2eJsonApi('GET', /^\/workspace\/file-history\/.+/, []);
}

function assertOperationalDrawerSeparatorAppearance(): void {
  const handle = '#app-shell-bottom-drawer-resize-handle';
  const outlet = '[data-slot="app-shell-outlet"]';
  hoverWorkbenchCard(outlet);
  cy.get(handle).then(($separator) => {
    const separator = $separator[0]!;
    const bounds = separator.getBoundingClientRect();
    const idleColor = $separator.css('background-color');
    expect($separator.children()).to.have.length(0);
    expect(bounds.width).to.equal(separator.parentElement!.getBoundingClientRect().width);

    hoverWorkbenchCard(handle);
    cy.get(handle).should(($hovered) => {
      expect($hovered[0]!.matches(':hover'), 'native pointer over the separator').to.be.true;
      expect($hovered.css('background-color')).not.to.equal(idleColor);
      expect($hovered[0]!.getBoundingClientRect().height).to.equal(bounds.height);
    });

    hoverWorkbenchCard(outlet);
    cy.get(handle).should('have.css', 'background-color', idleColor);
  });
}

function dragOperationalDrawerTo(percentage: number): void {
  const handle = '#app-shell-bottom-drawer-resize-handle';
  const drawer = '#app-shell-bottom-drawer-panel';
  cy.window().then((window) => {
    const element = window.document.querySelector<HTMLElement>(handle)!;
    const bounds = element.getBoundingClientRect();
    const group = element.parentElement!.getBoundingClientRect();
    const clientX = bounds.left + bounds.width / 2;
    const targetY = group.top + group.height * (1 - percentage / 100);
    const dispatchPointer = (
      target: EventTarget,
      type: string,
      clientY: number,
      buttons: number
    ): void => {
      target.dispatchEvent(
        new window.PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
          clientX,
          clientY,
          button: 0,
          buttons,
        })
      );
    };
    dispatchPointer(element, 'pointerdown', bounds.top + bounds.height / 2, 1);
    cy.get(handle).should('have.attr', 'data-resize-handle-state', 'drag');
    cy.then(() => dispatchPointer(window.document.body, 'pointermove', targetY, 1));
    cy.get(drawer).should(($drawer) => {
      expect(Number($drawer.attr('data-panel-size'))).to.be.closeTo(Math.min(90, percentage), 1);
    });
    cy.then(() => dispatchPointer(window, 'pointerup', targetY, 0));
  });
}

function assertResizedDrawerSurvivesReopenAndReload(saveCount: number): void {
  const drawer = '#app-shell-bottom-drawer-panel';
  cy.get(drawer).then(($drawer) => {
    const rememberedHeight = $drawer[0]!.getBoundingClientRect().height;
    expect(rememberedHeight, 'keyboard resize has a larger saved height').to.be.greaterThan(160);
    cy.window().should((window) => {
      const saved = JSON.parse(window.localStorage.getItem('dvt-web-ui-layout')!);
      expect(
        saved.state.bottomDrawerHeight,
        'actual resize reached the layout owner'
      ).to.be.closeTo(rememberedHeight, 2);
    });
    cy.get('[data-slot="bottom-operational-drawer-close"]').click();
    cy.get(drawer).should('not.exist');
    revealOperationalDrawer();
    cy.get(drawer).should(($reopened) => {
      expect(
        $reopened[0]!.getBoundingClientRect().height,
        'close and reveal retain size'
      ).to.be.closeTo(rememberedHeight, 2);
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.lengthOf(saveCount);
    });
    // Reload creates a new Window; retain the controlled API transport without reseeding layout.
    const sessionReads = getE2eApiCalls('/session', 'GET').length;
    cy.on('window:before:load', installE2eApiFetchStub);
    cy.reload();
    openWorkbenchModel();
    cy.get(drawer).should(($reloaded) => {
      expect(
        $reloaded[0]!.getBoundingClientRect().height,
        'reload retains the resized height'
      ).to.be.closeTo(rememberedHeight, 2);
      expect(getE2eApiCalls('/session', 'GET').length).to.be.greaterThan(sessionReads);
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.lengthOf(saveCount);
    });
  });
}

function assertPendingModelRouteRejection(modelViewport: string): void {
  workbenchOperation('filter').scrollIntoView().click();
  cy.get('[data-pending-operation="true"]').should('exist');
  // Staging starts the existing draft presentation; a rejected route change must retain that owner.
  cy.get(modelViewport).as('pendingModel', { type: 'static' });
  cy.get('[data-slot="shell-more-navigation"]').click();
  cy.get('[data-slot="left-navigation-link"][href="/admin"]').focus();
  pressNativeKey('Enter');
  cy.get('[role="alertdialog"]').should('be.visible');
  cy.location('pathname').should('eq', '/canvas');
  cy.contains('[role="alertdialog"] button', 'Keep editing').click();
  cy.get('[data-pending-operation="true"]').should('exist');
  cy.get<JQuery<HTMLElement>>('@pendingModel').then(($original) => {
    cy.get(modelViewport).should(($current) => expect($current[0]).to.equal($original[0]));
  });
  cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
  cy.get('[data-pending-operation="true"]').should('not.exist');
}

const connection = '[data-slot="canvas-explorer-connections"]';
const connectionsPanel = 'button[aria-label="Explore connections and sources"]';
const resourcesPanel = 'button[aria-label="Explore flows and models"]';
const catalogueSearch = '[data-slot="canvas-explorer-catalogue-search"]';

function openConnectionPanel(panel: string): void {
  cy.get(`${panel} ${connection}`).should('not.exist');
  cy.get(`${panel} ${connectionsPanel}`).click();
  cy.get(`${panel} ${catalogueSearch}`).should('not.be.visible');
}

function assertRetainedConnection(panel: string): void {
  openConnectionPanel(panel);
  cy.get(`${panel} button[aria-label="Demo warehouse"]`).should(
    'have.attr',
    'aria-pressed',
    'true'
  );
  cy.get(`${panel} button[aria-label="Details: Demo warehouse"]`).should(
    'have.attr',
    'aria-expanded',
    'true'
  );
  cy.get(`${panel} ${resourcesPanel}`).click();
  cy.get(`${panel} ${catalogueSearch}`).should('be.visible');
}

describe('Shell layout contract', () => {
  beforeEach(() => {
    cy.viewport(1400, 900);
    stubShellApis();
  });

  it('keeps direct destinations aligned and About pinned within the full-height rail', () => {
    // The rail stays narrow on global routes while its information action remains reachable.
    visitShellRouteWithUiLayout('/cost');

    cy.get('[data-slot="app-shell-outlet"]')
      .contains(/^Cost$/)
      .should('be.visible');

    assertRailFillsShell();
    assertNavigationTargetGeometry();
    assertSelectedNavigation('cost');
    cy.get('[data-slot="shell-operational-bar"] #shell-operational-log svg.lucide-list').should(
      'be.visible'
    );
    cy.get('[data-slot="shell-more-navigation"]').click();
    cy.get('[href="/templates"] svg.lucide-panels-top-left').should('be.visible');
    pressNativeKey('Escape');
    const destinationIcons = {
      '[href="/sql"]': 'code-xml',
      '[data-slot="shell-more-navigation"]': 'ellipsis',
      '[href="/runs"]': 'run-history',

      '[href="/projects"]': 'folder-open',
    };
    cy.get('[data-slot="left-navigation-rail"]').within(() => {
      for (const [destination, icon] of Object.entries(destinationIcons)) {
        cy.get(`${destination} svg.lucide-${icon}`).should('be.visible');
      }
    });
    cy.get('[data-slot="canvas-explorer-elements-toggle"]').should('not.exist');
    cy.viewport(640, 400);
    cy.get('[data-slot="left-navigation-link"]')
      .last()
      .scrollIntoView()
      .focus()
      .should('be.focused');
    cy.get('[data-slot="shell-about-command"]')
      .should('be.visible')
      .and(($about) => {
        const rect = $about[0]!.getBoundingClientRect();
        expect(rect.top).to.be.at.least(0);
        expect(rect.bottom).to.be.at.most(400);
      })
      .focus();
    cy.get('[data-slot="tooltip-content"]').should('be.visible');
    pressNativeKey('Enter');
    cy.get('[data-slot="shell-about-dialog"]').should('be.visible');
    pressNativeKey('Escape');
    cy.get('[data-slot="shell-about-dialog"]').should('not.exist');
    cy.get('[data-slot="shell-about-command"]').should('be.focused');
    // Reopening must keep the modal buttons above their own animated backdrop.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      cy.get('[data-slot="shell-about-command"]').click();
      cy.get('[data-slot="shell-about-dialog"]')
        .should('be.visible')
        .find('button')
        .filter(':has(.sr-only)')
        .click();
      cy.get('[data-slot="shell-about-dialog"]').should('not.exist');
      cy.get('[data-slot="shell-about-command"]').should('be.focused');
    }
    cy.document().its('documentElement.scrollWidth').should('be.at.most', 640);
  });

  it('hides the left navigation rail in focus mode while keeping the main shell route visible', () => {
    // Focus mode removes the rail from interaction without inventing a hidden brand menu.
    visitShellRouteWithUiLayout('/plugins', { focusMode: true });

    cy.get('[data-slot="app-shell-left-navigation"]').should('not.exist');
    cy.get('[data-slot="left-navigation-rail"]').should('not.exist');
    cy.get('[data-slot="shell-app-menu-trigger"]').should('not.exist');
    cy.get('[data-slot="app-shell-main"]').should('exist');
    cy.get('[data-slot="app-shell-outlet"]').should('exist');
    cy.get('[data-slot="app-shell-outlet"]')
      .contains(/^Plugins$/)
      .should('be.visible');
  });

  it('retains the same shell through session revalidation and opens Code from another route', () => {
    // Hold real requests so the outgoing page must survive both mouse and keyboard navigation.
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    stubE2eJsonApi('GET', '/workspace/files', []);
    visitShellRouteWithUiLayout('/canvas');
    cy.get('[data-testid="canvas-viewport"]').should('be.visible');
    const { assertRetained, releaseSession, holdSession, sessionRequestCount } =
      captureSessionRevalidation();
    cy.then(holdSession);
    cy.get('[data-slot="shell-more-navigation"]').click();
    cy.get('[data-slot="left-navigation-link"][href="/plugins"]').click();
    cy.wrap(null).should(() => expect(sessionRequestCount()).to.equal(1));
    cy.location('pathname').should('equal', '/canvas');
    cy.get('[data-testid="canvas-viewport"]').should('be.visible');
    cy.get('[data-slot="canvas-workspace-tab"]').should('be.visible');
    cy.get('[data-slot="app-shell-outlet"]')
      .contains(/^Plugins$/)
      .should('not.exist');
    assertRetained();
    releaseSession();
    cy.get('[data-slot="app-shell-outlet"]')
      .contains(/^Plugins$/)
      .should('be.visible');
    assertRetained();
    cy.then(holdSession);
    cy.get('[data-slot="shell-project-code-command"]').focus();
    pressNativeKey('Enter');
    cy.wrap(null).should(() => expect(sessionRequestCount()).to.equal(2));
    cy.location('pathname').should('equal', '/plugins');
    cy.get('[data-slot="app-shell-outlet"]')
      .contains(/^Plugins$/)
      .should('be.visible');
    cy.get('[data-slot="canvas-code-workspace-surface"]').should('not.exist');
    assertRetained();
    releaseSession();
    cy.get('[data-slot="canvas-code-workspace-surface"]').should('be.visible');
    cy.get('[data-slot="canvas-code-main-tab"]').should('have.attr', 'aria-selected', 'true');
    cy.window().its('history.state.usr').should('not.have.property', 'canvasWorkbench');
    assertRetained();
    cy.then(() => {
      expect(
        sessionRequestCount(),
        'consuming state does not revalidate and remount Canvas'
      ).to.equal(2);
    });
  });

  it('keeps Canvas and SQL intact until each destination is admitted', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/canvas');
    const viewport = '[data-testid="canvas-viewport"]';
    const editor = '[data-slot="sql-worksheet-editor"]';
    const main = '[data-slot="app-shell-main"]';
    cy.get(viewport).should('be.visible').as('originalCanvas', { type: 'static' });
    const { holdSession, releaseSession, assertRetained } = captureSessionRevalidation();
    cy.then(holdSession);
    cy.get('[data-slot="left-navigation-rail"] [href="/sql"]').click();
    cy.get(main).should('have.attr', 'aria-busy', 'true');
    cy.get('@originalCanvas').should('be.visible');
    cy.get('[data-slot="canvas-workspace-tab"]').should('be.visible');
    cy.get(editor).should('not.exist');
    assertRetained();
    releaseSession();
    cy.get(editor).should('be.visible').as('originalEditor', { type: 'static' });
    cy.get(main).should('not.have.attr', 'inert');
    cy.then(holdSession);
    cy.get('#shell-canvas-navigation').click();
    cy.get(main).should('have.attr', 'inert');
    cy.get('@originalEditor').should('be.visible');
    cy.get('@originalCanvas').should('not.be.visible');
    assertRetained();
    releaseSession();
    cy.get('@originalCanvas').should('be.visible');
    cy.get('@originalEditor').should('not.be.visible');
    cy.get('[data-slot="workbench-document-strip"] [role="tab"]').contains(/SQL/).click();
    cy.get('@originalEditor').should('be.visible');
    cy.get(main).should('not.have.attr', 'aria-busy');
    assertRetained();
  });

  it('opens a SQL sheet from the shared plus before SQL has ever mounted', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/canvas');
    cy.get('[data-testid="canvas-viewport"]').should('be.visible');
    const plus = '[data-slot="workbench-document-strip"] [data-slot="canvas-new"]';
    cy.get(plus).should('have.length', 1).click();
    cy.contains('[data-slot="document-choices"] button', /^SQL$/).click();
    cy.location('pathname').should('equal', '/sql');
    cy.contains('[role="tab"][aria-selected="true"]', 'Query 1').should('be.visible');
    cy.get(plus).should('have.length', 1);
  });

  it('names a new canvas from a direct SQL session', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/sql');
    cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
    cy.get('[data-slot="canvas-new"]').click();
    cy.get('[data-slot="canvas-create-document"]').click();
    cy.get('[data-slot="canvas-document-name-form"] input').should('be.focused').type('From SQL');
    cy.get('[data-slot="canvas-document-name-form"] button[type="submit"]')
      .should('be.enabled')
      .click();
    cy.get('[role="tab"]').should(($tabs) => {
      const created = $tabs.filter((_, tab) => tab.textContent === 'From SQL');
      expect(created).to.have.length(1);
      expect(created).to.have.attr('aria-selected', 'true');
    });
  });

  it('opens the model catalogue directly from a fresh SQL session', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/sql');
    cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
    cy.get('[data-slot="canvas-new"]').click();
    cy.contains('[data-slot="document-choices"] button', /^Model$/).click();
    cy.location('pathname').should('equal', '/canvas');
    cy.get('[data-slot="canvas-add-node-catalog-results"]').should('be.visible');
  });

  it('activates the retained Canvas before opening its creation catalogue from SQL', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/canvas');
    const viewport = '[data-testid="canvas-viewport"]';
    cy.get(viewport).should('be.visible');
    cy.get('[data-slot="left-navigation-rail"] [href="/sql"]').click();
    cy.get('[data-slot="sql-worksheet-editor"]')
      .should('be.visible')
      .as('keptSql', { type: 'static' });
    cy.get(viewport).should('not.be.visible');
    cy.get('[data-slot="canvas-new"]').click();
    cy.contains('[data-slot="document-choices"] button', /^Model$/).click();
    cy.location('pathname').should('equal', '/canvas');
    cy.get(viewport).should('be.visible');
    cy.get('[data-slot="canvas-add-node-catalog-results"]').should('be.visible');
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get('[data-slot="workbench-document-strip"] [role="tab"]').contains(/SQL/).click();
    cy.get('@keptSql').should('be.visible');
  });

  it('keeps the Explorer header and filter aligned when switching between Canvas and Model', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    stubE2eJsonApi('GET', '/workspace/warehouse/connections', [
      { id: 'warehouse-a', name: 'Demo warehouse', type: 'postgres', database: 'dvt' },
    ]);
    visitShellRouteWithUiLayout('/canvas');
    cy.get('[data-slot="canvas-workspace-surface"]').should('be.visible');
    const project = '[data-slot="comparison-explorer"] [data-slot="canvas-explorer-panel"]:visible';
    const input = '[data-slot="canvas-model-inputs"]';
    const sources = '[data-slot="canvas-relational-tree-sources"]';
    const models = '[data-slot="canvas-explorer-models"]';
    const explorer = project;
    openConnectionPanel(project);
    cy.get(`${project} button[aria-label="Demo warehouse"]`).click();
    cy.get(`${project} button[aria-label="Details: Demo warehouse"]`).click();
    cy.get(`${project} ${resourcesPanel}`).click();
    cy.get(`${project} ${catalogueSearch}`).type('orders');
    cy.get(`${project} ${catalogueSearch}`)
      .then(($search) => $search[0]!.getBoundingClientRect())
      .as('projectSearchBounds', { type: 'static' });
    cy.get(project).screenshot('explorer-project');

    openWorkbenchModel();
    cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
    cy.get(explorer).find(models).should('be.visible');
    assertRetainedConnection(explorer);
    cy.get<DOMRect>('@projectSearchBounds').then((projectBounds) => {
      cy.get(`${explorer} ${catalogueSearch}`).should(($search) => {
        const bounds = $search[0]!.getBoundingClientRect();
        expect(bounds.top, 'search vertical position').to.be.closeTo(projectBounds.top, 1);
        expect(bounds.left, 'search horizontal position').to.be.closeTo(projectBounds.left, 1);
        expect(bounds.width, 'search width').to.be.closeTo(projectBounds.width, 1);
      });
    });
    cy.get(`${explorer} ${catalogueSearch}`).should('have.value', 'orders');
    const dock = '[data-slot="canvas-model-inspector-dock"]:visible';
    cy.get(`${explorer} ${input}`).should('not.exist');
    cy.get(`${dock} ${input} ${sources}`)
      .should('contain.text', 'orders')
      .and('contain.text', 'customers');
    cy.get(`${dock} [data-slot="canvas-model-input-search"]`).type('orders');
    cy.get(`${dock} ${input} ${sources}`)
      .should('contain.text', 'orders')
      .and('not.contain.text', 'customers');
    cy.get(explorer).screenshot('explorer-model');
    const trigger = `${dock} ${input} button[aria-expanded]`;
    cy.get(trigger).should('have.attr', 'aria-expanded', 'true').focus();
    pressNativeKey('Enter');
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false');
    cy.get(`${dock} ${input} ${sources}`).should('not.be.visible');
    cy.get(`${explorer} ${catalogueSearch}`).clear().type('customers').should('be.visible');
    cy.get(trigger).focus();
    pressNativeKey('Enter');
    cy.get(`${dock} ${input} ${sources}`)
      .should('be.visible')
      .and('contain.text', 'orders')
      .and('not.contain.text', 'customers');
    cy.get(`${dock} [data-slot="canvas-model-input-search"]`).clear();
    cy.get(`${dock} ${input} ${sources}`).should('contain.text', 'customers');
    cy.get('[data-slot="canvas-workspace-tab"]').click();
    cy.get(`${project} ${models}`).should('be.visible');
    cy.get(`${project} ${catalogueSearch}`).should('have.value', 'customers');
    assertRetainedConnection(project);
  });

  it('retains the Explorer and records Canvas selection in the shell Log', () => {
    assertCanvasSelectionLog(() => visitShellRouteWithUiLayout('/canvas'));
  });

  it('identifies a LIVE view and removes stale capture controls when editing the search', () => {
    stubSourceCatalogue();
    stubE2eJsonApi('GET', '/workspace/local-data/datasets', []);
    visitShellRouteWithUiLayout('/local-data');
    cy.contains('header label', 'Connection').should('be.visible');
    cy.contains('h2', 'Examples with DuckDB').should('be.visible');
    cy.get('input[aria-label="Table name"]').should('not.exist');
    cy.contains('label', 'Connection').find('select').select('Postgres QA');
    cy.get('input[aria-label="Table name"]').type('sales{enter}');
    cy.contains('option', 'demo_sales_stage.staged_sales_lines · View · LIVE only')
      .parent()
      .select(1);
    cy.contains('button', /^Capture$/).should('be.disabled');
    cy.contains('[role="status"]', 'ordinary table').should('be.visible');
    cy.get('input[aria-label="Table name"]').clear().type('other');
    cy.contains('button', /^Capture$/).should('not.exist');
    cy.contains('option', 'staged_sales_lines').should('not.exist');
    cy.then(() =>
      expect(getE2eApiCalls('/workspace/local-data/captures', 'POST')).to.have.length(0)
    );
  });

  it('recovers the DuckDB catalogue without reloading or posting a capture', () => {
    stubSourceCatalogue();
    const heads = '/workspace/local-data/datasets';
    let statusCode = 404;
    stubE2eApi('GET', heads, () => ({ statusCode, body: statusCode === 200 ? [] : {} }));
    visitShellRouteWithUiLayout('/local-data');
    cy.contains('[role="alert"]', 'DuckDB').should('be.visible');
    cy.contains('h2', 'Examples with DuckDB').should('not.exist');
    cy.get('select[aria-label="Saved datasets"]').should('not.exist');
    cy.screenshot('duckdb-unavailable', { capture: 'viewport' });
    cy.then(() => {
      statusCode = 403;
    });
    cy.contains('button', 'Retry').click();
    cy.get('[role="alert"]').should('contain.text', 'permission');
    cy.then(() => {
      statusCode = 503;
    });
    cy.contains('button', 'Retry').click();
    cy.get('[role="alert"]').should('contain.text', 'Check your connection');
    cy.then(() => {
      statusCode = 200;
    });
    cy.contains('button', 'Retry').click();
    cy.contains('header label', 'Connection').should('be.visible');
    cy.contains('header select option', 'Postgres QA').should('exist');
    cy.get('[role="alert"]').should('not.exist');
    cy.contains('h2', 'Examples with DuckDB').should('be.visible');
    cy.then(() => {
      expect(getE2eApiCalls(heads, 'GET')).to.have.length(4);
      expect(getE2eApiCalls('/workspace/local-data/captures', 'POST')).to.have.length(0);
    });
  });

  it('opens Model from Runs without bringing the Canvas surface to the foreground', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    stubE2eJsonApi('GET', '/runs', {
      items: [{ runId: 'run_model', status: 'COMPLETED', environmentId: 'e2e-env' }],
    });
    visitShellRouteWithUiLayout('/runs');
    cy.get('[data-slot="run-operational-table"] a[href="/runs/run_model"]').should('be.visible');
    enterSemanticWithoutCanvas();
    cy.document().should((doc) => expect(canvasCardsPainted(doc)).to.equal(false));
    cy.get('#shell-canvas-navigation').click();
    cy.document().should((doc) => expect(canvasCardsPainted(doc)).to.equal(true));
    cy.get('[data-testid="canvas-viewport"]').should('be.visible');
  });

  it('follows pointer and keyboard focus between visible editors before returning to one pane', () => {
    stubShellApis(['workspace:sql:execute']);
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/sql');
    cy.viewport(1440, 850);
    const split = '[data-slot="workbench-compare"]';
    cy.get(split).click();
    cy.get('[data-document="canvas"] .react-flow__pane:visible').first().click(14, 14);
    cy.location('pathname').should('equal', '/canvas');
    cy.get('[data-document="canvas"]').should('have.attr', 'data-route-document', '/canvas');
    const flowCommands = '[data-slot="shell-preview-command"],[data-slot="shell-run-command"]';
    cy.get(flowCommands).should('have.length', 2);
    const editor = '[data-document="sql"] .monaco-editor:visible textarea.inputarea';
    const { holdSession, releaseSession } = captureSessionRevalidation();
    cy.then(holdSession);
    cy.get(editor).first().as('focusedPaneEditor', { type: 'static' }).focus();
    cy.get('[data-slot="app-shell-main"]').should('have.attr', 'inert');
    cy.get('@focusedPaneEditor').should('not.be.focused');
    releaseSession();
    cy.get('[data-document="sql"]').should('have.attr', 'data-route-document', '/sql');
    cy.get('@focusedPaneEditor').should('be.focused');
    cy.location('pathname').should('equal', '/sql');
    cy.get(flowCommands).should('not.exist');
    cy.contains('[role="tab"][aria-selected="true"]', 'SQL').should('be.visible');
    cy.get(editor).first().should('be.focused');
    cy.get('[data-slot="shell-model-sql-command"]').click();
    cy.get(split).should('have.attr', 'aria-pressed', 'false');
    cy.get('[data-document="canvas"]').should('not.be.visible');
    cy.get(split).click();
    cy.get(split).should('have.attr', 'aria-pressed', 'true');
    cy.get(split).click();
    cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
    cy.get('[data-document="canvas"]').should('not.be.visible');
  });

  for (const width of [1024, 1440]) {
    it(`keeps the Flow frame while comparing SQL activity at ${width}px`, () => {
      stubShellApis(['workspace:sql:execute', 'workspace:sql-history:view']);
      stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
      cy.viewport(width, 850);
      visitShellRouteWithUiLayout('/canvas');
      const canvas = '[data-document="canvas"] [data-testid="canvas-viewport"]';
      cy.get(canvas).find('.react-flow__node').should('be.visible');
      cy.get('[data-slot="workbench-compare"]').click().should('have.attr', 'aria-pressed', 'true');
      cy.contains('[role="tab"]', 'SQL editor').click();
      cy.location('pathname').should('equal', '/sql');
      const explorer = '[data-slot="comparison-explorer"] [data-slot="canvas-explorer-panel"]';
      cy.get(explorer).should('be.visible');
      cy.get(canvas)
        .should('be.visible')
        .then(($graph) => {
          const { left, width: graphWidth } = $graph[0]!.getBoundingClientRect();
          for (const [label, panel] of [
            ['History', 'history'],
            ['Metrics', 'metrics'],
          ]) {
            cy.get(`button[aria-label="${label}"]`).click();
            cy.get(`[data-slot="sql-worksheet-output"][data-panel="${panel}"]`).should(
              'be.visible'
            );
            cy.get(explorer).should('have.length', 1).and('be.visible');
            cy.get(canvas).should(($current) => {
              const frame = $current[0]!.getBoundingClientRect();
              expect($current[0]).to.equal($graph[0]);
              expect(frame.left, 'Flow origin').to.be.closeTo(left, 1);
              expect(frame.width, 'Flow width').to.be.closeTo(graphWidth, 1);
            });
          }
          cy.contains('[role="tab"]', 'SQL editor').click();
          cy.get('[data-slot="sql-worksheet-editor"] .monaco-editor:visible').should('be.visible');
        });
      cy.location('pathname').should('equal', '/sql');
    });
  }

  it('opens Model directly from a fresh SQL session', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/sql');
    cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
    enterSemanticWithoutCanvas();
  });

  it('opens Model from project Code before there is a retained model tab', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    stubShellRetainedFile();
    visitShellRouteWithUiLayout('/canvas');
    cy.get('[data-slot="shell-project-code-command"]').click();
    cy.get('[data-slot="canvas-code-workspace-surface"]').should('be.visible');
    enterSemanticWithoutCanvas();
  });

  it('enters Semantic directly from SQL and project Git Code', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    stubShellRetainedFile();
    visitShellRouteWithUiLayout('/canvas');
    openWorkbenchModel();
    cy.get('[data-slot="shell-model-sql-command"]').click();
    cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
    enterSemanticWithoutCanvas();
    cy.location('pathname').should('equal', '/canvas');
    cy.get('[data-slot="shell-project-code-command"]').click();
    cy.get('[data-slot="canvas-code-workspace-surface"]').should('be.visible');
    enterSemanticWithoutCanvas();
  });

  it('keeps shell Canvas and Git entries across retained surfaces and respects pending Model edits', () => {
    // Navigation belongs to the shell, independently of retained Canvas, Code and Model panels.
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    stubShellRetainedFile();
    visitShellRouteWithUiLayout('/canvas');
    const canvas = '[data-slot="canvas-workspace-surface"]';
    const code = '[data-slot="canvas-code-workspace-surface"]';
    const model = '[data-slot="canvas-model-editor"]';
    const modelViewport = `${model} [data-slot="canvas-relational-tree-viewport"], ${model} [data-slot="canvas-relational-tree-draft-viewport"]`;
    cy.get(`${canvas} [data-testid="canvas-viewport"]`).as('retainedCanvas', { type: 'static' });
    assertShellCanvasEntries();
    assertShellDestinationLabels();
    cy.get('[data-slot="shell-project-code-command"]').click();
    cy.get(code).should('be.visible');
    cy.get(`${code} [data-workspace-path="notes.md"]`).click();
    cy.get(`${code} .monaco-editor`).should('be.visible').as('retainedCode', { type: 'static' });
    cy.get(canvas).should('have.attr', 'inert');
    assertShellCanvasEntries('code');
    assertNavigationTargetGeometry();
    cy.get('[data-slot="shell-project-code-command"]').should('have.attr', 'aria-expanded', 'true');
    cy.get('a[data-slot="left-navigation-link"][href="/canvas"]').click();
    cy.get(canvas).should('be.visible');
    // Repeated Canvas activation opens Elements; it must not collapse or recreate the graph.
    cy.get('a[data-slot="left-navigation-link"][href="/canvas"]')
      .click()
      .should('have.attr', 'aria-expanded', 'true');
    cy.get(`[data-slot="comparison-explorer"] [data-slot="canvas-explorer-panel"]:visible`).should(
      'have.length',
      1
    );
    openWorkbenchModel();
    assertModelDraftIsDurable();
    cy.get(modelViewport).as('retainedModel', { type: 'static' });
    assertShellCanvasEntries('semantic');
    let initialWrites = 0;
    cy.then(() => {
      initialWrites = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
    });
    cy.get('[data-slot="canvas-workspace-tab"]').click();
    assertShellCanvasEntries();
    cy.get('[data-slot="canvas-code-main-tab"]').click();
    assertShellCanvasEntries('code');
    cy.get<JQuery<HTMLElement>>('@retainedCode').then(($original) => {
      cy.get(`${code} .monaco-editor`).should(($current) =>
        expect($current[0]).to.equal($original[0])
      );
    });
    cy.get('[data-slot="canvas-model-main-tab"]').click();
    assertShellCanvasEntries('semantic');
    cy.get<JQuery<HTMLElement>>('@retainedModel').then(($original) => {
      cy.get(modelViewport).should(($current) => expect($current[0]).to.equal($original[0]));
    });
    assertPendingModelRouteRejection(modelViewport);
    cy.get('[data-slot="canvas-workspace-tab"]').click();
    assertShellCanvasEntries();
    cy.get<JQuery<HTMLElement>>('@retainedCanvas').then(($original) => {
      cy.get(`${canvas} [data-testid="canvas-viewport"]`).should(($current) =>
        expect($current[0]).to.equal($original[0])
      );
    });
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(initialWrites);
      expect(getE2eApiCalls(/^\/workspace\/files\//, 'POST')).to.have.length(0);
    });
  });

  it('uses one drawer controls row and restores fully hidden tabs through a visible keyboard action', () => {
    // The title-only row took content space; removing it must keep close and tab restoration reachable.
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/canvas');
    openWorkbenchModel();
    revealOperationalDrawer();
    const drawer = '[data-slot="bottom-operational-drawer"]';
    const controls = '[data-slot="bottom-operational-drawer-controls"]';
    const close = '[data-slot="bottom-operational-drawer-close"]';
    cy.get(drawer)
      .should('have.attr', 'role', 'region')
      .and('have.attr', 'aria-label', 'Flow operations');
    cy.get(
      '[data-slot="bottom-operational-drawer-header"], [data-slot="bottom-operational-drawer-title"]'
    ).should('not.exist');
    cy.get(controls).should(($controls) => {
      const row = $controls[0]!;
      const bounds = row.getBoundingClientRect();
      const content = row.nextElementSibling!.getBoundingClientRect();
      const surface = row.parentElement!.getBoundingClientRect();
      const closeControl = row.querySelector(close)!;
      expect(row.querySelector('[role="tablist"]')).not.to.be.null;
      expect(closeControl.closest('[role="tablist"]')).to.be.null;
      expect(bounds.height, 'one controls row at desktop width').to.be.at.most(44);
      expect(content.top).to.be.closeTo(bounds.bottom, 1);
      expect(content.height, 'remaining height belongs to content').to.be.closeTo(
        surface.height - bounds.height - 1,
        2
      );
    });
    cy.get(drawer).screenshot('compact-operational-drawer');
    cy.get('[data-slot="bottom-operational-drawer-tab-close"]').each(($button) => {
      cy.wrap($button).click();
    });
    cy.get(`${drawer} [role="tablist"]`).should('not.exist');
    cy.get('[data-slot="bottom-operational-drawer-restore"]')
      .should('be.visible')
      .focus()
      .should('be.focused');
    pressNativeKey('Enter');
    cy.get('[data-restore-tab="data:operation"]').should('be.visible').focus();
    pressNativeKey('Enter');
    cy.get('[data-slot="bottom-operational-drawer-tab"][data-tab="data:operation"]').should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.viewport(640, 480);
    cy.get(controls).should(($row) => {
      expect($row[0]!.scrollWidth).to.be.at.most($row[0]!.clientWidth + 1);
    });
    cy.get(close).should('be.visible').focus();
    pressNativeKey('Enter');
    cy.get(drawer).should('not.exist');
  });

  it('opens Log in the workbench on a route without contextual drawer tabs', () => {
    visitShellRouteWithUiLayout('/cost');
    cy.get('[data-slot="shell-menu-trigger"]').click();
    cy.contains('[role="menuitemcheckbox"]', /^Operations$/).should('not.exist');
    pressNativeKey('Escape');
    cy.get('#shell-operational-log').click();
    cy.get('[data-slot="shell-operational-workspace"][data-view="log"]').should('be.visible');
    cy.get('[data-slot="bottom-operational-drawer"]').should('not.exist');
    cy.get('#shell-operational-log').click();
    cy.get('[data-slot="shell-operational-workspace"]').should('not.exist');
    cy.get('[data-slot="shell-model-sql-command"]').click();
    assertSelectedNavigation('sql');
    cy.get('#shell-operational-log').click();
    assertSelectedNavigation('log');
    cy.get('#shell-operational-log').click();
    assertSelectedNavigation('sql');
  });

  it('resizes the operational drawer without losing the selected expression or saving a draft', () => {
    stubStatefulCanvasDraftAuthoring({ canvasKind: 'transformation', substraitInnerJoin: true });
    visitShellRouteWithUiLayout('/canvas', { bottomDrawerVisible: false });
    openWorkbenchModel();
    assertModelDraftIsDurable();
    cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').click();
    const expressionTab = '[data-slot="canvas-operation-tree-tab"]';
    cy.get(expressionTab).click().should('have.attr', 'aria-selected', 'true');
    const expression =
      '[data-slot="canvas-relational-tree-inline-editor"] [data-slot="canvas-relational-expression-tree"]';
    cy.get(expression).find('[data-slot="canvas-relational-expression-node"]').first().click();
    // An explicit zoom must survive every resize along with the expression identity.
    cy.get(expression).find('button[aria-label="Zoom in"]').click();
    revealOperationalDrawer();
    cy.get('[data-slot="bottom-operational-drawer-tab"][data-tab="data:operation"]').click();

    const handle = '#app-shell-bottom-drawer-resize-handle';
    const drawer = '#app-shell-bottom-drawer-panel';
    assertOperationalDrawerSeparatorAppearance();

    cy.get(expression).then(($semantic) => {
      const semanticElement = $semantic[0];
      const expressionText = $semantic.text();
      const selectedExpression = $semantic
        .find('[aria-pressed="true"]')
        .attr('data-semantic-node-id');
      expect(selectedExpression, 'selected expression identity').to.be.a('string');
      const saveCount = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      dragOperationalDrawerTo(95);
      cy.get(drawer).should('have.attr', 'data-panel-size', '90.0');
      cy.get(handle).should('be.visible');
      cy.get(expressionTab).should('have.attr', 'aria-selected', 'true');
      dragOperationalDrawerTo(35);
      cy.get(drawer).should(($drawer) => {
        expect(Number($drawer.attr('data-panel-size'))).to.be.closeTo(35, 1);
      });

      cy.get(handle).focus().should('be.focused');
      pressNativeKey('Home');
      cy.get(drawer).should('have.attr', 'data-panel-size', '90.0');
      pressNativeKey('End');
      cy.get(drawer).should(($drawer) => {
        expect(
          $drawer[0]!.getBoundingClientRect().height,
          'minimum usable drawer height'
        ).to.be.closeTo(160, 2);
      });
      pressNativeKey('ArrowUp');
      cy.get(expression).should(($current) => {
        expect($current[0]).to.equal(semanticElement);
        expect($current.text()).to.equal(expressionText);
        expect($current.find('[aria-pressed="true"]').attr('data-semantic-node-id')).to.equal(
          selectedExpression
        );
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.lengthOf(saveCount);
      });
      cy.get(expressionTab).should('have.attr', 'aria-selected', 'true');
      cy.get('[data-slot="bottom-operational-drawer-tab"][data-tab="data:operation"]').should(
        'have.attr',
        'aria-selected',
        'true'
      );
      assertResizedDrawerSurvivesReopenAndReload(saveCount);
    });
  });
});
