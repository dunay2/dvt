/** Set up a scoped sales exercise and edit only its generated files with optimistic revision checks. */
import { adoptLiveDbtProjectFileAuthority, replaceLiveWorkspaceFile } from '../dbtProjectLive';

import {
  createSalesFiles,
  expectOriginalFiles,
  salesFiles,
  type SalesFile,
} from './salesTemplates';

type SalesExercise = 'sales_models' | 'sales_history' | 'sales_controls' | 'sales_quality';

export function exerciseSchema(root: SalesExercise): string {
  return String(Cypress.env('postgresTargetSchema')) + '_' + root;
}

function configureWarehouse(root: SalesExercise, files: readonly SalesFile[]): string {
  const groups = ['models', 'seeds'];
  if (files.includes(salesFiles.history)) groups.push('snapshots');
  return groups
    .map((group) => '\n' + group + ':\n  raven_sales:\n    +schema: ' + root + '\n')
    .join('');
}

export type SalesProject = Readonly<{
  change: (file: SalesFile, edit: (source: string) => string) => void;
  restore: (file: SalesFile) => void;
  verify: () => void;
}>;

export function startExercise(root: SalesExercise, others: readonly SalesFile[]): SalesProject {
  expect(Cypress.env('postgresTargetSchema')).to.match(/^[a-z][a-z0-9_]+$/u);
  expect(exerciseSchema(root).length).to.be.at.most(63);
  cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
  const files = [
    salesFiles.project,
    salesFiles.orders,
    salesFiles.source,
    salesFiles.stage,
    ...others,
  ];
  const contents = createSalesFiles(root, files);
  function replace(file: SalesFile, edit?: (source: string) => string): void {
    cy.then(() => {
      const original = contents.get(file);
      if (!original) throw new Error('Missing course file ' + file);
      const updated = edit ? edit(original) : original;
      if (edit) expect(updated, file).not.to.equal(original);
      return replaceLiveWorkspaceFile(root + '/' + file, updated);
    });
  }
  replace(salesFiles.project, (source) => source + configureWarehouse(root, files));
  replace(salesFiles.source, (source) =>
    source.replace('{{ target.schema }}', '{{ target.schema }}_' + root)
  );
  adoptLiveDbtProjectFileAuthority(root, root);
  return {
    change: replace,
    restore: (file) => replace(file),
    verify: () => {
      replace(salesFiles.source);
      replace(salesFiles.project);
      expectOriginalFiles(root, contents);
    },
  };
}
