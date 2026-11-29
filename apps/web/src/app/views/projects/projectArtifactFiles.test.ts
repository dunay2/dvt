import { expect, it } from 'vitest';
import { documentPath, projectFilesForSection } from './projectArtifactFiles';

const paths = [
  'dbt_project.yml',
  'README.md',
  'docs/setup.md',
  'packages.yml',
  'profiles.yml',
  'models/orders.sql',
  'other/dependencies.yml',
];
const files = paths.map((path) => ({ path, name: path.split('/').pop()!, kind: 'file' as const }));
it('keeps project documentation and versioned dbt settings separate', () => {
  expect(projectFilesForSection(files, 'documentation').map((file) => file.path)).toEqual([
    'README.md',
    'docs/setup.md',
  ]);
  expect(projectFilesForSection(files, 'configuration').map((file) => file.path)).toEqual([
    'dbt_project.yml',
    'packages.yml',
  ]);
});
it('accepts only safe relative Markdown paths for new project documents', () => {
  expect(documentPath('docs/setup.md')).toBe('docs/setup.md');
  for (const path of ['../README.md', 'C:/secrets.md', 'models/run.sql', '.git/config.md'])
    expect(documentPath(path)).toBeNull();
});
