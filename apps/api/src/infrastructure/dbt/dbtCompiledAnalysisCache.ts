/** Own bounded, private persistence of eligible native compilation evidence. */
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, type Stats } from 'node:fs';
import { lstat, open, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { sha256HexUtf8 } from '@dvt/crypto';

const slotCount = 8;
const maxSlotBytes = 2_000_000;
const digestPattern = /^[a-f0-9]{64}$/u;

export type DbtCompiledAnalysisCacheOptions = Readonly<{
  directory: string;
  runtimeSha256: string;
}>;

type CacheLocation = Readonly<{ file: string; key: string }>;

function isWithin(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function isSeparatePhysicalDirectory(requested: string, root: string, workspace: string): boolean {
  const overlaps = isWithin(workspace, root) || isWithin(root, workspace);
  return root === path.resolve(requested) && !overlaps;
}

function isServicePrivate(entry: Stats): boolean {
  const uid = process.geteuid?.();
  return uid === undefined || (entry.uid === uid && (entry.mode & 0o077) === 0);
}

async function privateCacheDirectory(directory: string, workspaceRoot: string) {
  const [root, workspace] = await Promise.all([realpath(directory), realpath(workspaceRoot)]);
  if (!isSeparatePhysicalDirectory(directory, root, workspace)) return undefined;
  const entry = await lstat(root);
  if (entry.isDirectory() && isServicePrivate(entry)) return root;
  return undefined;
}

function isReadableEntry(entry: Stats): boolean {
  return entry.isFile() && entry.nlink === 1 && entry.size <= maxSlotBytes;
}

async function hashLauncher(executable: string): Promise<string | undefined> {
  if (!path.isAbsolute(executable)) return undefined;
  try {
    const hash = createHash('sha256');
    for await (const bytes of createReadStream(executable)) hash.update(bytes);
    return hash.digest('hex');
  } catch {
    return undefined;
  }
}

function encodeEntry(key: string, payload: string): string {
  return `${key}\n${sha256HexUtf8(payload)}\n${payload}`;
}

function decodeEntry(entry: string, key: string): string | undefined {
  const prefix = `${key}\n`;
  if (!entry.startsWith(prefix) || entry[prefix.length + 64] !== '\n') return undefined;
  const digest = entry.slice(prefix.length, prefix.length + 64);
  const payload = entry.slice(prefix.length + 65);
  return sha256HexUtf8(payload) === digest ? payload : undefined;
}

export class DbtCompiledAnalysisCache {
  private readonly launcherSha256: Promise<string | undefined>;

  public constructor(
    private readonly options: DbtCompiledAnalysisCacheOptions,
    private readonly workspaceFilesRoot: string,
    executable: string
  ) {
    this.launcherSha256 = hashLauncher(executable);
  }

  public async read(reuseKey: string): Promise<string | undefined> {
    try {
      const location = await this.location(reuseKey);
      if (location === undefined) return undefined;
      const { file, key } = location;
      const entry = await lstat(file);
      if (!isReadableEntry(entry)) return undefined;
      const handle = await open(file, 'r');
      try {
        const bytes = Buffer.alloc(maxSlotBytes + 1);
        const read = await handle.read(bytes, 0, bytes.length, 0);
        if (read.bytesRead > maxSlotBytes) return undefined;
        return decodeEntry(bytes.subarray(0, read.bytesRead).toString('utf8'), key);
      } finally {
        await handle.close();
      }
    } catch {
      return undefined;
    }
  }

  public async write(reuseKey: string, payload: string): Promise<void> {
    try {
      const location = await this.location(reuseKey);
      if (location === undefined) return;
      const { key, file } = location;
      const entry = encodeEntry(key, payload);
      if (Buffer.byteLength(entry) > maxSlotBytes) return;
      const temporary = `${file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, entry, { flag: 'wx', mode: 0o600 });
        // A concurrent reader sees one complete entry. Collisions evict one bounded slot.
        await rename(temporary, file);
      } finally {
        await unlink(temporary).catch(() => undefined);
      }
    } catch {
      // Persistence is optional; independent native evidence stays valid.
    }
  }

  private async location(reuseKey: string): Promise<CacheLocation | undefined> {
    const { directory, runtimeSha256 } = this.options;
    if (!digestPattern.test(runtimeSha256)) return undefined;
    if (!path.isAbsolute(directory)) return undefined;
    const launcherSha256 = await this.launcherSha256;
    if (launcherSha256 === undefined) return undefined;
    const root = await privateCacheDirectory(directory, this.workspaceFilesRoot);
    if (root === undefined) return undefined;
    const key = sha256HexUtf8(JSON.stringify([1, runtimeSha256, launcherSha256, reuseKey]));
    const slot = Number.parseInt(key.slice(0, 8), 16) % slotCount;
    return { key, file: path.join(root, `compile-${slot}.cache`) };
  }
}
