/** Match the exact twenty analytical queries to newly prepared and reopened models in Chrome. */
import { supplementalControls } from '../../support/analyticalWorksheetControls';
import { analyticalExamples } from '../../support/analyticalWorksheetExamples';
import {
  openWorksheetProject,
  proveWorksheetExample,
} from '../../support/analyticalWorksheetJourney';
import {
  verifyRankingTies,
  verifyRankingTools,
  verifyFilterSelection,
} from '../../support/analyticalWorksheetRanking';
import { verifySavedWindows } from '../../support/analyticalWorksheetWindows';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { hasLiveProtectedRuntimeEnv } from '../../support/liveProtectedRuntime';

describe('PostgreSQL analytical worksheet to saved Flow models', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
    resetE2eApiStubs();
  });
  it(
    'reopens two saved windows and refreshes the selected sample in both directions',
    verifySavedWindows
  );
  it('binds filter and output samples to the saved selection', verifyFilterSelection);
  it('opens the saved grouping and dense rank for editing', verifyRankingTools);
  it('preserves both CASE forms and the next rank after a tie', verifyRankingTies);
  for (const bank of [analyticalExamples, supplementalControls]) {
    const count = bank === analyticalExamples ? 20 : 11;
    for (let offset = 0; offset < count; offset += 4) {
      const cases = bank.slice(offset, offset + 4);
      const title = cases.map((example) => example.id).join(' ');
      it('checks original data, prepared columns and stored models for ' + title, () => {
        expect(bank).to.have.length(count);
        expect(cases).to.have.length(Math.min(4, count - offset));
        openWorksheetProject('Analytics ' + cases[0]!.id).then((connectionId) => {
          for (const example of cases) cy.then(() => proveWorksheetExample(example, connectionId));
        });
      });
    }
  }
  it('retains the integer conditional sum, nulls and the wider amount after reopening', () => {
    const sql = `SELECT s.customer_id,
 SUM(CASE WHEN s.net_cents>=10000 THEN 1 ELSE 0 END) AS n,
 SUM(CASE WHEN s.net_cents>=10000000 THEN 1 END) AS missing,
 SUM(CASE WHEN s.net_cents>=10000000 THEN 1 ELSE 0 END) AS zero,
 SUM(CASE WHEN s.net_cents<10000000 THEN NULL ELSE 0 END) AS null_branch,
 SUM(CASE WHEN s.net_cents>=10000 THEN s.net_cents ELSE 0 END) AS amount
FROM demo_sales_stage.staged_sales_lines s GROUP BY s.customer_id ORDER BY s.customer_id`;
    openWorksheetProject('Conditional sales').then((connectionId) => {
      proveWorksheetExample({ id: 'conditional_sales', sql }, connectionId, (rows) => {
        expect(rows.map((row) => row.values[1])).to.deep.equal(['4', '1', '3', '4', '3', '6']);
        for (const row of rows) expect(row.values.slice(2, 5)).to.deep.equal([null, '0', null]);
        expect(rows[0]!.values[5]).to.equal('55550');
      });
    });
  });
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
