/** Owned concern: project authored dbt canvas state into deterministic workspace files. */
import { validateDbtRelationNames } from './canvasDbtRelationCatalog';
import { projectDbtSourceYaml } from './dbtSourceYaml';

import { normalizeDbtIdentifier } from '../../plugins/dbt/dbtIdentifier';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { createDbtNodeAuthoringMetadata, isDbtCompatibleModel } from './canvasDbtAuthoringModel';
import {
  createDbtModelArtifactProjector,
  type DbtModelArtifactProjection,
} from './canvasDbtModelArtifactProjection';
import { createGraphDraftMarkedDbtModelSql } from './dbtGraphModelSqlPublicationPolicy';
import {
  projectDbtTestArtifact,
  type DbtTestArtifactProjection,
} from './canvasDbtTestArtifactProjection';

export type DbtWorkspaceArtifact = Readonly<{
  path: string;
  content: string;
  language: 'sql' | 'yaml';
}>;

export type DbtWorkspaceArtifactsResult =
  | Readonly<{
      ok: true;
      artifacts: readonly DbtWorkspaceArtifact[];
      modelSelectors: readonly string[];
    }>
  | Readonly<{
      ok: false;
      message: string;
    }>;

type DbtModelProjection = Readonly<{
  node: CanonicalNode;
  artifact: DbtModelArtifactProjection;
}>;

function serializeYamlString(value: string): string {
  return JSON.stringify(value);
}

function appendModelTests(
  lines: string[],
  modelId: string,
  tests: readonly DbtTestArtifactProjection[]
): void {
  const modelTests = tests
    .filter((test) => test.targetModelId === modelId)
    .slice()
    .sort((a, b) => `${a.columnName}.${a.selector}`.localeCompare(`${b.columnName}.${b.selector}`));
  if (modelTests.length === 0) return;

  const testsByColumn = new Map<string, DbtTestArtifactProjection[]>();
  for (const test of modelTests) {
    const columnTests = testsByColumn.get(test.columnName) ?? [];
    columnTests.push(test);
    testsByColumn.set(test.columnName, columnTests);
  }

  lines.push('    columns:');
  for (const [columnName, columnTests] of testsByColumn) {
    lines.push(`      - name: ${columnName}`);
    lines.push('        data_tests:');
    for (const test of columnTests) {
      lines.push(`          - ${test.testType}:`);
      lines.push(`              name: ${test.selector}`);
      lines.push('              config:');
      lines.push(`                severity: ${test.severity}`);
    }
  }
}

function buildSchemaYaml(
  models: readonly DbtModelProjection[],
  tests: readonly DbtTestArtifactProjection[]
): string | null {
  const lines = ['version: 2', ''];
  const sourceLines = projectDbtSourceYaml(models.map((model) => model.artifact));
  if (!sourceLines) return null;
  lines.push(...sourceLines, 'models:');
  for (const model of models) {
    lines.push(`  - name: ${model.artifact.name}`);
    const description = model.node.description ?? `Generated from canvas node ${model.node.id}`;
    lines.push(`    description: ${serializeYamlString(description)}`);
    appendModelTests(lines, model.node.id, tests);
  }
  lines.push('');

  return lines.join('\n');
}

function buildDbtProjectYaml(projectName: string): string {
  return [
    `name: ${projectName}`,
    "version: '1.0.0'",
    'config-version: 2',
    '',
    'profile: default',
    '',
    'model-paths:',
    '  - models',
    '',
  ].join('\n');
}

type WorkspaceScope = Readonly<{
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  scopedNodeIds: readonly string[];
}>;
export function buildDbtWorkspaceArtifacts(args: WorkspaceScope): DbtWorkspaceArtifactsResult {
  const ids = new Set(args.scopedNodeIds);
  const scoped = ids.size ? args.nodes.filter((node) => ids.has(node.id)) : args.nodes;
  const modelNodes = scoped.filter(isDbtCompatibleModel);
  const testNodes = scoped.filter((node) => node.pluginId === 'dbt' && node.kind === 'dbt:test');
  if (modelNodes.length === 0) {
    return {
      ok: false,
      message: 'DBT artifact generation requires at least one model node.',
    };
  }

  const invalid = validateDbtRelationNames(modelNodes);
  if (invalid) return { ok: false, message: invalid };
  const models: DbtModelProjection[] = [];
  const projectModel = createDbtModelArtifactProjector({ nodes: args.nodes, edges: args.edges });
  for (const modelNode of modelNodes) {
    const projection = projectModel({ modelNode });
    if (!projection.ok) {
      return {
        ok: false,
        message: projection.message,
      };
    }
    models.push({
      node: modelNode,
      artifact: projection.artifact,
    });
  }

  return attachTests(models, testNodes, args);
}

function attachTests(
  models: readonly DbtModelProjection[],
  testNodes: readonly CanonicalNode[],
  args: WorkspaceScope
): DbtWorkspaceArtifactsResult {
  const tests: DbtTestArtifactProjection[] = [];
  const scopedModelIds = new Set(models.map((model) => model.node.id));
  for (const testNode of testNodes) {
    const projection = projectDbtTestArtifact({
      testNode,
      nodes: args.nodes,
      edges: args.edges,
    });
    if (!projection.ok) {
      return projection;
    }
    if (!scopedModelIds.has(projection.artifact.targetModelId)) {
      return {
        ok: false,
        message: `DBT test "${testNode.name}" requires its target model in execution scope.`,
      };
    }
    tests.push(projection.artifact);
  }

  return packageArtifacts(models, tests);
}

function packageArtifacts(
  models: readonly DbtModelProjection[],
  tests: readonly DbtTestArtifactProjection[]
): DbtWorkspaceArtifactsResult {
  const schema = buildSchemaYaml(models, tests);
  if (!schema) return { ok: false, message: 'Conflicting or invalid dbt source bindings.' };
  const firstPackageName = createDbtNodeAuthoringMetadata(models[0]!.node).packageName;
  const artifacts: DbtWorkspaceArtifact[] = [
    {
      path: 'dbt_project.yml',
      content: buildDbtProjectYaml(normalizeDbtIdentifier(firstPackageName, 'analytics')),
      language: 'yaml',
    },
    ...models
      .slice()
      .sort((a, b) => a.artifact.name.localeCompare(b.artifact.name))
      .map((model) => ({
        path: model.artifact.path,
        content: createGraphDraftMarkedDbtModelSql(model.artifact.content),
        language: 'sql' as const,
      })),
    {
      path: 'models/schema.yml',
      content: schema,
      language: 'yaml',
    },
  ];

  return {
    ok: true,
    artifacts,
    modelSelectors: models
      .map((model) => model.artifact.name)
      .sort((left, right) => left.localeCompare(right)),
  };
}
