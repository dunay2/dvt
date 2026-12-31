/** Owned concern: derive dbt Inspector authoring presentation state from Canvas graph inputs. */
import { distinguishRelationLabels } from './canvasRelationLabels';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { DbtNodeAuthoringMetadata } from './canvasDbtAuthoringModel';
import { isDbtCompatibleModel, readDbtRelations } from './canvasDbtRelationCatalog';
import {
  createDbtModelArtifactProjector,
  type DbtModelArtifactProjection,
} from './canvasDbtModelArtifactProjection';
export type DbtOriginOption = Readonly<{
  value: string;
  label: string;
}>;

export type DbtAuthoringModelProjection = Readonly<{
  originOptions: readonly DbtOriginOption[];
  selectedOriginId: string;
  modelArtifact: DbtModelArtifactProjection | null;
  projectionError: string | null;
}>;

type Labels = Readonly<Record<'dvt:source' | 'dvt:transform', string>>;

function originOptionsFor(
  nodes: readonly CanonicalNode[],
  kindLabels: Labels
): readonly DbtOriginOption[] {
  const options = nodes.map((node) => ({
    value: node.id,
    label:
      node.name +
      ' (' +
      kindLabels[isDbtCompatibleModel(node) ? 'dvt:transform' : 'dvt:source'] +
      ')',
  }));
  return distinguishRelationLabels(options, (option) => option.value);
}

export function buildDbtAuthoringModelProjection(args: {
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  authoringMetadata: DbtNodeAuthoringMetadata;
  kindLabels: Labels;
}): DbtAuthoringModelProjection {
  const { origins, selected } = readDbtRelations(
    args,
    args.node,
    args.authoringMetadata.selectedSourceId
  );
  const originOptions = originOptionsFor(origins, args.kindLabels);
  const selectedOriginId = selected?.id ?? '';
  const artifactProjection = createDbtModelArtifactProjector({
    nodes: args.nodes,
    edges: args.edges,
  })({
    modelNode: args.node,
    authoringMetadata: {
      ...args.authoringMetadata,
      selectedSourceId: selectedOriginId,
    },
  });

  return {
    originOptions,
    selectedOriginId,
    modelArtifact: artifactProjection.ok ? artifactProjection.artifact : null,
    projectionError: artifactProjection.ok ? null : artifactProjection.message,
  };
}
