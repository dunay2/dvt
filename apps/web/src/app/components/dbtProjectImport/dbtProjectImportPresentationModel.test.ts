import {
  DbtProjectImportResultSchema,
  DbtProjectImportValidationReportSchema,
} from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { resolveDbtProjectImportCopy } from './dbtProjectImportCopy';
import { buildDbtProjectImportPresentationModel } from './dbtProjectImportPresentationModel';

const ACCEPTED_REPORT = DbtProjectImportValidationReportSchema.parse({
  schemaVersion: 'dbt-project-import-validation-report.v1',
  status: 'accepted',
  projectRoot: 'analytics',
  projectName: 'warehouse_analytics',
  adapterType: 'postgres',
  inventory: {
    fileCount: 2,
    totalBytes: 2304,
    includedFileCount: 1,
    excludedFileCount: 1,
    files: [
      {
        path: 'analytics/dbt_project.yml',
        classification: 'project-config',
        byteSize: 256,
        decision: 'included',
      },
      {
        path: 'analytics/target/manifest.json',
        classification: 'runtime-artifact',
        byteSize: 2048,
        decision: 'excluded-runtime-artifact',
        reason: 'Generated runtime artifact.',
      },
    ],
  },
  diagnostics: [
    {
      code: 'dbt_adapter_unavailable',
      severity: 'warning',
      message: 'The adapter is not available for execution yet.',
    },
  ],
  sourceTableDeclarations: [],
  receipt: {
    schemaVersion: 'dbt-project-import-validation-receipt.v1',
    projectRoot: 'analytics',
    contentSetSha256: '1'.repeat(64),
    analysisSha256: '2'.repeat(64),
    validationSha256: '3'.repeat(64),
    policyVersion: 'dbt-project-import-policy.v1',
    validatedAt: '2026-07-15T10:00:00.000Z',
  },
});

const IMPORT_RESULT = DbtProjectImportResultSchema.parse({
  schemaVersion: 'dbt-project-import-result.v1',
  success: true,
  idempotencyKey: 'dbt-project-import:warehouse-analytics:1',
  authorityBinding: {
    schemaVersion: 'canvas-authoring-authority-binding.v1',
    canvasId: 'warehouse-analytics',
    authority: { kind: 'dbt-project-files', projectRoot: 'analytics' },
  },
  projectRevision: {
    projectRoot: 'analytics',
    contentSetSha256: '1'.repeat(64),
    analyzedAt: '2026-07-15T10:00:01.000Z',
    analyzerVersion: 'dbt-cli-v1',
  },
  analysisSha256: '2'.repeat(64),
  projectedResourceCount: 12,
  importedAt: '2026-07-15T10:00:02.000Z',
});

