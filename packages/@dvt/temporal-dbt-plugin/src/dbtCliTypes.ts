/**
 * @file packages/@dvt/temporal-dbt-plugin/src/dbtCliTypes.ts
 * @ownedConcern Share DBT CLI runner helper contracts inside the DBT plugin boundary
 * @baseline ADR-0003: Execution Model
 * @baseline ADR-0014: Run-Driven Adapter Model
 * @decision Keep DBT CLI helper contracts plugin-local instead of leaking them into core dispatch
 * @consequence The DBT runner can be decomposed without creating new Temporal core dependencies
 * @version 1.0.0
 */
import type { DbtPluginExecutionInput } from './dbtPluginTypes.js';

export interface MaterializedDbtProject {
  readonly projectDir: string;
  cleanup(): Promise<void>;
}

export interface MaterializedDbtRuntimeProfile {
  readonly profilesDir: string;
  cleanup(): Promise<void>;
}

export type DbtProjectMaterializer = (
  input: DbtPluginExecutionInput
) => Promise<MaterializedDbtProject>;

export type DbtRuntimeProfileMaterializer = (
  input: DbtPluginExecutionInput
) => Promise<MaterializedDbtRuntimeProfile>;

export interface DbtCliCommandOptions {
  readonly diagnostics?: import('./diagnostics/DbtDiagnosticCapture.js').DbtDiagnosticCapture;
  readonly cwd: string;
  readonly expectedUniqueId?: string;
  readonly signal?: globalThis.AbortSignal;
  readonly env?: Readonly<Record<string, string>>;
}

export interface DbtCliCommandOutput {
  readonly stdout: string;
  readonly stderr: string;
}

export type DbtCliCommandRunner = (
  dbtBin: string,
  args: readonly string[],
  options: DbtCliCommandOptions
) => Promise<DbtCliCommandOutput>;

export type DbtCommandEnvironmentResolver = (
  input: DbtPluginExecutionInput
) => Readonly<Record<string, string>>;
