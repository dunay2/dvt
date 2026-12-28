/** Prove SQL authoring through real Monaco, semantic Apply, data drawer and durable reload. */
import { WorkspaceGraphDraftSaveRequestSchema } from '@dvt/contracts';

import {
  getE2eApiCalls,
  installE2eApiFetchStub,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import { stubModelSqlAuthoring } from '../../support/modelSqlAuthoring';
import {
  filteredModelSqlSource,
  modelSqlSource,
  renamedModelSqlSource,
} from '../../support/modelSqlProjection';
import {
  pressEditorShortcut,
  pressNativeKey,
  replaceNativeEditorText,
} from '../../support/nativeKeyboard';
import {
  browserPoint,
  moveBrowserPointer,
  pressBrowserPointer,
  releaseBrowserPointer,
} from '../../support/relationalWorkbench/browserPointer';
import {
  readWorkbenchCardPosition,
  verifyCompleteTreeFit,
} from '../../support/relationalWorkbench/geometry';
import {
  openWorkbenchModel,
  revisitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { moveWorkbenchCard } from '../../support/relationalWorkbench/pointer';
import { visitWithE2eWorkspaceSession } from '../../support/workspaceSession';

const panel = '[data-slot="canvas-model-sql"]';
const sql = modelSqlSource;
const stageCard = '[data-slot="canvas-relational-tree-node"]';
const readCard = `${stageCard}[data-operator="read"]`;
const filterCard = `${stageCard}[data-operator="filter"]`;
const projectCard = `${stageCard}[data-operator="project"]`;
const outputCard = '[data-slot="canvas-relational-tree-output-open"]';
const workbenchViewport = '[data-slot="canvas-relational-tree-viewport"]';
const collapseSqlButton = 'button[aria-label="Collapse SQL panel"]';
const physicalSql = 'SELECT customers.country FROM public.customers';

type ModelSqlJourney = ReturnType<typeof stubModelSqlAuthoring> & { writesBefore: number };

describe('Model SQL authoring', () => {
  it('keeps the caret, Backspace and undo aligned with a quote before a comma', () => {
    const { model, prefix } = stubModelSqlAuthoring();
    selectModel(model);
    waitForE2eApiCall(`${prefix}/sql-context`, 'GET');
    const field = 'staged_sales_lines.customer_id';
    const line = `${panel} .monaco-editor .view-line`;
    replaceModelSql(`SELECT\n  ${field}",\n  staged_sales_lines.order_id`);
    cy.get(line).eq(1).should('contain.text', `${field}",`);
    cy.document().then((doc) => doc.fonts.ready);
    pressNativeKey('ArrowUp');
    pressNativeKey('End');
    clickBeforeComma(line);
    pressNativeKey('Backspace');
    cy.get(line).eq(1).should('contain.text', `${field},`);
    pressEditorShortcut('z');
    cy.get(line).eq(1).should('contain.text', `${field}",`);
    pressNativeKey('End');
    pressNativeKey('ArrowLeft');
    pressNativeKey('Backspace');
    cy.get(line).eq(1).should('contain.text', `${field},`);
    // Let the next test navigate without triggering the unsaved draft guard.
    cy.get(`${panel} [aria-label="Discard SQL changes"]`).click();
  });

  it('docks the same SQL draft beside or below its graph and restores the independent sheet', () => {
    const { model, prefix } = stubModelSqlAuthoring(false, undefined, ['workspace:sql:execute']);
    selectModel(model);
    waitForE2eApiCall(`${prefix}/sql-context`, 'GET');
    cy.get('button[aria-label="Dock Model SQL to the right"]').should('be.visible');
    const editor = `${panel} .monaco-editor`;
    replaceNativeEditorText(editor, physicalSql);
    cy.get(editor).as('modelEditor', { type: 'static' });
    cy.get('button[aria-label="Dock Model SQL to the right"]').click();
    assertDockedSql();
    cy.viewport(760, 700);
    cy.get(`[data-document="canvas"] ${panel}`).should('be.visible');
    cy.viewport(1200, 700);
    assertDockedSql();
    cy.get('button[aria-label="Dock Model SQL below"]').click();
    cy.get(`[data-document="canvas"] ${panel}`).should('be.visible');
    cy.get('@modelEditor')
      .should('be.visible')
      .find('.view-lines')
      .should(($lines) => {
        expect($lines.text().replaceAll('\u00a0', ' ').trim()).to.equal(physicalSql);
      });
    cy.get('[data-slot="workbench-compare"]').click();
    cy.get(`${panel} [aria-label="Discard SQL changes"]`).click();
    cy.get('[data-slot="workbench-document-strip"] [role="tab"]').contains(/SQL/).click();
    cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
    cy.get('[data-slot="canvas-model-toolbar"] button[aria-label="Open Model SQL"]')
      .should('have.attr', 'aria-expanded', 'false')
      .click();
    assertDockedSql();
    cy.get(`${panel} ${collapseSqlButton}`).click();
    cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
    cy.then(() => {
      expect(getE2eApiCalls(`${prefix}/sql-compilation`, 'POST')).to.have.length(0);
      expect(getE2eApiCalls(`${prefix}/data-sample`, 'POST')).to.have.length(0);
    });
  });
  it('explicitly validates, queries, generates and reloads a semantic Model', () => {
    const journey = { ...stubModelSqlAuthoring(), writesBefore: 0 };
    selectModel(journey.model);
    assertSqlViewRetainsSelection(journey.model);
    typeAndRetainSql(journey.prefix);
    validateAndExecuteSqlDraft(journey);
    assertDataRetainedAcrossViews(journey);
    editSqlWithPreviousResults();
    generateSemanticModel(journey);
    assertPendingOutputIsNotSaved();
    assertContextualSqlRetainsBuffer(journey.prefix, physicalSql);
    reloadSavedModel(journey.model);
  });
  it('keeps Model world positions through two SQL generations, close and reload', () => {
    const journey = { ...stubModelSqlAuthoring(true), writesBefore: 0 };
    const selectors = [readCard, projectCard, outputCard];
    const positions = new Map<string, { x: number; y: number }>();
    selectModel(journey.model);
    cy.get(collapseSqlButton).last().click();
    for (const selector of selectors) {
      verifyCompleteTreeFit(workbenchViewport);
      moveWorkbenchCard(selector, 30, 45);
      cy.get(selector).then(($card) =>
        positions.set(selector, readWorkbenchCardPosition($card[0]))
      );
    }
    verifyIdenticalProjection(journey, positions);
    regenerateWithoutMoving(journey, positions, renamedModelSqlSource);
    regenerateWithoutMoving(journey, positions, modelSqlSource);
    cy.get('[data-slot="canvas-model-tab-close"]').click();
    cy.get(
      `.react-flow__node[data-id="${journey.model.id}"] [data-slot="canvas-node-shell"]`
    ).dblclick(40, 18);
    assertModelWorldPositions(positions);
    cy.on('window:before:load', installE2eApiFetchStub);
    revisitWorkbenchCanvas(() => {
      cy.reload();
    });
    openWorkbenchModel(journey.model.id);
    assertModelWorldPositions(positions);
    cy.screenshot('model-sql-regeneration-layout-retained', { capture: 'viewport' });
  });
  it('places a new SQL Filter upstream of the retained Output without refitting', () => {
    const { model, prefix } = stubModelSqlAuthoring(true);
    const retained = new Map<string, { x: number; y: number }>();
    selectModel(model);
    cy.viewport(1500, 900);
    cy.get(collapseSqlButton).last().click();
    moveWorkbenchCard(outputCard, 20, 26);
    for (const selector of [readCard, outputCard]) {
      cy.get(selector).then(($card) => retained.set(selector, readWorkbenchCardPosition($card[0])));
    }
    openContextualModelSql();
    cy.get(`${panel} .monaco-editor .view-lines`).should('contain.text', 'country');
    replaceModelSql(filteredModelSqlSource);
    cy.contains(`${panel} button`, 'Generate Model').should('be.enabled').click();
    waitForE2eApiCall(`${prefix}/sql-compilation`, 'POST');
    assertModelDraftIsDurable();
    assertGeneratedFilterLayout(retained);
  });
});

function assertGeneratedFilterLayout(
  retained: ReadonlyMap<string, { x: number; y: number }>
): void {
  const selectors = [readCard, filterCard, projectCard, outputCard];
  cy.get(workbenchViewport).should(($viewport) => {
    const viewport = $viewport[0]!.getBoundingClientRect();
    const cards = selectors.map((selector) => {
      const card = $viewport.find(selector);
      expect(card, selector).to.have.length(1);
      const position = readWorkbenchCardPosition(card[0]);
      const anchor = retained.get(selector);
      if (anchor != null) {
        expect(position.x, `${selector} retained x`).to.be.closeTo(anchor.x, 0.001);
        expect(position.y, `${selector} retained y`).to.be.closeTo(anchor.y, 0.001);
      }
      const bounds = card[0]!.getBoundingClientRect();
      expect(bounds.left).to.be.at.least(viewport.left);
      expect(bounds.right).to.be.at.most(viewport.right);
      expect(bounds.top).to.be.at.least(viewport.top);
      expect(bounds.bottom).to.be.at.most(viewport.bottom);
      return bounds;
    });
    const [source, filter, project, modelOutput] = cards;
    expect(source!.left).to.be.lessThan(filter!.left);
    expect(filter!.left).to.be.lessThan(project!.left);
    expect(project!.right).to.be.lessThan(modelOutput!.left);
  });
}

function verifyIdenticalProjection(
  journey: ModelSqlJourney,
  positions: ReadonlyMap<string, { x: number; y: number }>
): void {
  openContextualModelSql();
  cy.get(`${panel} .monaco-editor .view-lines`).should('contain.text', 'country');
  cy.get(projectCard)
    .invoke('attr', 'data-relation-id')
    .then((id) => {
      const writes = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      cy.contains(`${panel} button`, 'Generate Model').should('be.enabled').click();
      waitForE2eApiCall(`${journey.prefix}/sql-compilation`, 'POST');
      cy.contains(`${panel} [role="status"]`, 'Valid').should('be.visible');
      assertModelDraftIsDurable();
      cy.get(collapseSqlButton).last().click();
      cy.get(projectCard).should('have.attr', 'data-relation-id', id);
      cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writes));
    });
  assertModelWorldPositions(positions);
}

