/**
 * Owned concern: configure Input provenance and repair explicitly selected missing producer identities.
 * @baseline ADR-0064 / GH-3628: consumer operations and published Output retain their identities.
 * @decision Compose a type-checked semantic binding and dependency-edge update atomically.
 * @consequence Normal consumed rewiring rejects; partial repair never grants execution readiness.
 * @version 1.1.0
 */
import type {
  CanvasColumnMappingResult,
  CanvasColumnMappingSource,
  CanvasColumnMappingRejection,
} from './canvasColumnMappingModel';
import { canvasInputSlotId } from './canvasInputBindings';
import {
  isCanvasInputConsumed,
  isSameCanvasInputSource,
  planCanvasInputReplacement,
} from './canvasInputBindingUsage';
import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import { prepareCanvasInputDependency } from './canvasInputDependency';
import {
  persistCanvasDraftInputs,
  publishInputReplacement,
  readCanvasDraftInputs,
  type CanvasInputCommand,
  type InputSnapshot,
} from './canvasDraftInputSnapshot';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';
const rejected = (reason: CanvasColumnMappingRejection): CanvasColumnMappingResult => ({
  outcome: 'rejected',
  reason,
});

function bindConnectedInput(
  args: CanvasInputCommand,
  context: InputSnapshot,
  source: CanvasColumnMappingSource
): CanvasColumnMappingResult {
  const field = context.producers
    .get(source.nodeId)
    ?.find((candidate) => candidate.columnId === source.columnId);
  if (field == null) return rejected('source_column_not_found');
  const inputId = args.target.inputId ?? canvasInputSlotId(source.nodeId, field.columnId);
  const previous = context.inputs.find((input) => input.inputId === inputId);
  if (args.target.inputId != null && previous == null) return rejected('mapping_not_found');
  if (isSameCanvasInputSource(previous?.source, source))
    return { outcome: 'applied', draftSession: args.draftSession };

  const replacement = planCanvasInputReplacement(
    context,
    { inputId, source, name: field.name, type: field.type, state: 'available' },
    previous
  );
  return typeof replacement === 'string'
    ? rejected(replacement)
    : publishInputReplacement(args, context, replacement);
}

export async function bindCanvasInputField(
  command: CanvasInputCommand &
    Readonly<{
      source: CanvasColumnMappingSource;
      pluginPortMap?: PluginPortMap;
      observeOutput?: ObserveCanvasDbtOutput;
    }>
): Promise<CanvasColumnMappingResult> {
  command.signal?.throwIfAborted();
  if (command.editable === false) return rejected('read_only');
  try {
    const dependency = await prepareCanvasInputDependency({
      ...command,
      sourceId: command.source.nodeId,
      targetId: command.target.nodeId,
    });
    if (typeof dependency === 'string') return rejected(dependency);
    const args = { ...command, draftSession: dependency };
    const context = await readCanvasDraftInputs(args);
    if (context == null) return rejected('target_not_canonical_transform');
    return bindConnectedInput(args, context, args.source);
  } catch {
    command.signal?.throwIfAborted();
    return rejected('invalid_input_bindings');
  }
}

export async function removeCanvasInputField(
  args: CanvasInputCommand & Readonly<{ source?: CanvasColumnMappingSource }>
): Promise<CanvasColumnMappingResult> {
  if (args.editable === false) return rejected('read_only');
  try {
    const context = await readCanvasDraftInputs(args);
    if (context == null) return rejected('target_not_canonical_transform');
    return unbindConnectedInput(args, context);
  } catch {
    args.signal?.throwIfAborted();
    return rejected('invalid_input_bindings');
  }
}

function unbindConnectedInput(
  args: CanvasInputCommand & Readonly<{ source?: CanvasColumnMappingSource }>,
  context: InputSnapshot
): CanvasColumnMappingResult {
  const input = context.inputs.find((entry) => entry.inputId === args.target.inputId);
  if (input == null) return rejected('mapping_not_found');
  if (args.source != null && !isSameCanvasInputSource(input.source, args.source))
    return rejected('mapping_not_found');
  if (isCanvasInputConsumed(context, input)) return rejected('input_in_use');
  args.signal?.throwIfAborted();
  return {
    outcome: 'applied',
    draftSession: persistCanvasDraftInputs(
      args,
      context.inputs.filter((entry) => entry.inputId !== input.inputId),
      new Set([input.source.nodeId])
    ),
  };
}
