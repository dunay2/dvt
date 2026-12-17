import { Client, type QueryArrayConfig } from 'pg';
import Cursor from 'pg-cursor';
import { describe, expect, it, vi, type Mock } from 'vitest';

import { PostgresWorkspaceSqlExecutor } from '../../../src/infrastructure/sqlWorksheet/PostgresWorkspaceSqlExecutor.js';

type BatchCallback = (
  error: Error | undefined,
  rows?: unknown[][],
  result?: {
    fields: { name: string; dataTypeID: number }[];
  }
) => void;
type ClientFixture = {
  connect: Mock<() => Promise<undefined>>;
  end: Mock<() => Promise<undefined>>;
  query: Mock<(input: string | QueryArrayConfig | Cursor) => unknown>;
  read: Mock<(count: number, done: BatchCallback) => void>;
  close: Mock<() => Promise<undefined>>;
};

function fixture(): ClientFixture &
  Readonly<{
    executor: PostgresWorkspaceSqlExecutor;
    resolveCredential: Mock<() => Promise<string>>;
    createClient: Mock<() => Client>;
  }> {
  const connect = vi.fn(async () => undefined);
  const end = vi.fn(async () => undefined);
  const close = vi.fn(async () => undefined);
  const read = vi.fn((_count: number, done: BatchCallback) =>
    done(
      undefined,
      [
        [1, 'first'],
        [2, null],
      ],
      {
        fields: [
          { name: 'same', dataTypeID: 23 },
          { name: 'same', dataTypeID: 25 },
        ],
      }
    )
  );
  const query = vi.fn((request: string | QueryArrayConfig | Cursor) =>
    request instanceof Cursor
      ? Object.assign(request, { read, close })
      : Promise.resolve({ fields: [], rows: [] })
  );
  const resolveCredential = vi.fn(async () => 'postgres://fixture');
  const createClient = vi.fn((): Client => Object.assign(new Client(), { connect, query, end }));
  const executor = new PostgresWorkspaceSqlExecutor({
    credentialResolver: { resolveCredential },
    createClient,
  });
  return { executor, connect, query, read, close, end, resolveCredential, createClient };
}

const input = {
  type: 'postgres' as const,
  credentialRef: 'postgres:warehouse',
  sql: 'select 1 as same, 2 as same',
  limit: 1,
};