function regenerateWithoutMoving(
  journey: ModelSqlJourney,
  positions: ReadonlyMap<string, { x: number; y: number }>,
  nextSql: string
): void {
  let previousOperation = '';
  cy.get(projectCard)
    .invoke('attr', 'data-relation-id')
    .then((id) => {
      previousOperation = id!;
    });
  cy.then(() => {
    journey.writesBefore = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
  });
  openContextualModelSql();
  cy.get(`${panel} .monaco-editor .view-lines`).should('contain.text', 'country');
  replaceModelSql(nextSql);
  cy.contains(`${panel} button`, 'Generate Model').should('be.enabled').click();
  cy.wrap(null).should(() =>
    expect(
      getE2eApiCalls(`${journey.prefix}/sql-compilation`, 'POST').at(-1)?.body
    ).to.have.property('sql', nextSql)
  );
  assertModelDraftIsDurable();
  cy.wrap(null).should(() =>
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(journey.writesBefore + 1)
  );
  cy.get(collapseSqlButton).last().click();
  cy.get(projectCard).should(($card) =>
    expect($card.attr('data-relation-id')).not.to.equal(previousOperation)
  );
  assertModelWorldPositions(positions);
}

function assertModelWorldPositions(positions: ReadonlyMap<string, { x: number; y: number }>): void {
  cy.then(() => {
    expect(positions.size).to.equal(3);
    for (const [selector, position] of positions)
      cy.get(selector).should(($card) => {
        const current = readWorkbenchCardPosition($card[0]);
        expect(current.x).to.be.closeTo(position.x, 0.001);
        expect(current.y).to.be.closeTo(position.y, 0.001);
      });
  });
}

