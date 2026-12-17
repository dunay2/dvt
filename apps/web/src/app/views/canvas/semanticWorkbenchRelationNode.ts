/** Draw one semantic relation. The graph traversal owns identity and connectivity. */
import { Position, type Node } from '@xyflow/react';
import type { Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { SemanticWorkbenchNodeData } from './semanticWorkbenchProjection';
import {
  RELATION_STYLE,
  relationDisplayName,
  relationSourceCount,
} from './semanticWorkbenchRelationMetadata';

function inputSummary(rel: Rel, count: number): Pick<SemanticWorkbenchNodeData, 'inputSummary'> {
  if (!count) return {};
  const isJoin = rel.relType.case === 'join';
  const sources = isJoin ? relationSourceCount(rel) : 0;
  return { inputSummary: sources > 0 ? `${sources} fuentes` : `${count} entradas` };
}
function relationKind(rel: Rel): SemanticWorkbenchNodeData['relationKind'] {
  const kind = rel.relType.case;
  switch (kind) {
    case 'read':
    case 'filter':
    case 'project':
    case 'join':
    case 'aggregate':
    case 'set':
      return kind;
    default:
      return 'unknown';
  }
}

export function relationNode({
  rel,
  id,
  expression,
  inputs,
  outputFields,
}: Readonly<{
  rel: Rel;
  id: string;
  expression: string | undefined;
  inputs: readonly Rel[];
  outputFields: readonly string[];
}>): Node<SemanticWorkbenchNodeData> {
  const displayName = relationDisplayName(rel);
  const title = [displayName, expression].filter(Boolean);
  return {
    id,
    type: 'semanticRelation',
    position: { x: 0, y: 0 },
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    data: {
      label: rel.relType.case === 'join' ? title.join('\n') : displayName,
      semanticKind: 'relation',
      relationKind: relationKind(rel),
      semanticGroup: rel.relType.case === 'read' ? 'source' : 'transformation',
      detail: `${[displayName.replaceAll('\n', ' · '), expression]
        .filter((value) => value != null)
        .join(' · ')} · ${outputFields.length} columnas`,
      ...(expression == null ? {} : { expression }),
      ...inputSummary(rel, inputs.length),
      outputSummary: `${outputFields.length} columnas`,
    },
    style:
      rel.relType.case === 'join'
        ? { ...RELATION_STYLE, width: 250, minHeight: 76 }
        : RELATION_STYLE,
  };
}
