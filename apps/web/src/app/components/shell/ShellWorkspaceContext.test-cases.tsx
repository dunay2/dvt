/** Owned concern: verify admitted context choices and explicit scope changes. */
import { fireEvent, getByRole, queryByRole } from '@testing-library/dom';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { useSessionStore } from '../../stores/sessionStore';
import { createShellTopBarHarness } from './ShellTopBar.test-support';

const analytics = {
  tenantId: 'acme-corp',
  projectId: 'dbt-analytics',
  environmentId: 'dev',
  projectName: 'Analytics',
};
const orders = { ...analytics, projectId: 'orders', projectName: 'Orders', environmentId: 'qa' };

describe('workspace context in the shell header', () => {
  const shell = createShellTopBarHarness();

  async function openSelector(): Promise<HTMLElement> {
    const header = shell.container.querySelector<HTMLElement>('[data-slot="shell-top-bar"]')!;
    const trigger = getByRole(header, 'button', { name: /Change workspace/ });
    await act(async () => fireEvent.click(trigger));
    return getByRole(document.body, 'dialog', { name: 'Workspace context' });
  }

  it('requires an explicit action to select an authorized project and environment', async () => {
    useSessionStore.setState({
      availableWorkspaces: [analytics, orders, { ...orders, environmentId: 'dev' }],
    });
    await act(async () => shell.root.render(shell.render('/canvas')));

    const selector = await openSelector();
    expect(queryByRole(selector, 'combobox', { name: 'Organization' })).toBeNull();
    expect(selector.textContent).toContain('acme-corp');
    expect(selector.textContent).not.toContain('temporal');
    await act(async () => {
      fireEvent.change(getByRole(selector, 'combobox', { name: 'Project' }), {
        target: { value: 'orders' },
      });
    });
    await act(async () => {
      fireEvent.change(getByRole(selector, 'combobox', { name: 'Environment' }), {
        target: { value: 'dev' },
      });
    });
    expect(useSessionStore.getState().projectId).toBe('dbt-analytics');
    await act(async () =>
      fireEvent.click(getByRole(selector, 'button', { name: 'Open Orders in dev' }))
    );
    expect(useSessionStore.getState()).toMatchObject({ projectId: 'orders', environmentId: 'dev' });
    expect(queryByRole(document.body, 'dialog')).toBeNull();
  });

  it('limits choices to the selected organization and disables revoked grants', async () => {
    useSessionStore.setState({
      availableWorkspaces: [analytics, { ...orders, tenantId: 'other' }],
    });
    await act(async () => shell.root.render(shell.render('/canvas')));
    const selector = await openSelector();
    await act(async () => {
      fireEvent.change(getByRole(selector, 'combobox', { name: 'Organization' }), {
        target: { value: 'other' },
      });
    });
    expect(selector.textContent).toContain('Orders');
    expect(selector.textContent).not.toContain('Analytics');
    await act(async () => useSessionStore.setState({ availableWorkspaces: [analytics] }));
    const submit = getByRole(selector, 'button', {
      name: 'Open Orders in qa',
    }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(useSessionStore.getState().tenantId).toBe('acme-corp');
  });

  it('keeps the active identity readable until the server supplies granted scopes', async () => {
    useSessionStore.setState({ availableWorkspaces: [] });
    await act(async () => shell.root.render(shell.render('/canvas')));
    const breadcrumb = shell.container.querySelector('[data-slot="shell-workspace-breadcrumb"]')!;
    expect(breadcrumb.textContent).toContain('dbt-analytics');
    expect(breadcrumb.querySelector('[aria-current="location"]')?.textContent).toBe('dev');
    expect(breadcrumb.querySelector('button')).toBeNull();
  });
});
