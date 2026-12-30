/** Compose two transformed producers through explicit ports; Apply and Cancel stay atomic. */
import {
  DvtRelationalAuthoringDraftV1Schema,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { normalizeProjectCanvasDraft } from '../../../src/app/views/canvas/canvasProjectCanvasLifecycle';
import { CanvasRelationAnalysisSession } from '../../../src/app/views/canvas/canvasRelationAnalysisSession';
import { querySelectedJoin } from '../../../src/app/views/canvas/canvasSelectedJoin';
import { getE2eApiCalls } from '../../support/e2eApiStub';
import { pressNativeKey, replaceNativeEditorText } from '../../support/nativeKeyboard';
import { verifyCompleteTreeFit } from '../../support/relationalWorkbench/geometry';
import { dragWorkbenchItemTo } from '../../support/relationalWorkbench/nativeWorkbenchFieldDrag';
import {
  visitWorkbenchCanvas,
  revisitWorkbenchCanvas,
  openWorkbenchModel,
  dragWorkbenchSource,
  connectWorkbenchProducer,
  revealWorkbenchCard,
  setWorkbenchInputsOpen,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import { confirmPendingJoinFieldPair } from '../../support/relationalWorkbench/pendingComposition';
import {
  semanticWrites,
  semanticDocumentFromWrite,
} from '../../support/relationalWorkbench/persistence';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

function expectCompactJoinInspector(): void {
  const inputProperty = '[data-slot="canvas-staged-operation-input-property"]';
  const compactControls = [
    '[data-slot="canvas-staged-operation-status"]',
    '[data-slot="canvas-staged-operation-inspector"] header h2',
    `${inputProperty} dd > span`,
    '[data-slot="join-predicate-formula-open"]',
    '[data-slot="canvas-staged-operation-reconfigure"]',
    '[data-slot="canvas-pending-join-compare-columns"]',
  ];
  cy.get(`${inputProperty} dt`)
    .first()
    .then(($label) => {
      const compactSize = $label.css('font-size');
      cy.get('[data-slot="canvas-staged-operation-reconfigure"]').should(($button) => {
        expect($button[0]!.compareDocumentPosition($label[0]!)).to.equal(
          Node.DOCUMENT_POSITION_FOLLOWING
        );
      });
      cy.get(compactControls.join(','))
        .should('have.length', 7)
        .each(($control) => {
          expect($control.css('font-size')).to.equal(compactSize);
        });
    });
  cy.get(`${inputProperty} [data-slot="canvas-staged-join-disconnect"]`)
    .should('have.length', 2)
    .each(($button) => {
      const button = $button[0]!.getBoundingClientRect();
      const summary = $button.siblings('span')[0]!.getBoundingClientRect();
      const row = $button.parent()[0]!.getBoundingClientRect();
      expect(button.right).to.be.closeTo(row.right, 1);
      expect(button.top).to.be.closeTo(summary.top, 1);
    });
}

function expectPendingStatusBesideTitle(): void {
  cy.get('[data-slot="canvas-staged-operation-status"]')
    .should('have.text', 'Pending')
    .should(($status) => {
      const badge = $status[0]!.getBoundingClientRect();
      const title = $status.siblings('h2')[0]!.getBoundingClientRect();
      expect(badge.left).to.be.greaterThan(title.right);
      expect(badge.top + badge.height / 2).to.be.closeTo(title.top + title.height / 2, 1);
    });
}

function expectFormulaEditorCanWiden(formula = 'UPPER'): void {
  const editor = '[data-slot="formula-editor"]';
  const toggle = '[data-slot="formula-width-toggle"]';
  cy.get(editor).then(($editor) => {
    const usualWidth = $editor[0]!.getBoundingClientRect().width;
    cy.get(toggle).should('have.attr', 'aria-expanded', 'false').click();
    cy.get(toggle).should('have.attr', 'aria-expanded', 'true');
    cy.get(editor).should(($wider) => {
      expect($wider[0]).to.equal($editor[0]);
      expect($wider[0]!.getBoundingClientRect().width).to.be.greaterThan(usualWidth);
    });
    cy.get(toggle).click();
    cy.get(toggle).should('have.attr', 'aria-expanded', 'false');
    cy.get(editor).should(($restored) => {
      expect($restored[0]!.getBoundingClientRect().width).to.equal(usualWidth);
    });
    cy.get(`${editor} .view-lines`).should('contain.text', formula);
  });
}

function expectJoinFormulaFieldInventory(): void {
  const unavailable = '[data-slot="formula-unavailable-field"]';
  const selectable = '[data-slot="formula-operand"][data-kind="field"]';
  cy.get(selectable)
    .should('contain.text', 'L.customer_id')
    .and('contain.text', 'L.order_date')
    .and('contain.text', 'R.client_id');
  cy.get(unavailable).should(($fields) => {
    expect($fields.toArray().map((field) => field.textContent)).to.deep.equal(['L.amountnumeric']);
  });
  cy.get('input[type="search"]').type('order_date');
  cy.get(selectable).should('have.length', 1).and('contain.text', 'L.order_date');
  cy.get(unavailable).should('not.exist');
  cy.get('input[type="search"]').clear();
}

function prepareMixedTypeJoinSources(): string[] {
  const draft = stubWorkbenchScenario('pending-join');
  const inputs = [
    {
      source: 'customers',
      columns: [
        { name: 'customer_id', type: 'integer', nullable: true },
        { name: 'order_date', type: 'date', nullable: true },
        { name: 'amount', type: 'numeric', nullable: true },
      ],
    },
    { source: 'orders', columns: [{ name: 'client_id', type: 'text', nullable: true }] },
  ];
  for (const { source, columns } of inputs) {
    const node = draft.nodes.find((entry) => entry.id === `source-${source}`)!;
    node.metadata = { ...node.metadata, columns };
  }
  Object.assign(draft, normalizeProjectCanvasDraft(draft));
  return inputs.map(({ source }) => source);
}

function expectExpandedConversion(): void {
  cy.contains('button', 'Convert R to integer').click();
  cy.get('[data-slot="join-predicate-sql-preview"]').should('contain.text', 'client_id');
  cy.get('[data-slot="formula-width-toggle"]').should('have.attr', 'aria-expanded', 'true');
  cy.get('[data-slot="canvas-staged-operation-inspector"]').should(($inspector) => {
    const workspace = $inspector.closest('.canvas-operation-workspace')[0]!.getBoundingClientRect();
    const inspector = $inspector[0]!.getBoundingClientRect();
    expect(inspector.left).to.be.closeTo(workspace.left, 1);
    expect(inspector.right).to.be.closeTo(workspace.right, 1);
  });
  cy.get('[data-slot="join-predicate-formula"]').contains('button', 'Cancel').click();
}

function editPendingJoinFormula(): void {
  cy.get('[data-slot="join-predicate-formula-open"]').should('be.visible').click();
  cy.get('[data-slot="join-predicate-formula"]').within(() => {
    expectJoinFormulaFieldInventory();
    cy.get('button[type="submit"]').should('be.disabled');
    const editor = '[data-slot="formula-editor"] .monaco-editor';
    replaceNativeEditorText(editor, '"L.customer_id" = "R.client_id"');
    cy.get('button[type="submit"]').should('be.disabled');
    replaceNativeEditorText(editor, `UPPER("R.client_id") = 'C-001'`);
    expectFormulaEditorCanWiden();
    cy.get('button[type="submit"]').should('be.enabled');
    cy.contains('button', 'Cancel').click();
  });
}

it('drags opposite fields into the JOIN conditions and reopens the applied pair', () => {
  cy.viewport(1440, 900);
  stubWorkbenchScenario('saved-join');
  visitWorkbenchCanvas();
  openWorkbenchModel();
  const join = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
  const pair = '[data-slot="semantic-workbench-join-condition-row"]';
  cy.get(join).click();
  cy.get('[data-slot="canvas-relational-edit"]').click();
  cy.get('[data-slot="join-pair-fields"] input[type="search"]').should('be.visible');
  cy.get('[data-slot="join-pair-right"]').contains('button', 'order_id').as('rightField');
  cy.get('[data-slot="join-pair-left"]').contains('button', 'name').as('leftField');
  dragWorkbenchItemTo('@rightField', '@leftField');
  cy.get('[data-slot="join-condition-save"]').should('be.enabled').click();
  cy.get(pair).should('have.length', 2).and('contain.text', 'order_id');
  cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(0));
  cy.get('[data-slot="canvas-relational-tree-apply"]').click();
  cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(1));
  revisitWorkbenchCanvas();
  openWorkbenchModel();
  cy.get(join).click();
  cy.get(pair).should('have.length', 2).and('contain.text', 'order_id');
});