describe('independent PostgreSQL worksheet transport', () => {
  it('uses a dedicated bounded read-only transaction and preserves duplicate column positions', async () => {
    const state = fixture();
    const outcome = await state.executor.execute(input);
    expect(outcome).toEqual({
      result: {
        columns: [
          { name: 'same', type: 'integer', nullable: true },
          { name: 'same', type: 'text', nullable: true },
        ],
        rows: [{ values: ['1', 'first'] }],
      },
      truncated: true,
    });
    expect(state.resolveCredential).toHaveBeenCalledWith('postgres:warehouse');
    expect(state.query).toHaveBeenCalledWith('begin transaction read only');
    expect(state.query).toHaveBeenCalledWith('set local statement_timeout = 3000');
    expect(state.query).toHaveBeenCalledWith(expect.any(Cursor));
    expect(state.query).toHaveBeenCalledWith(
      expect.objectContaining({ text: input.sql, values: [] })
    );
    expect(state.read).toHaveBeenCalledExactlyOnceWith(2, expect.any(Function));
    expect(state.close).toHaveBeenCalledOnce();
    expect(state.close.mock.invocationCallOrder[0]).toBeLessThan(
      state.query.mock.invocationCallOrder.at(-1)!
    );
    expect(state.query).toHaveBeenLastCalledWith('commit');
    expect(state.end).toHaveBeenCalledTimes(1);
  });

  it.each([
    'select $1 as value',
    'select (select $2::integer) as value',
    'with supplied as (select $1::integer as n) select n from supplied',
    'select 1 as value limit $1',
  ])('rejects user parameters before credential or provider IO: %s', async (sql) => {
    const state = fixture();
    await expect(state.executor.execute({ ...input, sql })).rejects.toMatchObject({
      failure: { code: 'sql_invalid' },
    });
    expect(state.resolveCredential).not.toHaveBeenCalled();
    expect(state.createClient).not.toHaveBeenCalled();
    expect(state.query).not.toHaveBeenCalled();
  });

  it('uses the admitted text and limit even if the request changes while parsing', async () => {
    const state = fixture();
    const request = { ...input };
    const pending = state.executor.execute(request);
    request.sql = 'select 3 as other';
    request.limit = 2000;
    request.credentialRef = 'postgres:other';
    const outcome = await pending;
    expect(state.resolveCredential).toHaveBeenCalledWith(input.credentialRef);
    expect(state.query).toHaveBeenCalledWith(
      expect.objectContaining({ text: input.sql, values: [] })
    );
    expect(state.read).toHaveBeenCalledExactlyOnceWith(2, expect.any(Function));
    expect(outcome.result.rows).toHaveLength(1);
    expect(outcome.truncated).toBe(true);
  });

  it('keeps a dollar-number literal and terminal comment independent of the portal count', async () => {
    const state = fixture();
    const sql = "select '$1' as marker -- literal";
    await state.executor.execute({ ...input, sql, limit: 17 });
    expect(state.read).toHaveBeenCalledExactlyOnceWith(18, expect.any(Function));
    expect(state.query).toHaveBeenCalledWith(expect.objectContaining({ text: sql, values: [] }));
  });

  it.each([
    'delete from orders',
    'select 1\u0000; select 2',
    'select 1; select 2',
    'with changed as (delete from orders returning *) select * from changed',
    'select * into copied_orders from orders',
    'select * from orders for update',
  ])('rejects non-read-only SQL before credential or connection IO: %s', async (sql) => {
    const state = fixture();
    await expect(state.executor.execute({ ...input, sql })).rejects.toMatchObject({
      failure: { code: 'sql_invalid' },
    });
    expect(state.resolveCredential).not.toHaveBeenCalled();
    expect(state.createClient).not.toHaveBeenCalled();
  });

  it('rejects unsupported providers and unavailable credentials explicitly', async () => {
    const state = fixture();
    await expect(state.executor.execute({ ...input, type: 'snowflake' })).rejects.toMatchObject({
      failure: { code: 'provider_unsupported' },
    });
    expect(state.resolveCredential).not.toHaveBeenCalled();
    state.resolveCredential.mockRejectedValue(new Error('postgres://secret@private'));
    await expect(state.executor.execute(input)).rejects.toMatchObject({
      failure: { code: 'connection_unavailable' },
    });
    expect(state.createClient).not.toHaveBeenCalled();
  });

  it('rolls back, closes and classifies a timeout without exposing driver secrets', async () => {
    const state = fixture();
    state.read.mockImplementation((_count, done) => {
      done(Object.assign(new Error('postgres://secret@private'), { code: '57014' }));
    });
    await expect(state.executor.execute(input)).rejects.toMatchObject({
      failure: { code: 'query_timeout', message: 'The SQL query timed out.' },
    });
    expect(state.query).toHaveBeenLastCalledWith('rollback');
    expect(state.close).toHaveBeenCalledOnce();
    expect(state.end).toHaveBeenCalledTimes(1);
  });

  it('discards the batch when the provider cannot close the portal', async () => {
    const state = fixture();
    state.close.mockRejectedValue(new Error('private provider details'));
    await expect(state.executor.execute(input)).rejects.toMatchObject({
      failure: {
        code: 'connection_unavailable',
        message: 'The warehouse connection was interrupted.',
      },
    });
    expect(state.query).toHaveBeenLastCalledWith('rollback');
    expect(state.end).toHaveBeenCalledOnce();
  });

  it('ends a stalled read session at the client deadline without committing', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const state = fixture();
      const started = new Promise<void>((resolve) => {
        state.read.mockImplementation(() => resolve());
      });
      const result = expect(state.executor.execute(input)).rejects.toMatchObject({
        failure: { code: 'query_timeout' },
      });
      await started;
      await vi.advanceTimersByTimeAsync(3000);
      await result;
      expect(state.query).not.toHaveBeenCalledWith('commit');
      expect(state.end).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes a failed connection and retains a safe connection outcome', async () => {
    const state = fixture();
    state.connect.mockRejectedValue(
      Object.assign(new Error('secret connection'), { code: 'ECONNREFUSED' })
    );
    await expect(state.executor.execute(input)).rejects.toMatchObject({
      failure: { code: 'connection_unavailable' },
    });
    expect(state.query).not.toHaveBeenCalled();
    expect(state.end).toHaveBeenCalledTimes(1);
  });
});
