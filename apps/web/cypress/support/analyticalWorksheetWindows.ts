/** Compare two saved windows on opposite sides of a second grouping, using protected reads. */
import {
  WorkspaceGraphDraftReadSuccessSchema,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import { indexSubstraitRelations } from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';

import {
  createWorksheetModel,
  inspectReloadedModel,
  openWorksheetProject,
} from './analyticalWorksheetJourney';
import { documentOf, type SavedCase } from './analyticalWorksheetProof';
import { rankingByLine } from './analyticalWorksheetRanking';
import {
  checkPending,
  checkReceipt,
  checkRenderedSample,
  observeSamples,
  requestAndRefresh,
  requestOutput,
  type Expected,
  type SampleVersion,
} from './analyticalWorksheetSelection';
import { readLiveGraphDraft } from './liveProtectedRuntime';
import { assertDraftWrites, assertModelDraftIsDurable } from './modelPersistence';
import { form, insertAtOutput } from './relationalWorkbench/operatorEditor';

const insertion = '[data-slot="canvas-insert-confirm"] ' + form;
const byLine = [
  ['1', 'Agua', '62100', '1'],
  ['1', 'Café', '58900', '2'],
  ['1', 'Papel', '56350', '3'],
  ['2', 'Café', '46100', '3'],
  ['2', 'Papel', '67150', '1'],
  ['2', null, '65100', '2'],
  ['3', 'Agua', '69950', '2'],
  ['3', 'Café', '56900', '3'],
  ['3', 'Papel', '71550', '1'],
];
const totals = [
  ['Papel', '195050', '1'],
  ['Café', '161900', '2'],
  ['Agua', '132050', '3'],
  [null, '65100', '4'],
];

function choose(label: string, text: string): void {
  cy.contains(insertion + ' label', label)
    .find('select')
    .select(text);
}

function submitOperation(alias: string): void {
  cy.get(insertion).find('input').clear().type(alias);
  cy.get(insertion).find('button[type="submit"]').should('be.enabled').click();
  cy.get(insertion).should('not.exist');
}

function appendFamilyRanking(): void {
  cy.get(
    '[data-slot="canvas-model-output-inspector"] [data-slot="canvas-relational-edit"]'
  ).click();
  insertAtOutput('aggregate');
  choose('GROUP BY', 'familia');
  choose('Aggregate function', 'sum');
  cy.contains(insertion + ' label', 'Measure field')
    .find('select')
    .then(($select) => {
      const option = $select
        .find('option')
        .toArray()
        .find((item) => item.textContent?.startsWith('importe'));
      if (!option) throw new Error('Decimal importe is missing from SUM');
      cy.wrap($select).select(option.value);
    });
  submitOperation('total_cent');
  insertAtOutput('window');
  choose('Window function', 'rank');
  choose('ORDER BY', 'total_cent');
  choose('Direction and nulls', 'DESC · NULLS LAST');
  submitOperation('puesto_total');
}

function windowSamples(
  doc: DvtSubstraitSemanticDocumentV1
): Readonly<{ step: Expected; final: Expected }> {
  const result = indexSubstraitRelations(decodeDvtSubstraitSemanticDocument(doc));
  if (!result.ok) throw result.error;
  const { relations, postorder, rootId } = result.index;
  const windows = postorder.filter((id) => {
    const op = relations.get(id)!.relation.relType;
    return (
      op.case === 'project' &&
      op.value.expressions.some((expr) => expr.rexType.case === 'windowFunction')
    );
  });
  expect(windows).to.have.length(2);
  expect(windows[1]).to.equal(rootId);
  return {
    step: { id: windows[0]!, columns: ['linea', 'familia', 'importe', 'dense_rank'], rows: byLine },
    final: { id: rootId, columns: ['familia', 'total_cent', 'puesto_total'], rows: totals },
  };
}

function checkTransition(
  version: SampleVersion & Pick<SavedCase['proposal'], 'scope'>,
  step: Expected,
  final: Expected
): void {
  const card = '[data-slot="canvas-relational-tree-node"][data-relation-id="' + step.id + '"]';
  const refresh = '[data-slot="canvas-operation-data-preview"] [data-slot="canvas-model-preview"]';
  observeSamples(version.modelId);
  cy.get(card).rightclick({ scrollBehavior: false });
  cy.get('[data-slot="canvas-relational-execute-operation"]').click();
  checkReceipt(version, step);
  cy.get(refresh).click();
  checkReceipt(version, step);
  cy.screenshot('qa10-intermediate', { capture: 'viewport', overwrite: true });
  requestOutput(version, final, 2);
  cy.get(refresh).click();
  checkReceipt(version, final);
  checkRenderedSample('[data-slot="model-values"]', final);
  cy.screenshot('qa10-final', { capture: 'viewport', overwrite: true });
  cy.get(card).click({ scrollBehavior: false });
  checkPending(step.id, 4);
  requestAndRefresh(version, step);
  cy.get('@selectedSample.all').should('have.length', 6);
  readLiveGraphDraft(version.scope).then(({ body }) => {
    const { record } = WorkspaceGraphDraftReadSuccessSchema.parse(body);
    expect(record.revision).to.equal(version.revision);
  });
  cy.writeFile(Cypress.config('downloadsFolder') + '/qa10-windows.json', { version, step, final });
}

function saveAndRead(saved: SavedCase): void {
  appendFamilyRanking();
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
  assertDraftWrites(1, 30_000);
  assertModelDraftIsDurable();
  cy.get('[data-slot="canvas-relational-tree-apply"]:enabled').should('not.exist');
  cy.get('[data-slot="canvas-relational-tree-node"][data-presentation="window"]').should(
    'have.length',
    2
  );
  const { modelId, scope } = saved.proposal;
  readLiveGraphDraft(scope).then(({ body }) => {
    const { revision, draft } = WorkspaceGraphDraftReadSuccessSchema.parse(body).record;
    const doc = documentOf(draft, modelId);
    expect(revision).not.to.equal(saved.revision);
    const digest = doc.semanticPlan.sha256;
    expect(digest).not.to.equal(saved.digest);
    const { step, final } = windowSamples(doc);
    cy.screenshot('qa10-saved', { capture: 'viewport', overwrite: true });
    inspectReloadedModel(saved, () =>
      checkTransition({ modelId, revision, digest, scope }, step, final)
    );
  });
}

export function verifySavedWindows(): void {
  cy.viewport(1440, 900);
  openWorksheetProject('QA10 Windows').then((connectionId) => {
    createWorksheetModel(
      { id: 'qa10_windows', sql: rankingByLine('LEFT') },
      connectionId,
      (rows) => expect(rows.map((row) => row.values)).to.deep.equal(byLine),
      (saved) => inspectReloadedModel(saved, saveAndRead)
    );
  });
}
