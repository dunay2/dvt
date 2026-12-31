/** Owned concern: decide which regular files enter a dbt project inventory. */
import path from 'node:path';

import {
  isDbtPythonFile,
  type DbtProjectImportDiagnostic,
  type DbtProjectImportFileClassification,
} from '@dvt/contracts';

const SECRET_FILE_NAMES = new Set(['profiles.yml', 'profiles.yaml', '.env']);
const DEPENDENCY_FILE_NAMES = new Set([
  'packages.yml',
  'packages.yaml',
  'dependencies.yml',
  'dependencies.yaml',
  'package-lock.yml',
]);

export type ImportFileRejection = Readonly<{
  classification: 'unsupported' | 'binary' | 'secret-material';
  code: DbtProjectImportDiagnostic['code'];
  message: string;
}>;

const fileKinds = new Map<string, DbtProjectImportFileClassification>([
  ['.sql', 'resource-sql'],
  ['.yml', 'resource-yaml'],
  ['.yaml', 'resource-yaml'],
  ['.csv', 'seed-data'],
  ['.md', 'documentation'],
] as const);

function classifyFile(relativePath: string, fileName: string) {
  if (fileName === 'dbt_project.yml' || fileName === '.gitignore') return 'project-config' as const;
  if (DEPENDENCY_FILE_NAMES.has(fileName)) return 'dependency-config' as const;
  return fileKinds.get(path.posix.extname(relativePath).toLowerCase()) ?? 'unsupported';
}

function isSecretFile(fileName: string): boolean {
  return SECRET_FILE_NAMES.has(fileName) || fileName.startsWith('.env.');
}

export function inspectDbtImportFile(relativePath: string, content: Uint8Array) {
  const fileName = path.posix.basename(relativePath).toLowerCase();
  if (isSecretFile(fileName))
    return {
      classification: 'secret-material',
      code: 'dbt_project_secret_material',
      message: 'Secret material must remain outside the imported project.',
    } as const;
  if (content.includes(0))
    return {
      classification: 'binary',
      code: 'dbt_project_binary_file',
      message: 'Binary files are not accepted in imported dbt projects.',
    } as const;
  const classification = classifyFile(relativePath, fileName);
  if (classification !== 'unsupported') return { classification } as const;
  return {
    classification,
    code: 'dbt_project_file_unsupported',
    message: isDbtPythonFile(relativePath)
      ? 'This import does not support Python files. Convert the model to SQL and update its references before validating again.'
      : 'The project contains a file type that is not approved for dbt import.',
  } as const;
}
