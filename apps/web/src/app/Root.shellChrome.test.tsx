// @vitest-environment jsdom
import { fireEvent, waitFor } from '@testing-library/dom';
import { act } from 'react';
import { Link } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { withTestQueryClient } from '../testing/reactQueryHarness';
import {
  CANVAS_ROUTE_BOOTSTRAP_REGISTRATION,
  createRootShellNode,
} from './Root.bootstrapRoute.test.support';
import {
  resetRootShellStores,
  setRootShellBottomDrawer,
  setRootShellFocusMode,
  waitForShellBootstrapSurface,
} from './Root.test.support';
import {
  createHealthyPlatformCapability,
  expectRootShellWorkbenchFrameChrome,
  waitForHealthyShellChrome,
} from './Root.shellChrome.test.support';
import { resetRouteBootstrapPresentation } from './bootstrap/routeBootstrapRegistry';
import { useCanvasInteractionStore } from './stores/canvasInteractionStore';
import navigationStyles from './components/LeftNavigation.module.css';
import { useOperationalDrawerContributionStore } from './components/shell/operationalDrawerContributionStore';
import { buildCanvasRunContribution } from './components/shell/shellRunContribution.test-fixtures';
import { useApplicationLanguageStore } from './stores/applicationLanguageStore';

describe('RootShell chrome', () => {
  let previousResizeObserver: typeof ResizeObserver | undefined;

  beforeEach(() => {
    previousResizeObserver = globalThis.ResizeObserver;
    // DOM capability double only: jsdom cannot observe Tooltip arrow geometry.
    globalThis.ResizeObserver = class implements ResizeObserver {
      disconnect(): void {}
      observe(): void {}
      unobserve(): void {}
    };
    localStorage.clear();
    resetRootShellStores();
    resetRouteBootstrapPresentation(CANVAS_ROUTE_BOOTSTRAP_REGISTRATION);
  });

  afterEach(() => {
    resetRouteBootstrapPresentation(CANVAS_ROUTE_BOOTSTRAP_REGISTRATION);
    vi.useRealTimers();
    if (previousResizeObserver === undefined) Reflect.deleteProperty(globalThis, 'ResizeObserver');
    else globalThis.ResizeObserver = previousResizeObserver;
  });

  it('places the opted-in Admin heading in the existing top bar', async () => {
    // Admin previously left this shared row blank and repeated a large local header beneath it.
    const mounted = await withTestQueryClient(
      createRootShellNode(createHealthyPlatformCapability(), ['/admin'])
    );
    try {
      await waitForHealthyShellChrome(mounted);
      expect(mounted.container.querySelector('[data-slot="shell-top-bar"] h1')?.textContent).toBe(
        'Admin & RBAC'
      );
    } finally {
      await mounted.cleanup();
    }
  });

  it.each([
    ['en', 'Runs'],
    ['es', 'Ejecuciones'],
  ] as const)(
    'uses the existing localized Runs identity in shell chrome (%s)',
    async (language, title) => {
      // The runtime contribution must opt in; Root must not own a separate route-title list.
      useApplicationLanguageStore.getState().configureApplicationLanguage(language);
      const mounted = await withTestQueryClient(
        createRootShellNode(createHealthyPlatformCapability(), ['/runs'], {
          loadCapabilities: vi.fn().mockResolvedValue({
            apiVersion: '1.0.0',
            minFrontendVersion: '0.0.1',
            plugins: { monitoring: { available: true } },
          }),
        })
      );
      try {
        await waitForHealthyShellChrome(mounted);
        expect(mounted.container.querySelector('[data-slot="shell-top-bar"] h1')?.textContent).toBe(
          title
        );
        expect(
          mounted.container
            .querySelector('[data-slot="left-navigation-link"][href="/runs"]')
            ?.getAttribute('aria-label')
        ).toBe(title);
      } finally {
        await mounted.cleanup();
        useApplicationLanguageStore.getState().configureApplicationLanguage('en');
      }
    }
  );

  it('preserves owned rail styles, labels and keyboard focus on a global route', async () => {
    const mounted = await withTestQueryClient(
      createRootShellNode(createHealthyPlatformCapability(), ['/'])
    );
    try {
      await waitForHealthyShellChrome(mounted);
      const rail = mounted.container.querySelector('[data-slot="left-navigation-rail"]');
      const frame = mounted.container.querySelector('[data-slot="app-shell-frame"]');
      const nav = rail?.querySelector('[data-slot="left-navigation-nav"]');
      const more = nav!.querySelector<HTMLButtonElement>('[data-slot="shell-more-navigation"]')!;
      await act(async () => fireEvent.click(more));
      const admin = document.querySelector<HTMLAnchorElement>(
        '[data-slot="left-navigation-link"][href="/admin"]'
      );
      const runs = nav?.querySelector<HTMLAnchorElement>(
        '[data-slot="left-navigation-link"][href="/runs"]'
      );
      expectGlobalRailStyles(rail, nav, admin);
      expect(runs?.getAttribute('aria-current')).toBeNull();
      await act(async () => admin!.focus());
      expect(document.activeElement).toBe(admin);
      await act(async () => fireEvent.click(runs!));
      await waitFor(() => {
        expect(mounted.container.textContent).toContain('Runs route');
        expect(mounted.container.querySelector('[data-slot="left-navigation-rail"]')).toBe(rail);
        expect(mounted.container.querySelector('[data-slot="app-shell-frame"]')).toBe(frame);
      });
    } finally {
      await mounted.cleanup();
    }
  });

  it('renders direct global navigation in Canvas without a logo menu', async () => {
    const mounted = await withTestQueryClient(
      createRootShellNode(createHealthyPlatformCapability(), ['/canvas'])
    );

    try {
      await waitForHealthyShellChrome(mounted);
      expectRootShellWorkbenchFrameChrome(mounted.container, 'Canvas route');
      const rail = mounted.container.querySelector('[data-slot="left-navigation-rail"]');
      expect(rail).not.toBeNull();
      const links = [...rail!.querySelectorAll<HTMLElement>('[data-slot="left-navigation-link"]')];
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        '/canvas',
        '/runs',
        '/entities',
        '/local-data',
        '/projects',
      ]);
      expect(links[0]?.getAttribute('aria-current')).toBe('page');
      await act(async () =>
        fireEvent.click(rail!.querySelector('[data-slot="shell-more-navigation"]')!)
      );
      const extra = document.querySelectorAll('[data-slot="shell-more-destinations"] a');
      expect(Array.from(extra, (a) => a.getAttribute('href'))).toEqual([
        '/templates',
        '/plugins',
        '/admin',
      ]);
      expect(mounted.container.querySelector('[data-slot="shell-app-menu-trigger"]')).toBeNull();
      expect(rail!.querySelector('[data-slot="shell-about-command"]')).not.toBeNull();
    } finally {
      await mounted.cleanup();
    }
  });

  it('renders Runs list chrome with direct navigation', async () => {
    await expectRouteChrome('/runs', 'Runs route', false);
  });

  it('navigates from the direct shell rail to Runs', async () => {
    const mounted = await withTestQueryClient(
      createRootShellNode(createHealthyPlatformCapability(), ['/canvas'])
    );

    try {
      await waitForHealthyShellChrome(mounted);
      const runsLink = await waitFor(() => {
        const link = document.body.querySelector<HTMLAnchorElement>(
          '[data-slot="left-navigation-link"][href="/runs"]'
        );
        expect(link).not.toBeNull();
        return link!;
      });
      await act(async () => {
        fireEvent.click(runsLink);
      });

      await waitFor(() => {
        expect(mounted.container.textContent).toContain('Runs route');
        expect(document.body.querySelector('[role="menu"]')).toBeNull();
      });
    } finally {
      await mounted.cleanup();
    }
  });

  it('renders run detail chrome without changing away from workbench navigation', async () => {
    await expectRouteChrome('/runs/run_123', 'Run detail route', true);
  });

  it('clears transient contextual Canvas workbench state after leaving Canvas', async () => {
    useCanvasInteractionStore
      .getState()
      .openContextualWorkbench('project-code', 'dbt-contextual-canvas:sales-canvas');
    const mounted = await withTestQueryClient(
      createRootShellNode(
        createHealthyPlatformCapability(),
        ['/canvas'],
        undefined,
        <Link to="/runs">Leave Canvas</Link>
      )
    );

    try {
      await waitForHealthyShellChrome(mounted);
      expect(useCanvasInteractionStore.getState().contextualWorkbenchId).toBe('project-code');

      await act(async () => {
        fireEvent.click(mounted.container.querySelector('a[href="/runs"]')!);
      });

      await waitFor(() => {
        expect(mounted.container.textContent).toContain('Runs route');
        expect(useCanvasInteractionStore.getState().contextualWorkbenchId).toBeNull();
      });
    } finally {
      await mounted.cleanup();
    }
  });

  it('moves focus only after a real pathname change', async () => {
    const mounted = await withTestQueryClient(
      createRootShellNode(
        createHealthyPlatformCapability(),
        ['/canvas'],
        undefined,
        <Link to="/runs">Leave Canvas</Link>
      )
    );

    try {
      await waitForHealthyShellChrome(mounted);
      const routeLink = mounted.container.querySelector<HTMLAnchorElement>('a[href="/runs"]')!;
      const main = mounted.container.querySelector<HTMLElement>('#app-shell-main-content')!;

      expect(document.activeElement).not.toBe(main);
      await act(async () => routeLink.focus());
      expect(document.activeElement).toBe(routeLink);

      await act(async () => {
        setRootShellBottomDrawer({ visible: true, height: 160 });
      });
      expect(document.activeElement).toBe(routeLink);

      await act(async () => {
        fireEvent.click(routeLink);
      });

      await waitFor(() => {
        expect(mounted.container.textContent).toContain('Runs route');
        expect(document.activeElement).toBe(main);
      });
    } finally {
      await mounted.cleanup();
    }
  });

  it('preserves focus-mode behavior by hiding the left rail while keeping the shell top bar', async () => {
    setRootShellFocusMode(true);
    const mounted = await withTestQueryClient(
      createRootShellNode(createHealthyPlatformCapability())
    );

    try {
      await waitForShellBootstrapSurface(mounted);

      expect(mounted.container.querySelector('[data-slot="left-navigation-rail"]')).toBeNull();
      expect(mounted.container.querySelector('[data-slot="app-shell-bottom-drawer"]')).toBeNull();
      expect(mounted.container.querySelector('[data-slot="shell-top-bar"]')).toBeTruthy();
    } finally {
      await mounted.cleanup();
    }
  });

  it('preserves the contextual drawer and Canvas when switching to the workbench views', async () => {
    setRootShellBottomDrawer({ visible: true, height: 160 });
    const contribution = buildCanvasRunContribution({
      tabs: [{ id: 'data:orders', label: 'orders', count: null }],
      problems: {
        items: [
          { id: 'preview', severity: 'warning', message: 'Preview required', detail: 'Draft' },
        ],
      },
    });
    const mounted = await withTestQueryClient(
      createRootShellNode(createHealthyPlatformCapability(), ['/canvas'])
    );

    try {
      await waitForShellBootstrapSurface(mounted);

      expect(mounted.container.querySelector('[data-slot="bottom-operational-drawer"]')).toBeNull();
      await act(async () => {
        useOperationalDrawerContributionStore
          .getState()
          .registerOperationalDrawerContribution(contribution);
      });

      const bottomDrawer = mounted.container.querySelector('[data-slot="app-shell-bottom-drawer"]');
      const appShellMain = mounted.container.querySelector('[data-slot="app-shell-main"]');
      const operationalDrawer = mounted.container.querySelector(
        '[data-slot="bottom-operational-drawer"]'
      );

      expect(bottomDrawer).not.toBeNull();
      expect(bottomDrawer?.closest('[data-slot="app-shell-main"]')).toBe(appShellMain);
      expect(operationalDrawer).not.toBeNull();
      // The region stays named after removing the redundant visible heading row.
      expect(operationalDrawer?.getAttribute('role')).toBe('region');
      expect(operationalDrawer?.getAttribute('aria-label')).toBe('Canvas operations');
      expect(bottomDrawer?.querySelectorAll('[role="tab"]')).toHaveLength(1);
      const problems = mounted.container.querySelector<HTMLButtonElement>(
        '#shell-operational-problems'
      )!;
      expect(problems.closest('[data-slot="shell-operational-bar"]')).not.toBeNull();
      expect(problems.closest('[data-slot="left-navigation-rail"]')).toBeNull();
      expect(problems.getAttribute('aria-label')).toBe('Problems (1)');
      await act(async () => fireEvent.click(problems));
      const workspace = '[data-slot="shell-operational-workspace"]';
      expect(mounted.container.querySelector(workspace)?.textContent).toContain('Preview required');
      expect(mounted.container.querySelector('[data-slot="bottom-operational-drawer"]')).toBeNull();
      await act(async () =>
        fireEvent.click(mounted.container.querySelector('#shell-operational-log')!)
      );
      expect(mounted.container.querySelector(workspace)?.textContent).toContain(
        'Start a run to see live run events here.'
      );
      await act(async () => fireEvent.click(mounted.container.querySelector('a[href="/canvas"]')!));
      expect(mounted.container.querySelector(workspace)).toBeNull();
      expect(
        mounted.container.querySelector('[data-slot="bottom-operational-drawer"]')
      ).not.toBeNull();
    } finally {
      await mounted.cleanup();
      useOperationalDrawerContributionStore
        .getState()
        .clearOperationalDrawerContribution(contribution);
    }
  });
});

