import { createHash } from 'node:crypto';

import type {
  DbtProjectAnalysisIdentity,
  DbtProjectSemanticDiagnostic,
  DbtProjectSemanticRegion,
} from '../../application/ports/dbtProjectAnalysis.js';
import { matchesDbtReference } from '../../domain/dbtReference.js';

import { readDbtLiteralReference } from './dbtLiteralReference.js';

type SemanticRegionProjection = Readonly<{
  regions: readonly DbtProjectSemanticRegion[];
  diagnostics: readonly DbtProjectSemanticDiagnostic[];
}>;

type FileContent = Readonly<{ path: string; content: string }>;

const JINJA_REGION_PATTERN = /\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|\{#[\s\S]*?#\}/gu;

export function projectDbtSemanticRegions(
  input: Readonly<{
    identities: readonly DbtProjectAnalysisIdentity[];
    files: readonly FileContent[];
  }>
): SemanticRegionProjection {
  const identityById = new Map(input.identities.map((identity) => [identity.uniqueId, identity]));
  const ownersByPath = groupOwnersByPath(input.identities);
  const regions: DbtProjectSemanticRegion[] = [];

  for (const file of input.files) {
    const owners = ownersByPath.get(file.path);
    if (!owners) continue;
    const dependencies = dependencyCandidates(owners, identityById);
    const ownerUniqueIds = owners.map((owner) => owner.uniqueId);
    for (const match of file.content.matchAll(JINJA_REGION_PATTERN)) {
      const location = regionLocation(file, match.index, match[0]);
      regions.push({ ...location, ownerUniqueIds, ...resolveRegion(match[0], dependencies) });
    }
  }

  regions.sort(compareRegions);
  return {
    regions,
    diagnostics: regions
      .filter(
        (region): region is Extract<DbtProjectSemanticRegion, { classification: 'code_only' }> =>
          region.classification === 'code_only'
      )
      .map((region) => ({
        code: 'dbt_semantic_region_code_only',
        severity: 'warning',
        message: `The dbt region is preserved as code-only (${region.reasonCode}).`,
        subject: { kind: 'region', path: region.path, regionId: region.regionId },
        evidence: { path: region.path, range: region.range },
      })),
  };
}

function regionLocation(
  file: FileContent,
  offset: number,
  source: string
): Pick<DbtProjectSemanticRegion, 'regionId' | 'path' | 'range' | 'sourceSha256'> {
  const startByte = Buffer.byteLength(file.content.slice(0, offset), 'utf8');
  const endByte = startByte + Buffer.byteLength(source, 'utf8');
  const sourceSha256 = sha256(source);
  const regionId = `dbt-region:${sha256(`${file.path}:${startByte}:${endByte}:${sourceSha256}`)}`;
  return { regionId, path: file.path, range: { startByte, endByte }, sourceSha256 };
}

type RegionResolution =
  | Readonly<{ kind: 'ref' | 'source'; classification: 'supported'; targetUniqueId: string }>
  | Readonly<{
      kind: DbtProjectSemanticRegion['kind'];
      classification: 'code_only';
      reasonCode: string;
    }>;

function resolveRegion(
  source: string,
  dependencies: readonly DbtProjectAnalysisIdentity[]
): RegionResolution {
  if (source.startsWith('{%')) {
    return { kind: 'jinja', classification: 'code_only', reasonCode: 'dbt_jinja_statement' };
  }
  if (source.startsWith('{#')) {
    return { kind: 'jinja', classification: 'code_only', reasonCode: 'dbt_jinja_comment' };
  }

  const expression = source.slice(2, -2);
  const reference = readDbtLiteralReference(expression);
  if (!reference) {
    const dynamic = /^\s*(?:ref|source)\s*\(/u.test(expression);
    return {
      kind: 'jinja',
      classification: 'code_only',
      reasonCode: dynamic ? 'dbt_jinja_dynamic_argument' : 'dbt_jinja_expression',
    };
  }
  const { kind } = reference;
  const candidates = dependencies.filter((identity) => matchesDbtReference(reference, identity));
  const [target] = candidates;
  if (candidates.length === 1 && target) {
    return { kind, classification: 'supported', targetUniqueId: target.uniqueId };
  }
  return {
    kind,
    classification: 'code_only',
    reasonCode: `dbt_${kind}_${candidates.length === 0 ? 'not_manifest_confirmed' : 'ambiguous'}`,
  };
}

function dependencyCandidates(
  owners: readonly DbtProjectAnalysisIdentity[],
  identityById: ReadonlyMap<string, DbtProjectAnalysisIdentity>
): readonly DbtProjectAnalysisIdentity[] {
  const candidateIds = new Set(owners.flatMap((owner) => owner.dependencyUniqueIds));
  return [...candidateIds]
    .map((uniqueId) => identityById.get(uniqueId))
    .filter((identity): identity is DbtProjectAnalysisIdentity => identity !== undefined)
    .sort((left, right) => left.uniqueId.localeCompare(right.uniqueId));
}

function groupOwnersByPath(
  identities: readonly DbtProjectAnalysisIdentity[]
): ReadonlyMap<string, readonly DbtProjectAnalysisIdentity[]> {
  const grouped = new Map<string, DbtProjectAnalysisIdentity[]>();
  for (const identity of identities) {
    if (identity.originalFilePath === undefined) continue;
    const owners = grouped.get(identity.originalFilePath) ?? [];
    owners.push(identity);
    grouped.set(identity.originalFilePath, owners);
  }
  for (const owners of grouped.values()) {
    owners.sort((left, right) => left.uniqueId.localeCompare(right.uniqueId));
  }
  return grouped;
}

function compareRegions(left: DbtProjectSemanticRegion, right: DbtProjectSemanticRegion): number {
  return (
    left.path.localeCompare(right.path) ||
    left.range.startByte - right.range.startByte ||
    left.range.endByte - right.range.endByte ||
    left.kind.localeCompare(right.kind)
  );
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}
