/** Reapply an actual stored JOIN with a LIVE source and a dbt-file producer. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  DvtTransformAuthoringAuthorityV1Schema,
  type DvtSubstraitSemanticDocumentV1,
  type WorkspaceGraphDraftReadSuccess,
} from '@dvt/contracts';
import { deriveSubstraitSchemas, type IndexedRelation } from '@dvt/substrait-analysis';
import type { Interception } from 'cypress/types/net-stubbing';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { MIXED_MODEL_ID } from '../../support/dbtFileProjection/mixedModelDraft';
import {
  generateMixedModel,
  observeMixedModelSql,
  openMixedModelSql,
  readMixedDraft,
  seedMixedModel,
  sqlPanel,
  waitForEditedSqlContext,
} from '../../support/dbtFileProjection/mixedModelSql';
import {
  prepareFileProjectionProject,
  visitProjectCanvas,
} from '../../support/dbtFileProjection/project';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import { replaceNativeEditorText } from '../../support/nativeKeyboard';
import {
  readWorkbenchCardPosition,
  verifyCompleteTreeFit,
} from '../../support/relationalWorkbench/geometry';
import { openWorkbenchModel } from '../../support/relationalWorkbench/navigation';
import { moveWorkbenchCard } from '../../support/relationalWorkbench/pointer';

const joinCard = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
const outputCard = '[data-slot="canvas-relational-tree-output-open"]';
const viewport = '[data-slot="canvas-relational-tree-viewport"]';
const buffer = `${sqlPanel} .monaco-editor`;
type Draft = WorkspaceGraphDraftReadSuccess['record'];
type Document = DvtSubstraitSemanticDocumentV1;
type Position = ReturnType<typeof readWorkbenchCardPosition>;

function readDocument(record: Draft): Document {
  const model = record.draft.nodes.find((node) => node.id === MIXED_MODEL_ID);
  return DvtTransformAuthoringAuthorityV1Schema.parse(model?.metadata?.transformAuthoring)
    .semanticDocument;
}

type Facts = Readonly<{
  condition: Expression | undefined;
  outputs: IndexedRelation['fields'];
  ids: readonly string[];
  hasFilter: boolean;
}>;

function facts(document: Document): Facts {
  const { index } = deriveSubstraitSchemas(decodeDvtSubstraitSemanticDocument(document));
  const relations = [...index.relations.values()].map((item) => item.relation.relType);
  const joins = relations.filter((item) => item.case === 'join');
  expect(joins, 'one JOIN').to.have.length(1);
  const condition = joins[0]!.value.expression;
  expect(condition, 'JOIN has a predicate').to.exist;
  const outputs = index.relations
    .get(index.rootId)!
    .fields.filter((field) => field.parentFieldId == null);
  return {
    condition,
    outputs,
    ids: outputs.map((field) => field.fieldId),
    hasFilter: relations.some((type) => type.case === 'filter'),
  };
}

function moveCards(): Map<string, Position> {
  const positions = new Map<string, Position>();
  for (const card of [joinCard, outputCard]) {
    verifyCompleteTreeFit(viewport);
    cy.get(card).then((before) => {
      const start = readWorkbenchCardPosition(before[0]);
      moveWorkbenchCard(card, 24, 32);
      cy.get(card).should((current) => {
        const point = readWorkbenchCardPosition(current[0]);
        expect(point).not.to.deep.equal(start);
        positions.set(card, point);
      });
    });
  }
  assertModelDraftIsDurable();
  return positions;
}

function checkLayout(positions: ReadonlyMap<string, Position>): void {
  cy.then(() => {
    expect(positions.size).to.equal(2);
    for (const [card, expected] of positions) {
      cy.get(card).should((current) =>
        expect(readWorkbenchCardPosition(current[0])).to.deep.equal(expected)
      );
    }
  });
}

function reapply(document: Document, positions: ReadonlyMap<string, Position>): void {
  generateMixedModel().then((result) => {
    expect(result.semanticDocument).to.deep.equal(document);
    expect(result.inputAdditions).to.deep.equal([]);
  });
  cy.contains(`${sqlPanel} button`, 'Generate Model').should('be.enabled');
  assertModelDraftIsDurable();
  checkLayout(positions);
  cy.get<Interception[]>('@modelWrites.all').should('have.length', 0);
}

function changeSelection(sql: string, current: Document, filtered: boolean): void {
  const original = facts(current);
  const fields = [...original.outputs].reverse().map((field) => {
    if (!field.displayName) throw new Error('The saved JOIN needs named outputs');
    return 'q."' + field.displayName.replaceAll('"', '""') + '"';
  });
  expect(fields.length).to.be.greaterThan(1);
  const where = filtered ? ' WHERE ' + fields[0] + ' IS NOT NULL' : '';
  // Use a single line for the generated JOIN fixture so editor indentation cannot change the probe.
  const join = sql
    .trimEnd()
    .replace(/;$/, '')
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .join(' ');
  const statement = 'SELECT ' + fields.join(', ') + ' FROM (' + join + ') AS q' + where;
  replaceNativeEditorText(buffer, statement);
  generateMixedModel(statement).then(({ semanticDocument }) => {
    const proposal = facts(semanticDocument);
    expect(proposal.condition).to.deep.equal(original.condition);
    expect(proposal.ids).to.deep.equal([...original.ids].reverse());
    expect(proposal.hasFilter).to.equal(filtered);
    expect(semanticDocument.semanticPlan.sha256).not.to.equal(current.semanticPlan.sha256);
    cy.wait('@modelWrites', { timeout: 60000 })
      .its('response.statusCode')
      .should('be.oneOf', [200, 201]);
    waitForEditedSqlContext(semanticDocument.semanticPlan.sha256);
    cy.contains(`${sqlPanel} button`, 'Generate Model').should('be.enabled');
    assertModelDraftIsDurable();
    readMixedDraft().then(({ body }) =>
      expect(readDocument(body.record)).to.deep.equal(semanticDocument)
    );
  });
}

function reopen(): void {
  cy.get('[data-slot="canvas-model-main-tab"][aria-selected="true"]').focus();
  cy.press(Cypress.Keyboard.Keys.DELETE);
  cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
  // Reopen in the same project. A fresh login clears the user's local layout.
  cy.reload();
  cy.get('#app-loading-screen', { timeout: 30_000 }).should('not.exist');
  openWorkbenchModel(MIXED_MODEL_ID);
}

function exerciseChanges(baseline: Draft, positions: ReadonlyMap<string, Position>): void {
  const document = readDocument(baseline);
  cy.intercept({ method: 'PUT', pathname: '**/workspace/graph/draft' }).as('modelWrites');
  observeMixedModelSql();
  openMixedModelSql().then((seed) => {
    reapply(document, positions);
    replaceNativeEditorText(buffer, '/* ventas */\n' + seed);
    reapply(document, positions);
    reopen();
    checkLayout(positions);
    readMixedDraft().its('body.record').should('deep.equal', baseline);
    cy.get<Interception[]>('@modelWrites.all').should('have.length', 0);
    openMixedModelSql().then((recovered) => {
      changeSelection(recovered, document, false);
      changeSelection(recovered, document, true);
      cy.get<Interception[]>('@compileMixedModel.all').should('have.length', 4);
      cy.get<Interception[]>('@modelWrites.all').should('have.length', 2);
    });
  });
}

describe('Saved Model SQL revisions', () => {
  before(prepareFileProjectionProject);
  it('retains the saved JOIN and layout on reapply and saves actual ordered output and predicate edits', () => {
    seedMixedModel();
    visitProjectCanvas('/canvas');
    openWorkbenchModel(MIXED_MODEL_ID);
    const positions = moveCards();
    readMixedDraft().then(({ body }) => exerciseChanges(body.record, positions));
  });
});
