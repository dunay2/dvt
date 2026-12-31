import { describe, expect, it, vi } from 'vitest';

import { WorkspacePostgresTransformSqlValidator } from '../../../src/infrastructure/warehouseSourceImport/WorkspacePostgresTransformSqlValidator.js';

function buildClient(query: ReturnType<typeof vi.fn>): {
  connect: ReturnType<typeof vi.fn>;
  query: ReturnType<typeof vi.fn>;
  end: ReturnType<typeof vi.fn>;
} {
  return {
    connect: vi.fn().mockResolvedValue(undefined),
    query,
    end: vi.fn().mockResolvedValue(undefined),
  };
}

describe('WorkspacePostgresTransformSqlValidator', () => {
  it('plans valid SQL in a read-only transaction and always rolls it back', async () => {
    const client = buildClient(vi.fn().mockResolvedValue({ rows: [] }));
    const clientFactory = vi.fn().mockReturnValue(client);
    const validator = new WorkspacePostgresTransformSqlValidator({
      credentialResolver: { resolveCredential: vi.fn().mockResolvedValue('postgresql://resolved') },
      clientFactory,
    });

    await expect(
      validator.validate({
        credentialRef: 'postgres:warehouse-a',
        sql: 'select * from public.source_1',
      })
    ).resolves.toEqual({ status: 'valid' });

    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual([
      'begin transaction read only',
      "set local statement_timeout = '3000ms'",
      'explain (format json) select * from public.source_1',
      'rollback',
    ]);
    expect(clientFactory).toHaveBeenCalledWith({
      connectionString: 'postgresql://resolved',
      connectionTimeoutMillis: 3000,
      query_timeout: 3000,
    });
    expect(client.end).toHaveBeenCalledTimes(1);
  });

  it.each(['sales', 'hidden', 'untrusted-name'])(
    'includes only known public names in original plan for %s',
    async (name) => {
      const context = {
        database: 'proof',
        version: '160002',
        observed_at: new Date(),
        random_page_cost: 4,
        seq_page_cost: 1,
      };
      const plan = {
        'Node Type': 'Seq Scan',
        'Plan Rows': 1,
        'Total Cost': 2,
        'Relation Name': name,
        Filter: 'private filter',
      };
      const query = vi.fn(async (sql: string) => {
        if (sql.includes('server_version_num')) return { rows: [context] };
        if (sql.startsWith('explain')) return { rows: [{ 'QUERY PLAN': [{ Plan: plan }] }] };
        return { rows: [] };
      });
      const validator = new WorkspacePostgresTransformSqlValidator({
        credentialResolver: { resolveCredential: async () => 'postgresql://resolved' },
        clientFactory: vi.fn().mockReturnValue(buildClient(query)),
      });
      const target = {
        sql: 'SELECT  1',
        credentialRef: 'binding',
        plan: { database: 'proof', sources: ['sales', 'untrusted-name'] },
      };
      const result = await validator.validate(target);
      expect(result).toMatchObject({
        status: 'valid',
        observation: { original: { operators: [{ kind: 'Seq Scan' }] } },
      });
      const json = JSON.stringify(result);
      expect(json).not.toContain('private');
      expect(json.includes(name)).toBe(name === 'sales');
      expect(json).not.toContain('readable');
      expect(query).toHaveBeenLastCalledWith('rollback');
      context.database = 'wrong';
      await expect(validator.validate(target)).resolves.toMatchObject({ status: 'unavailable' });
      expect(query.mock.calls.filter(([sql]) => sql.startsWith('explain'))).toEqual([
        ['explain (format json) SELECT  1'],
      ]);
    }
  );

  it.each(['rejection', 'unsupported', 'oversized'])(
    'discards the entire pair on %s and rolls back',
    async (cause) => {
      const node = {
        'Node Type': 'Seq Scan',
        'Plan Rows': 1,
        'Total Cost': 2,
        Filter: 'private filter',
      };
      const original = { rows: [{ 'QUERY PLAN': [{ Plan: node }] }] };
      const query = vi
        .fn()
        .mockResolvedValue({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            { version: '160002', observed_at: new Date(), random_page_cost: 4, seq_page_cost: 1 },
          ],
        })
        .mockResolvedValueOnce(original);
      if (cause === 'rejection') query.mockRejectedValueOnce(new Error('private credential'));
      else
        query.mockResolvedValueOnce({
          rows: [
            {
              'QUERY PLAN': [
                {
                  Plan:
                    cause === 'unsupported'
                      ? { ...node, 'Node Type': 'private' }
                      : { ...node, Plans: Array(128).fill(node) },
                },
              ],
            },
          ],
        });
      const client = buildClient(query);
      const validator = new WorkspacePostgresTransformSqlValidator({
        credentialResolver: { resolveCredential: async () => 'postgresql://resolved' },
        clientFactory: vi.fn().mockReturnValue(client),
      });
      const result = await validator.validate({
        credentialRef: 'binding',
        sql: 'SELECT  1',
        comparisonSql: 'SELECT 1',
      });
      expect(result.status).toBe('unavailable');
      expect(JSON.stringify(result)).not.toContain('private');
      expect(result).not.toHaveProperty('observation');
      expect(query.mock.calls.map(([sql]) => sql)).toEqual([
        'begin transaction isolation level repeatable read read only',
        "set local statement_timeout = '3000ms'",
        expect.stringContaining('server_version_num'),
        'explain (format json) SELECT  1',
        'explain (format json) SELECT 1',
        'rollback',
      ]);
      expect(client.end).toHaveBeenCalledOnce();
    }
  );

  it('returns a positioned PostgreSQL column diagnostic and rolls back', async () => {
    const postgresError = Object.assign(new Error('column "missing" does not exist'), {
      code: '42703',
      position: String('explain (format json) '.length + 8),
    });
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(postgresError)
      .mockResolvedValueOnce({ rows: [] });
    const client = buildClient(query);
    const validator = new WorkspacePostgresTransformSqlValidator({
      credentialResolver: { resolveCredential: vi.fn().mockResolvedValue('postgresql://resolved') },
      clientFactory: vi.fn().mockReturnValue(client),
    });

    await expect(
      validator.validate({ credentialRef: 'postgres:warehouse-a', sql: 'select missing' })
    ).resolves.toMatchObject({
      status: 'invalid',
      diagnostics: [{ code: 'undefined_column', source: 'postgres', startOffset: 7 }],
    });
    expect(client.query).toHaveBeenLastCalledWith('rollback');
    expect(client.end).toHaveBeenCalledTimes(1);
  });

  it('distinguishes an unavailable connection from invalid SQL', async () => {
    const client = buildClient(vi.fn());
    client.connect.mockRejectedValue(
      Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })
    );
    const validator = new WorkspacePostgresTransformSqlValidator({
      credentialResolver: { resolveCredential: vi.fn().mockResolvedValue('postgresql://resolved') },
      clientFactory: vi.fn().mockReturnValue(client),
    });

    await expect(
      validator.validate({ credentialRef: 'postgres:warehouse-a', sql: 'select 1' })
    ).resolves.toEqual({
      status: 'unavailable',
      diagnostics: [
        {
          code: 'connection_unavailable',
          source: 'connection',
          message: 'The governed PostgreSQL connection is unavailable.',
        },
      ],
    });
    expect(client.query).not.toHaveBeenCalled();
    expect(client.end).toHaveBeenCalledTimes(1);
  });
});
