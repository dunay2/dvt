// @vitest-environment jsdom
/** Owned concern: verify bootstrap state transitions and the critical DOM adapter contract. */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createBootstrapFailureCommand,
  type BootstrapStepStatusCommand,
} from './appBootstrapCommands';
import {
  completeBootstrapScreen,
  setBootstrapStepStatus,
  showBootstrapFailure,
  startBootstrapScreen,
} from './appBootstrapScreen';
import {
  BOOTSTRAP_DOM,
  getBootstrapAnnouncementDescription,
  getBootstrapStepSelector,
} from './appBootstrapDomContract';
import { BOOTSTRAP_STEP_ORDER } from './appBootstrapPresentation';

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const INDEX_HTML_PATH = resolve(WEB_ROOT, 'index.html');
const BOOTSTRAP_SCREEN_SOURCE_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  'appBootstrapScreen.ts'
);
function mountProductionBootstrapDom(): HTMLElement {
  const indexHtml = readFileSync(INDEX_HTML_PATH, 'utf8');
  const parsedDocument = new DOMParser().parseFromString(indexHtml, 'text/html');
  const productionScreen = parsedDocument.getElementById('app-loading-screen');

  if (!productionScreen) {
    throw new Error('Production bootstrap shell is missing #app-loading-screen');
  }

  document.body.innerHTML = productionScreen.outerHTML;

  const mountedScreen = document.getElementById('app-loading-screen');
  if (!mountedScreen) {
    throw new Error('Production bootstrap shell could not be mounted in the test DOM');
  }

  return mountedScreen;
}

function expectProgress(percentage: number): void {
  const progress = getRequiredElement('app-loading-progress');
  const meters = progress.querySelectorAll('progress');
  expect(meters).toHaveLength(1);
  expect(meters[0]?.value).toBe(percentage);
  expect(meters[0]?.max).toBe(100);
  expect(meters[0]?.getAttribute('aria-label')).toBe('Startup progress');
  expect(progress.textContent?.trim()).toBe(`${percentage}%`);
}

function getRequiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Expected #${id} to exist in the bootstrap test DOM`);
  }
  return element;
}

function expectAnnouncementDomContract(announcement: HTMLElement): void {
  expect(announcement.tagName).toBe('OUTPUT');
  expect(announcement.getAttribute('aria-label')).toBe('Raven startup status');
  expect(announcement.getAttribute('aria-live')).toBe('polite');
  expect(announcement.getAttribute('aria-atomic')).toBe('true');
  expect(announcement.getAttribute('aria-busy')).toBe('true');
  expect(announcement.getAttribute('aria-describedby')).toBe(
    'app-loading-message app-loading-progress'
  );
}

function expectProductionBootstrapMeta(): void {
  expect(getRequiredElement('app-loading-version').textContent?.trim()).toBe('Version --');
  expect(getRequiredElement('app-loading-build-date').hidden).toBe(true);
  expect(getRequiredElement('app-loading-meta').nextElementSibling?.id).toBe(
    'app-loading-progress'
  );
}

function expectProductionBootstrapSteps(): void {
  const stepNodes = Array.from(document.querySelectorAll<HTMLElement>('[data-bootstrap-step]'));

  expect(stepNodes.map((node) => node.dataset.bootstrapStep)).toEqual(BOOTSTRAP_STEP_ORDER);
  stepNodes.forEach((stepNode) => {
    expect(stepNode.dataset.status).toBe('pending');
    expect(stepNode.querySelector('[data-bootstrap-detail]')).not.toBeNull();
  });
}

function publishBootstrapStepStatuses(commands: readonly BootstrapStepStatusCommand[]): void {
  commands.forEach(setBootstrapStepStatus);
}

function completeAllStartupSteps(): void {
  publishBootstrapStepStatuses([
    { step: 'hydrate', status: 'complete' },
    { step: 'services', status: 'complete' },
    { step: 'capabilities', status: 'complete' },
    { step: 'health', status: 'complete' },
    { step: 'route', status: 'complete' },
  ]);
}

