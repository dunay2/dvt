/** Trace one physical integer JOIN from its first two Reads through the saved model to its published rows. */
import {
  DvtTransformAuthoringAuthorityV1Schema,
  TransformDataSampleResponseSchema,
  TransformSqlProjectionResponseSchema,
  WorkspaceGraphDraftReadSuccessSchema,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import {
  deriveSubstraitSchemas,
  isSchemaTypeNullable,
  type SchemaField,
} from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { hasLiveProtectedRuntimeEnv, readLiveGraphDraft } from '../../support/liveProtectedRuntime';
import { livePostgresDatabaseName } from '../../support/liveWarehouseSourceImport';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import {
  configurePublicationTable,
  liveTargetSchema,
  loadPublicationRows,
  runPublicationModel,
  type PublicationWorkspace,
} from '../../support/postgresPublicationFlow';
import { createPublicationInputs } from '../../support/postgresPublicationInputs';
import { readWorkbenchCardPosition } from '../../support/relationalWorkbench/geometry';
import {
  openWorkbenchModel,
  openWorkbenchProperties,
  previewWorkbenchModel,
} from '../../support/relationalWorkbench/navigation';
import {
  sources,
  joinCard,
  readCard,
  columns,
  rows,
  authorJoin,
} from '../../support/typedPostgresJoin';

const relation = 'typed_integer_join';

function checkSalesLineTypes(types: readonly SchemaField['type'][]): void {
  expect(types.slice(1).map((t) => t.kind.case)).to.deep.equal([
    'date',
    'decimal',
    'precisionTimestamp',
    'precisionTimestampTz',
  ]);
  expect(types[2]!.kind.value).to.deep.include({ precision: 10, scale: 2 });
  for (const temporal of types.slice(3))
    expect(temporal.kind.value).to.deep.include({ precision: 6 });
}

function checkReads(document: DvtSubstraitSemanticDocumentV1, connectionId: string): void {
  const { index, schemas } = deriveSubstraitSchemas(decodeDvtSubstraitSemanticDocument(document));
  const reads = [...index.relations.values()].filter((r) => r.binding.sourceRef);
  expect(reads).to.have.length(2);
  for (const [ordinal, table] of sources.entries()) {
    const id = 'relation/' + livePostgresDatabaseName() + '/pcv1/' + table;
    const read = reads.find((r) => r.binding.sourceRef?.sourceObjectId === id)!;
    expect(read.binding.sourceRef?.connectionRef.connectionId).to.equal(connectionId);
    expect(read.fields[0]?.displayName).to.equal('customer_id');
    const types = schemas.get(read.binding.relationId)!.map((f) => f.type);
    expect(types[0]!.kind.case).to.equal('i32');
    expect(isSchemaTypeNullable(types[0]!)).to.equal(ordinal === 1);
    if (ordinal === 1) checkSalesLineTypes(types);
  }
  const root = index.relations.get(index.rootId)!.relation.relType;
  expect(root.case).to.equal('join');
  if (root.case === 'join') expect(root.value.expression).to.exist;
}

type SavedModel = Readonly<{
  revision: string;
  semanticDocument: DvtSubstraitSemanticDocumentV1;
  layout: unknown;
}>;

function savedModel({
  modelId,
  scope,
  connectionId,
}: PublicationWorkspace): Cypress.Chainable<SavedModel> {
  return readLiveGraphDraft(scope).then(({ body }): SavedModel => {
    const { revision, draft } = WorkspaceGraphDraftReadSuccessSchema.parse(body).record;
    const metadata = draft.nodes.find((node) => node.id === modelId)!.metadata;
    const { semanticDocument } = DvtTransformAuthoringAuthorityV1Schema.parse(
      metadata?.transformAuthoring
    );
    checkReads(semanticDocument, connectionId);
    return { revision, semanticDocument, layout: metadata?.relationalAuthoringDraft };
  });
}

function cardPositions(
  cards: JQuery<HTMLElement>
): Record<string, ReturnType<typeof readWorkbenchCardPosition>> {
  const placed = [...cards].map((card) => {
    const id = card.dataset.relationId;
    if (!id) throw new Error('Expected a persisted relation identity for every card.');
    return [id, readWorkbenchCardPosition(card)] as const;
  });
  const positions = Object.fromEntries(placed);
  expect(Object.keys(positions)).to.have.length(3);
  return positions;
}

function reloadModel(workspace: PublicationWorkspace): void {
  const placed = readCard + ',' + joinCard;
  cy.get(placed)
    .should('have.length', 3)
    .then((cards) => {
      const positions = cardPositions(cards);
      savedModel(workspace).then((saved) => {
        cy.get('[data-slot="canvas-model-tab-close"]').click();
        cy.reload();
        openWorkbenchModel(workspace.modelId);
        cy.get(readCard).should('have.length', 2);
        cy.get(placed).should((current) => expect(cardPositions(current)).to.deep.equal(positions));
        cy.get(joinCard).click();
        cy.get('[data-slot="semantic-workbench-join-condition-row"]:visible')
          .should('have.length', 1)
          .and('contain.text', sources[0] + '.customer_id')
          .and('contain.text', '=')
          .and('contain.text', sources[1] + '.customer_id');
        assertModelDraftIsDurable();
        savedModel(workspace).should('deep.equal', saved);
      });
    });
}

function inspectSavedModel(workspace: PublicationWorkspace): void {
  const { modelId } = workspace;
  cy.intercept('GET', '**/transforms/' + modelId + '/data-sample?*').as('typedRows');
  previewWorkbenchModel(modelId);
  cy.wait('@typedRows', { timeout: 30000 }).then(({ response }) => {
    expect(response?.statusCode).to.equal(200);
    const sample = TransformDataSampleResponseSchema.parse(response?.body);
    expect(sample.columns.map((c) => c.name)).to.deep.equal(columns);
    expect(sample.truncated).to.equal(false);
    expect(sample.rows.map((row) => row.values)).to.have.deep.members(rows);
    savedModel(workspace).then((saved) => {
      expect(sample.draftRevision).to.equal(saved.revision);
      expect(sample.semanticPlanSha256).to.equal(saved.semanticDocument.semanticPlan.sha256);
    });
    cy.intercept('GET', '**/transforms/' + modelId + '/sql?*').as('typedSql');
    openWorkbenchProperties(modelId);
    cy.get('[data-slot="canvas-node-workbench-tab-code"]').click();
    cy.wait('@typedSql').then(({ response: sqlResponse }) => {
      const projection = TransformSqlProjectionResponseSchema.parse(sqlResponse?.body);
      expect(projection.semanticPlanSha256).to.equal(sample.semanticPlanSha256);
      expect(projection.draftRevision).to.equal(sample.draftRevision);
      expect(projection.sql).to.match(/\bJOIN\b/i);
      expect(
        projection.provenance.sourceRefs.map((r) => r.connectionRef.connectionId)
      ).to.deep.equal([workspace.connectionId, workspace.connectionId]);
    });
    cy.get('[data-slot="canvas-node-workbench-close"]').click();
    cy.intercept('GET', '**/source-data-sample?*').as('publicationSample');
    runPublicationModel({ ...workspace, rowsWritten: rows.length }).then(({ evidence }) => {
      expect(evidence.semanticPlanSha256).to.equal(sample.semanticPlanSha256);
      expect(evidence.target).to.deep.include({ schema: liveTargetSchema(), relation });
      loadPublicationRows(evidence.publication.token, rows, columns).then((published) => {
        expect(published.columns.map((c) => c.type)).to.deep.equal([
          'integer',
          'integer',
          'date',
          'numeric(10,2)',
          'timestamp without time zone',
          'timestamp with time zone',
        ]);
      });
    });
  });
}

describe('Saved integer JOIN with physical PostgreSQL inputs', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
    resetE2eApiStubs();
  });
  it('keeps signed keys, identities, precision and multiplicity through reload, preview and publication', () => {
    createPublicationInputs('Integer join', sources).then((workspace) => {
      authorJoin(workspace);
      configurePublicationTable(workspace, { schema: liveTargetSchema(), relation });
      reloadModel(workspace);
      inspectSavedModel(workspace);
    });
  });
});
