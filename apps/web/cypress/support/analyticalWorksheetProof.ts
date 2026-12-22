/** Compare acknowledged, persisted and projected data on the same protected worksheet scope. */
import {
  DvtTransformAuthoringAuthorityV1Schema,
  ExecuteWorkspaceSqlResponseSchema,
  TransformDataSampleResponseSchema,
  TransformSqlProjectionResponseSchema,
  WorksheetCanvasModelProposalSchema,
  WorkspaceGraphDraftReadSuccessSchema,
  type ValidWorksheetCanvasModelProposal,
  type DvtSubstraitSemanticDocumentV1,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceSqlResult,
} from '@dvt/contracts';

import { worksheetControls } from './analyticalWorksheetControls';
import type { WorksheetCase } from './analyticalWorksheetExamples';
import { buildAuthorizationHeaders, readRequiredEnv } from './liveProtectedRequest';
import { readLiveGraphDraft } from './liveProtectedRuntime';

export type SavedCase = Readonly<{
  id: string;
  proposal: ValidWorksheetCanvasModelProposal;
  original: WorkspaceSqlResult;
  revision: string;
  digest: string;
}>;

function completeResult(body: unknown, sql: string, connectionId: string): WorkspaceSqlResult {
  const { execution, result } = ExecuteWorkspaceSqlResponseSchema.parse(body);
  expect(execution.sql.replaceAll('\r\n', '\n')).to.equal(sql.replaceAll('\r\n', '\n'));
  expect(execution.connectionRef.connectionId).to.equal(connectionId);
  expect(execution.status, 'protected worksheet execution').to.equal('succeeded');
  expect(execution.truncated).to.equal(false);
  if (!result) throw new Error('Missing execution rows');
  return result;
}

export function readOriginal(
  example: WorksheetCase,
  connectionId: string
): Cypress.Chainable<WorkspaceSqlResult> {
  return cy.wait('@worksheetQuery', { timeout: 30000 }).then(({ response }) => {
    const result = completeResult(response?.body, example.sql, connectionId);
    const check = worksheetControls.find((item) => item.id === example.id);
    if (check) {
      expect(example.sql).to.equal(check.sql);
      expect(result.columns.map((col) => col.name)).to.deep.equal(check.columns);
      expect(
        result.rows.map((row) => row.values),
        example.id + ' reference rows'
      ).to.deep.equal(check.expected);
    }
    if (check?.id !== 'Q11_demo')
      expect(result.rows.length, example.id + ' must be exercised').to.be.greaterThan(0);
    return result;
  });
}

export function readProposal(
  example: WorksheetCase,
  original: WorkspaceSqlResult
): Cypress.Chainable<ValidWorksheetCanvasModelProposal> {
  return cy.wait('@worksheetProposal', { timeout: 30000 }).then(({ request, response }) => {
    expect(String(request.body.sql).replaceAll('\r\n', '\n')).to.equal(example.sql);
    const proposal = WorksheetCanvasModelProposalSchema.parse(response?.body);
    if (proposal.status !== 'valid')
      throw new Error(example.id + ' proposal: ' + JSON.stringify(proposal));
    expect(proposal.columns.map((col) => col.name)).to.deep.equal(
      original.columns.map((col) => col.name)
    );
    return proposal;
  });
}

export function documentOf(
  draft: WorkspaceGraphAuthoringDraft,
  modelId: string
): DvtSubstraitSemanticDocumentV1 {
  const model = draft.nodes.find((node) => node.id === modelId);
  return DvtTransformAuthoringAuthorityV1Schema.parse(model?.metadata?.transformAuthoring)
    .semanticDocument;
}

export function readPersisted(
  id: string,
  proposal: ValidWorksheetCanvasModelProposal,
  original: WorkspaceSqlResult
): Cypress.Chainable<SavedCase> {
  return readLiveGraphDraft(proposal.scope).then(({ body }): SavedCase => {
    const { revision, draft } = WorkspaceGraphDraftReadSuccessSchema.parse(body).record;
    expect(revision).not.to.equal(proposal.expectedRevision);
    const saved = documentOf(draft, proposal.modelId);
    expect(saved).to.deep.equal(documentOf(proposal.draft, proposal.modelId));
    return { id, proposal, original, revision, digest: saved.semanticPlan.sha256 };
  });
}

export function checkSample(saved: SavedCase, body: unknown): void {
  const sample = TransformDataSampleResponseSchema.parse(body);
  expect(sample.transformNodeId).to.equal(saved.proposal.modelId);
  expect(sample.draftRevision).to.equal(saved.revision);
  expect(sample.semanticPlanSha256).to.equal(saved.digest);
  expect(sample.columns.map((col) => col.name)).to.deep.equal(
    saved.original.columns.map((col) => col.name)
  );
  expect(sample.truncated).to.equal(saved.original.rows.length > sample.limit);
  expect(sample.rows).to.deep.equal(saved.original.rows.slice(0, sample.limit));
}

export function checkFullProjection(saved: SavedCase, body: unknown): void {
  const projected = TransformSqlProjectionResponseSchema.parse(body);
  expect(projected.draftRevision).to.equal(saved.revision);
  expect(projected.semanticPlanSha256).to.equal(saved.digest);
  const { scope, connectionRef } = saved.proposal;
  const { connectionId } = connectionRef;
  const params = new URLSearchParams(scope);
  cy.request({
    method: 'POST',
    url: readRequiredEnv('apiBaseUrl') + '/workspace/sql/executions?' + params.toString(),
    headers: buildAuthorizationHeaders(),
    body: { connectionId, sql: projected.sql, limit: 100 },
  }).then(({ body: result }) => {
    const full = completeResult(result, projected.sql, connectionId);
    const fields = (rows: WorkspaceSqlResult): ReadonlyArray<{ name: string; type: string }> =>
      rows.columns.map(({ name, type }) => ({ name, type }));
    expect(fields(full)).to.deep.equal(fields(saved.original));
    expect(full.rows).to.deep.equal(saved.original.rows);
    cy.writeFile(`${Cypress.config('downloadsFolder')}/analytical-worksheet/${saved.id}.json`, {
      id: saved.id,
      revision: saved.revision,
      plan: saved.digest,
      columns: fields(full),
      rows: full.rows.map((row) => row.values),
    });
  });
}
