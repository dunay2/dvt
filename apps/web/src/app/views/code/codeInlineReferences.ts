/** Owned concern: admit revision-bound dbt reference evidence for the open Code buffer. */
import type { DbtProjectGraphProjection, DbtSelectedModelAnalysis } from '@dvt/contracts';
import { referenceRanges } from './codeInlineRanges';

import type { MonacoInlineReferences } from '../../components/monaco/monacoInlineReferences';
import type { FileContent } from '../../ports/workspace';

import { scopedProjectPath } from './codeProjectResource';
import { resolveInlineBuffer, type CodeInlineIneligibilityReason } from './codeInlineBuffer';

export { resolveCodeSelectedModel } from './codeProjectResource';

type ProjectedNode = DbtProjectGraphProjection['nodes'][number];
type AnalyzedFile = DbtSelectedModelAnalysis['files'][number];
type SemanticRegion = DbtSelectedModelAnalysis['regions'][number];

export type { CodeInlineIneligibilityReason } from './codeInlineBuffer';

export type CodeInlineReferenceDetail = Readonly<{
  id: string;
  uniqueId: string;
  name: string;
  kind: 'model' | 'source';
  columns: readonly ProjectedNode['columns'][number][];
  inputs: readonly string[];
  definition?: Readonly<{ path: string; revisionSha256: string }>;
}>;

export type CodeInlineReferenceProjection =
  | Readonly<{
      kind: 'ready';
      references: MonacoInlineReferences;
      details: readonly CodeInlineReferenceDetail[];
    }>
  | Readonly<{ kind: 'text-only'; reason: CodeInlineIneligibilityReason }>;

export function isCodeInlineReferenceFile(
  file: Pick<FileContent, 'language' | 'content'> | undefined
): boolean {
  return (
    file?.language.toLowerCase() === 'sql' &&
    (file.content.includes('{{') || file.content.includes('{%'))
  );
}

function referenceDefinition(root: string, node: ProjectedNode, files: readonly AnalyzedFile[]) {
  if (
    node.visualEditability.status !== 'editable' &&
    node.visualEditability.reasons.includes('external_package')
  )
    return undefined;
  const original =
    node.originalFilePath ??
    (node.resourceType === 'source' ? node.descriptionFilePath : undefined);
  const path = scopedProjectPath(root, original);
  if (path === undefined) return undefined;
  const matches = files.filter((file) => scopedProjectPath(root, file.path) === path);
  return matches.length === 1 && matches[0]
    ? { path, revisionSha256: matches[0].revisionSha256 }
    : undefined;
}

function inputNames(project: DbtProjectGraphProjection, nodes: ReadonlyMap<string, ProjectedNode>) {
  const index = new Map<string, Set<string>>();
  for (const edge of project.edges) {
    if (edge.relation !== 'dependency') continue;
    const source = nodes.get(edge.sourceUniqueId);
    if (!source) continue;
    const inputs = index.get(edge.targetUniqueId) ?? new Set<string>();
    inputs.add(edge.sourceUniqueId);
    index.set(edge.targetUniqueId, inputs);
  }
  return (node: ProjectedNode) =>
    Array.from(index.get(node.uniqueId) ?? [], (id) => nodes.get(id)!.name).sort();
}

function referenceTarget(region: SemanticRegion, nodes: ReadonlyMap<string, ProjectedNode>) {
  if (region.classification !== 'supported') return undefined;
  const node = nodes.get(region.targetUniqueId);
  if (region.kind === 'ref' && node?.resourceType === 'model')
    return { node, kind: 'model' as const };
  if (region.kind === 'source' && node?.resourceType === 'source')
    return { node, kind: 'source' as const };
  return undefined;
}

export function projectCodeInlineReferences(
  input: Readonly<{
    project: DbtProjectGraphProjection | undefined;
    analysis: DbtSelectedModelAnalysis | undefined;
    file: FileContent;
    value: string;
  }>
): CodeInlineReferenceProjection {
  const buffer = resolveInlineBuffer(input);
  if (buffer.kind === 'text-only') return buffer;
  const { project, analysis, root } = buffer;
  const { file, value } = input;
  const nodes = new Map(project.nodes.map((node) => [node.uniqueId, node]));
  const names = inputNames(project, nodes);
  const items: MonacoInlineReferences['items'][number][] = [];
  const details: CodeInlineReferenceDetail[] = [];
  for (const entry of referenceRanges(buffer)) {
    if (!entry) return { kind: 'text-only', reason: 'invalid-region' };
    const { region, range } = entry;
    const target = referenceTarget(region, nodes);
    if (!target) continue;
    const { node, kind } = target;
    const inputs = names(node);
    items.push({
      id: region.regionId,
      ...range,
      label: node.name,
      kind,
      inputs,
      outputLabel: node.name,
      columnCount: node.columns.length,
    });
    const definition = referenceDefinition(root, node, analysis.files);
    details.push({
      id: region.regionId,
      uniqueId: node.uniqueId,
      name: node.name,
      kind,
      columns: node.columns,
      inputs,
      ...(definition ? { definition } : {}),
    });
  }
  return items.length > 0
    ? {
        kind: 'ready',
        references: {
          path: file.path,
          value: value.startsWith('\uFEFF') ? value.slice(1) : value,
          items,
        },
        details,
      }
    : { kind: 'text-only', reason: 'no-supported-references' };
}
