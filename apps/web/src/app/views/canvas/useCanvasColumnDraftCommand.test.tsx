import { act, createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';
import type { CanvasColumnMappingResult } from './canvasColumnMappingModel';
import type { CanvasDraftSession } from './canvasDraftSession';
import { useCanvasColumnDraftCommand } from './useCanvasColumnDraftCommand';
import type { CanvasDraftSessionCommandRunner } from './useCanvasWorkspaceDraftSession';

function deferred(): Readonly<{ promise: Promise<void>; resolve: () => void }> {
  let resolve!: () => void;
  const promise = new Promise<void>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

describe('pending Canvas column command authority', () => {
  it.each([false, true])(
    'discards an old write after an authority change with editable=%s',
    async (editable) => {
      const snapshot: CanvasDraftSession = {
        syncState: 'editing',
        baseline: { record: null },
        draftRevision: 'initial',
        workingSet: { visibleNodeIds: [], visibleEdges: [], pendingExplicitNodeIds: [] },
      };
      const run: CanvasDraftSessionCommandRunner = vi.fn((command) => command(snapshot));
      const commandStarted = deferred();
      const readOutput = deferred();
      let submit!: ReturnType<typeof useCanvasColumnDraftCommand>;
      let authority = { editable: true };
      function Probe(): null {
        submit = useCanvasColumnDraftCommand(run, authority);
        return null;
      }

      const mounted = await withTestQueryClient(createElement(Probe));
      const rejected = (): CanvasColumnMappingResult => ({
        outcome: 'rejected',
        reason: 'read_only',
      });
      try {
        const oldSubmit = submit;
        const command = oldSubmit<CanvasColumnMappingResult>(async () => {
          commandStarted.resolve();
          await readOutput.promise;
          return { outcome: 'applied', draftSession: { ...snapshot, draftRevision: 'ready' } };
        }, rejected);
        await commandStarted.promise;
        authority = { editable };
        await mounted.render(createElement(Probe));
        await act(async () => {
          readOutput.resolve();
          await expect(command).resolves.toEqual(rejected());
        });
        await expect(oldSubmit(vi.fn(), rejected)).resolves.toEqual(rejected());
        expect(run).toHaveBeenCalledOnce();
      } finally {
        readOutput.resolve();
        await mounted.cleanup();
      }
    }
  );
});
