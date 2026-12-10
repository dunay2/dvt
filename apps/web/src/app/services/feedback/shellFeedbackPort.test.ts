import { describe, expect, it, vi } from 'vitest';

import type { WorkspaceScope } from '../../ports/sessionContext';
import type { ShellFeedbackPort } from '../../ports/shellFeedback';
import { createShellFeedbackChannel } from './shellFeedbackPort';

const workspace: WorkspaceScope = {
  tenantId: 'tenant',
  projectId: 'finance',
  environmentId: 'dev',
  targetAdapter: 'temporal',
};

function feedbackFixture(): ReturnType<typeof createShellFeedbackChannel> & {
  output: ShellFeedbackPort;
  select(next: WorkspaceScope | null): void;
} {
  let scope: WorkspaceScope | null = workspace;
  const notifyScope = new Set<() => void>();
  const output = { success: vi.fn(), error: vi.fn() };
  const channel = createShellFeedbackChannel(
    {
      getWorkspaceScopeSnapshot: () => {
        if (scope == null) throw new Error('No granted workspace');
        return scope;
      },
      subscribeWorkspaceScope: (listener) => {
        notifyScope.add(listener);
        return () => notifyScope.delete(listener);
      },
    },
    output
  );
  return {
    ...channel,
    output,
    select(next: WorkspaceScope | null): void {
      scope = next;
      notifyScope.forEach((listener) => listener());
    },
  };
}

describe('Shell feedback history', () => {
  it('publishes the same notices to the shared output and the active workspace history', () => {
    const channel = feedbackFixture();
    const listener = vi.fn();
    const unsubscribe = channel.history.subscribe(listener);
    channel.feedback.success('Canvas selected');
    channel.feedback.error('Canvas selection rejected');

    expect(channel.output.success).toHaveBeenCalledWith('Canvas selected');
    expect(channel.output.error).toHaveBeenCalledWith('Canvas selection rejected');
    expect(channel.history.getSnapshot()).toMatchObject([
      { severity: 'error', message: 'Canvas selection rejected' },
      { severity: 'success', message: 'Canvas selected' },
    ]);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it('isolates workspaces, omits notices outside scope and clears history on session reset', () => {
    const channel = feedbackFixture();
    channel.feedback.success('Finance draft saved');
    channel.select({ ...workspace, environmentId: 'prod' });
    expect(channel.history.getSnapshot()).toEqual([]);
    channel.select(null);
    channel.feedback.error('Workspace unavailable');
    channel.select(workspace);
    expect(channel.history.getSnapshot()).toHaveLength(1);
    channel.history.clear();
    expect(channel.history.getSnapshot()).toEqual([]);
  });
});