function selectModel(model: ModelSqlJourney['model']): void {
  cy.viewport(1200, 700);
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
  waitForE2eApiCall('/workspace/graph/draft', 'GET');
  cy.get('#shell-canvas-navigation').click();
  cy.get('[data-slot="canvas-explorer-catalogue-search"]:visible')
    .should('have.length', 1)
    .type(model.name);
  cy.get(`[data-slot="canvas-explorer-panel"]:visible [data-element-id="${model.id}"]`)
    .click()
    .should('have.attr', 'aria-pressed', 'true');
  cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
  openContextualModelSql();
}

function assertSqlViewRetainsSelection(model: ModelSqlJourney['model']): void {
  cy.get(`${panel} .monaco-editor`).should(($editor) => {
    const editor = $editor[0]!;
    const bounds = editor.getBoundingClientRect();
    const hit = editor.ownerDocument.elementFromPoint(
      bounds.left + bounds.width / 2,
      bounds.top + bounds.height / 2
    );
    expect(bounds.height, 'initial SQL editor height').to.be.greaterThan(0);
    expect(editor.contains(hit), 'SQL editor visible inside the workspace').to.equal(true);
  });
  cy.get('[data-slot="shell-model-semantic-command"]').click();
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.get(panel).should('not.be.visible').and('have.attr', 'hidden');
  cy.get('[data-slot="shell-model-semantic-command"]').should('have.attr', 'aria-pressed', 'true');
  openContextualModelSql();
  cy.get('[data-slot="canvas-model-toolbar"] button[aria-controls]').should(
    'have.attr',
    'aria-expanded',
    'true'
  );
  cy.get('[data-slot="left-navigation-nav"] [data-active="true"]').should('have.length', 1);
  cy.get(panel).should('be.visible');
  cy.get('[data-slot="comparison-explorer"] [data-slot="canvas-explorer-catalogue-search"]').should(
    'have.value',
    model.name
  );
  cy.get('[data-slot="canvas-model-main-tab"][aria-selected="true"]').should(
    'have.text',
    model.name
  );
}

