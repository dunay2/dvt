/** Resolve output identities back to the immediate Canvas sources visible to the user. */
import {
  ConnectedSourceRefSchema,
  type DvtSubstraitFieldBindingV1,
  type DvtSubstraitRelationBindingV1,
} from '@dvt/contracts';
import type { RelationAnalysisResult, IndexedRelation } from '@dvt/substrait-analysis';
import type { CanvasNodePresentationColumn } from '../../components/canvas/canvasNodePresentationTruth.contract';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasPresentationAnalysisEntry } from './canvasPresentationAnalysis';
import { canvasSourceReferenceKey } from './canvasRelationalAnalysis';

export type FieldSource = Readonly<{
  nodeId: string;
  fieldId: string;
  name: string;
  nodeName: string;
}>;
export type FieldPresentationContext = Readonly<{
  entry: CanvasPresentationAnalysisEntry;
  result: RelationAnalysisResult;
  sources: readonly CanonicalNode[];
  inherited: readonly CanvasNodePresentationColumn[];
  signal?: AbortSignal;
}>;

export function resolveFieldSource(
  context: FieldPresentationContext,
  fieldId: string
): FieldSource | null {
  const field = context.entry.index.fields.get(fieldId);
  if (field == null) return null;
  const inherited = inheritedField(context, fieldId);
  if (inherited) return inherited;
  const relation = context.entry.index.relations.get(field.relationId)!;
  const producer = relation.binding.producerRef;
  if (producer) return producerField(context, fieldId, producer);
  return physicalField(context, field, relation);
}

function physicalField(
  context: FieldPresentationContext,
  field: DvtSubstraitFieldBindingV1,
  relation: IndexedRelation
): FieldSource | null {
  const sourceRef = relation.binding.sourceRef;
  if (!sourceRef || relation.relation.relType.case !== 'read') return null;
  const source = uniqueSource(context, sourceRef);
  if (!source || field.displayName == null) return null;
  return {
    nodeId: source.id,
    fieldId: field.fieldId,
    name: field.displayName,
    nodeName: source.name,
  };
}

function inheritedField(context: FieldPresentationContext, fieldId: string): FieldSource | null {
  const inherited = context.inherited.filter((column) => column.reference === fieldId);
  if (inherited.length === 1 && inherited[0]!.sourceNodeId != null) {
    const column = inherited[0]!;
    return {
      nodeId: column.sourceNodeId!,
      fieldId,
      name: column.name,
      nodeName: column.sourceNodeName!,
    };
  }
  return null;
}

function producerField(
  context: FieldPresentationContext,
  fieldId: string,
  producer: NonNullable<DvtSubstraitRelationBindingV1['producerRef']>
): FieldSource | null {
  const reference = producer.fields.find((candidate) => candidate.fieldId === fieldId);
  const published = context.inherited.find(
    (column) =>
      column.sourceNodeId === producer.nodeId && column.reference === reference?.producerFieldId
  );
  return published == null
    ? null
    : {
        nodeId: producer.nodeId,
        fieldId: reference!.producerFieldId,
        name: published.name,
        nodeName: published.sourceNodeName!,
      };
}

function uniqueSource(
  context: FieldPresentationContext,
  sourceRef: NonNullable<DvtSubstraitRelationBindingV1['sourceRef']>
) {
  const sources = context.sources.filter((node) => {
    const reference = ConnectedSourceRefSchema.safeParse(node.metadata?.connectedSourceRef);
    return (
      reference.success &&
      canvasSourceReferenceKey(reference.data) === canvasSourceReferenceKey(sourceRef)
    );
  });
  return sources.length === 1 ? sources[0] : undefined;
}
