/**
 * @file packages/@dvt/temporal-dbt-plugin/src/dbtCliArguments.ts
 * @ownedConcern Translate DBT plugin step metadata into DBT CLI arguments
 * @baseline ADR-0003: Execution Model
 * @baseline ADR-0014: Run-Driven Adapter Model
 * @decision Resolve DBT command arguments from the DBT plugin manifest
 * @consequence Step-kind command ownership stays in the DBT plugin boundary
 * @version 1.0.0
 */
import { resolveDbtCliSubcommand } from './dbtPluginManifest.js';

type DbtInvocation = Readonly<{
  stepKind: string;
  selector: string;
  profilesDir: string;
  targetProfile: string | undefined;
  dbtVariablesJson: string | undefined;
  captureEvents: boolean;
}>;

export function buildDbtCliArgs({
  stepKind,
  selector,
  targetProfile,
  profilesDir,
  dbtVariablesJson,
  captureEvents,
}: DbtInvocation): readonly string[] {
  const subcommand = resolveDbtCliSubcommand(stepKind);
  return [
    ...subcommand.split(' '),
    '--select',
    selector,
    ...(subcommand === 'build' ? ['--indirect-selection', 'empty'] : []),
    ...(typeof targetProfile === 'string' && targetProfile.trim().length > 0
      ? ['--target', targetProfile]
      : []),
    '--profiles-dir',
    profilesDir,
    ...(dbtVariablesJson === undefined
      ? []
      : [
          '--log-level',
          captureEvents ? 'info' : 'none',
          '--log-level-file',
          'none',
          '--no-print',
          '--vars',
          dbtVariablesJson,
        ]),
  ];
}
