/** Select execution from an already admitted Web evidence plan. */
import { selectWebCypressLocalReadiness, selectWebCypressShard } from '../cypress.changed';
import { buildLocalControlledBrowserCommand, type WebCypressCommand } from '../cypress.commands';
import type { WebVitestChangedSuitePlan } from '../vitest/changedPlan';
import type { WebVitestChangedCommandPlanEntry } from '../vitest/commands';

import type { parseChangedSuiteArgs } from './changed-suite-args';
import {
  orderWebVitestExecution,
  selectWebVitestExecutionPartition,
} from './vitest-execution-partitions';

type ChangedWebExecution = Readonly<{
  args: ReturnType<typeof parseChangedSuiteArgs>;
  plan: WebVitestChangedSuitePlan;
  changedFiles: readonly string[];
}>;

function useCompleteLocalEvidence(input: ChangedWebExecution): boolean {
  const { args, plan } = input;
  if (args.phase !== 'push-readiness') return false;
  return (
    args.full || plan.catalogAdditions === null || !['win32', 'linux'].includes(process.platform)
  );
}

function selectBrowserCommand(
  entry: WebCypressCommand,
  phase: ChangedWebExecution['args']['phase'],
  { args, plan, changedFiles }: ChangedWebExecution
): WebCypressCommand | undefined {
  if (phase === 'all' && entry.capability === 'controlled')
    return buildLocalControlledBrowserCommand(entry);
  if (phase === 'push-readiness')
    return selectWebCypressLocalReadiness(
      entry,
      process.platform,
      changedFiles,
      plan.catalogAdditions ?? []
    );
  return selectWebCypressShard(entry, args.browserShard);
}

export function selectChangedWebExecution(input: ChangedWebExecution): Readonly<{
  vitestCommands: readonly WebVitestChangedCommandPlanEntry[];
  browserCommands: readonly WebCypressCommand[];
}> {
  const { args, plan } = input;
  const phase = useCompleteLocalEvidence(input) ? 'all' : args.phase;
  const vitestCommands =
    phase === 'browser'
      ? []
      : orderWebVitestExecution(
          selectWebVitestExecutionPartition(plan.commandPlan, args.vitestGroup)
        );
  const browserCommands =
    phase === 'vitest'
      ? []
      : plan.browserCommands
          .filter(
            (entry) =>
              args.browserCapability === undefined || entry.capability === args.browserCapability
          )
          .map((entry) => selectBrowserCommand(entry, phase, input))
          .filter((entry) => entry !== undefined);
  return { vitestCommands, browserCommands };
}
