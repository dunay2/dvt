/** Set up a scoped sales exercise and edit only its generated files with optimistic revision checks. */
import { adoptLiveDbtProjectFileAuthority, replaceLiveWorkspaceFile } from '../dbtProjectLive';

import {
  createSalesFiles,
  expectOriginalFiles,
  salesFiles,
  type SalesFile,
} from './salesTemplates';

export const schema = String(Cypress.env('postgresTargetSchema'));
export type SalesProject = Readonly<{
  change: (file: SalesFile, edit: (source: string) => string) => void;
  restore: (file: SalesFile) => void;
  verify: () => void;
}>;

export function startExercise(root: string, others: readonly SalesFile[]): SalesProject {
  expect(schema).to.match(/^[a-zA-Z0-9_]+$/u);
  cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
  const files = [
    salesFiles.project,
    salesFiles.orders,
    salesFiles.source,
    salesFiles.stage,
    ...others,
  ];
  const contents = createSalesFiles(root, files);
  adoptLiveDbtProjectFileAuthority(root, root);
  function replace(file: SalesFile, edit?: (source: string) => string): void {
    cy.then(() => {
      const original = contents.get(file);
      if (!original) throw new Error('Missing course file ' + file);
      const updated = edit ? edit(original) : original;
      if (edit) expect(updated, file).not.to.equal(original);
      return replaceLiveWorkspaceFile(root + '/' + file, updated);
    });
  }
  return {
    change: replace,
    restore: (file) => replace(file),
    verify: () => expectOriginalFiles(root, contents),
  };
}
