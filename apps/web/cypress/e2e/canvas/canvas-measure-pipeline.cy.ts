/**
 * Owned concern: prove Aggregate and Window composition, persistence and discardable removal.
 * @baseline GH-3578: applied Window forms save directly while card removal opens a draft.
 * @decision Exercise Properties and Output with the same saved Window across Cancel and reload.
 * @consequence Pipelines retain canonical identities and reload without writes from cancelled edits.
 * @version 1.0.1
 */
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { resolveCanvasViewCopy } from '../../../src/app/views/canvas/canvasCopyCatalog';
import { dvtSubstraitExpression } from '../../../src/app/views/canvas/canvasDvtSubstraitExpression';
import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { resolveCanvasSemanticEditorCopy } from '../../../src/app/views/canvas/canvasSemanticEditorCopy';
import { operatorFormCopy } from '../../../src/app/views/canvas/relational-operator-form/operatorFormCopy';
import { getE2eApiCalls } from '../../support/e2eApiStub';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import { browserPoint, moveBrowserPointer } from '../../support/relationalWorkbench/browserPointer';
import {
  connectWorkbenchProducer,
  dragWorkbenchSource,
  editWorkbenchInspector,
  openWorkbenchModel,
  revealWorkbenchCard,
  revisitWorkbenchCanvas,
  stageWorkbenchUnary,
  visitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import { form, openEditor, activateMenu } from '../../support/relationalWorkbench/operatorEditor';
import {
  semanticDocumentFromWrite,
  semanticWrites,
} from '../../support/relationalWorkbench/persistence';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

function inspectSavedWindow(relationId: string, language: 'en' | 'es'): void {
  const card = `[data-operator="project"][data-presentation="window"][data-relation-id="${relationId}"]`;
  revealWorkbenchCard(card);
  cy.get(card).should('contain.text', resolveCanvasViewCopy(language).operationWindowLabel);
  cy.get(card).rightclick();
  activateMenu('canvas-relational-edit-operation');
  const inspector = '[data-canvas-inspector="true"]';
  if (language === 'es') {
    cy.get(inspector).filter(':visible').find('[data-slot="canvas-operation-output-tab"]').click();
    cy.get('[data-slot="canvas-edit-window-output"]').should('be.visible').click();
    cy.get(inspector)
      .filter(':visible')
      .find('[data-slot="canvas-operation-properties-tab"]')
      .should('have.attr', 'aria-selected', 'true');
  } else {
    cy.get(inspector)
      .filter(':visible')
      .should('have.length', 1)
      .find('[data-slot="canvas-operation-properties-tab"]')
      .click();
    editWorkbenchInspector('[data-slot="canvas-transform-inspector"]');
    const action = `${resolveCanvasSemanticEditorCopy(language).edit} · ${resolveCanvasViewCopy(language).operationWindowLabel}`;
    cy.contains('[data-slot="canvas-transform-inspector"] button', action).click();
  }
  cy.contains(`${form} label`, operatorFormCopy[language].windowFunction)
    .find('select')
    .should('have.value', 'row_number');
  cy.get(form).find('input').should('have.value', 'ranked_customer');
  cy.contains(`${form} label`, 'ORDER BY')
    .find('select option:checked')
    .should('have.text', 'customer_count');
  cy.contains(`${form} button`, operatorFormCopy[language].cancel).click();
  cy.get(form).should('not.exist');
}

function stageMeasurements(union: boolean): void {
  if (union) {
    dragWorkbenchSource('customers_north');
    dragWorkbenchSource('customers_south');
    workbenchOperation('union_all').click();
    cy.get('[data-pending-operation="true"]').as('union');
    for (const port of [0, 1]) {
      cy.get('[data-operator="read"]').eq(port).closest('li').as('input');
      connectWorkbenchProducer({ producer: '@input', consumer: '@union', port: port });
    }
  }
  stageWorkbenchUnary({
    operation: 'aggregate',
    producer: `[data-operator="${union ? 'set' : 'join'}"]`,
    disconnectOutput: !union,
  });
  cy.get(form).find('input').clear().type('customer_count');
  cy.get(form).find('button[type="submit"]').click();
  cy.get('[data-operator="aggregate"]').should('have.length', 1);
  stageWorkbenchUnary({ operation: 'window', producer: '[data-operator="aggregate"]' });
  cy.get(form).contains('label', 'ORDER BY').find('select').select('customer_count');
  cy.get(form).find('input').clear().type('ranked_customer');
  cy.get(form).find('button[type="submit"]').click();
  cy.get('[data-slot="canvas-relational-node-title"]').should('contain.text', 'Window');
  cy.get('[data-presentation="window"]').closest('li').as('window');
  connectWorkbenchProducer({
    producer: '@window',
    consumer: '[data-slot="canvas-relational-output-input-port"]',
    port: null,
  });
}
function insertAtOutput(kind: 'aggregate' | 'window'): void {
  const dialog = '[data-slot="canvas-insert-confirm"]';
  const line = '[data-slot="canvas-relational-output-edge-action"]';
  cy.get(line).then(($line) => moveBrowserPointer(browserPoint($line[0])));
  cy.get(line)
    .parent()
    .find('[data-slot="canvas-insert-point"]')
    .should('be.visible')
    .click({ scrollBehavior: false });
  cy.get(dialog).find('select[aria-label="Insert operation"]').select(kind);
  cy.get(dialog).find(form).should('be.visible');
}

function insertAfterMeasures(): void {
  cy.get('[data-slot="canvas-relational-edge-action"][data-port="0"]').focus();
  cy.press(Cypress.Keyboard.Keys.TAB);
  cy.focused().should('have.attr', 'data-slot', 'canvas-insert-point');
  cy.press(Cypress.Keyboard.Keys.ENTER);
  const filter = '[data-slot="canvas-insert-confirm"] ' + form;
  cy.get(filter).find('input').type('active');
  cy.get(filter).find('button[type="submit"]').click();
  cy.get('[data-operator="filter"]').should('have.length', 1);
}

function configureConnectedOutput(): void {
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').click();
  cy.get('[data-slot="canvas-relational-edit"]').click();
  const insertion = '[data-slot="canvas-insert-confirm"] ' + form;
  const edge = '[data-slot="canvas-relational-output-edge-action"]';
  cy.get(edge)
    .invoke('attr', 'data-insert-producer')
    .then((previous) => {
      expect(previous).to.be.a('string');
      insertAtOutput('aggregate');
      cy.contains(insertion + ' button', 'Cancel').click();
      cy.get(edge).should('have.attr', 'data-insert-producer', previous);
      cy.get('[data-slot="canvas-insert-undo"]').should('not.exist');
    });
  insertAtOutput('aggregate');
  cy.get(insertion).find('input').clear().type('customer_count');
  cy.get(insertion).find('button[type="submit"]').click();
  cy.get('[data-operator="aggregate"]').should('have.length', 1);
  insertAtOutput('window');
  cy.get(insertion).contains('label', 'ORDER BY').find('select').select('customer_count');
  cy.get(insertion).find('input').clear().type('ranked_customer');
  cy.get(insertion).find('button[type="submit"]').click();
  cy.get('[data-presentation="window"]').should('have.length', 1);
  insertAfterMeasures();
  cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
}

describe('measure-pipeline', () => {
  for (const scenario of ['join', 'union', 'connected']) {
    const union = scenario === 'union';
    it(`${scenario} · ${union ? 'UNION ALL' : 'INNER JOIN'} → COUNT → ROW_NUMBER survives save and reopen`, () => {
      openEditor(union);
      if (scenario === 'connected') configureConnectedOutput();
      else stageMeasurements(union);
      let savedRootId = '';
      cy.get('[data-slot="canvas-relational-tree-apply"]').click();
      cy.wrap(null).should(() => {
        const saves = getE2eApiCalls('/workspace/graph/draft', 'PUT');
        const saved = saves.at(-1)?.body as
          | {
              draft: {
                nodes: {
                  id: string;
                  metadata?: { transformAuthoring?: { semanticDocument: unknown } };
                }[];
              };
            }
          | undefined;
        const document = saved?.draft.nodes.find(
          (node) => node.id === (union ? 'union-transform' : 'join-transform')
        )?.metadata?.transformAuthoring?.semanticDocument;
        expect(document).to.not.equal(undefined);
        const draft = decodeDvtSubstraitSemanticDocument(document);
        const { index, schemas } = deriveSubstraitSchemas(draft);
        const root = index.relations.get(index.rootId)!;
        savedRootId = index.rootId;
        expect(root.relation.relType.case).to.equal('project');
        if (root.relation.relType.case !== 'project') throw new Error('Expected Window Project');
        expect(root.relation.relType.value.expressions[0]!.rexType.case).to.equal('windowFunction');
        expect(root.fields.at(-1)?.displayName).to.equal('ranked_customer');
        expect(schemas.get(index.rootId)?.at(-1)?.type.kind.case).to.equal('i64');
        const group = index.relations.get(root.inputs[0]!)!;
        expect(group.relation.relType.case).to.equal('aggregate');
        if (scenario === 'connected') {
          const join = index.relations.get(group.inputs[0]!)!;
          expect(join.relation.relType.case).to.equal('join');
          expect(
            join.inputs.map((id) => index.relations.get(id)!.relation.relType.case)
          ).to.deep.equal(['filter', 'read']);
        }
      });
      assertModelDraftIsDurable();
      let savedWriteCount = 0;
      cy.then(() => {
        savedWriteCount = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      });
      cy.screenshot(`operators-${scenario}-count-window`);
      cy.then(() => inspectSavedWindow(savedRootId, 'en'));
      cy.then(() =>
        revealWorkbenchCard(`[data-operator="project"][data-relation-id="${savedRootId}"]`)
      );
      cy.then(() =>
        cy.get(`[data-operator="project"][data-relation-id="${savedRootId}"]`).rightclick()
      );
      activateMenu('canvas-relational-remove-source');
      cy.get('[data-slot="canvas-card-removal-confirm"]').click();
      cy.then(() => cy.get(`[data-relation-id="${savedRootId}"]`).should('not.exist'));
      cy.then(() =>
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(savedWriteCount)
      );
      cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
      cy.then(() => inspectSavedWindow(savedRootId, 'en'));
      cy.then(() =>
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(savedWriteCount)
      );
      revisitWorkbenchCanvas(() => visitWorkbenchCanvas('es'));
      openWorkbenchModel(union ? 'union-transform' : 'join-transform');
      cy.then(() => inspectSavedWindow(savedRootId, 'es'));
      if (scenario === 'connected') cy.get('[data-operator="filter"]').should('have.length', 1);
      cy.then(() =>
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(savedWriteCount)
      );
    });
  }

  for (const steps of [['aggregate'], ['window'], ['aggregate', 'window']] as const) {
    it(`applies and reloads ${steps.join(' then ')} with stable canonical identities`, () => {
      const model = 'transform-customers';
      stubWorkbenchScenario('projection');
      visitWorkbenchCanvas();
      openWorkbenchModel(model);
      for (const [position, step] of steps.entries()) {
        stageWorkbenchUnary({
          operation: step,
          producer: position === 0 ? '[data-operator="project"]' : '[data-operator="aggregate"]',
          disconnectOutput: position === 0,
        });
        cy.get(form).within(() => {
          cy.contains('label', step === 'aggregate' ? 'GROUP BY' : 'ORDER BY')
            .find('select')
            .select(step === 'aggregate' ? 'country' : steps.length === 2 ? 'total' : 'name');
          if (step === 'window')
            cy.contains('label', 'PARTITION BY').find('select').select(['country']);
          cy.contains('label', 'Result name')
            .find('input')
            .clear()
            .type(step === 'aggregate' ? 'total' : 'position');
          cy.get('button[type="submit"]').click();
        });
      }
      cy.get(
        steps.at(-1) === 'window' ? '[data-presentation="window"]' : '[data-operator="aggregate"]'
      )
        .closest('li')
        .as('measure');
      connectWorkbenchProducer({
        producer: '@measure',
        consumer: '[data-slot="canvas-relational-output-input-port"]',
        port: null,
      });
      cy.get('[data-slot="canvas-relational-tree-apply"]').click();
      let fields: readonly string[];
      let relations: readonly string[];
      let rootId = '';
      cy.wrap(null).should(() => {
        const write = semanticWrites(model).at(-1);
        expect(write, 'saved canonical document').not.to.equal(undefined);
        const document = decodeDvtSubstraitSemanticDocument(
          semanticDocumentFromWrite(write!, model)
        );
        const { index } = deriveSubstraitSchemas(document);
        const root = index.relations.get(index.rootId)!;
        rootId = index.rootId;
        fields = root.fields.map((field) => field.fieldId);
        relations = [...index.relations.keys()];
        expect(new Set(fields).size).to.equal(fields.length);
        expect(root.fields.map((field) => field.displayName)).to.deep.equal(
          steps.length === 2
            ? ['country', 'total', 'position']
            : steps[0] === 'aggregate'
              ? ['country', 'total']
              : ['name', 'email', 'country', 'position']
        );
        if (steps.some((step) => step === 'window')) {
          expect(root.relation.relType.case).to.equal('project');
          if (root.relation.relType.case !== 'project') throw new Error('Expected window Project');
          const expression = root.relation.relType.value.expressions[0]!.rexType;
          if (expression.case !== 'windowFunction') throw new Error('Expected window function');
          const input = index.relations.get(root.inputs[0]!)!;
          expect(
            expression.value.partitions.map(
              (partition) =>
                input.fields[dvtSubstraitExpression.fieldOrdinal(partition)!]?.displayName
            )
          ).to.deep.equal(['country']);
          expect(
            expression.value.sorts.map(
              (sort) => input.fields[dvtSubstraitExpression.fieldOrdinal(sort.expr!)!]?.displayName
            )
          ).to.deep.equal([steps.length === 2 ? 'total' : 'name']);
        }
        if (steps.some((step) => step === 'aggregate')) {
          const grouped = [...index.relations.values()].find(
            (relation) => relation.relation.relType.case === 'aggregate'
          )!;
          if (grouped.relation.relType.case !== 'aggregate') throw new Error('Expected Aggregate');
          const input = index.relations.get(grouped.inputs[0]!)!;
          expect(
            grouped.relation.relType.value.groupingExpressions.map(
              (expression) =>
                input.fields[dvtSubstraitExpression.fieldOrdinal(expression)!]?.displayName
            )
          ).to.deep.equal(['country']);
        }
      });
      assertModelDraftIsDurable();
      cy.get('[data-slot="canvas-model-tab-close"]').click();
      revisitWorkbenchCanvas();
      openWorkbenchModel(model);
      cy.get('[data-slot="canvas-relational-tree-node"][data-relation-id]').should((nodes) => {
        expect([...nodes].map((node) => node.getAttribute('data-relation-id'))).to.have.members(
          relations
        );
      });
      cy.then(() =>
        cy.get(`[data-slot="canvas-relational-tree-node"][data-relation-id="${rootId}"]`).click()
      );
      cy.get('[data-canvas-inspector="true"]:visible')
        .should('have.length', 1)
        .find('[data-slot="canvas-operation-output-tab"]')
        .click()
        .should('have.attr', 'aria-selected', 'true');
      cy.get(
        '[data-canvas-inspector="true"]:visible [role="tabpanel"][data-value="output"][data-state="active"] [data-field-id]'
      ).should((outputs) => {
        expect([...outputs].map((output) => output.getAttribute('data-field-id'))).to.deep.equal(
          fields
        );
      });
    });
  }
});
