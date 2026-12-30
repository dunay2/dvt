/**
 * Owned concern: zoom and source-rail layout preserve the draft, search and graph fit.
 * @baseline SaveWorkspaceGraphDraft: viewport gestures do not persist draft changes.
 * @decision Measure all writes after the hydrated model has been durably synchronized.
 * @decision Observe rendered Fit centering before capturing the camera for a pan gesture.
 * @decision Await all three node measurements before issuing the public Fit gesture.
 * @decision Keep retained Code browsing journeys separate while preserving spec hooks and order.
 * @consequence Bootstrap normalization cannot race the viewport-only assertions.
 * @version 1.0.2
 */

import { revealOperationalDrawer } from '../../support/canvasExecutionSelection';
import {
  adoptLiveDbtProjectFileAuthority,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import { getE2eApiCalls, installE2eApiFetchStub, resetE2eApiStubs } from '../../support/e2eApiStub';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveWorkspaceFile,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import { verifyRepeatedDbtProjectCodeBrowsing } from '../../support/relationalWorkbench/dbtProjectCodeBrowsing';
import {
  verifyWheelZoom,
  revealCardDetails,
  verifyCompleteTreeFit,
} from '../../support/relationalWorkbench/geometry';
import {
  visitWorkbenchCanvas,
  openWorkbenchModel,
  revealWorkbenchCard,
  setWorkbenchInputsOpen,
} from '../../support/relationalWorkbench/navigation';
import {
  hoverWorkbenchCard,
  moveWorkbenchCard,
  panWorkbenchViewport,
} from '../../support/relationalWorkbench/pointer';
import { verifyRetainedProjectCodeBrowsing } from '../../support/relationalWorkbench/projectCodeBrowsing';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

function assertWrappedTabs(list: HTMLElement): void {
  const { left, right, top, bottom } = list.getBoundingClientRect();
  expect(list.scrollWidth, 'wrapped tab list').to.be.at.most(list.clientWidth);
  const items = list.querySelectorAll('[role="tab"]');
  expect(items.length).to.be.at.least(3);
  for (const tab of items) {
    const rect = tab.getBoundingClientRect();
    expect(rect.left).to.be.at.least(left - 1);
    expect(rect.right).to.be.at.most(right + 1);
    expect(rect.top).to.be.at.least(top - 1);
    expect(rect.bottom).to.be.at.most(bottom + 1);
  }
}

function assertExplorerWidth(scope: string, widthPercent: number): void {
  cy.get(`${scope} [data-panel-id$="-dock"]`)
    .should('be.visible')
    .should(($dock) => {
      const dock = $dock[0];
      if (dock === undefined) throw new Error('Expected the visible explorer dock.');
      const group = dock.parentElement;
      if (group === null) throw new Error('Expected the explorer dock to belong to a panel group.');
      const groupWidth = group.getBoundingClientRect().width;
      expect(groupWidth, 'the panel group has a measured width').to.be.greaterThan(0);
      expect(
        Number(dock.getAttribute('data-panel-size')),
        'rendered panel percentage'
      ).to.be.closeTo(widthPercent, 0.1);
      expect(
        (dock.getBoundingClientRect().width / groupWidth) * 100,
        'visible width percentage'
      ).to.be.closeTo(widthPercent, 0.25);
    });
}

function assertModelCardTypography(): void {
  // Main and Model share type roles, while Model keeps its geometry and neutral operation identity.
  cy.get('[data-slot="canvas-relational-tree-node"]').should(($nodes) => {
    for (const node of $nodes.toArray()) {
      const style = node.ownerDocument.defaultView!.getComputedStyle(node);
      const title = node.querySelector<HTMLElement>('[data-slot="canvas-relational-node-title"]')!;
      const titleStyle = node.ownerDocument.defaultView!.getComputedStyle(title);
      expect(style.fontFamily).to.contain('IBM Plex Sans');
      expect(titleStyle.fontSize).to.equal('14px');
      expect(titleStyle.lineHeight).to.equal('20px');
      expect(titleStyle.textOverflow).to.equal('ellipsis');
      expect(title.getAttribute('title')).to.equal(title.textContent);
      expect(style.height, 'summary geometry is unchanged').to.equal('76px');
      expect(style.boxShadow).not.to.equal('none');
      const token =
        node.getAttribute('aria-selected') === 'true' ? '--surface-selected' : '--surface-elevated';
      const color = style.getPropertyValue(token).trim();
      const rgb = [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16));
      expect(style.backgroundColor, `${node.dataset.operator} uses the common surface`).to.equal(
        `rgb(${rgb.join(', ')})`
      );
    }
  });
  cy.get('[data-slot="canvas-relational-tree-source"] > span:first-child span span')
    .should('have.css', 'font-size', '14px')
    .and('have.css', 'line-height', '20px')
    .should(($name) => {
      expect(
        $name[0]!.ownerDocument.defaultView!.getComputedStyle($name[0]!).fontFamily
      ).to.contain('IBM Plex Sans');
    });
  cy.get('[data-slot="canvas-relational-tree-output"]').should(($output) => {
    const output = $output[0]!;
    const window = output.ownerDocument.defaultView!;
    const style = window.getComputedStyle(output);
    const identity = output.querySelector(
      '[data-slot="canvas-relational-tree-output-open"] > span'
    )!;
    const name = window.getComputedStyle(identity.children[0]!);
    const label = window.getComputedStyle(identity.children[1]!);
    expect(name.fontSize).to.equal('14px');
    expect(name.lineHeight).to.equal('20px');
    expect(label.fontSize).to.equal('12px');
    expect(label.lineHeight).to.equal('16px');
    const ring = style.getPropertyValue('--canvas-node-port-output-ring').trim();
    const rgb = [1, 3, 5].map((offset) => Number.parseInt(ring.slice(offset, offset + 2), 16));
    expect(style.borderTopColor, 'Output is a role rather than a successful execution').to.equal(
      `rgb(${rgb.join(', ')})`
    );
    expect(identity.clientWidth).to.be.at.most(output.clientWidth);
  });
}