function typeAndRetainSql(prefix: string): void {
  waitForE2eApiCall(`${prefix}/sql-context`, 'GET');
  cy.get(`${panel} .monaco-editor .view-lines`).click(80, 9);
  cy.get(`${panel} .monaco-editor textarea.inputarea`).should('be.focused');
  cy.then(() =>
    Cypress.automation('remote:debugger:protocol', {
      command: 'Input.insertText',
      params: { text: sql },
    })
  );
  cy.then(() => {
    expect(getE2eApiCalls(`${prefix}/sql-compilation`, 'POST')).to.have.length(0);
    expect(getE2eApiCalls(`${prefix}/data-sample`, 'POST')).to.have.length(0);
  });
  cy.get('#shell-canvas-navigation').click();
  cy.get('[data-slot="canvas-model-editor"]').should('not.be.visible');
  openContextualModelSql();
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.then(() => {
    expect(getE2eApiCalls(`${prefix}/sql-compilation`, 'POST')).to.have.length(0);
    expect(getE2eApiCalls(`${prefix}/data-sample`, 'POST')).to.have.length(0);
  });
  cy.get(panel)
    .should('be.visible')
    .find('.view-lines')
    .should(($lines) => {
      expect($lines.text().replaceAll('\u00a0', ' ').trim()).to.equal(sql);
    });
  cy.get('[data-slot="canvas-model-tab-close"]').click();
  cy.get('[role="alertdialog"]').should('be.visible');
  cy.contains('[role="alertdialog"] button', 'Keep editing').click();
  cy.get(panel)
    .should('be.visible')
    .find('.view-lines')
    .should(($lines) => {
      expect($lines.text().replaceAll('\u00a0', ' ').trim()).to.equal(sql);
    });
}

