/** Match the exact twenty analytical queries to newly prepared and reopened models in Chrome. */
import { analyticalExamples } from '../../support/analyticalWorksheetExamples';
import {
  openWorksheetProject,
  proveWorksheetExample,
} from '../../support/analyticalWorksheetJourney';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { hasLiveProtectedRuntimeEnv } from '../../support/liveProtectedRuntime';

describe('PostgreSQL analytical worksheet to saved Flow models', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
    resetE2eApiStubs();
  });
  for (let offset = 0; offset < 20; offset += 4) {
    const cases = analyticalExamples.slice(offset, offset + 4);
    const title = cases.map((example) => example.id).join(' ');
    it('checks original data, prepared columns and stored models for ' + title, () => {
      expect(cases).to.have.length(4);
      openWorksheetProject('Analytics ' + cases[0]!.id).then((connectionId) => {
        for (const example of cases) cy.then(() => proveWorksheetExample(example, connectionId));
      });
    });
  }
  it('keeps the unsold customer only in the outer lateral selection', () => {
    openWorksheetProject('Lateral sales').then((connectionId) => {
      for (const outer of [false, true]) {
        const id = outer ? 'lateral_left' : 'lateral_cross';
        const sql = `SELECT c.customer_id, best.sales_line_key, best.net_cents
FROM raw.demo_sales_customers c
${outer ? 'LEFT' : 'CROSS'} JOIN LATERAL (
  SELECT s.sales_line_key, s.net_cents
  FROM demo_sales_stage.staged_sales_lines s
  WHERE s.customer_id = c.customer_id
  ORDER BY s.net_cents DESC, s.sales_line_key
  LIMIT 1
) best${outer ? ' ON TRUE' : ''}
ORDER BY c.customer_id`;
        cy.then(() =>
          proveWorksheetExample({ id, sql }, connectionId, (rows) => {
            const sold = ['1', '2', '3', '4', '5', '6'];
            expect(rows.map((row) => row.values[0])).to.deep.equal(outer ? [...sold, '7'] : sold);
            if (outer) expect(rows.at(-1)?.values.slice(1)).to.deep.equal([null, null]);
          })
        );
      }
    });
  });
});
