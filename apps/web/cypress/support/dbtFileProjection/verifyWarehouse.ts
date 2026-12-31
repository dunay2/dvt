/** Read results through the same scoped SQL API after the native dbt process exits. */
import { resolveLiveWorkspaceSession } from '../liveProtectedRuntime';

export function verifyWarehouse(sql: string, rows: readonly (readonly (string | null)[])[]): void {
  const query = new URLSearchParams(resolveLiveWorkspaceSession());
  cy.request({
    method: 'POST',
    url: `${Cypress.env('apiBaseUrl')}/workspace/sql/executions?${query}`,
    auth: { bearer: String(Cypress.env('apiBearerToken')) },
    log: false,
    body: { connectionId: 'local-postgres-proof', sql, limit: rows.length + 1 },
  }).then(({ body }) => {
    expect(body.result?.rows).to.deep.equal(rows.map((values) => ({ values })));
  });
}