function validateAndExecuteSqlDraft(journey: ModelSqlJourney): void {
  const { prefix } = journey;
  cy.contains(`${panel} button`, 'Validate').should('be.enabled').click();
  waitForE2eApiCall(`${prefix}/sql-compilation`, 'POST');
  cy.then(() => {
    journey.writesBefore = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
  });
  cy.get(`${panel} .monaco-editor .view-lines`).click(80, 9);
  cy.get(`${panel} .monaco-editor textarea.inputarea`).should('be.focused');
  for (const type of ['keyDown', 'keyUp'])
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Input.dispatchKeyEvent',
        params: {
          type,
          key: 'Enter',
          code: 'Enter',
          windowsVirtualKeyCode: 13,
          nativeVirtualKeyCode: 13,
          modifiers: 2,
        },
      })
    );
  waitForE2eApiCall(`${prefix}/data-sample`, 'POST');
}

function assertDataRetainedAcrossViews(journey: ModelSqlJourney): void {
  cy.contains('[data-slot="canvas-model-data"]', 'SQL_ROW_3944').should('be.visible');
  cy.get(panel).should('be.visible');
  cy.get('[data-slot="shell-model-semantic-command"]')
    .click()
    .should('have.attr', 'aria-pressed', 'true');
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.get(panel).should('not.be.visible').and('have.attr', 'hidden');
  cy.contains('[data-slot="canvas-model-data"]', 'SQL_ROW_3944').should('be.visible');
  openContextualModelSql();
  cy.get(panel)
    .should('be.visible')
    .find('.view-lines')
    .should(($lines) => {
      expect($lines.text().replaceAll('\u00a0', ' ').trim()).to.equal(sql);
    });
  cy.then(() =>
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(journey.writesBefore)
  );
  cy.get('[data-slot="canvas-model-data"]').should(($panel) => {
    const host = $panel[0]!;
    const bounds = host.getBoundingClientRect();
    const toolbar = $panel.find('[data-slot="data-grid-toolbar"]')[0]!.getBoundingClientRect();
    const frame = $panel
      .find('[data-slot="bottom-operational-data-table-frame"]')[0]!
      .getBoundingClientRect();
    expect(frame.top - bounds.top).to.be.at.most(toolbar.height * 2);
    expect(frame.left, 'grid starts at the panel edge').to.be.closeTo(bounds.left, 1);
    expect(frame.right, 'grid spans the usable panel width').to.be.closeTo(
      bounds.left + host.clientWidth,
      1
    );
    expect(toolbar.left, 'toolbar starts at the same edge').to.equal(frame.left);
  });
  cy.screenshot('gh3944-model-sql-data', { capture: 'fullPage' });
}

