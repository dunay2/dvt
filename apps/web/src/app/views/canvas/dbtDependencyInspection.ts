/** Resolve a read-only neighborhood and its admitted workspace destinations from the current Code file. */
import type { CanonicalNode } from '../../types/canonical';
import type { CodeDependencySubject } from '../code/CodeDependencyNavigation';
import type { CodeInlineReferenceDetail } from '../code/codeInlineReferences';
import {
  currentProjectRoot,
  resolveCodeSelectedModel,
  scopedProjectPath,
} from '../code/codeProjectResource';
import { isExternalDbtResource } from './canvasWorkspaceFilePath';
import { projectDbtProjectGraphToCanonicalCanvas } from './dbtProjectFileProjection';

function admittedPaths(
  nodes: readonly CanonicalNode[],
  root: string,
  files: ReadonlySet<string>
): ReadonlyMap<string, string> {
  const paths = new Map<string, string>();
  for (const node of nodes) {
    if (isExternalDbtResource(node.metadata)) continue;
    const path = scopedProjectPath(root, node.path);
    if (path && files.has(path)) paths.set(node.id, path);
  }
  return paths;
}

function completeNeighborhood(
  graph: ReturnType<typeof projectDbtProjectGraphToCanonicalCanvas>,
  modelId: string
) {
  const inputs = new Set(graph.edges.map((edge) => edge.sourceId));
  if (inputs.has(modelId)) return false;
  const ids = new Set(graph.nodes.map((node) => node.id));
  return ids.size === graph.nodes.length && ids.size === inputs.size + 1;
}

function acceptsReference(
  graph: ReturnType<typeof projectDbtProjectGraphToCanonicalCanvas>,
  references: CodeDependencySubject['references'],
  reference?: CodeInlineReferenceDetail
) {
  if (!reference) return true;
  return (
    references.includes(reference) &&
    graph.edges.some((edge) => edge.sourceId === reference.uniqueId)
  );
}

export function inspectDbtDependencies(
  subject: CodeDependencySubject,
  reference?: CodeInlineReferenceDetail
) {
  const { project, path, files, references } = subject;
  const modelId = resolveCodeSelectedModel(project, path);
  const root = currentProjectRoot(project);
  if (!modelId || root === undefined) return;
  const graph = projectDbtProjectGraphToCanonicalCanvas(project, modelId);
  if (!completeNeighborhood(graph, modelId)) return;
  if (!acceptsReference(graph, references, reference)) return;
  const paths = admittedPaths(graph.nodes, root, files);
  if (!paths.has(modelId)) return;
  return {
    modelId,
    focusId: reference?.uniqueId ?? modelId,
    nodes: graph.nodes,
    edges: graph.edges,
    paths,
  };
}

export type DbtDependencyInspection = NonNullable<ReturnType<typeof inspectDbtDependencies>>;
