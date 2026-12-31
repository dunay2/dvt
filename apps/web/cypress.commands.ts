/**
 * Owned concern: describe browser runtime commands and complete, disjoint shard partitions.
 * @baseline GH-3881: the existing evidence plan and runtime contracts retain their identities.
 * @decision Consume an admitted capability and specs; leave ownership and execution to their owners.
 * @consequence This module never reads Git or starts a process; invalid shard inputs still reject.
 */
import type { WebCypressCapability } from './cypress.catalog';

export type WebCypressCommand = Readonly<{
  capability: WebCypressCapability;
  command: string;
  env: Readonly<Record<string, string | undefined>>;
  specPaths: readonly string[];
}>;

export function buildBrowserCommand(
  capability: WebCypressCapability,
  specPaths: readonly string[]
): WebCypressCommand {
  const command =
    capability === 'controlled'
      ? `pnpm run test:e2e:native --browser chrome --spec ${specPaths.map((path) => path.slice('apps/web/'.length)).join(',')}`
      : `pnpm run test:e2e:selected-closure:live --spec ${specPaths.join(',')}`;
  return {
    capability,
    command,
    specPaths,
    env: {
      DVT_SELECTED_CLOSURE_CYPRESS_RUNTIME: 'native',
      DVT_SELECTED_CLOSURE_TEMPORAL_WORKER_RUNTIME:
        capability === 'controlled' ? undefined : capability,
    },
  };
}

export type WebCypressShard = Readonly<{ index: number; count: number }>;

/** Each resumable LIVE command owns a fresh provider and its complete cleanup. */
export function buildLocalLiveCommands(command: WebCypressCommand): WebCypressCommand[] {
  if (command.capability !== 'available') return [command];
  const count = Math.min(6, command.specPaths.length);
  if (count === 0) throw new Error('Cannot partition empty browser evidence.');
  return Array.from({ length: count }, (_, index) => {
    const shard = selectWebCypressShard(command, { count, index: index + 1 });
    if (!shard) throw new Error('Missing local LIVE browser group.');
    return shard;
  });
}

export function buildLocalControlledBrowserCommand(command: WebCypressCommand): WebCypressCommand {
  const indexes = [1, 2, 3];
  const batches = indexes.flatMap((index) => {
    const shard = selectWebCypressShard(command, { index, count: indexes.length });
    return shard == null
      ? []
      : [shard.specPaths.map((path) => path.slice('apps/web/'.length)).join(',')];
  });
  if (batches.length <= 1) return command;
  const args = batches.map((spec) => `--spec-batch ${spec}`).join(' ');
  return { ...command, command: `pnpm run test:e2e:native --browser chrome ${args}` };
}

function validateShard({ index, count }: WebCypressShard): void {
  const integer = [index, count].every(Number.isSafeInteger);
  const validRange = 1 <= index && index <= count;
  if (integer && validRange) return;
  throw new Error(
    'Browser shard requires positive safe integers with index no greater than count.'
  );
}

export function selectWebCypressShard(
  command: WebCypressCommand,
  shard?: WebCypressShard
): WebCypressCommand | undefined {
  if (shard === undefined) return command;
  validateShardedCommand(command);
  validateShard(shard);
  const { index, count } = shard;
  const specPaths = command.specPaths.filter((_, position) => position % count === index - 1);
  if (specPaths.length > 0) return buildBrowserCommand(command.capability, specPaths);
  if (command.capability === 'controlled') return undefined;
  throw new Error('Cannot execute an empty browser shard.');
}

function validateShardedCommand(command: WebCypressCommand): void {
  if (command.capability === 'unavailable')
    throw new Error('Browser shards require the controlled or available capability.');
  if (command.specPaths.length === 0) throw new Error('Cannot partition empty browser evidence.');
}
