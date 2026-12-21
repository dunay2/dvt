/** Reapply an actual stored JOIN with a LIVE source and a dbt-file producer. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  DvtTransformAuthoringAuthorityV1Schema,
  TransformDataSampleResponseSchema,
  type DvtSubstraitSemanticDocumentV1,
  type WorkspaceGraphDraftReadSuccess,
} from '@dvt/contracts';
import { deriveSubstraitSchemas, type IndexedRelation } from '@dvt/substrait-analysis';
import type { Interception } from 'cypress/types/net-stubbing';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { MIXED_MODEL_ID } from '../../support/dbtFileProjection/mixedModelDraft';
import {
  inspectMixedModel,
  readMixedDraft,
  seedMixedModel,
} from '../../support/dbtFileProjection/mixedModelSql';
import {
  PROJECT_ROOT,
  prepareFileProjectionProject,
  visitProjectCanvas,
} from '../../support/dbtFileProjection/project';
import { replaceLiveWorkspaceFile } from '../../support/dbtProjectLive';
import {
  generateLiveModel,
  observeLiveModelSql,
  openLiveJoinSql,
  sqlPanel,
  waitForEditedSqlContext,
} from '../../support/liveModelSql';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import { replaceNativeEditorText } from '../../support/nativeKeyboard';
import {
  configurePublicationTable,
  liveTargetSchema,
  loadPublicationRows,
  runPublicationModel,
  type PublicationWorkspace,
} from '../../support/postgresPublicationFlow';
import {
  readWorkbenchCardPosition,
  verifyCompleteTreeFit,
} from '../../support/relationalWorkbench/geometry';
import {
  openWorkbenchModel,
  previewWorkbenchModel,
} from '../../support/relationalWorkbench/navigation';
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
  generateLiveModel().then((result) => {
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
  generateLiveModel(statement).then(({ semanticDocument }) => {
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
  observeLiveModelSql('main-canvas', MIXED_MODEL_ID);
  openLiveJoinSql().then((seed) => {
    reapply(document, positions);
    replaceNativeEditorText(buffer, '/* ventas */\n' + seed);
    reapply(document, positions);
    reopen();
    checkLayout(positions);
    readMixedDraft().its('body.record').should('deep.equal', baseline);
    cy.get<Interception[]>('@modelWrites.all').should('have.length', 0);
    openLiveJoinSql().then((recovered) => {
      changeSelection(recovered, document, false);
      changeSelection(recovered, document, true);
      cy.get<Interception[]>('@compileLiveModel.all').should('have.length', 4);
      cy.get<Interception[]>('@modelWrites.all').should('have.length', 2);
    });
  });
}

const mixedColumns = ['customer', 'order_id', 'customer_id'];
const mixedRows = [
  ['Ada', '1', 'Ada'],
  ['Grace', '2', 'Grace'],
  ['Linus', '3', 'Linus'],
];

function checkTypedOutput(record: Draft, saved: Document): void {
  const current = readDocument(record);
  expect(current).to.deep.equal(saved);
  const { index, schemas } = deriveSubstraitSchemas(decodeDvtSubstraitSemanticDocument(current));
  expect(schemas.get(index.rootId)?.map((field) => field.type.kind.case)).to.deep.equal([
    'string',
    'i32',
    'string',
  ]);
}

function verifyMixedPublication(workspace: PublicationWorkspace, saved: Document): void {
  const target = { schema: liveTargetSchema(), relation: 'typed_dbt_orders' };
  configurePublicationTable(workspace, target);
  readMixedDraft().then(({ body }) => {
    const { record } = body;
    checkTypedOutput(record, saved);
    cy.intercept('GET', '**/transforms/' + MIXED_MODEL_ID + '/data-sample?*').as('mixedSample');
    previewWorkbenchModel(MIXED_MODEL_ID);
    cy.wait('@mixedSample', { timeout: 60000 }).then(({ response }) => {
      expect(response?.statusCode).to.equal(200);
      const sample = TransformDataSampleResponseSchema.parse(response?.body);
      expect(sample.draftRevision).to.equal(record.revision);
      expect(sample.semanticPlanSha256).to.equal(saved.semanticPlan.sha256);
      expect(sample.columns.map((c) => c.name)).to.deep.equal(mixedColumns);
      expect(sample.truncated).to.equal(false);
      expect(sample.rows.map((row) => row.values)).to.have.deep.members(mixedRows);
    });
  });
  cy.intercept('GET', '**/source-data-sample?*').as('publicationSample');
  runPublicationModel({ ...workspace, rowsWritten: mixedRows.length }).then(({ evidence }) => {
    expect(evidence.semanticPlanSha256).to.equal(saved.semanticPlan.sha256);
    expect(evidence.target).to.deep.include(target);
    loadPublicationRows(evidence.publication.token, mixedRows, mixedColumns).then((sample) => {
      expect(sample.columns.map((column) => column.type)).to.deep.equal([
        'text',
        'integer',
        'text',
      ]);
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
  it('publishes the i32 observed from a dbt SELECT with a different physical column order', () => {
    const contents = "select customer as customer_id, order_id from {{ source('raw', 'orders') }}";
    replaceLiveWorkspaceFile(PROJECT_ROOT + '/models/orders.sql', contents);
    seedMixedModel().then((evidence) => {
      inspectMixedModel(evidence, { contents, visibleSql: 'order_id' });
      cy.get('[data-slot="canvas-node-workbench-close"]').click();
      const workspace = {
        scope: evidence.persistedDraftRecord.scope,
        modelId: MIXED_MODEL_ID,
        connectionId: evidence.sourceRef.connectionRef.connectionId,
      };
      verifyMixedPublication(workspace, readDocument(evidence.persistedDraftRecord));
    });
  });
});
