// @vitest-environment jsdom
import { beforeEach, describe, it, expect } from 'vitest';
import { DestinationJournal, destinationJournalKey } from './canvasDestinationJournal';

const target = {
  materialized: 'table',
  resultTarget: {
    schemaVersion: 'dvt-transform-result-target.v1',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      provider: 'postgres',
      connectionId: 'ventas',
    },
    schema: 'qa',
    relation: 'enteros',
  },
} as const;
const view = { materialized: 'view', resultTarget: null } as const;
const scope = { tenantId: 'tenant', projectId: 'ventas', environmentId: 'dev' };
const key = destinationJournalKey('ana', scope, 'canvas');
describe('pending publication destination', () => {
  beforeEach(() => sessionStorage.clear());
  it('survives a rejected write, clears only on the matching receipt, and respects a newer edit', () => {
    const first = new DestinationJournal(key);
    first.write('m3', target);
    const retry = new DestinationJournal(key);
    retry.confirm('m3', view);
    expect(retry.snapshot().get('m3')).toEqual(target);
    const next = { ...target, resultTarget: { ...target.resultTarget, relation: 'enteros2' } };
    retry.write('m3', next);
    retry.confirm('m3', target);
    expect(retry.snapshot().get('m3')).toEqual(next);
    retry.confirm('m3', next);
    expect(new DestinationJournal(key).snapshot().size).toBe(0);
  });
  it('never restores in a different project, environment, user or canvas', () => {
    new DestinationJournal(key).write('m3', target);
    for (const other of [
      destinationJournalKey('ana', scope, 'otra'),
      destinationJournalKey('ana', { ...scope, projectId: 'otro' }, 'canvas'),
      destinationJournalKey('ana', { ...scope, environmentId: 'prod' }, 'canvas'),
      destinationJournalKey('bob', scope, 'canvas'),
      null,
    ]) {
      expect(new DestinationJournal(other).snapshot().size).toBe(0);
    }
  });
  it('ignores malformed storage and supports explicit discard', () => {
    sessionStorage.setItem(key!, JSON.stringify([['m3', { ...target, secret: 'invalid' }]]));
    const journal = new DestinationJournal(key);
    expect(journal.snapshot().size).toBe(0);
    journal.write('m3', target);
    journal.discard('m3');
    expect(new DestinationJournal(key).snapshot().size).toBe(0);
  });
});
