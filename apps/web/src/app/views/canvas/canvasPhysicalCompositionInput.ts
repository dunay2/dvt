/** Resolve one physical catalogue entry with the shared Input publication policy. */
import { ConnectedSourceRefSchema } from '@dvt/contracts';
import { z } from 'zod';
import type { CanonicalNode } from '../../types/canonical';
import type {
  CanvasDvtCompositionField,
  CanvasDvtCompositionInput,
} from './canvasDvtCompositionInputCatalog';
import { resolveCanvasDvtJoinDataType } from './canvasDvtJoinTypeAdmission';
import type { CanvasInputBindingEdge } from './canvasInputBindings';
import { resolveCanvasPhysicalInputBindings } from './canvasInputComposition';

const catalogueText = z.string().trim().min(1);
const physicalMetadata = z.object({
  connectedSourceRef: ConnectedSourceRefSchema,
  schema: catalogueText,
  tableName: catalogueText,
});
const physicalField = z.object({
  name: catalogueText,
  type: z.unknown(),
  dataType: z.unknown(),
  nullable: z.boolean().optional().catch(undefined),
});

function readField(candidate: unknown): CanvasDvtCompositionField | null {
  const parsed = physicalField.safeParse(candidate);
  if (!parsed.success) return null;
  const { name, type, dataType, nullable } = parsed.data;
  const declaration = catalogueText.safeParse(type ?? dataType);
  if (!declaration.success) return null;
  return {
    name,
    dataType: declaration.data,
    joinDataType: nullable === undefined ? null : resolveCanvasDvtJoinDataType(declaration.data),
    ...(nullable === undefined ? {} : { nullable }),
  };
}

function readFields(node: CanonicalNode): readonly CanvasDvtCompositionField[] | null {
  if (!Array.isArray(node.metadata?.columns)) return null;
  const fields = node.metadata.columns.map(readField);
  if (fields.some((field) => field == null)) return null;
  const resolved = fields.filter((field) => field != null);
  return resolved.length > 0 &&
    new Set(resolved.map((field) => field.name)).size === resolved.length
    ? resolved
    : null;
}

export function resolveCanvasPhysicalCompositionInput(
  node: CanonicalNode,
  edge: CanvasInputBindingEdge
): CanvasDvtCompositionInput | null {
  if (node.kind !== 'dvt:source' || node.role !== 'input') return null;
  const metadata = physicalMetadata.safeParse(node.metadata);
  const fields = readFields(node);
  if (!metadata.success || fields == null) return null;
  try {
    const inputBindings = resolveCanvasPhysicalInputBindings(node, edge);
    return {
      nodeId: node.id,
      schema: metadata.data.schema,
      table: metadata.data.tableName,
      sourceRef: metadata.data.connectedSourceRef,
      fields,
      ...(inputBindings == null ? {} : { inputBindings }),
    };
  } catch {
    return null;
  }
}
