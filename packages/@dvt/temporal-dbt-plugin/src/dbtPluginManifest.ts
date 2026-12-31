/**
 * @file packages/@dvt/temporal-dbt-plugin/src/dbtPluginManifest.ts
 * @ownedConcern Declare the Temporal DBT plugin manifest and its step-kind to CLI-command map
 * @baseline ADR-0003: Execution Model
 * @decision Keep DBT plan-step support in one plugin-owned manifest instead of scattered allowlists
 * @consequence DBT can evolve like SQL or future plugins without changing Temporal core dispatch
 * @version 1.0.0
 */
import type { DbtFileStepKind } from '@dvt/contracts';

export const DBT_PLUGIN_ID = 'dbt' as const;

const DBT_CLI_SUBCOMMAND_BY_STEP_KIND = {
  DBT_MODEL: 'run',
  DBT_TEST: 'test',
  DBT_SNAPSHOT: 'snapshot',
  DBT_SEED: 'seed',
  DBT_BUILD: 'build',
  DBT_SOURCE_FRESHNESS: 'source freshness',
  DBT_DOCS: 'docs generate',
} as const satisfies Record<DbtFileStepKind, string>;

export type TemporalDbtPluginExecutableStepKind = keyof typeof DBT_CLI_SUBCOMMAND_BY_STEP_KIND;
export type DbtCliSubcommand =
  (typeof DBT_CLI_SUBCOMMAND_BY_STEP_KIND)[TemporalDbtPluginExecutableStepKind];
export const TEMPORAL_DBT_PLUGIN_EXECUTABLE_STEP_KINDS = Object.freeze(
  Object.keys(DBT_CLI_SUBCOMMAND_BY_STEP_KIND) as TemporalDbtPluginExecutableStepKind[]
);

export function resolveDbtCliSubcommand(stepKind: string): DbtCliSubcommand {
  if (!Object.hasOwn(DBT_CLI_SUBCOMMAND_BY_STEP_KIND, stepKind)) {
    throw new Error(`DBT_CLI_STEP_KIND_UNSUPPORTED:${stepKind}`);
  }
  return DBT_CLI_SUBCOMMAND_BY_STEP_KIND[stepKind as TemporalDbtPluginExecutableStepKind];
}
