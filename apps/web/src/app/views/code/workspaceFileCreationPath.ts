/** Scope one new file under the selected folder and the approved workspace root. */
function creationRoot(rootPath: string): string {
  return rootPath === '.' ? '' : rootPath.replaceAll('\\', '/').replace(/\/$/, '');
}

/** Prefill both create-only commands from the same directory inside the active root. */
export function resolveFileCreationFolder(rootPath: string, directory: string): string {
  const root = creationRoot(rootPath);
  const prefix = root ? root + '/' : '';
  const path = directory.replaceAll('\\', '/');
  if (!path.startsWith(prefix)) return '';
  const relative = path.slice(prefix.length).replace(/\/$/, '');
  return relative ? relative + '/' : '';
}

/** Relative paths remain inside the displayed root; server policy is still authoritative. */
export function resolveFileCreationPath(rootPath: string, relativePath: string): string | null {
  const root = creationRoot(rootPath);
  const relative = relativePath.trim().replaceAll('\\', '/');
  const path = root ? `${root}/${relative}` : relative;
  if (!relative || /[%:]/.test(path)) return null;
  if (Array.from(path).some((character) => character.charCodeAt(0) < 32)) return null;
  return path.split('/').every((segment) => segment && segment !== '.' && segment !== '..')
    ? path
    : null;
}
