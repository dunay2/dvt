/** Owned concern: project dbt import interaction state into presentation-only values. */
import type {
  DbtProjectImportDiagnostic,
  DbtProjectPackagesReceipt,
  DbtProjectImportResult,
  DbtProjectImportValidationReport,
} from '@dvt/contracts';

import { isDbtPythonFile } from '@dvt/contracts';

import type { DbtProjectImportProblem } from '../../ports/dbtProjectImport';

export type DbtProjectImportPhase =
  | 'idle'
  | 'installing'
  | 'installed'
  | 'validating'
  | 'accepted'
  | 'rejected'
  | 'importing'
  | 'imported'
  | 'failed';

export type DbtProjectImportInteractionState = Readonly<{
  phase: DbtProjectImportPhase;
  projectRoot: string;
  canvasId: string;
  report: DbtProjectImportValidationReport | null;
  result: DbtProjectImportResult | null;
  problem: DbtProjectImportProblem | null;
  installation?: DbtProjectPackagesReceipt;
}>;

type PresentationTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

function formatByteCount(byteCount: number): string {
  if (byteCount < 1024) {
    return `${byteCount} B`;
  }

  const units = ['KiB', 'MiB', 'GiB', 'TiB'] as const;
  let value = byteCount / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 10 ? 1 : 2).replace(/\.0+$|(?<=\.[0-9])0$/, '')} ${units[unitIndex]}`;
}

type Status = Readonly<{ busy: boolean; tone: PresentationTone }>;

const byPhase: Readonly<Record<DbtProjectImportPhase, Status>> = {
  idle: { tone: 'neutral', busy: false },
  installing: { tone: 'info', busy: true },
  installed: { tone: 'success', busy: false },
  validating: { tone: 'info', busy: true },
  accepted: { tone: 'success', busy: false },
  rejected: { tone: 'danger', busy: false },
  importing: { tone: 'info', busy: true },
  imported: { tone: 'success', busy: false },
  failed: { tone: 'danger', busy: false },
};

function pythonRemedy(unsupported: boolean, path: string | undefined) {
  return unsupported && isDbtPythonFile(path)
    ? { copyKey: 'pythonImportUnsupported' as const }
    : {};
}

const decisionLabels = {
  included: 'Included',
  'excluded-runtime-artifact': 'Excluded',
  rejected: 'Rejected',
} as const;

function presentInventory(report: DbtProjectImportValidationReport | null) {
  if (report === null) return null;
  const unsupported = new Set(
    report.diagnostics
      .filter(({ code }) => code === 'dbt_project_file_unsupported')
      .map(({ path }) => path)
  );
  return {
    fileCount: report.inventory.fileCount,
    includedFileCount: report.inventory.includedFileCount,
    excludedFileCount: report.inventory.excludedFileCount,
    totalBytesLabel: formatByteCount(report.inventory.totalBytes),
    files: report.inventory.files.map((file) => ({
      path: file.path,
      classification: file.classification,
      byteSizeLabel: formatByteCount(file.byteSize),
      decisionLabel: decisionLabels[file.decision],
      ...pythonRemedy(file.decision === 'rejected' && unsupported.has(file.path), file.path),
      reason: file.decision === 'included' ? null : file.reason,
    })),
  };
}

function actionsFor(state: DbtProjectImportInteractionState, busy: boolean) {
  const canInstall = !busy && state.phase !== 'imported' && state.projectRoot.trim().length > 0;
  const canValidate = canInstall && state.canvasId.trim().length > 0;
  const ready = state.phase === 'accepted' || state.phase === 'failed';
  return {
    canInstall,
    canValidate,
    canImport: canValidate && ready && state.report?.status === 'accepted',
  };
}

function presentDiagnostic(diagnostic: DbtProjectImportDiagnostic) {
  const locationParts = [
    diagnostic.path,
    diagnostic.line == null ? null : `line ${diagnostic.line}`,
    diagnostic.column == null ? null : `column ${diagnostic.column}`,
  ].filter((part): part is string => part != null);

  return {
    code: diagnostic.code,
    ...pythonRemedy(diagnostic.code === 'dbt_project_file_unsupported', diagnostic.path),
    severity: diagnostic.severity,
    message: diagnostic.message,
    location: locationParts.length === 0 ? null : locationParts.join(', '),
  } as const;
}

export function buildDbtProjectImportPresentationModel(state: DbtProjectImportInteractionState) {
  const report = state.report;
  const status = byPhase[state.phase];
  return {
    phase: state.phase,
    projectRoot: state.projectRoot,
    canvasId: state.canvasId,
    status,
    installation: state.installation,
    ...actionsFor(state, status.busy),
    project:
      report == null
        ? null
        : {
            name: report.projectName ?? 'Not reported',
            adapter: report.adapterType ?? 'Not reported',
          },
    inventory: presentInventory(report),
    diagnostics: report?.diagnostics.map(presentDiagnostic) ?? [],
    problem: state.problem,
    receipt:
      state.result == null
        ? null
        : {
            canvasId: state.result.authorityBinding.canvasId,
            projectRoot: state.result.projectRevision.projectRoot,
            projectedResourceCount: state.result.projectedResourceCount,
            revision: state.result.projectRevision.contentSetSha256.slice(0, 12),
          },
  } as const;
}

export type DbtProjectImportPresentationModel = ReturnType<
  typeof buildDbtProjectImportPresentationModel
>;
