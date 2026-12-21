import { createHash } from 'node:crypto';
import path from 'node:path';

import {
  InvalidWorkspacePathError,
  type WorkspaceStorageScope,
} from '../../application/ports/workspaceFiles.js';

const SCOPE_STORAGE_DIRECTORY = 'scopes';
export const excludedWorkspaceNames = new Set([
  '.git',
  '.next',
  '.turbo',
  '.vite',
  'coverage',
  'dist',
  'node_modules',
]);
export const MAX_FILE_BYTES = 1_000_000;
const workspaceLanguages = new Map([
  ['.cjs', 'javascript'],
  ['.csv', 'csv'],
  ['.css', 'css'],
  ['.html', 'html'],
  ['.js', 'javascript'],
  ['.json', 'json'],
  ['.md', 'markdown'],
  ['.mjs', 'javascript'],
  ['.sql', 'sql'],
  ['.ts', 'typescript'],
  ['.tsx', 'typescript'],
  ['.txt', 'text'],
  ['.yaml', 'yaml'],
  ['.yml', 'yaml'],
]);
export function workspaceFileLanguage(file: string): string {
  return workspaceLanguages.get(path.extname(file).toLowerCase()) ?? 'text';
}

export function buildWorkspaceScopeStorageKey(scope: WorkspaceStorageScope): string {
  const identity = [scope.tenantId, scope.projectId, scope.environmentId]
    .map((value) => {
      if (value.trim().length === 0) {
        throw new Error('Workspace storage scope identifiers must be non-empty.');
      }
      return `${Buffer.byteLength(value, 'utf8')}:${value}`;
    })
    .join('|');

  return createHash('sha256').update(identity, 'utf8').digest('hex');
}

export function resolveWorkspaceScopeStorageRoot(
  namespaceRoot: string,
  scope: WorkspaceStorageScope
): string {
  const resolvedNamespaceRoot = path.resolve(namespaceRoot);
  const scopeRoot = path.resolve(
    resolvedNamespaceRoot,
    SCOPE_STORAGE_DIRECTORY,
    buildWorkspaceScopeStorageKey(scope)
  );
  const relativeScopeRoot = path.relative(resolvedNamespaceRoot, scopeRoot);
  if (relativeScopeRoot.startsWith('..') || path.isAbsolute(relativeScopeRoot)) {
    throw new Error('Workspace scope storage root escaped its configured namespace.');
  }

  return scopeRoot;
}

export function resolveWorkspaceScopeMutationLockKey(
  namespaceRoot: string,
  scope: WorkspaceStorageScope
): string {
  return resolveWorkspaceScopeStorageRoot(namespaceRoot, scope);
}

const invalidSegments = new Set(['', '.', '..']);
function normalizedWorkspacePath(requestPath: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPath).replaceAll('\\', '/').trim();
  } catch {
    throw new InvalidWorkspacePathError(requestPath);
  }
  if (decoded.split('/').some((segment) => invalidSegments.has(segment)))
    throw new InvalidWorkspacePathError(requestPath);
  if (!isAllowedWorkspaceFileName(path.basename(decoded)))
    throw new InvalidWorkspacePathError(requestPath);
  return decoded;
}

export function resolveWorkspaceFileStoragePath(
  namespaceRoot: string,
  scope: WorkspaceStorageScope,
  requestPath: string
): Readonly<{
  absolutePath: string;
  workspacePath: string;
}> {
  const scopeRoot = resolveWorkspaceScopeStorageRoot(namespaceRoot, scope);
  const workspacePath = normalizedWorkspacePath(requestPath);
  const absolutePath = path.resolve(scopeRoot, workspacePath);
  const relativePath = path.relative(scopeRoot, absolutePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new InvalidWorkspacePathError(requestPath);
  }

  return { absolutePath, workspacePath };
}

export function isAllowedWorkspaceFileName(fileName: string): boolean {
  return workspaceLanguages.has(path.extname(fileName).toLowerCase());
}
