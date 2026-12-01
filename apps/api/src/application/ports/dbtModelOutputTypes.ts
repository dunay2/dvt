/** Exact type evidence for the output of one compiled, authorized dbt Model. */
import type { WarehouseConnectionProbeTarget } from './warehouseSourceImport.js';

export type DbtModelOutputTarget = Pick<
  WarehouseConnectionProbeTarget,
  'database' | 'credentialRef'
>;
export type DecimalOutput = Readonly<{ precision: number; scale: number }>;
export type DbtDecimalOutputs = ReadonlyMap<string, DecimalOutput>;

export interface IDbtModelOutputTypes {
  describe(target: DbtModelOutputTarget, compiledSql: string): Promise<DbtDecimalOutputs>;
}
