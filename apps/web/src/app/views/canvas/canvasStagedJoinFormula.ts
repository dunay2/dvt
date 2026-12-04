/** Prepare and configure a JOIN formula from connected operands before a predicate exists. */
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { mergePreparedCanvasCompositionOperands } from './canvasCompositionOperands';
import { canvasInputSchemaIsEligible } from './canvasInputFieldEligibility';
import {
  compileJoinFormulaInScope,
  joinPredicateFormulaFields,
  joinPredicateSqlInputs,
} from './canvasJoinPredicateFormula';
import { joinInputFields } from './canvasSelectedJoin';
import {
  materializeCanvasComposition,
  prepareCompositionInputs,
  type CompositionGraph,
} from './canvasStagedCompositionConfiguration';
import {
  deriveCanvasStagedCompositionState,
  readCanvasStagedCompositionSignature,
  type CanvasStagedOperation,
} from './canvasStagedOperation';

export function prepareCanvasStagedJoinFormula(
  staged: CanvasStagedOperation,
  graph: CompositionGraph,
  readEligibility: (document: SubstraitDocument) => Readonly<{ denied: ReadonlySet<string> }>
) {
  if (
    readCanvasStagedCompositionSignature(staged.operation).operator !== 'join' ||
    deriveCanvasStagedCompositionState(staged) !== 'ready'
  )
    return null;
  const prepared = prepareCompositionInputs(staged, graph, false);
  if (prepared.blocked != null) return null;
  const inputs = prepared.operands.map(({ root, schema }) => ({
    bindings: root.fields,
    fields: schema,
  }));
  const denied = prepared.operands.map(({ document }) => readEligibility(document).denied);
  if (
    inputs.some((input, port) =>
      input.fields.some((field) => !canvasInputSchemaIsEligible(field, denied[port]!))
    )
  )
    return null;
  const operands = joinInputFields(inputs, (field) => field.displayName ?? field.fieldId);
  const fields = joinPredicateFormulaFields(operands);
  const references = fields.map((field) => ({
    relationId: prepared.operands[field.inputIndex]!.root.binding.relationId,
    fieldId: field.fieldId,
    name: field.name,
  }));
  const provider = prepared.connection.provider;
  try {
    const merged = mergePreparedCanvasCompositionOperands(prepared.operands);
    return {
      fields,
      references,
      sqlInputs: joinPredicateSqlInputs(inputs),
      provider,
      compile: (formula: string) =>
        compileJoinFormulaInScope(merged.plan, fields, formula, provider),
      configure({ plan, expression }: ReturnType<typeof compileJoinFormulaInScope>) {
        return materializeCanvasComposition(
          { id: staged.id, operation: staged.operation, inputs: staged.inputs },
          { ...merged, plan },
          expression
        );
      },
    };
  } catch {
    return null;
  }
}

export type CanvasStagedJoinFormula = NonNullable<
  ReturnType<typeof prepareCanvasStagedJoinFormula>
>;
