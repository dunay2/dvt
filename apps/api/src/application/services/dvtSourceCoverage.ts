/** Physical dependency coverage, distinct from the number of logical Read occurrences. */
import type {
  ConnectionRef,
  ConnectedSourceRef,
  WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import {
  buildRelationalSourceObjectId,
  RelationalSourceObjectLocatorSchema,
  workspaceNodeDefinitionId,
  workspaceSourceTableIdentifier,
  type RelationalSourceObjectLocator,
} from '@dvt/contracts';

export function sameConnection(left: ConnectionRef, right: ConnectionRef): boolean {
  return (
    left.schemaVersion === right.schemaVersion &&
    left.connectionId === right.connectionId &&
    left.provider === right.provider
  );
}

export function sameConnectedSource(left: ConnectedSourceRef, right: ConnectedSourceRef): boolean {
  return (
    left.schemaVersion === right.schemaVersion &&
    left.sourceObjectId === right.sourceObjectId &&
    sameConnection(left.connectionRef, right.connectionRef)
  );
}

/** Multiple placements share one configuration owner; unrelated definitions stay distinct. */
export function distinctDvtSourceDefinitions<T extends { node: WorkspaceGraphAuthoringNode }>(
  sources: readonly T[]
): T[] {
  return [
    ...new Map(
      sources.map((source) => [workspaceNodeDefinitionId(source.node) ?? source.node.id, source])
    ).values(),
  ];
}

export function hasExactDvtSourceCoverage(
  occurrences: readonly ConnectedSourceRef[],
  sources: readonly ConnectedSourceRef[],
  requireAllSources = true
): boolean {
  return (
    occurrences.length > 0 &&
    occurrences.every(
      (use) => sources.filter((source) => sameConnectedSource(use, source)).length === 1
    ) &&
    (!requireAllSources ||
      sources.every((source) => occurrences.some((use) => sameConnectedSource(use, source))))
  );
}

type ProtectedSources = readonly Readonly<{
  node: WorkspaceGraphAuthoringNode;
  ref: ConnectedSourceRef;
}>[];

/** Only a catalog-backed reference can supersede coordinates in the authored plan. */
export function verifiedSourceLocator(
  sources: ProtectedSources,
  sourceRef: ConnectedSourceRef
): RelationalSourceObjectLocator | undefined {
  const source = sources.find(({ ref }) => sameConnectedSource(ref, sourceRef));
  const metadata = source?.node.metadata;
  if (!metadata?.['tableIdentifier']) return;
  const locator = RelationalSourceObjectLocatorSchema.safeParse({
    kind: 'relation',
    catalog: metadata['database'],
    schema: metadata['schema'],
    name: metadata['tableIdentifier'],
    relationType: metadata['relationType'],
  });
  if (!locator.success || buildRelationalSourceObjectId(locator.data) !== sourceRef.sourceObjectId)
    return;
  return locator.data;
}

export function requireDvtProjectedSourceCoverage(
  inputs: readonly Readonly<{ sourceRef: ConnectedSourceRef; schema: string; table: string }>[],
  sources: ProtectedSources,
  requireAllSources: boolean
): void {
  if (
    !hasExactDvtSourceCoverage(
      inputs.map((input) => input.sourceRef),
      distinctDvtSourceDefinitions(sources).map((source) => source.ref),
      requireAllSources
    ) ||
    inputs.some(
      (input) =>
        !sources.some(
          ({ node, ref }) =>
            sameConnectedSource(input.sourceRef, ref) &&
            node.metadata?.['schema'] === input.schema &&
            workspaceSourceTableIdentifier(node) === input.table
        )
    )
  ) {
    throw new Error('PostgreSQL inputs do not match the protected terminal closure.');
  }
}
