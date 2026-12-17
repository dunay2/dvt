// @vitest-environment jsdom

import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { fireEvent } from '@testing-library/dom';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppServicesProvider, useShellFeedback } from '../../services/AppServicesContext';
import type { RunEventFeedHealthModel } from '../../services/runs/runEventFeedHealthModel';
import {
  APPLICATION_LANGUAGE_STORAGE_KEY,
  useApplicationLanguageStore,
} from '../../stores/applicationLanguageStore';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import BottomOperationalDrawer from './BottomOperationalDrawer';
import { useOperationalDrawerContributionStore } from './operationalDrawerContributionStore';
import styles from './BottomOperationalDrawer.module.css';
import workspaceStyles from './ShellOperationalWorkspace.module.css';
import { ShellOperationalWorkspace } from './ShellOperationalWorkspace';
import { resolveShellTopBarCopy } from './copy';

const liveLogStreamState: {
  lines: string[];
  runId: string | undefined;
  health: RunEventFeedHealthModel;
  retry: ReturnType<typeof vi.fn>;
} = {
  lines: [] as string[],
  runId: undefined as string | undefined,
  health: { state: 'idle', events: [], canRetry: false },
  retry: vi.fn(),
};

vi.mock('../console/useConsoleLogStream', () => ({
  useConsoleLogStream: () => liveLogStreamState,
}));

vi.mock('../console/XtermConsole', () => ({
  default: ({ lines }: { lines: string[] }) => (
    <div data-testid="xterm-console">{lines.join('\n')}</div>
  ),
}));

function LogWorkspace(): React.JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  return <ShellOperationalWorkspace view="log" copy={resolveShellTopBarCopy(language)} />;
}

function ReportWorkspaceNotice(): React.JSX.Element {
  const feedback = useShellFeedback();
  return (
    <button type="button" onClick={() => feedback.success('Canvas opened')}>
      Publish Canvas notice
    </button>
  );
}