function assertResizeHandlePresentation(
  selector: string,
  direction: 'horizontal' | 'vertical'
): void {
  cy.get(selector)
    .should('be.focused')
    .should(($handle) => {
      const handle = $handle[0];
      if (handle === undefined) throw new Error('Expected the focused resize handle.');
      const window = handle.ownerDocument.defaultView;
      if (window === null) throw new Error('Expected the resize handle browser window.');
      const style = window.getComputedStyle(handle);
      const hitArea = window.getComputedStyle(handle, '::after');
      const bounds = handle.getBoundingClientRect();
      expect(handle.matches(':focus-visible'), 'keyboard resize keeps a visible focus cue').to.be
        .true;
      expect(style.outlineStyle).to.equal('none');
      expect(style.boxShadow, 'one-pixel white focus offset').to.contain(
        'rgb(255, 255, 255) 0px 0px 0px 1px'
      );
      expect(style.boxShadow, 'outer focus ring').to.match(/0px 0px 0px 2px/);
      expect(hitArea.position).to.equal('absolute');
      expect(hitArea.content).not.to.equal('none');
      expect(Number.parseFloat(hitArea.top)).to.be.closeTo(0, 0.1);
      if (direction === 'horizontal') {
        expect(bounds.width, 'visible vertical divider').to.be.closeTo(2, 0.1);
        expect(Number.parseFloat(hitArea.width), 'horizontal pointer target').to.be.closeTo(4, 0.1);
        expect(Number.parseFloat(hitArea.height)).to.be.closeTo(bounds.height, 0.5);
        expect(hitArea.translate).to.match(/^-50%(?: 0px)?$/);
      } else {
        expect(bounds.height, 'visible horizontal divider').to.be.closeTo(2, 0.1);
        expect(Number.parseFloat(hitArea.height), 'vertical pointer target').to.be.closeTo(4, 0.1);
        expect(Number.parseFloat(hitArea.width)).to.be.closeTo(bounds.width, 0.5);
        expect(Number.parseFloat(hitArea.left)).to.be.closeTo(0, 0.1);
        expect(hitArea.translate).to.equal('0px -50%');
        expect(handle.children, 'continuous divider').to.have.length(0);
      }
    });
}

function assertInitialModelFrame(): void {
  cy.get('[data-slot="canvas-relational-tree-viewport"]').should(($surface) => {
    const frame = $surface[0]!.getBoundingClientRect();
    const cards = $surface[0]!.querySelectorAll(
      '[data-slot="canvas-relational-tree-node"], [data-slot="canvas-relational-tree-output-open"]'
    );
    expect(cards, 'sources, JOIN and output on entry').to.have.length(4);
    for (const card of cards) {
      const bounds = card.getBoundingClientRect();
      expect(bounds.width).to.be.greaterThan(0);
      expect(bounds.height).to.be.greaterThan(0);
      expect(bounds.left).to.be.at.least(frame.left);
      expect(bounds.right).to.be.at.most(frame.right);
      expect(bounds.top).to.be.at.least(frame.top);
      expect(bounds.bottom).to.be.at.most(frame.bottom);
      const hit = card.ownerDocument.elementFromPoint(
        bounds.left + bounds.width / 2,
        bounds.top + bounds.height / 2
      );
      expect(card.contains(hit), 'the centre is reachable without adjusting the view').to.equal(
        true
      );
    }
  });
}

function verifyModelSourceControlsAndFocus(modelZoom: string): void {
  setWorkbenchInputsOpen(true);
  cy.get('[data-slot="canvas-relational-tree-source-list"] > li').each(($row) => {
    const [source, add] = Array.from($row[0]!.querySelectorAll('button'));
    expect(source, 'source control').to.exist;
    expect(add, 'instance control').to.exist;
    const sourceBounds = source!.getBoundingClientRect();
    const addBounds = add!.getBoundingClientRect();
    const addCenter = addBounds.top + addBounds.height / 2;
    expect(addCenter, 'instance control stays beside its source').to.be.within(
      sourceBounds.top,
      sourceBounds.bottom
    );
  });
  assertModelDraftIsDurable();
  assertInitialModelFrame();
  // At the entry width the graph fits both sidebars at a fractional zoom.
  // Check exact CSS pixels at native scale and then return to the original width.
  cy.viewport(2048, 900);
  cy.get(modelZoom).should('have.text', '100%');
  assertModelCardTypography();
  setWorkbenchInputsOpen(false);
  // Verify the exact focus token at native scale before exercising fractional graph zoom.
  cy.get(modelZoom).should('have.text', '100%');
  revealWorkbenchCard('[data-slot="canvas-relational-tree-node"][data-operator="join"]');
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]')
    .should('be.focused')
    .and('have.css', 'outline-style', 'solid')
    .and('have.css', 'outline-width', '2px')
    .and('have.css', 'outline-offset', '2px');
}

