/** Native #3789 round trip. Keep the editor, file authority and document camera separate. */
import { sampleFrames } from '../../support/canvasFrameSampler';
import { inlineDemo } from '../../support/dbtFileProjection/inlineProject';
import {
  openDbtCodeFile,
  visitObservedDbtProject,
} from '../../support/dbtFileProjection/observedRun';
import {
  adoptLiveDbtProjectFileAuthority,
  replaceLiveWorkspaceFile,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveWorkspaceFile,
} from '../../support/liveProtectedRuntime';
import { pressNativeKey } from '../../support/nativeKeyboard';

const canvas = 'code-demo-files';
const report = 'models/ventas_por_cliente.sql';
const orders = 'models/pedidos.sql';
const code = '[data-slot="canvas-code-workspace-surface"]';
const editor = code + ' [data-slot="workspace-file-code-editor"]';
const flow = '[data-slot="dbt-dependency-inspection"]';
const inspect = editor + ' [data-slot="code-show-dependencies"]';
const reference = code + ' [data-slot="code-reveal-reference"]';
const base = 'model.code_inline_demo.';

function card(name: string): string {
  return flow + ' [data-resource-id="' + base + name + '"]';
}

function currentFile(file: string): void {
  cy.get(editor, { timeout: 60_000 }).should('be.visible').and('have.attr', 'data-file-path', file);
  cy.get(code + ' [data-workspace-path="' + file + '"]')
    .should('be.visible')
    .and('have.attr', 'aria-current', 'page');
  cy.get(editor + ' [data-testid="monaco-code-viewer"] textarea.inputarea', {
    timeout: 30_000,
  }).should('have.prop', 'readOnly', true);
}

function showClients(): void {
  cy.get(editor + ' [data-reference-id][aria-label="clientes"] button', { timeout: 90_000 })
    .scrollIntoView()
    .should('be.visible')
    .focus();
  pressNativeKey('Enter');
  cy.get(reference).should('be.visible').focus();
  cy.get(code).then((surface) => {
    const panel = surface[0]!;
    const window = panel.ownerDocument.defaultView!;
    const verify = sampleFrames(
      window,
      () => panel.getAttribute('aria-hidden') === 'true',
      card('clientes')
    );
    pressNativeKey('Enter');
    cy.get(code).should('have.attr', 'aria-hidden', 'true');
    cy.get(card('clientes')).should('be.focused').and('have.attr', 'aria-current', 'true');
    cy.then(
      () => new Cypress.Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
    ).then(verify);
  });
}

function checkLayout(): void {
  cy.get(flow + ' .react-flow__node')
    .should('have.length', 3)
    .and((nodes) => {
      const panel = nodes[0]!
        .closest('[data-slot="dbt-dependency-inspection"]')!
        .getBoundingClientRect();
      for (const node of nodes.toArray()) {
        const bounds = node.getBoundingClientRect();
        expect(bounds.width).to.be.greaterThan(120);
        expect(bounds.left).to.be.at.least(panel.left);
        expect(bounds.top).to.be.at.least(panel.top);
        expect(bounds.right).to.be.at.most(panel.right);
        expect(bounds.bottom).to.be.at.most(panel.bottom);
        expect(node.classList.contains('draggable')).to.equal(false);
      }
    });
  for (const name of ['clientes', 'pedidos', 'ventas_por_cliente']) {
    cy.get(card(name)).should('be.visible').and('contain.text', name).and('contain.text', 'Model');
  }
  cy.get(flow + ' .react-flow__edge').should('have.length', 2);
  cy.get(flow + ' .react-flow__handle.connectable').should('not.exist');
}

function verifyUnchangedFiles(): void {
  for (const [path, content] of Object.entries(inlineDemo)) {
    readLiveWorkspaceFile(path).its('body').should('have.property', 'content', content);
  }
}

describe('Inline dbt project file navigation', () => {
  before(() => {
    expect(hasLiveProtectedRuntimeEnv(), 'protected API configuration').to.equal(true);
    const scope = Cypress.env('projectFilesEnvironmentId');
    if (typeof scope !== 'string' || scope.trim() === '')
      throw new Error('Expected the dedicated file project scope');
    Cypress.env('workspaceEnvironmentId', scope);
    seedLiveWorkspaceFiles(inlineDemo).then(() => adoptLiveDbtProjectFileAuthority('.', canvas));
  });

  it('focuses a reference, returns to the same editor and opens a sibling by keyboard', () => {
    const writes: string[] = [];
    cy.intercept({ method: '+(POST|PATCH|PUT|DELETE)', url: '**/workspace/**' }, (req) => {
      writes.push(req.url);
    });
    cy.intercept('POST', '**/plans/preview*').as('preview');
    cy.intercept('POST', '**/runs/start*').as('start');
    cy.intercept('GET', '**/dbt/analysis/selected-model*').as('analysis');

    openDbtCodeFile('.', canvas, report);
    currentFile(report);
    cy.get(editor + ' [data-slot="code-analyze-references"]')
      .should('be.enabled')
      .click();
    cy.get(editor + ' [data-reference-id]', { timeout: 90_000 }).should('have.length', 2);
    cy.get(editor + ' [data-testid="monaco-code-viewer"]').then((viewer) => {
      showClients();
      checkLayout();
      pressNativeKey('Escape');
      currentFile(report);
      cy.get(editor + ' [data-testid="monaco-code-viewer"]').should((current) =>
        expect(current[0]).to.equal(viewer[0])
      );
      cy.get(reference).should('be.focused');
    });

    showClients();
    cy.get(card('pedidos')).focus();
    pressNativeKey('Enter');
    currentFile(orders);
    cy.get(inspect).should('be.enabled').click();
    cy.get(flow + ' .react-flow__node').should('have.length', 1);
    cy.get(flow).should('contain.text', 'No direct inputs');
    cy.get(card('pedidos')).should('be.focused');
    pressNativeKey('Escape');
    currentFile(orders);
    cy.get(code + ' [data-workspace-path="' + report + '"]').click();
    currentFile(report);
    cy.get(editor + ' [data-reference-id]').should('have.length', 2);
    cy.location('search').should('include', 'canvasId=' + canvas);
    cy.get('@analysis.all').should('have.length', 1);
    cy.get('@start.all').should('have.length', 0);
    cy.get('@preview.all').should('have.length', 0);
    cy.then(() => expect(writes).to.deep.equal([]));
    verifyUnchangedFiles();
  });
  it('rejects a broken native ref and never displays an invented file', () => {
    const original = inlineDemo[report]!;
    const broken = original.replace("ref('clientes')", "ref('absent_customers')");
    expect(broken).not.to.equal(original);
    replaceLiveWorkspaceFile(report, broken);
    visitObservedDbtProject('.', canvas, []);
    cy.get('[data-slot="dbt-project-file-projection-notice"]', { timeout: 90_000 })
      .should('be.visible')
      .and('contain.text', 'dbt_project_invalid');
    cy.get(flow).should('not.exist');
    cy.get('[data-resource-id*="absent_customers"]').should('not.exist');
    cy.get('[data-workspace-path*="absent_customers"]').should('not.exist');
    replaceLiveWorkspaceFile(report, original);
    openDbtCodeFile('.', canvas, report);
    currentFile(report);
    cy.get(inspect, { timeout: 60_000 }).should('be.enabled');
    verifyUnchangedFiles();
  });
});