describe('Operational surfaces', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    liveLogStreamState.lines = [];
    liveLogStreamState.runId = undefined;
    liveLogStreamState.health = { state: 'idle', events: [], canRetry: false };
    liveLogStreamState.retry.mockReset();
    localStorage.removeItem(APPLICATION_LANGUAGE_STORAGE_KEY);
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');
    useOperationalDrawerContributionStore.setState({ activeTab: null, contribution: null });
    useUiLayoutStore.setState({
      inspectorPanelWidth: 380,
      inspectorPanelVisible: false,
      bottomDrawerHeight: 160,
      bottomDrawerVisible: true,
      focusMode: false,
      gridSize: 20,
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    useOperationalDrawerContributionStore.setState({ activeTab: null, contribution: null });
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');
    localStorage.removeItem(APPLICATION_LANGUAGE_STORAGE_KEY);
    vi.restoreAllMocks();
    container.remove();
  });

  it('shows live-log idle guidance without internal roadmap wording', async () => {
    await act(async () => {
      root.render(
        <AppServicesProvider>
          <LogWorkspace />
        </AppServicesProvider>
      );
    });

    expect(
      document.body.querySelector('[data-slot="shell-operational-log-idle"]')?.textContent
    ).toContain('Start a run to see live run events here.');
    expect(document.body.querySelector('[data-slot="shell-operational-log-idle"]')?.className).toBe(
      workspaceStyles.bodyMessage
    );
    expect(
      document.body.querySelector('[data-slot="bottom-operational-drawer-mode-badge"]')
    ).toBeNull();
    expect(document.body.textContent).not.toContain('not available');
    expect(document.body.textContent).not.toContain('Runtime snapshot');
    expect(document.body.textContent).not.toContain('Event timeline');
  });

  it('shows loading state with a run badge and no runtime badge', async () => {
    liveLogStreamState.runId = 'run-42';
    liveLogStreamState.health = { state: 'loading', events: [], canRetry: false };

    await act(async () => {
      root.render(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <LogWorkspace />
        </AppServicesProvider>
      );
    });

    expect(
      document.body.querySelector('[data-slot="shell-operational-feed-health"]')?.textContent
    ).toContain('Loading run events...');
    expect(
      document.body.querySelector('[data-slot="shell-operational-log-run"]')?.textContent
    ).toContain('Run run-42');
    expect(
      document.body.querySelector('[data-slot="bottom-operational-drawer-mode-badge"]')
    ).toBeNull();
  });

  it('updates drawer chrome and feed health when the application language changes', async () => {
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    liveLogStreamState.runId = 'run-42';
    liveLogStreamState.health = { state: 'degraded', events: [], canRetry: true };

    await act(async () => {
      root.render(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <LogWorkspace />
        </AppServicesProvider>
      );
    });

    expect(document.body.querySelector('#shell-operational-workspace-title')?.textContent).toBe(
      'Log'
    );

    await act(async () => {
      useApplicationLanguageStore.getState().configureApplicationLanguage('es');
    });

    expect(document.body.querySelector('#shell-operational-workspace-title')?.textContent).toBe(
      'Registro'
    );
    expect(
      document.body.querySelector('[data-slot="shell-operational-log-run"]')?.textContent
    ).toBe('Ejecución run-42');
    expect(
      document.body.querySelector('[data-slot="shell-operational-feed-health"]')?.textContent
    ).toContain('La actualización de eventos está degradada temporalmente.');
    expect(
      document.body.querySelector('[data-slot="shell-operational-feed-retry"]')?.textContent
    ).toBe('Reintentar eventos');
  });

  it('keeps shell feedback visible alongside live run events', async () => {
    liveLogStreamState.lines = ['step: started', 'step: finished'];
    liveLogStreamState.runId = 'run-42';
    liveLogStreamState.health = { state: 'live', events: [], canRetry: false };

    await act(async () => {
      root.render(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <ReportWorkspaceNotice />
          <LogWorkspace />
        </AppServicesProvider>
      );
    });

    act(() => {
      fireEvent.click(container.querySelector('button')!);
    });
    expect(container.querySelector('[data-slot="shell-feedback-history"]')?.textContent).toContain(
      'Canvas opened'
    );
    expect(document.body.querySelector('[data-slot="shell-operational-log-stream"]')).toBeTruthy();
    expect(
      document.body.querySelector('[data-slot="shell-operational-log-stream"]')?.className
    ).toBe(workspaceStyles.stream);
    expect(document.body.querySelector('[data-testid="xterm-console"]')?.textContent).toContain(
      'step: started'
    );
  });

  it('keeps buffered lines visible and exposes one retry while degraded', async () => {
    liveLogStreamState.lines = ['step: started'];
    liveLogStreamState.runId = 'run-42';
    liveLogStreamState.health = { state: 'degraded', events: [], canRetry: true };

    await act(async () => {
      root.render(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <LogWorkspace />
        </AppServicesProvider>
      );
    });

    expect(
      document.body.querySelector('[data-slot="shell-operational-feed-health"]')?.textContent
    ).toContain('Degraded');
    expect(document.body.querySelector('[data-testid="xterm-console"]')?.textContent).toContain(
      'step: started'
    );

    const retry = document.body.querySelector<HTMLButtonElement>(
      '[data-slot="shell-operational-feed-retry"]'
    );
    expect(retry?.textContent).toContain('Retry event feed');
    expect(retry?.classList).toContain(workspaceStyles.feedRetry);
    expect(
      document.body.querySelector('[data-slot="shell-operational-feed-health"]')?.className
    ).toBe(workspaceStyles.feedHealth);
    fireEvent.click(retry!);
    expect(liveLogStreamState.retry).toHaveBeenCalledTimes(1);
  });

  it('closes the drawer by hiding it in the layout store', async () => {
    await act(async () => {
      root.render(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <BottomOperationalDrawer />
        </AppServicesProvider>
      );
    });

    const closeButton = document.body.querySelector<HTMLButtonElement>(
      '[data-slot="bottom-operational-drawer-close"]'
    );

    expect(closeButton).toBeTruthy();
    expect(closeButton?.classList).toContain(styles.closeButton);
    fireEvent.click(closeButton!);
    expect(useUiLayoutStore.getState().bottomDrawerHeight).toBe(160);
    expect(useUiLayoutStore.getState().bottomDrawerVisible).toBe(false);
  });

  it('keeps the close control and contextual drawer body separate from the feed', async () => {
    await act(async () => {
      root.render(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <BottomOperationalDrawer />
        </AppServicesProvider>
      );
    });

    const drawer = container.querySelector('[data-slot="bottom-operational-drawer"]');
    const controls = container.querySelector('[data-slot="bottom-operational-drawer-controls"]');
    expect(drawer?.getAttribute('role')).toBe('region');
    expect(drawer?.getAttribute('aria-label')).toBe('Operations');
    expect(container.querySelector('[data-slot="bottom-operational-drawer-header"]')).toBeNull();
    expect(container.querySelector('[data-slot="bottom-operational-drawer-title"]')).toBeNull();
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.querySelector('[data-slot="shell-operational-log-run"]')).toBeNull();
    const close = controls?.querySelector('[data-slot="bottom-operational-drawer-close"]');
    expect(close).not.toBeNull();
    expect(close?.closest('[role="tablist"]')).toBeNull();
    expect(controls?.nextElementSibling?.getAttribute('data-slot')).toBe(
      'bottom-operational-drawer-body'
    );
  });
});