describe('appBootstrapScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mountProductionBootstrapDom();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    document.body.innerHTML = '';
  });

  it('keeps the production HTML shell aligned with the bootstrap DOM contract before React executes', () => {
    const screen = mountProductionBootstrapDom();

    expect(screen.dataset.state).toBe('loading');
    expect(screen.getAttribute('role')).toBeNull();
    expectAnnouncementDomContract(getRequiredElement('app-loading-announcement'));
    expect(getRequiredElement('app-loading-title').textContent?.trim()).toBe('Preparing Raven');
    expect(getRequiredElement('app-loading-message').textContent).toBe('');
    expectProgress(0);
    expectProductionBootstrapMeta();
    expectProductionBootstrapSteps();

    startBootstrapScreen();
    expectProgress(0);
  });

  it('keeps raw bootstrap DOM identifiers out of the screen adapter', () => {
    const screenAdapterSource = readFileSync(BOOTSTRAP_SCREEN_SOURCE_PATH, 'utf8');

    expect(screenAdapterSource.includes('app-loading-screen')).toBe(false);
    expect(screenAdapterSource.includes('data-bootstrap-step')).toBe(false);
    expect(BOOTSTRAP_DOM.screenId).toBe('app-loading-screen');
    expect(getBootstrapStepSelector('route')).toBe('[data-bootstrap-step="route"]');
    expect(getBootstrapAnnouncementDescription()).toBe('app-loading-message app-loading-progress');
  });

  it('keeps the Raven startup surface visible until every critical step reaches an allowed terminal state', () => {
    startBootstrapScreen();

    publishBootstrapStepStatuses([
      { step: 'hydrate', status: 'complete' },
      { step: 'services', status: 'complete' },
      {
        step: 'capabilities',
        status: 'degraded',
        detail: 'Capabilities settled in fallback mode.',
      },
      { step: 'health', status: 'complete' },
      { step: 'route', status: 'blocked', detail: 'Backend readiness is still blocked.' },
    ]);

    completeBootstrapScreen();
    expect(document.getElementById('app-loading-screen')).not.toBeNull();
    expect(document.getElementById('app-loading-screen')?.dataset.state).toBe('blocked');
    expect(document.getElementById('app-loading-title')?.textContent).toBe(
      'Raven is waiting for startup prerequisites'
    );
    expectProgress(80);
    expect(getRequiredElement('app-loading-message').textContent).toBe(
      'Backend readiness is still blocked.'
    );
    expect(
      document.querySelector('[data-bootstrap-step="route"]')?.getAttribute('data-status')
    ).toBe('blocked');

    setBootstrapStepStatus({ step: 'route', status: 'complete' });
    completeBootstrapScreen();
    vi.advanceTimersByTime(120);

    expect(document.getElementById('app-loading-screen')).toBeNull();
  });

  it('allows a failed non-critical health check to settle startup without looking pending or degraded', () => {
    startBootstrapScreen();

    publishBootstrapStepStatuses([
      { step: 'hydrate', status: 'complete' },
      { step: 'services', status: 'complete' },
      { step: 'capabilities', status: 'complete' },
      { step: 'health', status: 'failed', detail: 'Request to /healthz failed (NETWORK)' },
      { step: 'route', status: 'complete', detail: 'Canvas backend block is routable' },
    ]);

    completeBootstrapScreen();

    expect(
      document.querySelector<HTMLElement>('[data-bootstrap-step="health"]')?.dataset.status
    ).toBe('failed');
    expect(document.getElementById('app-loading-screen')?.dataset.state).toBe('complete');
    expectProgress(100);
  });

  it('keeps failed checks out of the percentage when they block startup', () => {
    startBootstrapScreen();

    publishBootstrapStepStatuses([
      { step: 'hydrate', status: 'complete' },
      { step: 'services', status: 'complete' },
      { step: 'capabilities', status: 'complete' },
      { step: 'health', status: 'error', detail: 'Unable to reach /healthz.' },
      { step: 'route', status: 'error', detail: 'Request to /workspace/graph failed (NETWORK)' },
    ]);

    expect(document.getElementById('app-loading-screen')?.dataset.state).toBe('error');
    expectProgress(60);
    expect(getRequiredElement('app-loading-announcement').getAttribute('aria-busy')).toBe('false');
    expect(getRequiredElement('app-loading-steps').textContent).toContain(
      'Checking platform health failed during startup.'
    );
  });

  it('publishes the startup gate through a semantic output until bootstrap completes', () => {
    startBootstrapScreen();

    const screen = getRequiredElement('app-loading-screen');
    const announcement = getRequiredElement('app-loading-announcement');
    expect(screen.getAttribute('role')).toBeNull();
    expectAnnouncementDomContract(announcement);
    expect(announcement.textContent).toContain('Preparing Raven');

    completeAllStartupSteps();
    completeBootstrapScreen();

    expect(screen.dataset.state).toBe('complete');
    expect(announcement.getAttribute('aria-busy')).toBe('false');
  });

  it('does not reopen the startup surface after bootstrap has already completed', () => {
    startBootstrapScreen();

    completeAllStartupSteps();

    completeBootstrapScreen();
    setBootstrapStepStatus({
      step: 'route',
      status: 'complete',
      detail: 'Initial route is ready',
    });
    vi.advanceTimersByTime(120);

    expect(document.getElementById('app-loading-screen')).toBeNull();
  });

  it('updates the startup surface with a controlled failure instead of dropping to a second screen', () => {
    showBootstrapFailure(createBootstrapFailureCommand('Startup blew up.'));

    expect(document.getElementById('app-loading-title')?.textContent).toBe(
      'Raven could not finish startup'
    );
    expect(getRequiredElement('app-loading-message').textContent).toBe(
      'An unexpected startup error occurred.'
    );
    expect(getRequiredElement('app-loading-recovery').hidden).toBe(false);
    expect(getRequiredElement('app-loading-retry').textContent).toBe('Retry');
    expect(getRequiredElement('app-loading-detail').textContent).toBe('Startup blew up.');
    const routeStep = document.querySelector<HTMLElement>('[data-bootstrap-step="route"]');
    expect(routeStep?.dataset.status).toBe('error');

    completeBootstrapScreen();
    vi.advanceTimersByTime(120);

    expect(document.getElementById('app-loading-screen')).not.toBeNull();
  });

  it('hides the timestamp when no compiled metadata supplies one', () => {
    vi.stubEnv('VITE_APP_BUILD_DATE', undefined);
    vi.stubEnv('VITE_APP_DEV_STARTED_AT', undefined);
    startBootstrapScreen();

    expect(document.getElementById('app-loading-version')?.textContent).toBe('Version 0.0.0');
    expect(document.getElementById('app-loading-build-date')?.textContent).toBe('');
    expect(document.getElementById('app-loading-build-date')?.hidden).toBe(true);
  });

  it.each([
    ['2026-04-18T10:20:00.123Z', 'Built 2026-04-18 10:20:00.123 UTC'],
    [undefined, 'Vite started 2026-04-18 10:21:00.456 UTC'],
  ])('shows the timestamp from compiled metadata (%s)', (buildDate, expected) => {
    vi.stubEnv('VITE_APP_BUILD_DATE', buildDate);
    vi.stubEnv('VITE_APP_DEV_STARTED_AT', '2026-04-18T10:21:00.456Z');

    startBootstrapScreen();

    expect(document.getElementById('app-loading-build-date')?.textContent).toBe(expected);
    expect(document.getElementById('app-loading-build-date')?.hidden).toBe(false);
  });
});
