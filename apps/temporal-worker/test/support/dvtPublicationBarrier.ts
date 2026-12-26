/** Observe the publishers waiting on a fixture relation without changing worker code. */
import type { Client } from 'pg';

import { waitForAsync } from './workerLifecycleBarriers.js';

type Barrier = Readonly<{
  sql: string;
  name: string;
  drop: () => Promise<unknown>;
  withReaders: <T>(
    expected: number,
    start: () => Promise<T>,
    blocked?: (value: T) => Promise<void>
  ) => Promise<T>;
}>;

export async function createPublicationBarrier(client: Client, name: string): Promise<Barrier> {
  if (!/^proof_\d+_\d+$/.test(name)) throw new Error('Invalid test relation');
  const relation = 'public."' + name + '"';
  await client.query('CREATE TABLE ' + relation + ' (order_id bigint, status text)');
  await client.query('INSERT INTO ' + relation + " VALUES (7, 'ready')");
  return {
    name,
    sql: 'SELECT order_id, status FROM ' + relation,
    drop: () => client.query('DROP TABLE ' + relation),
    async withReaders<T>(
      expected: number,
      start: () => Promise<T>,
      blocked?: (value: T) => Promise<void>
    ): Promise<T> {
      await client.query('BEGIN');
      try {
        await client.query('LOCK TABLE ' + relation + ' IN ACCESS EXCLUSIVE MODE');
        const result = await start();
        const readers = await waitForAsync(async () => {
          const { rows } = await client.query<{ count: number }>(
            `SELECT count(DISTINCT pid)::int AS count
              FROM pg_locks
              WHERE relation = $1::regclass AND mode = 'AccessShareLock' AND NOT granted
                AND pg_backend_pid() = ANY(pg_blocking_pids(pid))`,
            [relation]
          );
          const count = rows[0]!.count;
          return count >= expected ? count : false;
        }, 20_000);
        if (readers !== expected)
          throw new Error('Unexpected number of waiting publishers: ' + readers);
        await blocked?.(result);
        return result;
      } finally {
        await client.query('ROLLBACK');
      }
    },
  };
}
