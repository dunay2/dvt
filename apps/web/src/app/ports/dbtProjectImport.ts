/** Owned concern: expose protected dbt project validation and import to Web orchestration. */
import type {
  DbtProjectImportCommand,
  DbtProjectImportResult,
  InstallDbtProjectPackagesCommand,
  DbtProjectPackagesReceipt,
  DbtProjectImportValidationReport,
  ValidateDbtProjectImportRequest,
} from '@dvt/contracts';

export type DbtProjectImportProblem =
  | 'identity'
  | 'rejected'
  | 'stale'
  | 'occupied'
  | 'bound'
  | 'mismatch'
  | 'projection'
  | 'inProgress'
  | 'invalidPackage'
  | 'notApproved'
  | 'filesChanged'
  | 'installerUnavailable'
  | 'unauthorized'
  | 'forbidden'
  | 'network'
  | 'unknown';
export class DbtProjectImportFailure extends Error {
  public constructor(readonly problem: DbtProjectImportProblem) {
    super(problem);
    this.name = 'DbtProjectImportFailure';
  }
}
export interface IDbtProjectImportPort {
  installPackages(command: InstallDbtProjectPackagesCommand): Promise<DbtProjectPackagesReceipt>;
  validateProject(
    request: ValidateDbtProjectImportRequest
  ): Promise<DbtProjectImportValidationReport>;
  importProject(command: DbtProjectImportCommand): Promise<DbtProjectImportResult>;
}
