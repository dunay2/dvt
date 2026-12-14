/** Verify the revision, model identity and exact buffer bytes before projecting inline references. */
import type { DbtProjectGraphProjection, DbtSelectedModelAnalysis } from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import type { FileContent } from '../../ports/workspace';
import {
  matchesSelectedModel,
  currentProjectRoot,
  normalizedRelativePath,
  resolveCodeSelectedModel,
  scopedProjectPath,
} from './codeProjectResource';

export type CodeInlineIneligibilityReason =
  | 'project-unavailable'
  | 'project-stale'
  | 'analysis-unavailable'
  | 'analysis-not-ready'
  | 'authority-mismatch'
  | 'revision-mismatch'
  | 'model-unresolved'
  | 'selection-mismatch'
  | 'dirty-buffer'
  | 'file-mismatch'
  | 'invalid-region'
  | 'no-supported-references';

function refuse(reason: CodeInlineIneligibilityReason) {
  return { kind: 'text-only' as const, reason };
}

function checkedBytes(
  file: FileContent,
  analysis: DbtSelectedModelAnalysis,
  root: string,
  filePath: string
) {
  const matches = analysis.files.filter(
    (entry) => scopedProjectPath(root, entry.path) === filePath
  );
  const model = matches[0];
  if (matches.length !== 1 || model?.kind !== 'model') return;
  if (
    model.revisionSha256 !== file.contentSha256 ||
    sha256HexUtf8(file.content) !== file.contentSha256
  )
    return;
  const bytes = new TextEncoder().encode(file.content);
  if (model.byteLength !== bytes.length) return;
  const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  return decoded === file.content ? bytes : undefined;
}

function sameRevision(project: DbtProjectGraphProjection, analysis: DbtSelectedModelAnalysis) {
  return (
    project.analysisSha256 === analysis.analysisSha256 &&
    project.projectRevision.contentSetSha256 === analysis.projectRevision.contentSetSha256
  );
}

function currentBuffer(
  project: DbtProjectGraphProjection,
  analysis: DbtSelectedModelAnalysis,
  file: FileContent,
  value: string
) {
  const root = currentProjectRoot(project);
  if (root === undefined || root !== currentProjectRoot(analysis))
    return refuse('authority-mismatch');
  if (project.authorityBinding.canvasId !== analysis.authorityBinding.canvasId)
    return refuse('authority-mismatch');
  if (!sameRevision(project, analysis)) return refuse('revision-mismatch');
  const selected = resolveCodeSelectedModel(project, file.path);
  const filePath = normalizedRelativePath(file.path);
  if (!selected || !filePath) return refuse('model-unresolved');
  if (!matchesSelectedModel(analysis, selected, root, filePath))
    return refuse('selection-mismatch');
  return checkFile({ file, value, project, analysis, root, filePath });
}

function checkFile({
  file,
  value,
  project,
  analysis,
  root,
  filePath,
}: Readonly<{
  file: FileContent;
  value: string;
  project: DbtProjectGraphProjection;
  analysis: DbtSelectedModelAnalysis;
  root: string;
  filePath: string;
}>) {
  if (value !== file.content) return refuse('dirty-buffer');
  const bytes = checkedBytes(file, analysis, root, filePath);
  if (!bytes) return refuse('file-mismatch');
  return { kind: 'current' as const, project, analysis, root, filePath, bytes };
}

export function resolveInlineBuffer({
  project,
  analysis,
  file,
  value,
}: Readonly<{
  project: DbtProjectGraphProjection | undefined;
  analysis: DbtSelectedModelAnalysis | undefined;
  file: FileContent;
  value: string;
}>) {
  if (!project) return refuse('project-unavailable');
  if (project.freshness !== 'fresh') return refuse('project-stale');
  if (!analysis) return refuse('analysis-unavailable');
  if (analysis.status !== 'ready') return refuse('analysis-not-ready');
  return currentBuffer(project, analysis, file, value);
}