function generateSemanticModel(journey: ModelSqlJourney): void {
  const { model, prefix } = journey;
  cy.contains(`${panel} button`, 'Generate Model').should('be.enabled').click();
  cy.wrap(null).should(() => {
    const saves = getE2eApiCalls('/workspace/graph/draft', 'PUT');
    expect(saves.length).to.be.greaterThan(journey.writesBefore);
    const saved = WorkspaceGraphDraftSaveRequestSchema.parse(saves.at(-1)!.body).draft;
    const authority = saved.nodes.find((node) => node.id === model.id)!.metadata!
      .transformAuthoring;
    expect(authority).to.have.property('semanticDocument');
  });
  cy.then(() => {
    expect(getE2eApiCalls(`${prefix}/sql-compilation`, 'POST').at(-1)?.body).to.have.property(
      'sql',
      physicalSql
    );
    expect(getE2eApiCalls(`${prefix}/data-sample`, 'POST')).to.have.length(1);
  });
  cy.get('[data-slot="canvas-relational-tree-output"]').should('be.visible');
  assertModelDraftIsDurable();
  cy.then(() =>
    cy.writeFile(
      '../../.dvt/evidence/gh3944/saved-browser-draft.json',
      WorkspaceGraphDraftSaveRequestSchema.parse(
        getE2eApiCalls('/workspace/graph/draft', 'PUT').at(-1)!.body
      ).draft
    )
  );
  cy.get(collapseSqlButton).last().click();
  cy.get('button[aria-label="Open Model SQL"]').should('have.attr', 'aria-expanded', 'false');
  cy.get(outputCard).should('be.visible').click();
}

function editSqlWithPreviousResults(): void {
  replaceModelSql(physicalSql);
  cy.contains('[data-slot="canvas-model-data"]', 'Previous results').should('be.visible');
}

/** Measure the rendered comma independently of Monaco's cached column positions. */
function clickBeforeComma(lineSelector: string): void {
  cy.get(lineSelector)
    .eq(1)
    .then(($line) => {
      const line = $line[0]!;
      const doc = line.ownerDocument;
      const text = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT).lastChild() as Text;
      const comma = doc.createRange();
      comma.setStart(text, text.length - 1);
      comma.setEnd(text, text.length);
      expect(comma.toString()).to.equal(',');
      const glyph = comma.getBoundingClientRect();
      const bounds = line.getBoundingClientRect();
      const point = browserPoint(line, { x: (glyph.left - bounds.left) / bounds.width });
      cy.get(`${panel} .monaco-editor .cursors-layer .cursor`)
        .first()
        .should(($cursor) => {
          expect(
            $cursor[0]!.getBoundingClientRect().left,
            'End places the caret past the comma'
          ).to.be.closeTo(glyph.right, 1);
        });
      cy.then(async () => {
        await moveBrowserPointer(point);
        await pressBrowserPointer(point);
        await releaseBrowserPointer(point);
      });
    });
}

function replaceModelSql(nextSql: string): void {
  replaceNativeEditorText(`${panel} .monaco-editor`, nextSql);
}

function assertPendingOutputIsNotSaved(): void {
  let writesOnClose = 0;
  cy.then(() => {
    writesOnClose = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
  });
  cy.get(
    '[data-slot="canvas-model-output-inspector"] [data-slot="canvas-relational-edit"]'
  ).click();
  cy.get('[data-slot="canvas-model-output-inspector"] [data-slot="relation-output-field"] input')
    .first()
    .clear()
    .type('unapplied_country');
  cy.get('[data-slot="shell-model-semantic-command"]').click();
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.get('[data-slot="canvas-model-output-inspector"] [data-slot="relation-output-field"] input')
    .first()
    .should('have.value', 'unapplied_country');
  cy.then(() =>
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writesOnClose)
  );
  cy.get(
    '[data-slot="canvas-model-output-inspector"] [data-slot="canvas-operation-sql-tab"]'
  ).click();
  cy.get('[data-slot="canvas-operation-sql-editing"]').should('be.visible');
  cy.get('[data-slot="canvas-model-sql-generate"]').should('not.exist');
  cy.get(
    '[data-slot="canvas-model-output-inspector"] [data-slot="canvas-relational-collapse"]'
  ).click();
  cy.get('[data-slot="canvas-model-output-inspector"]').should('not.exist');
  cy.then(() =>
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writesOnClose)
  );
  cy.get(outputCard).click();
  cy.get(
    '[data-slot="canvas-model-output-inspector"] [data-slot="canvas-operation-sql-tab"]'
  ).should('be.enabled');
  cy.get(
    '[data-slot="canvas-model-output-inspector"] [data-slot="canvas-operation-sql-tab"]'
  ).click();
  cy.get('[data-slot="canvas-model-sql-output"]').within(() => {
    cy.get('button').should('have.length', 1);
    cy.get('[data-slot="canvas-model-sql-generate"]').should('not.exist');
    cy.get('.monaco-editor').should('not.exist');
  });
}

