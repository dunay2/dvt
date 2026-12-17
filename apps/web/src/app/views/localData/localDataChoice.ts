/** A new term invalidates the previously selected object, even if a cached page exists. */
import type { SourceObject } from '@dvt/contracts';
import type { LocalDataCopy } from './localDataCopy';

export function submittedSearch(term: string, submitted: string): string {
  return term.trim() === submitted ? submitted : '';
}

export function captureChoice(locator: SourceObject['locator'], copy: LocalDataCopy) {
  if (locator.kind !== 'relation') return { label: copy.unsupportedRelation, eligible: false };
  const name = `${locator.schema}.${locator.name}`;
  if (locator.relationType === 'table') return { label: `${name} · ${copy.table}`, eligible: true };
  const type = locator.relationType === 'view' ? copy.viewOnly : copy.unsupportedRelation;
  return { label: `${name} · ${type}`, eligible: false };
}
