/** Admit a new occurrence from the already derived output, never from a PostgreSQL tree profile. */
import type { RelationAnalysisResult } from '@dvt/substrait-analysis';
import type { CanvasRelationAnalysisSession } from '../canvasRelationAnalysisSession';
import type { CanvasDvtCompositionInput } from '../canvasDvtCompositionInputCatalog';
import { postgresOutputType } from '@dvt/postgres-projection';
import { haveComparableTypes } from '../canvasComparableTypes';
import { canvasInputSourceType } from '../canvasSourceRelation';
import type { CanvasRelationalOperation } from '../canvasRelationalOperationChoices';
import { isCanvasSetOperation } from '../canvasRelationalOperationChoices';
import { canvasInputRequiresProjection } from '../canvasInputComposition';

export type SourceOccurrenceRejection =
  'read_only' | 'unsupported' | 'unavailable' | 'incompatible' | 'input_projection_required';

function matchesOccurrence(
  session: CanvasRelationAnalysisSession,
  input: CanvasDvtCompositionInput,
  revision: number
): boolean {
  try {
    if (input.producer == null) session.matchingSources(input.sourceRef, revision);
    else session.matchingProducer(input.nodeId, input.producer.connection, revision);
    return true;
  } catch {
    return false;
  }
}

export function sourceOccurrenceAppendRejection(
  args: Readonly<{
    editable: boolean;
    output: RelationAnalysisResult | null;
    session: CanvasRelationAnalysisSession | null;
    revision: number;
    input: CanvasDvtCompositionInput | undefined;
    operation?: CanvasRelationalOperation | null;
  }>
): SourceOccurrenceRejection | null {
  if (!args.editable) return 'read_only';
  if (args.input == null) return 'unavailable';
  if (canvasInputRequiresProjection(args.input)) return 'input_projection_required';
  if (args.output == null || args.session == null) return 'unsupported';
  if (!matchesOccurrence(args.session, args.input, args.revision)) return 'unavailable';
  return typeRejection(args.input, args.output, args.operation);
}

function typeRejection(
  input: CanvasDvtCompositionInput,
  output: RelationAnalysisResult,
  operation?: CanvasRelationalOperation | null
): SourceOccurrenceRejection | null {
  const types = input.fields.map((field) => postgresOutputType(canvasInputSourceType(field)));
  if (types.length === 0 || types.some((type) => type == null)) return 'incompatible';
  if (operation == null || ['cross_join', 'projection'].includes(operation)) return null;
  const outputs = output.fields.map((field) => postgresOutputType(field.type));
  const compatible = isCanvasSetOperation(operation)
    ? outputs.length === types.length && outputs.every((type, index) => type === types[index])
    : haveComparableTypes(outputs, types);
  return compatible ? null : 'incompatible';
}
