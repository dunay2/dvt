/** Validate the shared card DTO received from plugins and accept older presentations without posture. */
import { isRecord } from '../../types/canonicalGuards';
import type {
  CanvasInputBindingPresentation,
  CanvasNodePresentationTruth,
} from './canvasNodePresentationTruth.contract';

const columnProvenances = new Set<unknown>(['declared', 'inherited', 'mixed', 'none']);
const codeKinds = new Set<unknown>([
  'inline',
  'workspace-file',
  'generated',
  'canonical',
  'unavailable',
]);
const compositionStates = new Set<unknown>([
  'single-input',
  'pending',
  'canonical',
  'incomplete',
  'unresolved',
]);
const bindingStates = new Set<unknown>(['available', 'unresolved']);
const columnStatesByPosture = new Map<unknown, Set<unknown>>([
  ['current', new Set(['ready', 'unconfigured'])],
  ['unavailable', new Set(['pending', 'unavailable'])],
]);

function isNonblankField(field: unknown): boolean {
  return typeof field === 'string' && field.trim().length > 0;
}

function isInputBindingPresentation(value: unknown): value is CanvasInputBindingPresentation {
  if (!isRecord(value) || !isRecord(value.source)) return false;
  if (!bindingStates.has(value.state)) return false;
  return [value.inputId, value.name, value.type, value.source.nodeId, value.source.columnId].every(
    isNonblankField
  );
}

function isInputBindings(value: unknown): value is readonly CanvasInputBindingPresentation[] {
  if (!Array.isArray(value)) return false;
  for (const input of value) {
    if (!isInputBindingPresentation(input)) return false;
  }
  return true;
}

function hasUnresolvedInput(value: Record<string, unknown>, columnState: unknown): boolean {
  if (columnState !== 'unavailable' || !isRecord(value.relationalComposition)) return false;
  if (value.relationalComposition.state !== 'incomplete') return false;
  return (
    isInputBindings(value.inputBindings) &&
    value.inputBindings.some((input) => input.state === 'unresolved')
  );
}

function hasConsistentInputBindingPosture(
  value: Record<string, unknown>,
  columnState: unknown
): boolean {
  const posture = value.inputBindingPosture;
  if (posture === undefined) return true;
  if (posture === 'repair-only') return hasUnresolvedInput(value, columnState);
  if (!columnStatesByPosture.get(posture)?.has(columnState)) return false;
  return value.inputBindings === undefined || isInputBindings(value.inputBindings);
}

function hasValidComposition(composition: unknown): boolean {
  if (composition == null) return true;
  if (!isRecord(composition)) return false;
  return (
    typeof composition.connectedInputCount === 'number' && compositionStates.has(composition.state)
  );
}

function hasValidRecheck(value: Record<string, unknown>, columnState: unknown): boolean {
  if (!Object.hasOwn(value, 'recheckingModelInputs')) return true;
  return (
    value.recheckingModelInputs === true &&
    columnState === 'pending' &&
    value.relationalComposition == null
  );
}

function hasValidColumns(columns: unknown): columns is Record<string, unknown> {
  if (!isRecord(columns)) return false;
  return (
    typeof columns.visibleCount === 'number' && columnProvenances.has(columns.visibleProvenance)
  );
}

function hasValidCode(code: unknown): boolean {
  return isRecord(code) && codeKinds.has(code.kind);
}

function hasValidSummary(summary: unknown): boolean {
  return summary == null || typeof summary === 'string';
}

export function isCanvasNodePresentationTruth(
  value: unknown
): value is CanvasNodePresentationTruth {
  if (!isRecord(value) || !hasValidColumns(value.columns)) return false;
  if (!hasValidCode(value.code) || !hasValidSummary(value.filterSummary)) return false;
  const columnState = value.columns.state;
  return (
    hasValidComposition(value.relationalComposition) &&
    hasValidRecheck(value, columnState) &&
    hasConsistentInputBindingPosture(value, columnState)
  );
}
