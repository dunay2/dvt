/** Distinguish filtering, ties and window grouping on the protected demo dataset. */
import { checkImportedRanking } from './analyticalWorksheetEditing';
import { analyticalExamples } from './analyticalWorksheetExamples';
import { openWorksheetProject, proveWorksheetExample } from './analyticalWorksheetJourney';
import { checkFilterSelection } from './analyticalWorksheetSelection';

const q05 = analyticalExamples.find(({ id }) => id === 'Q05')!.sql;
const topTwo = [
  ['2025-01', 'Agua', '54300', '1'],
  ['2025-01', 'Café', '38150', '2'],
  ['2025-02', 'Papel', '64600', '1'],
  ['2025-02', 'Café', '45800', '2'],
  ['2025-03', 'Agua', '51500', '1'],
  ['2025-03', 'Café', '36050', '2'],
  ['2025-04', 'Papel', '61450', '1'],
  ['2025-04', 'Café', '41900', '2'],
];
const tied = [
  topTwo[0]!,
  ['2025-01', 'Café', '54300', '1'],
  ['2025-01', 'Papel', '36050', '2'],
  ...topTwo.slice(2),
];

export function verifyRankingTies(): void {
  const cases = [
    {
      id: 'Q05_case_sum',
      amount: 'SUM(CASE WHEN s.sales_line_key = 1 THEN s.net_cents + 16150 ELSE s.net_cents END)',
    },
    {
      id: 'Q05_case_group',
      amount:
        "CASE WHEN substr(s.day_key, 1, 7) = '2025-01' AND p.subcategory_name = 'Café' THEN 54300 ELSE SUM(s.net_cents) END",
    },
  ];
  openWorksheetProject('Ranking ties').then((connectionId) => {
    for (const { id, amount } of cases) {
      const sql = q05.replace('SUM(s.net_cents)', amount);
      cy.then(() =>
        proveWorksheetExample(
          { id, sql },
          connectionId,
          (rows) => {
            expect(rows.map((row) => row.values)).to.deep.equal(tied);
          },
          'reload'
        )
      );
    }
  });
}

export function verifyFilterSelection(): void {
  const sql = `SELECT mes, subcategoria, neto_cent, puesto
FROM (
${q05}
) AS top2
WHERE puesto <= 1
ORDER BY mes, puesto, subcategoria`;
  const first = topTwo.filter((row) => row[3] === '1');
  openWorksheetProject('Selection').then((connectionId) => {
    proveWorksheetExample(
      { id: 'Q05_filters', sql },
      connectionId,
      (rows) => {
        expect(rows.map((row) => row.values)).to.deep.equal(first);
      },
      (saved) => checkFilterSelection(saved, first, topTwo)
    );
  });
}

export function rankingByLine(join: 'INNER' | 'LEFT'): string {
  return `WITH catalogo AS (
    SELECT product_id, category_name, subcategory_name
    FROM raw.demo_sales_products
    WHERE product_id <= 5
), ventas AS (
    SELECT s.order_line_number AS linea, p.subcategory_name AS familia,
           SUM(s.net_cents) AS importe
    FROM demo_sales_stage.staged_sales_lines AS s
    ${join} JOIN catalogo AS p ON s.product_id = p.product_id
    GROUP BY s.order_line_number, p.subcategory_name
)
SELECT linea, familia, importe,
       DENSE_RANK() OVER (PARTITION BY linea ORDER BY importe DESC) AS puesto
FROM ventas
ORDER BY linea, familia`;
}

export function verifyRankingTools(): void {
  const sql = rankingByLine('INNER');
  openWorksheetProject('Ranking tools').then((connectionId) => {
    proveWorksheetExample(
      { id: 'qa09_dense', sql },
      connectionId,
      (rows) => {
        expect(rows.map((row) => row.values)).to.deep.equal([
          ['1', 'Agua', '62100', '1'],
          ['1', 'Café', '58900', '2'],
          ['1', 'Papel', '56350', '3'],
          ['2', 'Café', '46100', '2'],
          ['2', 'Papel', '67150', '1'],
          ['3', 'Agua', '69950', '2'],
          ['3', 'Café', '56900', '3'],
          ['3', 'Papel', '71550', '1'],
        ]);
      },
      checkImportedRanking
    );
  });
}