it('opens and saves a formula when the connected JOIN fields have incompatible types', () => {
  cy.viewport(1440, 900);
  const sources = prepareMixedTypeJoinSources();
  visitWorkbenchCanvas();
  openWorkbenchModel();
  for (const [port, source] of sources.entries()) {
    dragWorkbenchSource(source, { x: 120, y: 120 + port * 160 });
    cy.contains('[data-slot="canvas-relational-tree-node"][data-operator="read"]', source)
      .closest('li')
      .as(`formulaInput${port}`);
  }
  workbenchOperation('inner_join').click();
  cy.get('[data-pending-operation="true"]').last().as('formulaJoin', { type: 'static' });
  connectWorkbenchProducer({ producer: '@formulaInput0', consumer: '@formulaJoin', port: 0 });
  connectWorkbenchProducer({ producer: '@formulaInput1', consumer: '@formulaJoin', port: 1 });
  cy.get('@formulaJoin')
    .find('[data-slot="canvas-relational-join-diagnostic"]')
    .should('be.visible');
  cy.get('[data-slot="join-predicate-formula-open"]').should('not.exist');
  cy.get('[data-slot="canvas-staged-operation-reconfigure"]')
    .should('have.attr', 'aria-expanded', 'false')
    .click();
  expectCompactJoinInspector();
  expectPendingStatusBesideTitle();
  cy.get('[data-slot="canvas-pending-join-compare-columns"]').click();
  cy.get('[data-slot="join-pair-left"]').contains('button', 'customer_id').click();
  cy.get('[data-slot="join-pair-right"]').contains('button', 'client_id').click();
  cy.get('[data-slot="join-pair-fields"] [role="status"]').should(
    'contain.text',
    'client_id (text)'
  );
  expectExpandedConversion();
  editPendingJoinFormula();
  cy.contains('button', 'Convert L to text').click();
  cy.get('[data-slot="join-predicate-sql-preview"]').should('contain.text', '::text');
  cy.get('[data-slot="join-predicate-formula"] button[type="submit"]').should('be.enabled').click();
  cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(0));
  connectWorkbenchProducer({
    producer: '@formulaJoin',
    consumer: '[data-slot="canvas-relational-output-input-port"]',
    port: null,
  });
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
  cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(1));
  revisitWorkbenchCanvas();
  openWorkbenchModel();
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').click();
  cy.get('[data-slot="canvas-relational-edit"]').click();
  cy.get('[data-slot="join-condition-summary"]').should('be.visible').and('contain.text', 'CAST');
  cy.get('[data-slot="join-pair-left"] ul button')
    .first()
    .should('have.attr', 'data-condition-field', 'true');
  cy.get('[data-slot="join-pair-right"] ul button')
    .first()
    .should('have.attr', 'data-condition-field', 'true');
  cy.get('[data-slot="join-predicate-formula-open"]').click();
  expectFormulaEditorCanWiden('CAST');
  cy.get('[data-slot="join-predicate-formula"]').contains('button', 'Cancel').click();
  cy.get('[data-slot="join-predicate-formula"]').should('not.exist');
});