function assertContextualSqlRetainsBuffer(prefix: string, expectedSql: string): void {
  cy.get('[data-slot="canvas-model-sql-edit"]')
    .should('be.visible')
    .and('have.attr', 'aria-expanded', 'false');
  cy.screenshot('gh3944-model-sql-single-entry', { capture: 'fullPage' });
  let compilationCount = 0,
    executionCount = 0,
    saveCount = 0;
  cy.then(() => {
    compilationCount = getE2eApiCalls(`${prefix}/sql-compilation`, 'POST').length;
    executionCount = getE2eApiCalls(`${prefix}/data-sample`, 'POST').length;
    saveCount = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
  });
  cy.get('[data-slot="canvas-model-sql-edit"]').click();
  cy.get(panel)
    .should('be.visible')
    .find('.view-lines')
    .should(($lines) => {
      expect($lines.text().replaceAll('\u00a0', ' ').trim()).to.equal(expectedSql);
    });
  cy.get('[data-slot="canvas-model-prepared-source"]')
    .should('not.be.visible')
    .siblings('summary')
    .click();
  cy.get('[data-slot="canvas-model-prepared-source"] .view-lines').should(($source) => {
    expect($source.text().replaceAll('\u00a0', ' ').trim()).to.equal(modelSqlSource);
  });
  cy.get('[data-slot="canvas-model-sql-edit"]').should('have.attr', 'aria-expanded', 'true');
  cy.then(() => {
    expect(getE2eApiCalls(`${prefix}/sql-compilation`, 'POST')).to.have.length(compilationCount);
    expect(getE2eApiCalls(`${prefix}/data-sample`, 'POST')).to.have.length(executionCount);
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(saveCount);
  });
  cy.get(collapseSqlButton).last().click();
}

function reloadSavedModel(model: ModelSqlJourney['model']): void {
  let readsBefore = 0;
  cy.then(() => {
    readsBefore = getE2eApiCalls('/workspace/graph/draft', 'GET').length;
  });
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
  cy.wrap(null).should(() =>
    expect(getE2eApiCalls('/workspace/graph/draft', 'GET').length).to.be.greaterThan(readsBefore)
  );
  cy.get(`.react-flow__node[data-id="${model.id}"] [data-slot="canvas-node-shell"]`).dblclick(
    40,
    18
  );
  cy.get(outputCard).should('be.visible').click();
  cy.get('[data-slot="canvas-model-output-inspector"]')
    .should('be.visible')
    .find('[data-slot="canvas-operation-output-tab"]')
    .click();
  cy.get('[data-slot="canvas-model-output-inspector"]').should('contain.text', 'country');
}

function openContextualModelSql(): void {
  cy.get('[data-slot="shell-model-semantic-command"]').click();
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.get('[data-slot="canvas-model-toolbar"] button[aria-label="Open Model SQL"]')
    .should('be.visible')
    .and('be.enabled')
    .focus()
    .should('be.focused')
    .click()
    .should('have.attr', 'aria-expanded', 'true');
}

function assertDockedSql(): void {
  cy.get(`[data-document="sql"] ${panel}`).should('be.visible');
  cy.get('@modelEditor').should('be.visible');
  cy.get('[data-slot="sql-worksheet-editor"]:visible').should('not.exist');
  cy.get(`${panel} button[aria-label="Validate"]`).should('be.visible');
  cy.get(`${panel} button[aria-label="Generate Model"]`).should('be.visible');
}
