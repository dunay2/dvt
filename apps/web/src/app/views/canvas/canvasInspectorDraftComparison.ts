/** Compare DTO values without JSON coercions of protocol integers, byte arrays or missing fields. */
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';

function definedKeys(record: Record<string, unknown>): string[] {
  return Object.keys(record).filter((key) => record[key] !== undefined);
}

function equalRecord(left: Record<string, unknown>, right: Record<string, unknown>): boolean {
  const keys = definedKeys(left);
  if (keys.length !== definedKeys(right).length) return false;
  return keys.every(
    (key) => Object.hasOwn(right, key) && areInspectorValuesEqual(left[key], right[key])
  );
}

function equalSequence(
  left: readonly unknown[] | Uint8Array,
  right: readonly unknown[] | Uint8Array
): boolean {
  if (Array.isArray(left) !== Array.isArray(right) || left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++) {
    if (!areInspectorValuesEqual(left[index], right[index])) return false;
  }
  return true;
}

function isSequence(value: object): value is readonly unknown[] | Uint8Array {
  return Array.isArray(value) || value instanceof Uint8Array;
}

function isStructured(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

export function areInspectorValuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (!isStructured(left) || !isStructured(right)) return false;
  if (isSequence(left)) return isSequence(right) && equalSequence(left, right);
  if (isSequence(right)) return false;
  return equalRecord(left, right);
}

export function areCanvasInspectorNodeDraftsEqual(
  left: CanvasInspectorNodeDraft,
  right: CanvasInspectorNodeDraft
): boolean {
  return areInspectorValuesEqual(left, right);
}

const semanticFields = [
  'dbt',
  'dbtTest',
  'dvt',
  'relationalAuthoringDraft',
  'objectFilePostgres',
  'httpJsonArtifact',
] as const;

export function hasSemanticDraftChanges(
  original: CanvasInspectorNodeDraft,
  draft: CanvasInspectorNodeDraft
): boolean {
  return semanticFields.some(
    (field) => !areInspectorValuesEqual(original[field] ?? null, draft[field] ?? null)
  );
}