function verifyNarrowModelReflow(): void {
  // 1280x900 at 200% browser zoom has a 640x450 CSS viewport; this tests reflow,
  // independently of the graph's own zoom control.
  cy.viewport(640, 450);
  cy.get('[data-slot="shell-active-canvas-identity"]').should(($identity) => {
    const bounds = $identity[0]!.getBoundingClientRect();
    $identity.find('[role="tab"], [data-slot="canvas-model-tab-close"]').each((_, control) => {
      const tab = control.getBoundingClientRect();
      expect(tab.left).to.be.at.least(bounds.left);
      expect(tab.right).to.be.at.most(bounds.right);
    });
  });
  revealWorkbenchCard('[data-slot="canvas-relational-tree-node"][data-operator="join"]');
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').click();
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').should(
    'have.attr',
    'aria-selected',
    'true'
  );
  cy.get('[data-canvas-inspector="true"]:visible').should(($panel) => {
    const bounds = $panel[0]!.getBoundingClientRect();
    expect(bounds.left).to.be.at.least(0);
    expect(bounds.right).to.be.at.most(640);
    expect(bounds.bottom).to.be.at.most(450);
  });
  cy.get('[data-slot="canvas-relational-collapse"]').should('be.visible').click();
  revealWorkbenchCard('[data-slot="canvas-relational-tree-node"][data-operator="join"]');
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]')
    .should('be.focused')
    .and('have.css', 'outline-style', 'solid')
    .should(($node) => {
      // CSS zoom snaps outlines to device pixels; reflow must preserve a visible focus cue.
      const style = $node[0]!.ownerDocument.defaultView!.getComputedStyle($node[0]!);
      expect(Number.parseFloat(style.outlineWidth)).to.be.greaterThan(0);
      expect(Number.parseFloat(style.outlineOffset)).to.be.greaterThan(0);
    });
  cy.get('[data-slot="canvas-model-toolbar"]').should(($footer) => {
    expect($footer[0]!.getBoundingClientRect().bottom).to.be.at.most(450);
  });
  cy.screenshot('semantic-editor-200-percent-equivalent-reflow');
}

function captureFittedWorkbenchCamera(
  viewport: string,
  onCamera: (camera: DOMMatrixReadOnly) => void
): void {
  cy.get(viewport).should(($viewport) => {
    // Fit is queued; the initial zoom already satisfies < 1 and is not its completion signal.
    const frame = $viewport[0]!.closest('.react-flow__pane')!.getBoundingClientRect();
    const nodes = Array.from($viewport[0]!.querySelectorAll<HTMLElement>('.react-flow__node'))
      .filter((node) => node.offsetWidth > 0 && node.offsetHeight > 0)
      .map((node) => node.getBoundingClientRect());
    expect(nodes.length, 'measured nodes fitted into the Canvas').to.be.greaterThan(0);
    const centerX =
      (Math.min(...nodes.map((node) => node.left)) + Math.max(...nodes.map((node) => node.right))) /
      2;
    const centerY =
      (Math.min(...nodes.map((node) => node.top)) + Math.max(...nodes.map((node) => node.bottom))) /
      2;
    expect(centerX, 'Fit centers the graph horizontally').to.be.closeTo(
      frame.left + frame.width / 2,
      2
    );
    expect(centerY, 'Fit centers the graph vertically').to.be.closeTo(
      frame.top + frame.height / 2,
      2
    );
    const camera = new DOMMatrixReadOnly($viewport[0]!.style.transform);
    expect(camera.a).to.be.lessThan(1);
    onCamera(camera);
  });
}

function assertReadOnlyCodeRejectsTyping({
  code,
  sourcePath,
}: {
  code: string;
  sourcePath: string;
}): void {
  cy.get('[data-slot="shell-project-code-command"]').click();
  cy.get(`${code} [data-workspace-path="${sourcePath}"]`).click();
  cy.get(`${code} [data-slot="workspace-file-code-editor"]`)
    .should('be.visible')
    .and('have.attr', 'data-file-path', sourcePath);
  cy.get(`${code} [data-testid="monaco-code-editor"]`).should('not.exist');
  cy.get(`${code} [data-testid="monaco-code-viewer"] .view-lines`).should(
    'contain.text',
    'handoff_loaded'
  );
  cy.get(`${code} [data-testid="monaco-code-viewer"] .view-line`).first().click();
  cy.get(`${code} [data-testid="monaco-code-viewer"] textarea.inputarea`)
    .should('have.prop', 'readOnly', true)
    .and('be.focused');
  cy.get(`${code} [data-testid="monaco-code-viewer"] textarea.inputarea`).type('handoff_blocked', {
    force: true,
    delay: 0,
  });
  cy.get(`${code} .view-lines`).should('not.contain.text', 'handoff_blocked');
  cy.get(`${code} [data-slot="code-working-tree-status"]`).should(
    'have.attr',
    'data-phase',
    'read_only'
  );
}

function seedCodeHandoffFiles({
  handoffRoot,
  handoffCanvas,
  sourcePath,
  targetPath,
  hashes,
}: {
  handoffRoot: string;
  handoffCanvas: string;
  sourcePath: string;
  targetPath: string;
  hashes: Record<string, string>;
}): void {
  seedLiveWorkspaceFiles({
    [`${handoffRoot}/dbt_project.yml`]:
      "name: git_handoff_dbt\nversion: '1.0'\nconfig-version: 2\nprofile: dvt_live_proof\nmodel-paths: ['models']\n",
    [sourcePath]: 'select 11 as handoff_loaded\n',
    [targetPath]: 'select 22 as handoff_target\n',
  }).then(() => adoptLiveDbtProjectFileAuthority(handoffRoot, handoffCanvas));
  for (const path of [sourcePath, targetPath]) {
    readLiveWorkspaceFile(path).then(({ status, body }) => {
      expect(status).to.equal(200);
      hashes[path] = (body as { contentSha256: string }).contentSha256;
      expect(hashes[path]).to.match(/^[a-f0-9]{64}$/);
    });
  }
}