function expectGlobalRailStyles(
  rail: Element | null,
  nav: Element | null | undefined,
  admin: HTMLAnchorElement | null | undefined
): void {
  expect(rail?.className).toBe(navigationStyles.rail);
  expect(nav?.className).toBe(navigationStyles.nav);
  expect(admin?.classList).toContain(navigationStyles.link);
  expect(admin?.classList).toContain(navigationStyles.linkInteractive);
  expect(admin?.getAttribute('aria-current')).toBeNull();
  expect(admin?.querySelector('[data-slot="left-navigation-caption"]')?.className).toBe(
    navigationStyles.caption
  );
  expect(admin?.textContent).toContain('Admin');
}

async function expectRouteChrome(
  route: string,
  title: string,
  assertDetail: boolean
): Promise<void> {
  const mounted = await withTestQueryClient(
    createRootShellNode(createHealthyPlatformCapability(), [route])
  );
  try {
    await waitForHealthyShellChrome(mounted);
    if (assertDetail) expect(mounted.container.textContent).toContain('Run detail route');
    expectRootShellWorkbenchFrameChrome(mounted.container, title);
    expect(mounted.container.querySelector('[data-slot="left-navigation-rail"]')).not.toBeNull();
  } finally {
    await mounted.cleanup();
  }
}
