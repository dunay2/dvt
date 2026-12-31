/** Owned concern: enumerate one dbt import within its source and filesystem limits. */
import type { Stats } from 'node:fs';
import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

import type { DbtProjectImportDiagnostic, DbtProjectImportFile } from '@dvt/contracts';

import { inspectDbtImportFile, type ImportFileRejection } from './dbtProjectImportFilePolicy.js';
import { resolveDbtProjectDirectoryPartition } from './dbtProjectPathPolicy.js';

export type DbtImportLimits = Readonly<{
  maxProjectFiles: number;
  maxInspectedFiles: number;
  maxProjectBytes: number;
  maxProjectDirectories: number;
  maxProjectDepth: number;
}>;
type ScanInput = Readonly<{
  projectRoot: string;
  directory: string;
  configContent: string;
  limits: DbtImportLimits;
}>;
type DirectoryRole = 'project-source' | 'generated-artifact' | 'installed-dependency';

class ProjectLimitError extends Error {}

function excludedDirectoryReason(directoryRole: Exclude<DirectoryRole, 'project-source'>): string {
  return directoryRole === 'generated-artifact'
    ? 'Generated dbt artifacts are regenerated and are not imported as project source.'
    : 'Installed dbt dependencies are retained for analysis and are not imported as project source.';
}

export function workspacePath(projectRoot: string, relativePath: string): string {
  return projectRoot === '.' ? relativePath : `${projectRoot}/${relativePath}`;
}

function unsupportedEntry(info: Stats): ImportFileRejection | undefined {
  if (info.isSymbolicLink())
    return {
      classification: 'unsupported',
      code: 'dbt_project_symlink_unsupported',
      message: 'Symbolic links are not accepted in imported dbt projects.',
    };
  if (!info.isFile())
    return {
      classification: 'unsupported',
      code: 'dbt_project_file_unsupported',
      message: 'Unsupported file-system entries are not accepted in dbt projects.',
    };
}

class ProjectScan {
  private readonly generated: ReadonlySet<string>;
  private readonly installed: ReadonlySet<string>;
  private readonly files: DbtProjectImportFile[] = [];
  private readonly diagnostics: DbtProjectImportDiagnostic[] = [];
  private directories = 1;
  private sourceFiles = 0;
  private bytes = 0;

  public constructor(private readonly input: ScanInput) {
    const partition = resolveDbtProjectDirectoryPartition(input.configContent);
    this.generated = new Set(partition.generatedArtifactDirectories);
    this.installed = new Set(partition.installedDependencyDirectories);
  }

  public async inspect() {
    try {
      await this.visit('', 'project-source', 0);
    } catch (error) {
      if (!(error instanceof ProjectLimitError)) throw error;
      this.diagnostics.push({
        code: 'dbt_project_limits_exceeded',
        severity: 'error',
        message: 'The dbt project exceeds the configured file-system inspection limits.',
      });
    }
    return { files: this.files, diagnostics: this.diagnostics };
  }

  private directoryRole(parent: DirectoryRole, relative: string): DirectoryRole {
    if (parent !== 'project-source') return parent;
    if (this.generated.has(relative)) return 'generated-artifact';
    if (this.installed.has(relative)) return 'installed-dependency';
    return parent;
  }

  private async visit(relative: string, role: DirectoryRole, depth: number): Promise<void> {
    const folder = path.join(this.input.directory, relative);
    const entries = await readdir(folder);
    for (const entry of entries.sort((a, b) => a.localeCompare(b))) {
      const file = relative ? relative + '/' + entry : entry;
      const info = await lstat(path.join(folder, entry));
      if (info.isDirectory()) {
        this.countDirectory(depth + 1);
        await this.visit(file, this.directoryRole(role, file), depth + 1);
      } else {
        await this.addFile(file, role, info);
      }
    }
  }

  private countDirectory(depth: number): void {
    const { limits } = this.input;
    this.directories += 1;
    if (this.directories > limits.maxProjectDirectories || depth > limits.maxProjectDepth)
      throw new ProjectLimitError();
  }

  private countFile(role: DirectoryRole, bytes: number): void {
    const { limits } = this.input;
    if (this.files.length >= limits.maxInspectedFiles) throw new ProjectLimitError();
    if (role !== 'project-source') return;
    this.sourceFiles += 1;
    this.bytes += bytes;
    if (this.sourceFiles > limits.maxProjectFiles || this.bytes > limits.maxProjectBytes)
      throw new ProjectLimitError();
  }

  private async addFile(relative: string, role: DirectoryRole, info: Stats): Promise<void> {
    const size = info.size;
    this.countFile(role, size);
    const objectPath = workspacePath(this.input.projectRoot, relative);
    const rejection = unsupportedEntry(info);
    if (rejection) return this.addRejected(objectPath, size, rejection);
    if (role !== 'project-source') {
      this.files.push({
        path: objectPath,
        classification: 'runtime-artifact',
        byteSize: size,
        decision: 'excluded-runtime-artifact',
        reason: excludedDirectoryReason(role),
      });
      return;
    }
    const content =
      relative === 'dbt_project.yml'
        ? Buffer.from(this.input.configContent, 'utf8')
        : await readFile(path.join(this.input.directory, relative));
    const decision = inspectDbtImportFile(relative, content);
    if (decision.code !== undefined) return this.addRejected(objectPath, size, decision);
    this.files.push({
      path: objectPath,
      classification: decision.classification,
      byteSize: size,
      decision: 'included',
    });
  }

  private addRejected(
    objectPath: string,
    byteSize: number,
    { classification, code, message }: ImportFileRejection
  ): void {
    this.files.push({
      path: objectPath,
      classification,
      byteSize,
      decision: 'rejected',
      reason: message,
    });
    this.diagnostics.push({ code, severity: 'error', message, path: objectPath });
  }
}

export function scanDbtImport(input: ScanInput) {
  return new ProjectScan(input).inspect();
}