function assertMeasuredWorkbenchFixture(main: string): void {
  cy.get(`${main} .react-flow__node`).should(($nodes) => {
    const nodes = $nodes.toArray();
    expect(
      nodes.map((node) => node.getAttribute('data-id')),
      'complete fixture before Fit'
    ).to.have.members(['source-customers', 'source-orders', 'join-transform']);
    for (const node of nodes) {
      expect(
        node.ownerDocument.defaultView!.getComputedStyle(node).visibility,
        `measured node ${node.getAttribute('data-id')}`
      ).to.equal('visible');
      expect(node.offsetWidth, 'measured width before Fit').to.be.greaterThan(0);
      expect(node.offsetHeight, 'measured height before Fit').to.be.greaterThan(0);
    }
  });
}

describe('Workbench viewport', () => {
  beforeEach(() => {
    stubWorkbenchScenario('saved-join');
  });
  it('uses the arrow and left drag for the background and an arrowless cross for cards', () => {
    // Panning must move the camera, while dragging a card must keep its separate gesture owner.
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    const main = '[data-slot="canvas-workspace-surface"]';
    const pane = `${main} .react-flow__pane`;
    const viewport = `${main} .react-flow__viewport`;
    const card = `${main} .react-flow__node.draggable`;
    let cardPosition = '';
    let camera: DOMMatrixReadOnly;

    cy.get(card).first().as('movableCard').should('have.css', 'cursor', 'crosshair');
    cy.get('@movableCard').then(($card) => {
      cardPosition = $card[0]!.style.transform;
    });
    cy.get(pane).should('have.css', 'cursor', 'default');
    cy.get(`${main} .react-flow__controls-interactive`).should('not.exist');
    assertMeasuredWorkbenchFixture(main);
    cy.get(`${main} .react-flow__controls-fitview`).click();
    captureFittedWorkbenchCamera(viewport, (fitted) => {
      camera = fitted;
    });
    panWorkbenchViewport(pane, 48, 24, () => {
      cy.get(pane).should('have.class', 'dragging').and('have.css', 'cursor', 'grabbing');
    });
    cy.get(pane).should('not.have.class', 'dragging').and('have.css', 'cursor', 'default');
    cy.get(viewport).should(($viewport) => {
      const moved = new DOMMatrixReadOnly($viewport[0]!.style.transform);
      expect(moved.m41).to.be.closeTo(camera.m41 + 48, 2);
      expect(moved.m42).to.be.closeTo(camera.m42 + 24, 2);
      expect(moved.a).to.equal(camera.a);
    });
    cy.get('@movableCard').should(($card) => {
      expect($card[0]!.style.transform).to.equal(cardPosition);
    });
    cy.get('@movableCard').find('[data-slot="graph-node-card-header"]').as('cardDragTarget');
    moveWorkbenchCard('@cardDragTarget', 30, 15);
    cy.get('@movableCard')
      .should('have.css', 'cursor', 'crosshair')
      .and(($card) => {
        expect($card[0]!.style.transform).not.to.equal(cardPosition);
      });
    cy.get(`${main} .react-flow__handle.source`)
      .first()
      .as('sourcePort')
      .should('have.css', 'cursor', 'grab');
    moveWorkbenchCard('@sourcePort', 24, -30, undefined, () => {
      cy.get('@sourcePort')
        .should('have.class', 'connectingfrom')
        .and('have.css', 'cursor', 'grabbing');
      cy.get(pane).should('have.css', 'cursor', 'default');
      cy.get('@movableCard').should('have.css', 'cursor', 'crosshair');
    });
    cy.get(pane).should('have.css', 'cursor', 'default');
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
    });
  });
  it('uses the same pointer policy in the synthetic composition laboratory', () => {
    // The composition lab consumes the same gesture contract as the persisted Canvas.
    cy.visit('/lab/relational-composition');
    cy.get('.react-flow__node.draggable').first().should('have.css', 'cursor', 'crosshair');
    cy.get('.react-flow__pane').should('have.css', 'cursor', 'default');
    panWorkbenchViewport('.react-flow__pane', 24, 16, () => {
      cy.get('.react-flow__pane')
        .should('have.class', 'dragging')
        .and('have.css', 'cursor', 'grabbing');
    });
    cy.get('.react-flow__pane')
      .should('not.have.class', 'dragging')
      .and('have.css', 'cursor', 'default');
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
    });
  });
  it(
    'retains the Canvas while browsing Git and opening a project file',
    verifyRetainedProjectCodeBrowsing
  );
  describe('Explorer layout', () => {
    const main = '[data-slot="canvas-workspace-surface"]';
    const layout = '[data-explorer-layout="workbench"]';
    const catalogue = '[data-slot="comparison-explorer"]';
    const canvasEntry = 'a[data-slot="left-navigation-link"][href="/canvas"]';
    const modelViewport = '[data-slot="canvas-relational-tree-viewport"]';
    const modelZoom = '[data-slot="canvas-relational-tree-zoom"]';
    const modelSearch = `${catalogue} [data-slot="canvas-explorer-catalogue-search"]`;
    const inputSearch = '[data-slot="canvas-model-input-search"]';
    const inputRows =
      '[data-slot="canvas-model-inspector-dock"] [data-slot="canvas-relational-tree-source"]';

    function assertProjectCatalogue(): void {
      cy.get(`${catalogue} [data-element-id]:visible`)
        .should('have.length', 1)
        .and('have.attr', 'data-element-id', 'join-transform');
      cy.get(`${catalogue} [data-slot="canvas-explorer-sources"]`)
        .should('not.be.visible')
        .find('[data-element-id]')
        .should(($sources) => {
          expect($sources.toArray().map((source) => source.dataset.elementId)).to.have.members([
            'source-customers',
            'source-orders',
          ]);
        });
    }

    beforeEach(() => {
      cy.viewport(1280, 720);
      visitWorkbenchCanvas();
      assertProjectCatalogue();
      assertExplorerWidth(layout, 22);
    });

    function resizeExplorer(
      scope: string,
      direction: 'LEFT' | 'RIGHT',
      widthPercent: number
    ): void {
      const handle = `${scope} [role="separator"][aria-label="Resize explorer"]`;
      cy.get(handle).focus();
      cy.press(Cypress.Keyboard.Keys[direction]);
      assertExplorerWidth(scope, widthPercent);
      // A working resize alone would miss a CSS regression in the hit target or keyboard focus.
      assertResizeHandlePresentation(handle, 'horizontal');
    }

    function reopenExplorerFromView(): void {
      cy.get('[data-slot="shell-menu-trigger"]').click();
      cy.get('[data-slot="canvas-explorer-view-command"]')
        .should('have.attr', 'aria-checked', 'false')
        .click();
      cy.get(canvasEntry).should('be.visible').and('have.attr', 'aria-expanded', 'true');
    }

    function assertCollapsedModelRailKeepsCamera(): void {
      let zoomBeforeCollapse = '';
      let expandedViewportWidth = 0;
      cy.get(modelZoom)
        .invoke('text')
        .then((zoom) => {
          zoomBeforeCollapse = zoom;
        });
      cy.get(modelViewport).then(($viewport) => {
        const viewport = $viewport[0];
        if (viewport === undefined) throw new Error('Expected the relational tree viewport.');
        expandedViewportWidth = viewport.clientWidth;
      });
      cy.get(`${catalogue} button[aria-label="Collapse explorer"]:visible`).click();
      cy.get(canvasEntry).should('be.focused').and('have.attr', 'aria-expanded', 'false');
      cy.get(modelViewport).should(($viewport) => {
        const viewport = $viewport[0];
        if (viewport === undefined) throw new Error('Expected the resized relational viewport.');
        expect(viewport.clientWidth).to.be.greaterThan(expandedViewportWidth);
      });
      cy.get(modelZoom).should(($zoom) => {
        expect($zoom.text(), 'collapsing the rail retains Model zoom').to.equal(zoomBeforeCollapse);
      });
      cy.get(`${modelSearch}:visible`).should('not.exist');
      cy.get('[data-slot="canvas-explorer-catalogue-search"]').should('not.be.visible');
      verifyCompleteTreeFit(modelViewport);
      cy.screenshot('semantic-editor-sources-collapsed');
    }

    function assertSharedDrawerKeyboardResize(): void {
      let drawerSizeBeforeResize = 0;
      // The shared primitive also owns the vertical drawer and its keyboard cue.
      revealOperationalDrawer();
      const drawer = '#app-shell-bottom-drawer-panel';
      const drawerHandle = '#app-shell-bottom-drawer-resize-handle';
      cy.get(drawer).then(($drawer) => {
        drawerSizeBeforeResize = Number($drawer.attr('data-panel-size'));
      });
      cy.get(drawerHandle).focus();
      cy.press(Cypress.Keyboard.Keys.UP);
      cy.get(drawer).should(($drawer) => {
        expect(Number($drawer.attr('data-panel-size'))).to.be.greaterThan(drawerSizeBeforeResize);
      });
      assertResizeHandlePresentation(drawerHandle, 'vertical');
      cy.press(Cypress.Keyboard.Keys.DOWN);
      cy.get(drawer).should(($drawer) => {
        expect(Number($drawer.attr('data-panel-size'))).to.be.closeTo(drawerSizeBeforeResize, 0.1);
      });
      cy.get('[data-slot="bottom-operational-drawer-close"]').click();
      cy.get(drawerHandle).should('not.exist');
    }

    it('narrows and folds the Explorer by dragging its right edge to the left', () => {
      const dock = `${layout} [data-panel-id$="-dock"]`;
      const handle = `${layout} [role="separator"][aria-label="Resize explorer"]`;
      const expectDockPixels = (width: number): void => {
        cy.get(dock).should(($dock) => {
          expect($dock[0]!.getBoundingClientRect().width).to.be.closeTo(width, 3);
        });
      };
      const dragTo = (width: number): void => {
        cy.get(dock).then(($dock) => {
          moveWorkbenchCard(handle, width - $dock[0]!.getBoundingClientRect().width, 0);
        });
      };
      cy.viewport(2400, 900);
      dragTo(210);
      expectDockPixels(210);

      cy.viewport(1280, 720);
      assertExplorerWidth(layout, 15);
      cy.viewport(2400, 900);
      expectDockPixels(210);

      dragTo(60);
      cy.get(dock).should('not.be.visible');
      cy.get(canvasEntry).should('be.focused').and('have.attr', 'aria-expanded', 'false');
      cy.get(canvasEntry).click().should('have.attr', 'aria-expanded', 'true');
      cy.get(dock).should(($dock) => {
        expect($dock[0]!.getBoundingClientRect().width).to.be.within(189, 213);
      });
    });

    it('narrows the right inspector and reopens it at the retained width', () => {
      const graph = `${main} [data-testid="canvas-viewport"]`;
      const node = `${graph} .react-flow__node[data-id="join-transform"]`;
      const title = `${node} [data-slot="graph-node-card-title"]`;
      const inspector = `${main} [data-slot="canvas-node-workbench-overlay"]`;
      const handle = `${main} [role="separator"][aria-label="Resize properties"]`;
      const assertWidth = (width: number): void => {
        cy.get(inspector).should(($inspector) => {
          expect($inspector[0]!.getBoundingClientRect().width).to.be.closeTo(width, 3);
        });
      };
      const dragTo = (width: number): void => {
        cy.get(inspector).then(($inspector) => {
          moveWorkbenchCard(handle, $inspector[0]!.getBoundingClientRect().width - width, 0);
        });
      };
      cy.viewport(1800, 900);
      cy.get(`${graph} .react-flow__controls-fitview`).click();
      cy.get(title).click();
      assertWidth(380);
      dragTo(260);
      assertWidth(260);
      cy.get(handle).focus();
      assertResizeHandlePresentation(handle, 'horizontal');
      cy.press(Cypress.Keyboard.Keys.ENTER);
      cy.get(inspector).should('not.exist');
      cy.get(node).should(($node) => {
        expect($node[0]!.contains($node[0]!.ownerDocument.activeElement)).to.equal(true);
      });

      cy.get(title).click();
      assertWidth(260);
      dragTo(60);
      cy.get(inspector).should('not.exist');
      cy.get(title).click();
      cy.get(inspector).should('be.visible');
      assertExplorerWidth(layout, 22);

      const tabs = `${inspector} [role="tablist"]`;
      const body = `${inspector} [data-slot="canvas-node-workbench-scroll-body"]`;
      const transparent = 'rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)';
      cy.viewport(1800, 440);
      hoverWorkbenchCard(`${graph} .react-flow__controls-fitview`);
      cy.get(tabs)
        .should('have.css', 'scrollbar-width', 'thin')
        .and('have.css', 'scrollbar-color', transparent)
        .should(($tabs) => assertWrappedTabs($tabs[0]!));
      cy.get(body)
        .should('have.css', 'scrollbar-width', 'thin')
        .and('have.css', 'scrollbar-color', transparent)
        .should(($body) =>
          expect($body[0]!.scrollHeight).to.be.greaterThan($body[0]!.clientHeight)
        );
      hoverWorkbenchCard(body);
      cy.get(body).should('not.have.css', 'scrollbar-color', transparent);
      hoverWorkbenchCard(tabs);
      cy.get(tabs).should('not.have.css', 'scrollbar-color', transparent);
      hoverWorkbenchCard(`${graph} .react-flow__controls-fitview`);
      cy.get(tabs).should('have.css', 'scrollbar-color', transparent);
      cy.get(`${tabs} [role="tab"]`).first().focus();
      cy.press(Cypress.Keyboard.Keys.RIGHT);
      cy.get(tabs).should('not.have.css', 'scrollbar-color', transparent);
    });

    it('keeps zoom, source search and narrow reflow while toggling the rail', () => {
      // Layout gestures must preserve the editor's local search and camera without saving semantics.
      let writesBeforeZoom = 0;
      cy.get(`${main} .react-flow__node`)
        .its('length')
        .then((count) => {
          openWorkbenchModel();
          cy.get(`${main} .react-flow__node`).should('have.length', count);
        });
      verifyModelSourceControlsAndFocus(modelZoom);
      cy.viewport(1280, 720);
      assertInitialModelFrame();
      cy.then(() => {
        writesBeforeZoom = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      });
      verifyWheelZoom(modelViewport);
      revealCardDetails(1);
      cy.get('[data-slot="canvas-relational-tree-detail"]').should('not.exist');
      revealWorkbenchCard('[data-slot="canvas-relational-card-detail"]');
      cy.get('[data-slot="canvas-relational-card-detail"]').should('contain.text', 'EQUAL');
      cy.get('[data-slot="canvas-relational-expression-node"]')
        .first()
        .should('have.css', 'font-size', '13px')
        .and('have.css', 'line-height', '20px')
        .should(($expression) => {
          expect(
            $expression[0]!.ownerDocument.defaultView!.getComputedStyle($expression[0]!).fontFamily
          ).to.contain('IBM Plex Mono');
        });
      cy.screenshot('semantic-editor-card-expressions');
      verifyCompleteTreeFit(modelViewport);
      cy.get('[data-slot="canvas-relational-card-detail"]').should('have.length', 1);
      setWorkbenchInputsOpen(true);
      cy.get(modelSearch).type('customers');
      cy.get(inputSearch).should('have.value', '').type('orders');
      cy.get(inputRows).should('have.length', 1).and('contain.text', 'orders');
      resizeExplorer(layout, 'RIGHT', 32);
      // Fit tracks the available width. A manual zoom must survive the next resize.
      verifyWheelZoom(modelViewport);
      assertCollapsedModelRailKeepsCamera();
      cy.get(inputSearch).should('be.visible').and('have.value', 'orders');
      cy.get(canvasEntry).focus();
      cy.press(Cypress.Keyboard.Keys.ENTER);
      cy.get(canvasEntry).should('have.attr', 'aria-expanded', 'true').click();
      cy.get(canvasEntry).should('have.attr', 'aria-expanded', 'true');
      cy.get('[data-slot="canvas-workspace-tab"]').should('have.attr', 'aria-selected', 'true');
      cy.get('[data-slot="canvas-model-main-tab"]')
        .should('have.attr', 'aria-selected', 'false')
        .click();
      cy.get('[data-slot="canvas-model-main-tab"]').should('have.attr', 'aria-selected', 'true');
      assertExplorerWidth(layout, 32);
      cy.get(modelSearch).should('have.value', 'customers').clear();
      setWorkbenchInputsOpen(true);
      cy.get(inputRows).should('have.length', 1).and('contain.text', 'orders');
      cy.get(inputSearch).should('have.value', 'orders').clear();
      cy.get('[data-slot="canvas-relational-tree-sources"]').should('have.length', 1);
      cy.get('[data-slot="canvas-relational-tree-source"]').should('have.length', 2);
      setWorkbenchInputsOpen(false);
      cy.get(`${catalogue} [data-slot="canvas-explorer-sources-toggle"]`).should('not.exist');
      cy.get('[data-slot="canvas-relational-tree-detail"]').should('not.exist');
      verifyNarrowModelReflow();
      assertExplorerWidth(layout, 32);
      assertModelDraftIsDurable();
      cy.then(() => {
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writesBeforeZoom);
      });
    });

    it('shares resized width across retained and reopened Canvas and Model surfaces', () => {
      // Both surfaces consume one width preference; switching views must retain their live DOM state.
      let writesBeforeResize = 0;
      let retainedMainViewport: HTMLElement | undefined;
      let retainedModelViewport: HTMLElement | undefined;
      let retainedModelZoom = '';
      resizeExplorer(layout, 'LEFT', 15);
      cy.get(`${main} .react-flow__viewport`).then(($viewport) => {
        retainedMainViewport = $viewport[0];
      });
      cy.get(`${catalogue} button[aria-label="Collapse explorer"]:visible`).click();
      cy.get(canvasEntry).should('be.visible').click();
      assertExplorerWidth(layout, 15);
      cy.get(`${catalogue} button[aria-label="Close explorer"]:visible`).click();
      cy.get(canvasEntry).should('be.visible').and('have.attr', 'aria-expanded', 'false');
      reopenExplorerFromView();
      assertProjectCatalogue();
      assertExplorerWidth(layout, 15);
      openWorkbenchModel();
      assertExplorerWidth(layout, 15);
      assertModelDraftIsDurable();
      cy.then(() => {
        writesBeforeResize = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      });
      assertSharedDrawerKeyboardResize();
      cy.get(modelSearch).type('customers');
      let zoomBeforeResize = 0;
      cy.get(modelZoom).then(($zoom) => {
        zoomBeforeResize = Number.parseInt($zoom.text(), 10);
      });
      resizeExplorer(layout, 'RIGHT', 25);
      cy.get(modelViewport).then(($viewport) => {
        retainedModelViewport = $viewport[0];
      });
      cy.get(modelZoom)
        .should(($zoom) => {
          expect(Number.parseInt($zoom.text(), 10), 'fit to the narrower viewport').to.be.lessThan(
            zoomBeforeResize
          );
        })
        .then(($zoom) => {
          retainedModelZoom = $zoom.text();
        });
      cy.get('[data-slot="canvas-workspace-tab"]').click();
      assertExplorerWidth(layout, 25);
      cy.get(`${main} .react-flow__viewport`).should(($viewport) => {
        expect($viewport[0], 'resizing the Model retains the Main Canvas').to.equal(
          retainedMainViewport
        );
      });
      cy.get('[data-slot="canvas-model-main-tab"]').click();
      assertExplorerWidth(layout, 25);
      cy.get(modelViewport).should(($viewport) => {
        expect($viewport[0], 'switching tabs retains the Model viewport').to.equal(
          retainedModelViewport
        );
      });
      cy.get(modelZoom).should(($zoom) => {
        expect($zoom.text(), 'switching tabs retains Model zoom').to.equal(retainedModelZoom);
      });
      cy.get(modelSearch).should('have.value', 'customers').clear();
      cy.get('[data-slot="canvas-model-tab-close"]').click();
      cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
      assertExplorerWidth(layout, 25);
      openWorkbenchModel();
      assertExplorerWidth(layout, 25);
      assertModelDraftIsDurable();
      cy.then(() => {
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writesBeforeResize);
      });
    });

    it('restores collapsed and closed explorer modes with their width after reload', () => {
      // Reload must rehydrate disclosure and width together, without reopening a rail the user hid.
      let writesBeforeDisclosure = 0;
      openWorkbenchModel();
      assertModelDraftIsDurable();
      cy.then(() => {
        writesBeforeDisclosure = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      });
      resizeExplorer(layout, 'RIGHT', 32);
      cy.get(`${catalogue} button[aria-label="Collapse explorer"]`).click();
      cy.get(canvasEntry).should('have.attr', 'aria-expanded', 'false');
      assertModelDraftIsDurable();
      cy.then(() => {
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(
          writesBeforeDisclosure
        );
      });
      // Reload can normalize the fixture again; the no-write assertion belongs to
      // the completed presentation gestures above, not a fresh bootstrap.
      cy.on('window:before:load', installE2eApiFetchStub);
      cy.reload();
      cy.get(canvasEntry).should('be.visible').and('have.attr', 'aria-expanded', 'false');
      cy.get(`${layout} [data-panel-id$="-dock"]`).should('not.be.visible');
      cy.get(canvasEntry).click();
      assertExplorerWidth(layout, 32);
      openWorkbenchModel();
      assertExplorerWidth(layout, 32);
      cy.get(`${catalogue} button[aria-label="Close explorer"]`).click();
      cy.get(canvasEntry).should('be.visible').and('have.attr', 'aria-expanded', 'false');
      cy.reload();
      cy.get(canvasEntry).should('be.visible').and('have.attr', 'aria-expanded', 'false');
      cy.get(`${layout} [data-panel-id$="-dock"]`).should('not.be.visible');
      // The one Canvas destination can also reopen a durably closed Explorer.
      cy.get(canvasEntry).click().should('have.attr', 'aria-expanded', 'true');
      assertExplorerWidth(layout, 32);
      cy.get(`${catalogue} button[aria-label="Close explorer"]:visible`).click();
      reopenExplorerFromView();
      assertExplorerWidth(layout, 32);
      openWorkbenchModel();
      assertExplorerWidth(layout, 32);
    });
  });
});

