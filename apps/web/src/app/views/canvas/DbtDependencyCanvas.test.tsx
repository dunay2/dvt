// @vitest-environment jsdom
/** Protect the lifetime of the retained Flow when the selected Code resource becomes unavailable. */
import { act, useLayoutEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';
import { contextFixture } from '../code/codeWorkspaceFileContext.test-support';
import type { CodeDependencySubject } from '../code/CodeDependencyNavigation';
import { CanvasDocumentInspection } from './CanvasDocumentInspection';
import { useCanvasCodeInspection } from './useCanvasCodeInspection';

type Host = Awaited<ReturnType<typeof withTestQueryClient>>;
type Inspection = ReturnType<typeof useCanvasCodeInspection>;

let host: Host;
let state: Inspection;
const onCanvas = vi.fn();
const onActivate = vi.fn(async (_path?: string): Promise<boolean> => false);
const files = { active: false, onCanvas, onActivate };

function Session({
  owner,
  subject,
  suspended = false,
  withDocument = false,
  code = false,
  active = false,
}: Readonly<{
  owner: string;
  subject?: CodeDependencySubject;
  suspended?: boolean;
  withDocument?: boolean;
  code?: boolean;
  active?: boolean;
}>): JSX.Element {
  const inspection = useCanvasCodeInspection(owner, { ...files, active }, suspended);
  const { port } = inspection;
  useLayoutEffect(() => {
    state = inspection;
  }, [inspection]);
  useLayoutEffect(() => {
    if (subject) return port.connect(subject);
  }, [subject, port]);
  if (code)
    return (
      <section data-slot="canvas-code-workspace-surface">
        <button type="button">Inspect</button>
      </section>
    );
  if (!withDocument) return <output>{inspection.view?.graph?.focusId}</output>;
  return (
    <CanvasDocumentInspection view={inspection.view}>
      <input aria-label="Retained document" defaultValue="Saved layout" />
    </CanvasDocumentInspection>
  );
}

function subject(): CodeDependencySubject {
  const { project, file } = contextFixture();
  return { project, path: file.path, files: new Set([file.path]), references: [] };
}

describe('Code inspection lifetime', () => {
  afterEach(async () => {
    await host.cleanup();
    vi.clearAllMocks();
  });

  it('revokes obsolete targets as soon as the accepted file disappears', async () => {
    host = await withTestQueryClient(<Session owner="dev" subject={subject()} />);
    await act(async () => state.port.inspect());
    expect(onCanvas).toHaveBeenCalledOnce();
    expect(state.view?.graph?.modelId).toBe('model.demo.ventas');
    await host.render(<Session owner="dev" />);
    expect(state.view?.graph).toBeUndefined();
    expect(state.active).toBe(true);
  });
  it('keeps the original document mounted and inert behind the notice', async () => {
    host = await withTestQueryClient(<Session owner="dev" withDocument />);
    const documentNode = host.container.querySelector('input')!;
    await act(async () => state.port.inspect());
    expect(documentNode.closest('[inert]')).not.toBeNull();
    const close = host.container.querySelector<HTMLButtonElement>(
      '[data-slot="dbt-dependency-inspection"] header button:last-child'
    )!;
    await act(async () => close.click());
    expect(host.container.querySelector('input')).toBe(documentNode);
    expect(documentNode.closest('[inert]')).toBeNull();
  });

  it.each([true, false])(
    'restores focus after Code activation with a refreshed projection %s',
    async (refresh) => {
      const selection = subject();
      host = await withTestQueryClient(<Session owner="dev" subject={selection} code />);
      const button = host.container.querySelector('button')!;
      button.focus();
      await act(async () => state.port.inspect());
      button.blur();
      onActivate.mockResolvedValueOnce(true);
      expect(await state.view?.open()).toBe(true);
      if (refresh) {
        await host.render(<Session owner="dev" code />);
        expect(state.view?.graph).toBeUndefined();
      }
      expect(document.activeElement).not.toBe(button);
      await host.render(<Session owner="dev" subject={selection} code active />);
      expect(document.activeElement).toBe(button);
    }
  );

  it('keeps a denied return visible and never revives inspection across scopes', async () => {
    const selection = subject();
    host = await withTestQueryClient(<Session owner="dev" subject={selection} />);
    await act(async () => state.port.inspect());
    const accepted = await state.view?.open(selection.path);
    expect(accepted).toBe(false);
    expect(onActivate).toHaveBeenCalledWith(selection.path);
    expect(state.active).toBe(true);
    await host.render(<Session owner="qa" />);
    expect(state.active).toBe(false);
    await host.render(<Session owner="dev" subject={selection} />);
    expect(state.active).toBe(false);
  });

  it('clears the camera on a workspace task, even with no registered file', async () => {
    host = await withTestQueryClient(<Session owner="dev" withDocument />);
    await act(async () => state.port.inspect());
    expect(state.active).toBe(true);
    expect(host.container.querySelector('[role="alert"]')).not.toBeNull();
    await host.render(<Session owner="dev" suspended />);
    expect(state.active).toBe(false);
    await host.render(<Session owner="dev" />);
    expect(state.active).toBe(false);
  });
});
