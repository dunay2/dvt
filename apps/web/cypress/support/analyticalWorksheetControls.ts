/** Independent reference rows for immutable PostgreSQL controls. Shared by Chrome and the lease verifier. */
import { analyticalExamples, type WorksheetCase } from './analyticalWorksheetExamples';

type Values = readonly (string | number | null)[];
export type WorksheetControl = WorksheetCase &
  Readonly<{
    columns: readonly string[];
    expected: readonly (readonly (string | null)[])[];
  }>;

function original(id: string): WorksheetCase {
  const example = analyticalExamples.find((item) => item.id === id);
  if (!example) throw new Error('Missing analytical example ' + id);
  return example;
}

function control(
  example: WorksheetCase,
  columns: string,
  rows: readonly Values[]
): WorksheetControl {
  return {
    ...example,
    columns: columns.split(' '),
    expected: rows.map((row) => row.map((cell) => (cell === null ? null : String(cell)))),
  };
}

type Replacement = Readonly<{ from: string; to: string; count?: number }>;
function substitute(
  id: string,
  suffix: string,
  { from, to, count = 1 }: Replacement
): WorksheetCase {
  const parts = original(id).sql.split(from);
  if (parts.length !== count + 1) throw new Error('Unexpected reference count in ' + id);
  return { id: id + '_' + suffix, sql: parts.join(to) };
}

function sales(id: string, suffix: string, references = 1): WorksheetCase {
  return substitute(id, suffix, {
    from: 'demo_sales_stage.staged_sales_lines',
    to: 'demo_sales_stage.' + suffix,
    count: references,
  });
}

function demo(id: string): WorksheetCase {
  return substitute(id, 'demo', {
    from: 'raw.demo_sales_customers',
    to: 'demo_sales_stage.demo_customers',
  });
}

const region = 'region_name lineas pedidos unidades neto_cent';
const europe = ['Europa', 36, 12, 92, 264000];
const america = ['América', 24, 8, 56, 164600];
const unknownRegion = [null, 12, 4, 32, 125500];
const totals = 'region_name es_total neto_cent';
const ranking = 'customer_id region_name rango rango_denso fila';
const joined = 'customer_id sales_line_key';
const buyers = [
  [1, 1],
  [1, 2],
  [1, 3],
  [2, null],
  [3, null],
  [4, null],
  [5, null],
  [6, null],
];
const amounts = 'sales_line_key net_cents';
const customerOne: readonly [number, number][] = [
  [1, 2250],
  [2, 7300],
  [3, 15150],
  [19, 13350],
  [20, 4750],
  [21, 2650],
  [37, 2050],
  [38, 6900],
  [39, 14550],
  [55, 12500],
  [56, 4200],
  [57, 2450],
];
const customerTwo: readonly [number, number][] = [
  [4, 7400],
  [5, 3000],
  [6, 9300],
  [22, 8100],
  [23, 2550],
  [24, 9000],
  [40, 6350],
  [41, 3050],
  [42, 8900],
  [58, 7700],
  [59, 15750],
  [60, 7950],
];

const isolated = [
  control(original('Q03'), region, [europe, america, unknownRegion]),
  control(original('Q11'), 'customer_id', [[7]]),
  control(
    original('Q12'),
    amounts,
    [...customerOne, ...customerTwo].sort(([a], [b]) => a - b)
  ),
  control(original('Q13'), totals, [
    ['América', 0, 164600],
    ['Europa', 0, 264000],
    [null, 0, 125500],
    [null, 1, 554100],
  ]),
  control(original('Q14'), 'sales_line_key day_key version', [
    [1, '2025-01-03', 'A'],
    [2, '2025-01-03', 'A'],
    [3, '2025-01-03', 'A'],
    [19, '2025-02-02', 'B'],
    [20, '2025-02-02', 'B'],
    [21, '2025-02-02', 'B'],
    [37, '2025-03-04', 'B'],
    [38, '2025-03-04', 'B'],
    [39, '2025-03-04', 'B'],
    [55, '2025-04-03', 'B'],
    [56, '2025-04-03', 'B'],
    [57, '2025-04-03', 'B'],
  ]),
  control(original('Q16'), ranking, [
    [3, 'América', 1, 1, 1],
    [5, 'América', 1, 1, 2],
    [7, 'América', 1, 1, 3],
    [1, 'Europa', 4, 2, 4],
    [2, 'Europa', 4, 2, 5],
    [4, 'Europa', 4, 2, 6],
    [6, null, 7, 3, 7],
  ]),
  control(original('Q19'), joined, [...buyers, [7, null]]),
];

const demonstration = [
  control(demo('Q03'), region, [['América', 36, 12, 88, 290100], europe]),
  control(demo('Q11'), 'customer_id', []),
  control(demo('Q13'), totals, [
    ['América', 0, 290100],
    ['Europa', 0, 264000],
    [null, 1, 554100],
  ]),
  control(demo('Q16'), ranking, [
    [3, 'América', 1, 1, 1],
    [5, 'América', 1, 1, 2],
    [6, 'América', 1, 1, 3],
    [1, 'Europa', 4, 2, 4],
    [2, 'Europa', 4, 2, 5],
    [4, 'Europa', 4, 2, 6],
  ]),
  control(demo('Q19'), joined, buyers),
];

const contrasts = [
  control(sales('Q03', 'zero_region'), region, [europe, unknownRegion]),
  control(sales('Q05', 'january_tie'), 'mes subcategoria neto_cent puesto', [
    ['2025-01', 'Agua', 54300, 1],
    ['2025-01', 'Café', 54300, 1],
    ['2025-01', 'Papel', 36050, 2],
  ]),
  control(sales('Q09', 'zero_total'), 'categoria neto_cent cuota_pct', [
    ['Tienda', 260150, null],
    ['Casa', -260150, null],
  ]),
  control(sales('Q10', 'reversed_days', 2), 'customer_id order_key day_key', [
    [1, 1000, '2025-02-02'],
    [2, 1001, '2025-01-08'],
    [3, 1002, '2025-01-13'],
    [4, 1003, '2025-01-18'],
    [5, 1004, '2025-01-23'],
    [6, 1005, '2025-01-28'],
  ]),
  control(
    substitute('Q12', 'overlap', { from: 's.customer_id = 2', to: 's.customer_id = 1' }),
    amounts,
    customerOne.flatMap((row) => [row, row])
  ),
  control(sales('Q15', 'fifth_tie'), amounts, [
    [3, 15150],
    [39, 14550],
    [19, 13350],
    [55, 12500],
    [2, 7300],
  ]),
];

export const supplementalControls: readonly WorksheetControl[] = [...contrasts, ...demonstration];
export const worksheetControls: readonly WorksheetControl[] = [
  ...isolated,
  ...supplementalControls,
];
