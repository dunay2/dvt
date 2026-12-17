/** Map a reviewed artifact to its Monaco language and suggested workspace destination. */
import { resolveDbtProjectWorkspaceFilePath } from '../code/codeViewFileSelection';
import type { ExecutionTemplateDefinition } from './templateCatalog';

const languages: Readonly<Record<string, string>> = {
  yaml: 'yaml',
  yml: 'yaml',
  md: 'markdown',
  csv: 'plaintext',
};

export function templateLanguage(fileName: string): string {
  return languages[fileName.slice(fileName.lastIndexOf('.') + 1)] ?? 'sql';
}

export function templateOutputPath(
  template: ExecutionTemplateDefinition,
  fileName: string,
  projectRoot?: string
): string {
  const root = template.referenceStyle === 'dbt' ? projectRoot : '.';
  if (!root && template.directory !== '.') return '';
  const folder = template.directory ?? (template.category === 'model' ? 'models' : 'operations');
  return resolveDbtProjectWorkspaceFilePath(root ?? '.', folder + '/' + fileName);
}
