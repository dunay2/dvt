import { describe, expect, it, vi } from 'vitest';
import { flowViewPath, readFlowView } from '@dvt/contracts';
import { encodeFlowView, restorePositions } from './flowView';
import { publishFlowView } from './flowViewFiles';
import { sha256HexUtf8 } from '@dvt/crypto';

const scope = { tenantId: 'tenant', projectId: 'dev-project', environmentId: 'dev' };
const position = { x: 22, y: -4 };
const model = { id: 'model', position, data: { sql: 'secret' } };
const snapshot = {
  canvasId: 'first',
  viewport: { ...position, zoom: 0.6 },
  compact: true,
  files: false,
  settings: {
    palette: '#101826',
    gridColor: '#123456',
    gridSize: 20,
    gridVisible: true,
    snap: false,
    impact: true,
    columns: false,
  },
} as const;
const file = 'views/Ventas Norte.flow.json';
const encode = (): string => encodeFlowView(scope, snapshot, [model]);

describe('Flow presentation', () => {
  it('serializes only scoped layout and restores existing identities', () => {
    const text = encode();
    expect(text).not.toContain('secret');
    const view = readFlowView(text, scope);
    expect(view).toMatchObject(snapshot);
    const added = { ...model, id: 'added' };
    expect(restorePositions(view, [added, { ...model, position: { x: 1, y: 3 } }])).toEqual([
      { type: 'position', id: 'model', position },
    ]);
    expect(restorePositions(view, [added])).toEqual([]);
  });
  it('rejects a wrong scope, unsupported versions and corrupt geometry', () => {
    const saved = JSON.parse(encode());
    expect(() => readFlowView(encode(), { ...scope, environmentId: 'prod' })).toThrow();
    for (const change of [
      { version: 9 },
      { sql: 'x' },
      { viewport: { x: 0, y: 0, zoom: 0 } },
      { positions: [...saved.positions, ...saved.positions] },
    ]) {
      expect(() => readFlowView(JSON.stringify({ ...saved, ...change }), scope)).toThrow();
    }
  });
  it('only names flat view documents', () => {
    expect(flowViewPath(' Ventas Norte ')).toBe(file);
    for (const name of ['', '../secret', 'CON', 'a/b', 'a.b', '100%', 'x'.repeat(81)])
      expect(flowViewPath(name)).toBeNull();
  });
});
describe('Flow view publication', () => {
  const content = encode();
  const digest = sha256HexUtf8(content);
  const input = { path: file, content, scope, git: true, message: 'camera' };
  const receipt = {
    kind: 'saved',
    disposition: 'created',
    path: file,
    contentSha256: digest,
    lastModified: 'today',
  } as const;
  it('commits only the confirmed file digest with the requested message', async () => {
    const saveFileContent = vi.fn().mockResolvedValue(receipt);
    const commitFileVersion = vi
      .fn()
      .mockResolvedValue({ kind: 'committed', commitSha: 'a'.repeat(40) });
    const result = await publishFlowView({ saveFileContent, commitFileVersion }, input);
    expect(saveFileContent).toHaveBeenCalledWith({
      path: file,
      content,
      expectedRevision: { kind: 'absent' },
    });
    expect(commitFileVersion).toHaveBeenCalledWith({
      path: file,
      scope,
      message: 'camera',
      expectedContentSha256: digest,
    });
    expect(result.commit).toBe('a'.repeat(40));
  });
  it('keeps the working copy on a Git failure and guards updates', async () => {
    const saveFileContent = vi.fn().mockResolvedValue(receipt);
    const commitFileVersion = vi.fn().mockRejectedValue(new Error('offline'));
    const result = await publishFlowView(
      { saveFileContent, commitFileVersion },
      { ...input, previous: 'old' }
    );
    expect(saveFileContent.mock.calls[0]?.[0].expectedRevision).toEqual({
      kind: 'content_sha256',
      value: 'old',
    });
    expect(result).toMatchObject({ digest, commit: null });
  });
  it('never commits a mismatched receipt or a project-only save', async () => {
    const commitFileVersion = vi.fn();
    const saveFileContent = vi
      .fn()
      .mockResolvedValueOnce({ ...receipt, path: 'other' })
      .mockResolvedValueOnce(receipt);
    await expect(publishFlowView({ saveFileContent, commitFileVersion }, input)).rejects.toThrow();
    await publishFlowView({ saveFileContent, commitFileVersion }, { ...input, git: false });
    expect(commitFileVersion).not.toHaveBeenCalled();
  });
});
