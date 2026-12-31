/** Match the selection, network receipt and rendered sample under one saved plan revision. */
import { TransformDataSampleResponseSchema } from '@dvt/contracts';
import { indexSubstraitRelations } from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';

import { inspectFilter } from './analyticalWorksheetEditing';
import { documentOf, type SavedCase } from './analyticalWorksheetProof';

export type Expected = Readonly<{
  id: string;
  columns: readonly string[];
  rows: readonly (readonly (string | null)[])[];
}>;
export type SampleVersion = Readonly<{ modelId: string; revision: string; digest: string }>;

export function observeSamples(modelId: string): void {
  cy.intercept('GET', '**/transforms/' + modelId + '/data-sample?*').as('selectedSample');
}
const data = '[data-slot="canvas-operation-data-preview"]';
const request = '[data-slot="canvas-operation-data-selection"]';
const output = '[data-slot="canvas-model-output-inspector"]';
const sampleButton = '[data-slot="canvas-selected-operation-sample"]';

function savedRelations({
  proposal,
}: SavedCase): Readonly<{ rootId: string; inner: string; outer: string }> {
  const indexed = indexSubstraitRelations(
    decodeDvtSubstraitSemanticDocument(documentOf(proposal.draft, proposal.modelId))
  );
  if (!indexed.ok) throw indexed.error;
  const { rootId, relations, postorder } = indexed.index;
  const filters = postorder.filter((id) => relations.get(id)?.relation.relType.case === 'filter');
  expect(filters).to.have.length(2);
  return { rootId, inner: filters[0]!, outer: filters[1]! };
}

function rowsAsBag(rows: readonly (readonly unknown[])[]): string[] {
  return rows.map((row) => JSON.stringify(row)).sort();
}

export function checkRenderedSample(surface: string, expected: Expected): void {
  cy.get(surface + ' table tbody tr')
    .should('have.length', expected.rows.length)
    .should(($rows) => {
      const ranks = $rows.toArray().map((row) => row.lastElementChild?.textContent);
      expect(ranks.sort()).to.deep.equal(expected.rows.map((row) => row.at(-1)).sort());
    });
}

export function checkReceipt(saved: SampleVersion, expected: Expected): void {
  cy.wait('@selectedSample', { timeout: 30000 }).then(({ request: query, response }) => {
    expect(new URL(query.url).searchParams.get('relationId')).to.equal(expected.id);
    expect(response?.statusCode).to.equal(200);
    const sample = TransformDataSampleResponseSchema.parse(response?.body);
    expect(sample.relationId).to.equal(expected.id);
    expect(sample.transformNodeId).to.equal(saved.modelId);
    expect(sample.draftRevision).to.equal(saved.revision);
    expect(sample.semanticPlanSha256).to.equal(saved.digest);
    expect(sample.truncated).to.equal(false);
    expect(sample.columns.map((column) => column.name)).to.deep.equal(expected.columns);
    expect(rowsAsBag(sample.rows.map((row) => row.values))).to.deep.equal(rowsAsBag(expected.rows));
  });
  cy.get(data).should('have.attr', 'data-relation-id', expected.id);
  checkRenderedSample(data, expected);
}

function card(id: string): string {
  return `[data-slot="canvas-relational-tree-node"][data-operator="filter"][data-relation-id="${id}"]`;
}

export function checkPending(id: string, count: number): void {
  cy.get(data).should('not.exist');
  cy.get(request).should('have.attr', 'data-relation-id', id);
  cy.get('@selectedSample.all').should('have.length', count);
}

function switchSample(saved: SampleVersion, expected: Expected, count: number): void {
  cy.get(card(expected.id)).click({ scrollBehavior: false });
  checkPending(expected.id, count);
  requestAndRefresh(saved, expected);
}

export function requestAndRefresh(saved: SampleVersion, expected: Expected): void {
  cy.get(sampleButton).click();
  checkReceipt(saved, expected);
  cy.get(data + ' [data-slot="canvas-model-preview"]').click();
  checkReceipt(saved, expected);
}

export function requestOutput(saved: SampleVersion, expected: Expected, count: number): void {
  cy.get('[data-slot="canvas-relational-tree-node"][aria-selected="true"]').click({
    scrollBehavior: false,
  });
  cy.press(Cypress.Keyboard.Keys.END);
  cy.get('[data-slot="canvas-relational-tree-output-open"]')
    .should('be.focused')
    .click({ scrollBehavior: false });
  checkPending(expected.id, count);
  cy.get(output + ' [data-slot="model-values-toggle"]').click();
  checkReceipt(saved, expected);
  checkRenderedSample(output + ' [data-slot="model-values"]', expected);
}

function checkOrigins(): void {
  cy.get(output + ' [data-slot="model-lineage-field"]').select('neto_cent');
  cy.get(output + ' [data-slot="model-lineage-follow"]').should('contain.text', 'net_cents');
  cy.get('[data-lineage-active="true"][data-operator="read"]').should('have.length', 1);
  cy.get('@selectedSample.all').should('have.length', 8);
  cy.get('[data-slot="canvas-model-inspector-dock"]').screenshot('qa08-output', {
    overwrite: true,
  });
  cy.screenshot('qa08-lineage', { capture: 'viewport', overwrite: true });
}

export function checkFilterSelection(
  saved: SavedCase,
  first: string[][],
  topTwo: string[][]
): void {
  const { rootId, inner, outer } = savedRelations(saved);
  const columns = ['mes', 'subcategoria', 'neto_cent', 'puesto'];
  const one = { id: outer, rows: first, columns };
  const two = { id: inner, rows: topTwo, columns };
  const version = {
    modelId: saved.proposal.modelId,
    revision: saved.revision,
    digest: saved.digest,
  };
  observeSamples(version.modelId);
  cy.get(card(inner)).click({ scrollBehavior: false });
  inspectFilter('2');
  cy.get(card(outer)).click({ scrollBehavior: false });
  inspectFilter('1');
  cy.get(card(outer)).rightclick({ scrollBehavior: false });
  cy.get('[data-slot="canvas-relational-execute-operation"]').click();
  checkReceipt(version, one);
  switchSample(version, two, 1);
  switchSample(version, one, 3);
  switchSample(version, two, 5);
  requestOutput(version, { ...one, id: rootId }, 7);
  checkOrigins();
}
