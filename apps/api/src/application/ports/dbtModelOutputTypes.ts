/** Exact type evidence for the output of one compiled, authorized dbt Model. */
import type { WarehouseConnectionProbeTarget } from './warehouseSourceImport.js';

export type DbtModelOutputTarget = Pick<
  WarehouseConnectionProbeTarget,
  'database' | 'credentialRef'
>;
export type DbtModelOutputTypes = ReadonlyMap<string, string>;

export interface IDbtModelOutputTypes {
  describe(target: DbtModelOutputTarget, compiledSql: string): Promise<DbtModelOutputTypes>;
}