describe('DBT project Git browsing with real file authority', () => {
  const projectRoot = 'git-browser-dbt';
  const canvasId = 'git-browser-dbt-files';
  const projectPath = `${projectRoot}/dbt_project.yml`;
  const firstPath = `${projectRoot}/models/a.sql`;
  const secondPath = `${projectRoot}/models/b.sql`;
  const outsidePath = 'git-browser-outside.md';
  const files = {
    [projectPath]:
      "name: git_browser_dbt\nversion: '1.0'\nconfig-version: 2\nprofile: dvt_live_proof\nmodel-paths: ['models']\n",
    [firstPath]: 'select 11 as git_a\n',
    [secondPath]: 'select 22 as git_b\n',
    [outsidePath]: '# Outside the bound DBT root\n',
  };

  before(() => {
    expect(hasLiveProtectedRuntimeEnv(), 'real protected API configuration').to.equal(true);
    resetE2eApiStubs();
    return seedLiveWorkspaceFiles(files).then(() =>
      adoptLiveDbtProjectFileAuthority(projectRoot, canvasId)
    );
  });

  it('retains repeated DBT file selection without file saves or persisted graph changes', () => {
    verifyRepeatedDbtProjectCodeBrowsing({
      projectRoot,
      canvasId,
      projectPath,
      firstPath,
      secondPath,
      outsidePath,
      files,
    });
  });

  it('hands read-only project Code to node inspection without writes or viewport movement', () => {
    // Inspecting another node must hand off read-only Code without moving or rewriting the graph.
    const handoffRoot = 'git-handoff-dbt';
    const handoffCanvas = 'git-handoff-dbt-files';
    const sourcePath = `${handoffRoot}/models/handoff_a.sql`;
    const targetPath = `${handoffRoot}/models/handoff_b.sql`;
    const main = '[data-slot="canvas-workspace-surface"]';
    const code = '[data-slot="canvas-code-workspace-surface"]';
    const target = `${main} .react-flow__node[data-id="model.git_handoff_dbt.handoff_b"]`;
    const hashes: Record<string, string> = {};
    let viewport: HTMLElement | undefined;
    let transform: string | null = null;
    resetE2eApiStubs();
    seedCodeHandoffFiles({ handoffRoot, handoffCanvas, sourcePath, targetPath, hashes });
    cy.intercept({ method: 'POST', pathname: '/workspace/files/**' }).as('handoffFileWrite');
    cy.viewport(1500, 900);
    visitWithLiveWorkspaceSession(
      `/canvas?authority=dbt-project-files&canvasId=${handoffCanvas}&projectRoot=${handoffRoot}`
    );
    cy.get(target, { timeout: 60_000 }).should('be.visible');
    cy.get(`${main} .react-flow__controls-fitview`).click();
    cy.get(`${main} .react-flow__viewport`)
      .should('be.visible')
      .then(($viewport) => {
        viewport = $viewport[0]!;
        transform = viewport.getAttribute('style');
      });
    assertReadOnlyCodeRejectsTyping({ code, sourcePath });
    cy.get('[data-slot="canvas-workspace-tab"]').click();
    cy.get(`${main} .react-flow__viewport`)
      .should('be.visible')
      .should(($viewport) => {
        expect($viewport[0]).to.equal(viewport);
        expect($viewport.attr('style')).to.equal(transform);
      });
    cy.get(target).find('[data-slot="graph-node-card-title"]').click();
    cy.get('[data-slot="canvas-node-workbench-tab-code"]').should('be.visible').click();
    cy.get(`${code} [data-slot="workspace-file-code-editor"]`).should('not.exist');
    cy.get('[data-slot="canvas-node-workbench-panel"] [data-slot="workspace-file-code-editor"]')
      .should('be.visible')
      .and('have.attr', 'data-file-path', targetPath);
    cy.get('[data-slot="canvas-node-workbench-tab-code"]').should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.get(
      '[data-slot="canvas-node-workbench-panel"] [data-testid="monaco-code-viewer"] .view-lines'
    ).should('contain.text', 'handoff_target');
    cy.get('[data-slot="canvas-node-workbench-panel"] [data-testid="monaco-code-editor"]').should(
      'not.exist'
    );
    cy.get(`${main} .react-flow__viewport`).should(($viewport) => {
      expect($viewport[0]).to.equal(viewport);
      expect($viewport.attr('style')).to.equal(transform);
    });
    cy.get('@handoffFileWrite.all').should('have.length', 0);
    for (const path of [sourcePath, targetPath]) {
      readLiveWorkspaceFile(path).then(({ status, body }) => {
        expect(status).to.equal(200);
        expect((body as { contentSha256: string }).contentSha256).to.equal(hashes[path]);
      });
    }
  });
});
