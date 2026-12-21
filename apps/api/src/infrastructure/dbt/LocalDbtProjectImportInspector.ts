/** Owned concern: validate project identity and assemble the scoped import report. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  DbtProjectImportInventorySchema,
  type DbtProjectImportDiagnostic,
  type DbtProjectImportFile,
} from '@dvt/contracts';
import { load as loadYaml } from 'js-yaml';

import type {
  DbtProjectImportInspection,
  IDbtProjectImportInspectorPort,
  InspectDbtProjectImportInput,
} from '../../application/ports/dbtProjectImport.js';

import { scanDbtImport, workspacePath, type DbtImportLimits } from './dbtProjectImportScan.js';
import { evaluateDbtProjectPathPolicy } from './dbtProjectPathPolicy.js';
import {
  DbtProjectBoundaryError,
  resolveDbtProjectDirectory,
} from './dbtProjectWorkspaceBoundary.js';

type Options = Readonly<{ workspaceFilesRoot: string }> & Partial<DbtImportLimits>;

export class LocalDbtProjectImportInspector implements IDbtProjectImportInspectorPort {
  private readonly workspaceFilesRoot: string;
  private readonly limits: DbtImportLimits;

  public constructor(options: Options) {
    this.workspaceFilesRoot = path.resolve(options.workspaceFilesRoot);
    this.limits = {
      maxProjectFiles: options.maxProjectFiles ?? 10_000,
      maxInspectedFiles: options.maxInspectedFiles ?? 100_000,
      maxProjectBytes: options.maxProjectBytes ?? 50_000_000,
      maxProjectDirectories: options.maxProjectDirectories ?? 5_000,
      maxProjectDepth: options.maxProjectDepth ?? 64,
    };
  }

  public async inspect(input: InspectDbtProjectImportInput): Promise<DbtProjectImportInspection> {
    let projectDirectory: string;
    try {
      projectDirectory = await resolveDbtProjectDirectory({
        workspaceFilesRoot: this.workspaceFilesRoot,
        ...input,
      });
    } catch (error) {
      const diagnostic = boundaryDiagnostic(input.projectRoot, error);
      return {
        projectRoot: input.projectRoot,
        inventory: emptyInventory(),
        diagnostics: [diagnostic],
      };
    }

    const configContent = await readFile(path.join(projectDirectory, 'dbt_project.yml'), 'utf8');
    const state = await scanDbtImport({
      projectRoot: input.projectRoot,
      directory: projectDirectory,
      configContent,
      limits: this.limits,
    });
    const configPath = workspacePath(input.projectRoot, 'dbt_project.yml');
    const configEntry = state.files.find((file) => file.path === configPath);
    const projectName =
      configEntry?.decision === 'included'
        ? inspectProjectConfig(configPath, configContent, state.diagnostics)
        : undefined;
    state.files.sort((left, right) => left.path.localeCompare(right.path));
    state.diagnostics.sort((left, right) =>
      `${left.path ?? ''}:${left.code}`.localeCompare(`${right.path ?? ''}:${right.code}`)
    );
    return {
      projectRoot: input.projectRoot,
      ...(projectName === undefined ? {} : { projectName }),
      inventory: DbtProjectImportInventorySchema.parse(buildInventory(state.files)),
      diagnostics: state.diagnostics,
    };
  }
}

function inspectProjectConfig(
  configPath: string,
  configContent: string,
  diagnostics: DbtProjectImportDiagnostic[]
) {
  const pathPolicy = evaluateDbtProjectPathPolicy(configContent);
  if (!pathPolicy.ok) {
    diagnostics.push({
      code: 'dbt_project_path_unsafe',
      severity: 'error',
      message: 'dbt_project.yml contains a path that cannot be proven project-contained.',
      path: configPath,
    });
  }
  const projectName = readProjectName(configContent);
  if (projectName === undefined) {
    diagnostics.push({
      code: 'dbt_project_invalid',
      severity: 'error',
      message: 'dbt_project.yml must define a non-empty project name.',
      path: configPath,
    });
  }
  return projectName;
}

function boundaryDiagnostic(projectRoot: string, error: unknown): DbtProjectImportDiagnostic {
  const reason = error instanceof DbtProjectBoundaryError ? error.reason : 'not_found';
  if (reason === 'symlink_unsupported') {
    return {
      code: 'dbt_project_symlink_unsupported',
      severity: 'error',
      message: 'The dbt project root cannot traverse symbolic links.',
    };
  }
  if (reason === 'path_unsafe') {
    return {
      code: 'dbt_project_root_invalid',
      severity: 'error',
      message: `The dbt project root is not workspace-contained: ${projectRoot}`,
    };
  }
  return {
    code: 'dbt_project_not_found',
    severity: 'error',
    message: 'A dbt_project.yml file was not found at the requested workspace root.',
  };
}

function readProjectName(content: string): string | undefined {
  try {
    const document = loadYaml(content, { json: true });
    if (document === null || typeof document !== 'object') return undefined;
    if (Array.isArray(document)) return undefined;
    const name = (document as Record<string, unknown>)['name'];
    if (typeof name !== 'string') return undefined;
    return name.trim() || undefined;
  } catch {
    return undefined;
  }
}

function buildInventory(files: readonly DbtProjectImportFile[]) {
  const includedFileCount = files.filter((file) => file.decision === 'included').length;
  return {
    fileCount: files.length,
    totalBytes: files.reduce((sum, file) => sum + file.byteSize, 0),
    includedFileCount,
    excludedFileCount: files.length - includedFileCount,
    files,
  };
}

function emptyInventory() {
  return { fileCount: 0, totalBytes: 0, includedFileCount: 0, excludedFileCount: 0, files: [] };
}