describe('Workbench pending binary operations', () => {
  beforeEach(() => {
    cy.viewport(1440, 900);
    stubWorkbenchScenario('pending-join');
    visitWorkbenchCanvas();
    openWorkbenchModel();
  });

  it('accepts a native drag and an add-button occurrence in an Output-only Model', () => {
    const output = '[data-slot="canvas-relational-output-input-port"]';
    const reads = '[data-slot="canvas-relational-tree-node"][data-operator="read"]';
    cy.get(output).should('be.visible');
    cy.get(reads).should('not.exist');
    setWorkbenchInputsOpen(true);
    dragWorkbenchItemTo(
      '[data-slot="canvas-relational-tree-source"][data-node-id="source-customers"]',
      output
    );
    cy.get(output).should('not.have.attr', 'data-connected');
    cy.get(reads).should('have.length', 1);
    setWorkbenchInputsOpen(true);
    cy.get('[data-slot="canvas-relational-tree-source"][data-node-id="source-orders"]')
      .closest('li')
      .find('[data-slot="source-occurrence-add"]')
      .click();
    setWorkbenchInputsOpen(false);
    cy.get(reads).should('have.length', 2);
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get(reads).should('not.exist');
    cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
  });

  it('cancels a connected JOIN without publishing semantic changes', () => {
    for (const [port, source] of ['customers', 'orders'].entries()) {
      dragWorkbenchSource(source, { x: 120, y: 120 + port * 160 });
      cy.contains('[data-slot="canvas-relational-tree-node"][data-operator="read"]', source)
        .closest('li')
        .as('producer' + port);
    }
    workbenchOperation('inner_join').click();
    cy.get('[data-pending-operation="true"]').last().as('join', { type: 'static' });
    // Both endpoints must remain in the same frame throughout the native drag.
    verifyCompleteTreeFit('[data-slot="canvas-relational-tree-draft-viewport"]');
    cy.get('@producer0').find('[data-slot="canvas-relational-output-port"]').as('sourcePort');
    cy.get('@join').find('[data-slot="canvas-relational-input-port"]').first().as('joinPort');
    revealWorkbenchCard('@sourcePort');
    revealWorkbenchCard('@joinPort');
    dragWorkbenchItemTo('@sourcePort', '@joinPort');
    cy.get('@joinPort').should('have.attr', 'data-connected', 'true');
    connectWorkbenchProducer({ producer: '@producer1', consumer: '@join', port: 1 });
    cy.get('[data-slot="canvas-staged-operation-inspector"]').should('contain.text', 'INNER JOIN');
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get('[data-pending-operation="true"]').should('not.exist');
    cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(0));
  });

  for (const outcome of ['cancel', 'apply'] as const) {
    it(`${outcome} after explicitly reconfiguring a saved JOIN with a replaced input`, () => {
      const read = '[data-slot="canvas-relational-tree-node"][data-operator="read"]';
      const join = '[data-pending-operation="true"] [data-operator="join"]';
      for (const port of [0, 1]) {
        dragWorkbenchSource('customers', { x: 120, y: 120 + port * 160 });
        cy.get(read)
          .last()
          .closest('li')
          .as('original' + port, { type: 'static' });
      }
      workbenchOperation('inner_join').click();
      cy.get(join).closest('li').as('join', { type: 'static' });
      connectWorkbenchProducer({ producer: '@original0', consumer: '@join', port: 0 });
      connectWorkbenchProducer({ producer: '@original1', consumer: '@join', port: 1 });
      confirmPendingJoinFieldPair('@join', 'customer_id');
      connectWorkbenchProducer({
        producer: '@join',
        consumer: '[data-slot="canvas-relational-output-input-port"]',
        port: null,
      });
      cy.get('@original1').find(read).focus().should('be.focused');
      for (let step = 0; step < 4; step++) {
        // The shared adapter proves trusted delivery to this frame before moving the next step.
        pressNativeKey('ArrowDown', { alt: true, shift: true });
      }
      revealWorkbenchCard('@original1');
      cy.get('@original1').find(read).rightclick();
      cy.get('[data-slot="canvas-relational-remove-source"]').click();
      cy.get('[data-slot="canvas-card-removal-confirm"]').click();
      dragWorkbenchSource('orders');
      cy.contains(read, 'orders').closest('li').as('replacement', { type: 'static' });
      cy.get('@join').then(($join) => {
        const card = $join[0]!.getBoundingClientRect();
        cy.get('@replacement').should(($replacement) => {
          const input = $replacement[0]!.getBoundingClientRect();
          expect(
            Math.min(
              card.right - input.left,
              input.right - card.left,
              card.bottom - input.top,
              input.bottom - card.top
            ),
            'replacement does not cover the JOIN'
          ).to.be.at.most(0);
        });
      });
      connectWorkbenchProducer({ producer: '@replacement', consumer: '@join', port: 1 });
      cy.get('[data-slot="canvas-staged-operation-reconfigure"]').should('be.enabled');
      cy.get('[data-slot="canvas-relational-tree-apply"]').click();
      cy.wrap(null).should(() =>
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(1)
      );
      let savedConfiguration: unknown;
      cy.then(() => {
        const { draft } = getE2eApiCalls('/workspace/graph/draft', 'PUT')[0]!.body as {
          draft: WorkspaceGraphAuthoringDraft;
        };
        const retained = DvtRelationalAuthoringDraftV1Schema.parse(
          draft.nodes.find((node) => node.id === 'join-transform')!.metadata
            ?.relationalAuthoringDraft
        );
        savedConfiguration = structuredClone(retained.operations[0]!.configurationDocument);
        expect(savedConfiguration).not.to.be.undefined;
        expect(retained.operations[0]!.semanticDocument).to.be.undefined;
      });
      revisitWorkbenchCanvas();
      openWorkbenchModel();
      cy.get('[data-slot="canvas-relational-join-diagnostic"]').should('not.exist');
      cy.get(join).click();
      cy.get('[data-slot="canvas-staged-operation-reconfigure"]').focus().click();
      cy.get('[data-slot="canvas-pending-join-compare-columns"]').click();
      cy.get(join)
        .closest('li')
        .within(() => {
          cy.get('[data-slot="canvas-node-execute"]')
            .should('be.disabled')
            .and('have.attr', 'title', 'Preview requires a configured and saved operation.');
          cy.get('[data-slot="canvas-operation-preview-reason"]').should(
            'contain.text',
            'configured and saved'
          );
        });
      const conditions = '[data-slot="dvt-substrait-join-predicate-editors"]:visible';
      cy.get(conditions).should('be.visible');
      cy.get(`${conditions} [data-slot="join-condition-edit"]`).should(
        'have.attr',
        'aria-label',
        'Edit condition'
      );
      cy.get(`${conditions} [data-slot="join-condition-edit"]`).click();
      cy.get(`${conditions} [data-slot="join-condition-comparator"]`).should(
        'have.attr',
        'aria-label',
        'Condition comparator'
      );
      cy.get(`${conditions} [data-slot="join-condition-comparator"]`).select('not_equal');
      cy.get(`${conditions} [data-slot="join-condition-save"]`)
        .should('have.text', 'Save condition')
        .click();
      cy.then(() => {
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(1);
        expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
        expect(getE2eApiCalls(/data-sample/, 'GET')).to.have.length(0);
      });
      cy.get(`[data-slot="canvas-relational-tree-${outcome}"]`).click();
      if (outcome === 'cancel') cy.get(join).should('have.length', 1);
      cy.wrap(null).should(() =>
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(
          outcome === 'apply' ? 2 : 1
        )
      );
      revisitWorkbenchCanvas();
      openWorkbenchModel();
      if (outcome === 'cancel') {
        cy.get(join).click();
        cy.get('[data-slot="canvas-staged-operation-reconfigure"]').should('be.visible');
        cy.then(() => {
          const { draft } = getE2eApiCalls('/workspace/graph/draft', 'PUT')[0]!.body as {
            draft: WorkspaceGraphAuthoringDraft;
          };
          const retained = DvtRelationalAuthoringDraftV1Schema.parse(
            draft.nodes.find((node) => node.id === 'join-transform')!.metadata
              ?.relationalAuthoringDraft
          );
          expect(retained.operations[0]!.configurationDocument).to.deep.equal(savedConfiguration);
          expect(semanticWrites('join-transform')).to.have.length(0);
        });
      } else {
        cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').click();
        cy.get('[data-slot="canvas-staged-operation-reconfigure"]').should('not.exist');
        cy.get('[data-canvas-inspector="true"]').should('contain.text', '!=');
        cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]')
          .closest('li')
          .find('[data-slot="canvas-node-execute"]')
          .should('be.enabled');
        cy.then(async () => {
          const document = decodeDvtSubstraitSemanticDocument(
            semanticDocumentFromWrite(semanticWrites('join-transform').at(-1)!)
          );
          expect(
            document.sidecar.relations
              .filter((relation) => relation.sourceRef != null)
              .map((relation) => relation.sourceRef!.sourceObjectId)
          ).to.deep.equal(['relation/dvt/public/customers', 'relation/dvt/public/orders']);
          const session = new CanvasRelationAnalysisSession('reconfigured-join-proof');
          try {
            session.receive(document);
            const selected = await querySelectedJoin(session, session.rootId, session.revision);
            const condition = selected.conditions?.[0];
            expect(condition?.kind === 'group' ? undefined : condition?.operator).to.equal(
              'not_equal'
            );
          } finally {
            session.dispose();
          }
        });
      }
    });
  }

  it('keeps Filter Output, focus and viewport while selecting and moving columns', () => {
    dragWorkbenchSource('customers');
    cy.contains('[data-slot="canvas-relational-tree-node"][data-operator="read"]', 'customers')
      .closest('li')
      .as('producer', { type: 'static' });
    workbenchOperation('field_transform').click();
    cy.get('[data-pending-operation="true"]').last().as('transform', { type: 'static' });
    connectWorkbenchProducer({ producer: '@producer', consumer: '@transform' });
    workbenchOperation('filter').click();
    cy.get('[data-pending-operation="true"]').last().as('filter', { type: 'static' });
    connectWorkbenchProducer({ producer: '@transform', consumer: '@filter' });
    cy.get('[data-slot="canvas-relational-operator-form"] input').type('active');
    cy.get('[data-slot="canvas-relational-operator-form"] button[type="submit"]').click();
    cy.get('@filter').find('[data-slot="canvas-relational-tree-node"]').click();
    cy.get('[data-slot="canvas-operation-output-tab"]').click().as('outputTab', { type: 'static' });
    cy.get('[data-canvas-inspector]').as('inspector', { type: 'static' });
    const row = '[data-slot="relation-output-field"]';
    cy.get(row).first().as('firstRow', { type: 'static' });
    cy.get('@firstRow')
      .find('[data-slot="relation-output-toggle"]')
      .focus()
      .click()
      .should('have.attr', 'data-included', 'false')
      .and('be.focused');
    cy.get('@outputTab').should('have.attr', 'aria-selected', 'true');
    cy.get('@firstRow')
      .find('[data-slot="relation-output-toggle"]')
      .click()
      .should('have.attr', 'data-included', 'true')
      .and('be.focused');
    cy.window().then((window) => {
      const dataTransfer = new window.DataTransfer();
      cy.get('@firstRow').focus().trigger('dragstart', { dataTransfer });
      cy.get(row)
        .eq(1)
        .then(($target) => {
          const bounds = $target[0]!.getBoundingClientRect();
          cy.wrap($target)
            .trigger('dragover', { dataTransfer, clientY: bounds.bottom - 1 })
            .trigger('drop', { dataTransfer });
        });
      cy.get('@firstRow').trigger('dragend', { dataTransfer });
    });
    cy.get('@firstRow')
      .should('be.focused')
      .then(($first) => {
        cy.get(row)
          .eq(1)
          .should(($moved) => expect($moved[0]).to.equal($first[0]));
      });
    cy.get('@firstRow').trigger('keydown', { key: 'ArrowUp', altKey: true }).should('be.focused');
    cy.get('@outputTab').should('have.attr', 'aria-selected', 'true');
    cy.get('@inspector')
      .should('be.visible')
      .then(($original) => {
        cy.get('[data-canvas-inspector]').should(($current) =>
          expect($current[0]).to.equal($original[0])
        );
      });
    cy.then(() => {
      expect(semanticWrites('join-transform')).to.have.length(0);
      expect(getE2eApiCalls(/data-sample/, 'GET')).to.have.length(0);
      expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
    });
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get('[data-pending-operation="true"]').should('not.exist');
    cy.get('[data-slot="canvas-relational-tree-cancel"]').should('not.exist');
  });

  for (const operation of ['inner_join', 'cross_join', 'union_all']) {
    it('applies and reopens ' + operation + ' with two transformed producers', () => {
      for (const [port, source] of ['customers', 'orders'].entries()) {
        dragWorkbenchSource(source);
        cy.contains('[data-slot="canvas-relational-tree-node"][data-operator="read"]', source)
          .closest('li')
          .as('producer' + port);
        workbenchOperation('field_transform').click();
        cy.get('[data-pending-operation="true"]')
          .last()
          .as('transform' + port, { type: 'static' });
        connectWorkbenchProducer({ producer: '@producer' + port, consumer: '@transform' + port });
        cy.get('[data-slot="canvas-transform-inspector"]').should('be.visible');
      }
      workbenchOperation(operation).click();
      cy.get('[data-pending-operation="true"]').last().as('binary', { type: 'static' });
      connectWorkbenchProducer({ producer: '@transform0', consumer: '@binary', port: 0 });
      connectWorkbenchProducer({ producer: '@transform1', consumer: '@binary', port: 1 });
      cy.get('[data-slot="canvas-staged-operation-inspector"]')
        .should('be.visible')
        .find('[data-slot="canvas-operation-output-tab"]')
        .click();
      cy.get(
        '[data-slot="canvas-staged-operation-inspector"] [data-slot="relation-output-toggle"]'
      ).should('have.length.greaterThan', 0);
      connectWorkbenchProducer({
        producer: '@binary',
        consumer: '[data-slot="canvas-relational-output-input-port"]',
        port: null,
      });
      cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
      cy.get('[data-pending-operation="true"]').should('not.exist');
      cy.get('[data-slot="canvas-relational-tree-node"][data-operator="project"]').should(
        'have.length',
        2
      );
      cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(1));
      revisitWorkbenchCanvas();
      openWorkbenchModel();
      cy.get('[data-slot="canvas-relational-tree-node"][data-operator="project"]').should(
        'have.length',
        2
      );
      const operator =
        operation === 'inner_join' ? 'join' : operation === 'cross_join' ? 'cross' : 'set';
      cy.get('[data-slot="canvas-relational-tree-node"][data-operator="' + operator + '"]')
        .should('have.length', 1)
        .click();
      cy.get('[data-slot="canvas-operation-output-tab"]').should('be.visible');
    });
  }
});
