/** Share one typed physical JOIN and its boundaries between direct publication and dbt. */
import { assertModelDraftIsDurable } from './modelPersistence';
import type { PublicationWorkspace } from './postgresPublicationFlow';
import { joinWorkbenchProducers } from './relationalWorkbench/joinChain';
import {
  connectWorkbenchProducer,
  dragWorkbenchSource,
  openWorkbenchModel,
} from './relationalWorkbench/navigation';

const sources = ['demo_sales_customers', 'demo_sales_lines'] as const;
const joinCard = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
const readCard = '[data-slot="canvas-relational-tree-node"][data-operator="read"]';
const columns = ['customer_id', 'customer_id_2', 'sale_day', 'price', 'recorded', 'observed'];
const zero = ['7', '7', null, '0.00', null, null];
const missing = ['7', '7', '2024-01-01', null, null, null];
const rows = [
  [
    '-2147483648',
    '-2147483648',
    '2000-01-01',
    '-99999999.99',
    '2000-01-01 00:00:00.000001',
    '2000-01-01 00:00:00.000001+00',
  ],
  zero,
  zero,
  missing,
  missing,
  [
    '2147483647',
    '2147483647',
    '2024-02-29',
    '99999999.99',
    '2024-02-29 23:59:59.123456',
    '2024-02-29 23:59:59.123456+00',
  ],
];

function authorJoin({ modelId }: PublicationWorkspace): void {
  openWorkbenchModel(modelId);
  for (const [index, name] of sources.entries()) {
    dragWorkbenchSource(name, { x: 120, y: 120 + index * 160 });
    cy.contains(readCard, name).closest('li').as(name);
  }
  joinWorkbenchProducers('@' + sources[0], '@' + sources[1], 'typedJoin');
  connectWorkbenchProducer({
    producer: '@typedJoin',
    consumer: '[data-slot="canvas-relational-output-input-port"]',
    port: null,
  });
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
  assertModelDraftIsDurable();
  cy.get('[data-slot="canvas-model-tab-close"]').click();
}

export { sources, joinCard, readCard, columns, rows, authorJoin };
