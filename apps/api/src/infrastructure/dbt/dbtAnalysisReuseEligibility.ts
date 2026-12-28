/** Owned concern: admit native analysis reuse only for the bounded static source subset. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { readDbtLiteralReference } from './dbtLiteralReference.js';
import type { ProjectContentRevision } from './dbtProjectContentRevision.js';

const TEMPLATE_MARKER = /\{\{|\}\}|\{%|%\}|\{#|#\}/u;
const EXPRESSION_PATTERN = /\{\{([\s\S]*?)\}\}/gu;
const MODEL_MATERIALIZATION =
  /^[ \t]*\{\{[ \t]*config[ \t]*\([ \t]*materialized[ \t]*=[ \t]*(['"])(?:view|table)\1[ \t]*\)[ \t]*\}\}[ \t]*$/mu;

export async function isDbtAnalysisReuseEligible(
  input: Readonly<{
    snapshotDirectory: string;
    contentRevision: ProjectContentRevision;
    profileContents: readonly string[];
  }>
): Promise<boolean> {
  if (!input.profileContents.every(isStaticYaml)) return false;

  for (const entry of input.contentRevision.entries) {
    const extension = path.posix.extname(entry.path).toLowerCase();
    if (extension === '.py') return false;
    const content = await readFile(
      path.join(input.snapshotDirectory, ...entry.path.split('/')),
      'utf8'
    );
    if (!isStaticSource(entry.path, extension, content)) return false;
  }
  return true;
}

function isStaticYaml(content: string): boolean {
  return !content.includes('\\') && !TEMPLATE_MARKER.test(content);
}

function isStaticSource(relativePath: string, extension: string, content: string): boolean {
  if (extension === '.sql') {
    // Ignore only the first standalone declaration. The full SQL still determines the revision.
    const sql = relativePath.startsWith('models/')
      ? content.replace(MODEL_MATERIALIZATION, '')
      : content;
    return hasOnlyLiteralReferences(sql);
  }
  if (extension === '.yml' || extension === '.yaml') return isStaticYaml(content);
  return !TEMPLATE_MARKER.test(content);
}

function hasOnlyLiteralReferences(content: string): boolean {
  let previousEnd = 0;
  for (const match of content.matchAll(EXPRESSION_PATTERN)) {
    if (
      TEMPLATE_MARKER.test(content.slice(previousEnd, match.index)) ||
      readDbtLiteralReference(match[1] ?? '') === null
    ) {
      return false;
    }
    previousEnd = match.index + match[0].length;
  }
  return !TEMPLATE_MARKER.test(content.slice(previousEnd));
}
