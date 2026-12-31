/** Create the course files through Templates. Keep the rendered text for post-import comparisons. */
import { resolveDbtProjectWorkspaceFilePath } from '../../../src/app/views/code/codeViewFileSelection';
import { readLiveWorkspaceFile, waitForLiveWorkspaceFileContent } from '../liveProtectedRuntime';

import { visitDbtSurface } from './projectImport';

export const salesFiles = {
  project: 'dbt_project.yml',
  orders: 'seeds/sales_orders.csv',
  customers: 'seeds/customer_directory.csv',
  source: 'models/sales_sources.yml',
  stage: 'models/stg_orders.sql',
  macro: 'macros/order_amount.sql',
  ephemeral: 'models/order_values.sql',
  report: 'models/customer_sales.sql',
  incremental: 'models/orders_incremental.sql',
  history: 'snapshots/orders_history.yml',
  custom: 'tests/generic/non_negative.sql',
  singular: 'tests/invalid_orders.sql',
  quality: 'models/sales_quality.yml',
  docs: 'models/order_docs.md',
  unit: 'models/test_stg_orders.yml',
  analysis: 'analyses/sales_review.sql',
  hooks: 'models/order_controls.sql',
} as const;

export const salesProfile = 'dvt_live_proof';
export type SalesFile = (typeof salesFiles)[keyof typeof salesFiles];

function createFile(root: string, relative: SalesFile, contents: Map<SalesFile, string>): void {
  const path = resolveDbtProjectWorkspaceFilePath(root, relative);
  cy.get('input[aria-label="Find templates"]').clear().type(relative, { delay: 0 });
  cy.contains('[data-slot="templates-catalog"] button', relative).click();
  cy.contains('[data-slot="templates-catalog"] button', relative).should(
    'have.attr',
    'aria-pressed',
    'true'
  );
  if (relative === salesFiles.project)
    cy.get('input[name="profileName"]').clear().type(salesProfile);
  cy.get('[data-slot="templates-generated-source-readable-preview"]')
    .invoke('text')
    .then((source) => {
      expect(source.trim(), relative).not.to.be.empty;
      expect(source).not.to.contain('[[');
      if (relative === salesFiles.project)
        expect(source).to.contain("profile: '" + salesProfile + "'");
      contents.set(relative, source);
      cy.contains('button', 'Create project file').click();
      cy.get('[role="dialog"]').within(() => {
        cy.get('input[name="path"]').clear().type(path, { delay: 0 });
        cy.get('textarea').should('have.value', source);
        cy.get('button[type="submit"]').click();
      });
      cy.get('[role="dialog"]').should('not.exist');
      waitForLiveWorkspaceFileContent({ path, expectedContent: source });
    });
}

export function createSalesFiles(
  root: string,
  files: readonly SalesFile[]
): Map<SalesFile, string> {
  visitDbtSurface('/templates');
  const contents = new Map<SalesFile, string>();
  for (const file of files) createFile(root, file, contents);
  return contents;
}

export function expectOriginalFiles(root: string, contents: ReadonlyMap<SalesFile, string>): void {
  cy.then(() => {
    for (const [path, text] of contents) {
      readLiveWorkspaceFile(resolveDbtProjectWorkspaceFilePath(root, path))
        .its('body')
        .should('have.property', 'content', text);
    }
  });
}