describe('dbt project import presentation model', () => {
  it('blocks validation and import until the required identity is present', () => {
    const model = buildDbtProjectImportPresentationModel({
      phase: 'idle',
      projectRoot: '',
      canvasId: '',
      report: null,
      result: null,
      problem: null,
    });

    expect(model.canValidate).toBe(false);
    expect(model.canImport).toBe(false);
    expect(model.inventory).toBeNull();
    expect(resolveDbtProjectImportCopy('en').statusByPhase[model.phase]).toBe('Not validated');
    expect(model.status).toEqual({ tone: 'neutral', busy: false });
  });

  it('presents accepted inventory, exclusions, diagnostics, and import readiness', () => {
    const model = buildDbtProjectImportPresentationModel({
      phase: 'accepted',
      projectRoot: 'analytics',
      canvasId: 'warehouse-analytics',
      report: ACCEPTED_REPORT,
      result: null,
      problem: null,
    });

    expect(model.canValidate).toBe(true);
    expect(model.canImport).toBe(true);
    expect(resolveDbtProjectImportCopy('en').statusByPhase[model.phase]).toBe('Ready to import');
    expect(model.status).toEqual({ tone: 'success', busy: false });
    expect(model.project).toEqual({
      name: 'warehouse_analytics',
      adapter: 'postgres',
    });
    expect(model.inventory).toMatchObject({
      fileCount: 2,
      includedFileCount: 1,
      excludedFileCount: 1,
      totalBytesLabel: '2.25 KiB',
    });
    expect(model.inventory?.files[1]).toMatchObject({
      path: 'analytics/target/manifest.json',
      decisionLabel: 'Excluded',
      reason: 'Generated runtime artifact.',
    });
    expect(model.diagnostics).toEqual([
      expect.objectContaining({
        severity: 'warning',
        message: 'The adapter is not available for execution yet.',
      }),
    ]);
  });

  it('offers the Python remedy only for unsupported files, never for secret or binary input', () => {
    const diagnostic = {
      severity: 'error',
      message: 'unsupported',
      path: 'analytics/models/score.PY',
    };
    const report = DbtProjectImportValidationReportSchema.parse({
      schemaVersion: 'dbt-project-import-validation-report.v1',
      status: 'rejected',
      projectRoot: 'analytics',
      inventory: {
        ...ACCEPTED_REPORT.inventory,
        files: [
          ACCEPTED_REPORT.inventory.files[0],
          {
            ...ACCEPTED_REPORT.inventory.files[1],
            classification: 'unsupported',
            decision: 'rejected',
            path: diagnostic.path,
          },
        ],
      },
      diagnostics: [
        { ...diagnostic, code: 'dbt_project_file_unsupported' },
        { ...diagnostic, code: 'dbt_project_secret_material' },
        { ...diagnostic, code: 'dbt_project_binary_file' },
        { ...diagnostic, code: 'dbt_project_file_unsupported', path: 'analytics/data.py.json' },
      ],
    });
    const model = buildDbtProjectImportPresentationModel({
      phase: 'rejected',
      projectRoot: 'analytics',
      canvasId: 'warehouse-analytics',
      report,
      result: null,
      problem: null,
    });
    expect(model.canImport).toBe(false);
    expect(model.diagnostics.map(({ copyKey }) => copyKey)).toEqual([
      'pythonImportUnsupported',
      undefined,
      undefined,
      undefined,
    ]);
    expect(model.diagnostics[0]?.location).toBe(diagnostic.path);
    expect(model.inventory?.files[1]).toMatchObject({
      copyKey: 'pythonImportUnsupported',
      decisionLabel: 'Rejected',
    });
    expect(resolveDbtProjectImportCopy('es').pythonImportUnsupported).toMatch(/Python.*SQL/);
    expect(resolveDbtProjectImportCopy('en').pythonImportUnsupported).toMatch(/Python.*SQL/);
  });

  it('keeps the symlink diagnostic in both the inventory and the list for a Python-looking path', () => {
    const path = 'analytics/models/link.py';
    const reason = 'Symbolic links are not accepted in imported dbt projects.';
    const report = DbtProjectImportValidationReportSchema.parse({
      schemaVersion: 'dbt-project-import-validation-report.v1',
      status: 'rejected',
      projectRoot: 'analytics',
      inventory: {
        ...ACCEPTED_REPORT.inventory,
        totalBytes: 256,
        files: [
          ACCEPTED_REPORT.inventory.files[0],
          { path, classification: 'unsupported', decision: 'rejected', byteSize: 0, reason },
        ],
      },
      diagnostics: [
        { path, code: 'dbt_project_symlink_unsupported', severity: 'error', message: reason },
      ],
    });
    const model = buildDbtProjectImportPresentationModel({
      phase: 'rejected',
      projectRoot: 'analytics',
      canvasId: 'warehouse-analytics',
      report,
      result: null,
      problem: null,
    });
    expect(model.diagnostics[0]?.copyKey).toBeUndefined();
    expect(model.inventory?.files[1]?.copyKey).toBeUndefined();
    expect(model.inventory?.files[1]?.reason).toBe(reason);
  });

  it('keeps rejected and in-flight states non-importable', () => {
    const rejected = DbtProjectImportValidationReportSchema.parse({
      schemaVersion: 'dbt-project-import-validation-report.v1',
      status: 'rejected',
      projectRoot: ACCEPTED_REPORT.projectRoot,
      projectName: ACCEPTED_REPORT.projectName,
      adapterType: ACCEPTED_REPORT.adapterType,
      inventory: ACCEPTED_REPORT.inventory,
      diagnostics: [
        {
          code: 'dbt_project_invalid',
          severity: 'error',
          message: 'dbt_project.yml is invalid.',
          path: 'analytics/dbt_project.yml',
          line: 4,
        },
      ],
    });

    expect(
      buildDbtProjectImportPresentationModel({
        phase: 'rejected',
        projectRoot: 'analytics',
        canvasId: 'warehouse-analytics',
        report: rejected,
        result: null,
        problem: null,
      }).canImport
    ).toBe(false);
    expect(
      buildDbtProjectImportPresentationModel({
        phase: 'importing',
        projectRoot: 'analytics',
        canvasId: 'warehouse-analytics',
        report: ACCEPTED_REPORT,
        result: null,
        problem: null,
      }).canImport
    ).toBe(false);
  });

  it('allows an idempotent retry after an accepted import attempt fails', () => {
    const model = buildDbtProjectImportPresentationModel({
      phase: 'failed',
      projectRoot: 'analytics',
      canvasId: 'warehouse-analytics',
      report: ACCEPTED_REPORT,
      result: null,
      problem: 'network',
    });

    expect(model.canImport).toBe(true);
    expect(model.canValidate).toBe(true);
  });

  it('presents the server receipt instead of synthesizing import success', () => {
    const model = buildDbtProjectImportPresentationModel({
      phase: 'imported',
      projectRoot: 'analytics',
      canvasId: 'warehouse-analytics',
      report: ACCEPTED_REPORT,
      result: IMPORT_RESULT,
      problem: null,
    });

    expect(resolveDbtProjectImportCopy('en').statusByPhase[model.phase]).toBe('Imported');
    expect(model.status).toEqual({ tone: 'success', busy: false });
    expect(model.canValidate).toBe(false);
    expect(model.canImport).toBe(false);
    expect(model.receipt).toEqual({
      canvasId: 'warehouse-analytics',
      projectRoot: 'analytics',
      projectedResourceCount: 12,
      revision: '111111111111',
    });
  });
});
