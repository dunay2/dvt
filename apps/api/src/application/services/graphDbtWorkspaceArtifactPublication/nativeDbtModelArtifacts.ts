/** Derive one dbt model directory and bind changes to its original Canvas owner. */
import {
  buildDbtProjectYaml,
  createGraphDraftMarkedDbtModelSql,
  nativeDbtArtifactPaths,
  parseGraphDbtModelDivergenceMarker,
  type GraphDbtNativeModel,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { stringify } from 'yaml';

import type { WorkspaceFileContent, WorkspaceStorageScope } from '../../ports/workspaceFiles.js';
import type { DvtPostgresTransformProjection } from '../dvtPostgresTransformProjection.js';

import type { DbtPhysicalBinding } from './nativeDbtSourceCatalog.js';
import { renderNativeDbtSources, requirePlainDbtText } from './nativeDbtSourceReferences.js';

type Artifact = Readonly<{ path: string; content: string }>;
export type NativeDbtArtifacts = Readonly<{
  owner: string;
  configuration: Artifact;
  model: Artifact;
  schema: Artifact;
}>;

function provenance(owner: string, schemaHash: string): string {
  return '-- dvt:native-owner=' + owner + ' schema-sha256=' + schemaHash + '\n';
}

export async function nativeDbtModelArtifacts(
  scope: WorkspaceStorageScope,
  reviewed: GraphDbtNativeModel,
  projection: DvtPostgresTransformProjection,
  bindings: readonly DbtPhysicalBinding[]
): Promise<NativeDbtArtifacts> {
  const { name, canvasId, transformNodeId, semanticPlanSha256 } = reviewed;
  const paths = nativeDbtArtifactPaths(name);
  const { sources, sql } = await renderNativeDbtSources(name, projection, bindings);
  const columns = projection.outputs.map((output) => ({ name: output.name }));
  const yaml = stringify(
    {
      version: 2,
      ...(sources.length > 0 ? { sources } : {}),
      models: [{ name, columns }],
    },
    { defaultKeyType: 'PLAIN', defaultStringType: 'QUOTE_DOUBLE', lineWidth: 0 }
  );
  requirePlainDbtText(yaml);
  const owner = sha256HexUtf8(jcsCanonicalize({ scope, canvasId, transformNodeId, name }));
  const payload =
    provenance(owner, sha256HexUtf8(yaml)) +
    '-- dvt:semantic-plan-sha256=' +
    semanticPlanSha256 +
    '\n' +
    sql +
    '\n';
  return {
    owner,
    configuration: { path: paths.configuration, content: buildDbtProjectYaml('analytics') },
    model: { path: paths.model, content: createGraphDraftMarkedDbtModelSql(payload) },
    schema: { path: paths.schema, content: yaml },
  };
}

/** A missing member or any edit on either side invalidates replacement of the pair. */
export function nativeArtifactConflicts(
  next: NativeDbtArtifacts,
  current: ReadonlyMap<string, WorkspaceFileContent | null>
): WorkspaceFileContent[] {
  const conflicts: WorkspaceFileContent[] = [];
  const project = current.get(next.configuration.path);
  if (project && project.content !== next.configuration.content) conflicts.push(project);
  const model = current.get(next.model.path);
  const schema = current.get(next.schema.path);
  if (!model || !schema) {
    if (model) conflicts.push(model);
    if (schema) conflicts.push(schema);
    return conflicts;
  }
  const marker = parseGraphDbtModelDivergenceMarker(model.content);
  if (!marker?.valid || !marker.payload.startsWith(provenance(next.owner, schema.contentSha256))) {
    conflicts.push(model, schema);
  }
  return conflicts;
}
