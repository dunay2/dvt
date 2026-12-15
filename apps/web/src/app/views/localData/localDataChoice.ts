/** A new term invalidates the previously selected object, even if a cached page exists. */
import type { ConnectedSourceRef, SourceObject } from '@dvt/contracts';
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

export function sameSource(a: ConnectedSourceRef, b: ConnectedSourceRef): boolean {
  return (
    a.sourceObjectId === b.sourceObjectId &&
    a.connectionRef.connectionId === b.connectionRef.connectionId &&
    a.connectionRef.provider === b.connectionRef.provider
  );
}

export function relationLabel(id: string): string {
  if (!id.startsWith('relation/')) return id;
  try {
    return id
      .split('/')
      .slice(1)
      .map((part) => decodeURIComponent(part))
      .join('.');
  } catch {
    return id;
  }
}

export function sourceLabel(source: ConnectedSourceRef): string {
  return `${relationLabel(source.sourceObjectId)} · ${source.connectionRef.connectionId}`;
}
