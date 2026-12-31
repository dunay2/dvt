/**
 * Owned concern: guard Runs domain boundary semantics, port isolation, CQRS
 * rail separation, owned-concern encapsulation, and documentation traceability.
 */
/**
 * Owned concern: guard Runs domain boundary semantics, port isolation, CQRS
 * rail separation, owned-concern encapsulation, and documentation traceability.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const TEST_DIR = import.meta.dirname;
const APP_ROOT = path.resolve(TEST_DIR, '../..');

function readAppSource(relativePath: string): string {
  return readFileSync(path.join(APP_ROOT, relativePath), 'utf8');
}

function readRepoFile(...segments: string[]): string {
  return readFileSync(path.resolve(TEST_DIR, '../../../../../..', ...segments), 'utf8');
}

function hasOwnedConcernDocblock(source: string): boolean {
  return /\/\*\*\s*\*?\s*Owned concern:/.test(source.trimStart());
}

describe('Runs domain boundary', () => {
  const componentGuide = readRepoFile('docs/architecture/components/web/runs/component-runs.md');
  const userStories = readRepoFile('docs/architecture/components/web/runs/component-runs.md');
  const eventTimelineGuide = readRepoFile(
    'docs/architecture/components/web/runs/component-runs.md'
  );
  const eventTimelineStories = readRepoFile(
    'docs/architecture/components/web/runs/component-runs.md'
  );
  const denseTableGuide = readRepoFile('docs/architecture/components/web/runs/component-runs.md');
  const denseTableStories = readRepoFile('docs/architecture/components/web/runs/component-runs.md');

  it('documents public API, invariants, transitions, and consumers', () => {
    for (const section of [
      '## Public API',
      '## Invariants',
      '## State Transitions',
      '## Consumers',
      '## Architecture Diagram',
      '```mermaid',
      'IRunsPort',
      'RunSummaryItem',
      'RunSnapshot',
      'RunEventTimelinePage',
      'Run Event Timeline Component',
    ]) {
      expect(componentGuide).toContain(section);
    }
  });

  it('documents the event timeline boundary', () => {
    for (const section of [
      '## Public API',
      '## Invariants',
      '## Transitions',
      '## Consumer Diagram',
      '## Consumers',
      'RUN_EVENT_LIVE_POLL_INTERVAL_MS',
      'isRunEventStreamLiveStatus',
      'normalizeRunEventTimelinePage',
      'mergeRunEventTimelinePage',
      'RunEventTimelineTable',
      '```mermaid',
    ]) {
      expect(eventTimelineGuide).toContain(section);
    }
  });

  it('documents the dense table boundary and its stories', () => {
    for (const section of [
      '## Public API',
      '## Invariants',
      '## State Transitions',
      '## Consumer Diagram',
      '## Consumers',
      'buildRunOperationalRows',
      'filterRunOperationalRows',
      'sortRunOperationalRows',
      'buildRunEventTableRows',
      'RunOperationalTable',
      'RunEventTimelineTable',
      'TanStack Table',
      '```mermaid',
    ]) {
      expect(denseTableGuide).toContain(section);
    }

    for (const storyId of [
      'US-F16-01',
      'US-F16-02',
      'US-F16-03',
      'US-F16-04',
      'US-F16-05',
      'US-F16-06',
      'US-F16-07',
    ]) {
      expect(denseTableStories).toContain(storyId);
    }
  });

  it('keeps legacy cards retired across every Runs guide and story', () => {
    for (const legacyPhrase of [
      'RunTimelineEventCard',
      'timeline cards',
      'event cards',
      'structured cards',
      'card shows',
      'card-owned',
    ]) {
      expect(eventTimelineGuide).not.toContain(legacyPhrase);
      expect(eventTimelineStories).not.toContain(legacyPhrase);
      expect(denseTableGuide).not.toContain(legacyPhrase);
      expect(denseTableStories).not.toContain(legacyPhrase);
      expect(userStories).not.toContain(legacyPhrase);
    }
  });

  it('retains the timeline and Runs acceptance stories', () => {
    for (const storyId of [
      'US-F10-01',
      'US-F10-02',
      'US-F10-03',
      'US-F10-04',
      'US-F10-05',
      'US-F10-06',
      'US-F10-07',
      'US-F10-08',
      'US-F10-09',
      'US-F10-10',
      'US-F10-11',
    ]) {
      expect(eventTimelineStories).toContain(storyId);
    }

    for (const storyId of [
      'US-01',
      'US-02',
      'US-03',
      'US-04',
      'US-05',
      'US-06',
      'US-07',
      'US-08',
      'US-09',
      'US-10',
      'US-11',
      'US-12',
      'US-13',
      'US-14',
    ]) {
      expect(userStories).toContain(storyId);
    }
  });

  it('annotates runs boundary modules with an owned-concern docblock', () => {
    expect(hasOwnedConcernDocblock(readAppSource('ports/runs.ts'))).toBe(true);

    for (const modulePath of [
      'services/api/classifyHttpError.ts',
      'services/runs/runsService.ts',
      'services/runs/runsService.api.ts',
      'services/runs/runsApiPayloads.ts',
      'services/runs/runsApiDecoders.ts',
      'services/runs/runsApiSnapshotMapper.ts',
      'services/runs/runWorkspaceModel.ts',
      'services/runs/runEventFeedModel.ts',
      'queries/runEventFeedQuery.ts',
      'services/runs/runEventPresentationModel.ts',
      'services/runs/runEventPresentationCopy.ts',
      'services/runs/runEventTimelineModel.ts',
    ]) {
      const source = readAppSource(modulePath);
      expect(
        hasOwnedConcernDocblock(source),
        `${modulePath} must start with an Owned concern docblock`
      ).toBe(true);
    }

    for (const modulePath of [
      'views/runs/runWorkbenchStateModel.ts',
      'views/runs/runStatesModel.ts',
      'views/runs/runStatesCopy.ts',
      'views/runs/runsRouteBootstrap.ts',
      'views/runs/useRunWorkspace.ts',
      'views/runs/CanvasRunsTabView.tsx',
      'views/runs/RunListStateView.tsx',
      'views/runs/RunOperationalTable.tsx',
      'views/runs/RunEventTimelineTable.tsx',
      'views/runs/runOperationalTableModel.ts',
      'views/runs/runEventTableModel.ts',
      'views/runs/RunDetailStateViews.tsx',
      'views/runs/RunStates.tsx',
      'views/runs/RunWorkspaceStateView.tsx',
      'views/runs/RunItineraryCard.tsx',
      'views/runs/RunDiagnosticsTab.tsx',
      'views/runs/RunProvenancePanels.tsx',
    ]) {
      const source = readAppSource(modulePath);
      expect(
        hasOwnedConcernDocblock(source),
        `${modulePath} must start with an Owned concern docblock`
      ).toBe(true);
    }
  });

  it('keeps adapter implementation details out of view modules', () => {
    const viewSources = [
      readAppSource('views/runs/useRunWorkspace.ts'),
      readAppSource('views/runs/RunWorkspaceStateView.tsx'),
      readAppSource('views/runs/RunListStateView.tsx'),
      readAppSource('views/runs/RunDetailStateViews.tsx'),
      readAppSource('views/runs/CanvasRunsTabView.tsx'),
    ].join('\n');

    expect(viewSources).not.toContain("from './runsService.api'");
    expect(viewSources).not.toContain("from '../runs/runsService.api'");
    expect(viewSources).not.toContain('interface IRunsPort');
    expect(viewSources).not.toContain('type StartRunInput');
    expect(viewSources).not.toContain('type RunStartReceipt');
  });

  it('separates command and query rails at the port boundary', () => {
    const portSource = readAppSource('ports/runs.ts');

    expect(portSource).toContain('startRun: (input: StartRunInput) => Promise<RunStartReceipt>;');
    expect(portSource).toContain('getRunSnapshot: (runId: string) => Promise<RunSnapshot | null>;');
    expect(portSource).toContain('listRunSummaries: () => Promise<RunSummaryItem[]>;');
    expect(portSource).toContain(
      'listRunEvents: (runId: string, afterSeq?: number) => Promise<RunEventTimelinePage>;'
    );

    const apiServiceSource = readAppSource('services/runs/runsService.api.ts');
    const startRunSource = readAppSource('services/runs/startRunRequest.ts');
    expect(apiServiceSource).toContain('startRun: postStartRun.bind(undefined, apiClient)');
    expect(startRunSource).toContain('apiClient.postJson<');
    expect(startRunSource).toContain("'/runs/start'");
    expect(apiServiceSource).toContain('apiClient.getJson<');
    expect(apiServiceSource).toContain('`/runs?');
    expect(apiServiceSource).toContain('`/runs/${runId}?');
    expect(apiServiceSource).toContain('`/runs/${runId}/events?');
  });

  it('guards platform-owned start-run identity with executable service coverage', () => {
    const transport = readAppSource('services/runs/startRunRequest.ts');
    const receipt = readAppSource('services/runs/startRunReceipt.ts');
    expect(transport).toContain("import { requireStartRunReceipt } from './startRunReceipt'");
    expect(transport).toContain('requireStartRunReceipt(response, attemptId)');
    expect(receipt).toContain('readReceiptText(runId,');
    for (const source of [transport, receipt]) {
      expect(source).not.toContain('clientRunId');
      expect(source).not.toContain('client_run_id');
    }

    const serviceTestSource = readAppSource('services/runs/runsService.test.ts');
    expect(serviceTestSource).toContain('does not send client-authored run identity for startRun');
    expect(serviceTestSource).toContain("expect(payload).not.toHaveProperty('runId')");
    expect(serviceTestSource).toContain("expect(payload).not.toHaveProperty('context')");

    expect(serviceTestSource).toContain('createMockRunsService');
  });

  it('models workbench state as a discriminated union with explicit variants', () => {
    const stateModelSource = readAppSource('views/runs/runWorkbenchStateModel.ts');
    const routeBootstrapSource = readAppSource('views/runs/runsRouteBootstrap.ts');

    expect(stateModelSource).toContain('type RunsWorkbenchState');

    for (const variant of [
      'runs-error',
      'runs-empty',
      'runs-list',
      'run-loading',
      'run-error',
      'run-missing',
      'run-workspace',
    ]) {
      expect(stateModelSource).toContain(`'${variant}'`);
    }

    expect(stateModelSource).toContain('kind:');
    expect(routeBootstrapSource).toContain('switch (workbenchState.kind)');
  });

  it('maps missing snapshots to null at the adapter boundary instead of throwing', () => {
    const apiServiceSource = readAppSource('services/runs/runsService.api.ts');

    expect(apiServiceSource).toContain('statusCode === 404');
    expect(apiServiceSource).toContain('return null');
  });

  it('classifies snapshot load errors without leaking HTTP internals to views', () => {
    const workspaceModelSource = readAppSource('services/runs/runWorkspaceModel.ts');
    const useWorkspaceSource = readAppSource('views/runs/useRunWorkspace.ts');

    expect(workspaceModelSource).toContain('classifyRunWorkspaceSnapshotError');
    expect(workspaceModelSource).toContain('RunWorkspaceLoadErrorKind');
    expect(workspaceModelSource).toContain('classifyHttpError');
    expect(useWorkspaceSource).toContain('classifyHttpError');
  });

  it('converges Console, Runs, and DBT history on one shared run event feed query', () => {
    const timelineModelSource = readAppSource('services/runs/runEventTimelineModel.ts');
    const feedModelSource = readAppSource('services/runs/runEventFeedModel.ts');
    const feedQuerySource = readAppSource('queries/runEventFeedQuery.ts');
    const consoleHookSource = readAppSource('components/console/useConsoleLogStream.ts');
    const runWorkspaceHookSource = readAppSource('views/runs/useRunWorkspace.ts');
    const dbtNodeRendererSource = readAppSource('plugins/dbt/DbtNodeRenderer.tsx');
    const operationalDrawerModelSource = readAppSource(
      'components/shell/bottomOperationalDrawerLogModel.ts'
    );
    const feedHealthCopySource = readAppSource('services/runs/runEventFeedHealthCopy.ts');
    const operationalLogSource = readAppSource('components/shell/ShellOperationalWorkspace.tsx');
    const xtermConsoleSource = readAppSource('components/console/XtermConsole.tsx');
    const workspaceSource = readAppSource('views/runs/RunWorkspaceStateView.tsx');
    const timelineTableSource = readAppSource('views/runs/RunEventTimelineTable.tsx');
    const timelineTableModelSource = readAppSource('views/runs/runEventTableModel.ts');
    const shellGuide = readRepoFile('docs/architecture/components/web/appshell/app-shell.md');
    const timelineGuide = readRepoFile('docs/architecture/components/web/runs/component-runs.md');

    expect(timelineModelSource).toContain('normalizeRunEventTimelinePage');
    expect(timelineModelSource).toContain('mergeRunEventTimelinePage');
    expect(timelineModelSource).toContain('isRunEventStreamLiveStatus');
    expect(timelineModelSource).toContain('RUN_EVENT_LIVE_POLL_INTERVAL_MS');

    expect(feedModelSource).toContain('mergeRunEventTimelinePage');
    expect(feedQuerySource).toContain('transitionRunEventFeed');
    expect(feedQuerySource).toContain('runsService.listRunEvents');
    expect(feedQuerySource).toContain('isRunEventStreamLiveStatus');
    expect(consoleHookSource).toContain('useRunEventFeedQuery');
    expect(consoleHookSource).not.toContain('isRunEventStreamLiveStatus');
    expect(consoleHookSource).not.toContain('mergeRunEventTimelinePage');
    expect(consoleHookSource).not.toContain('afterSeqRef');
    expect(runWorkspaceHookSource).toContain('useRunEventFeedQuery');
    expect(runWorkspaceHookSource).not.toContain('listRunEvents');
    expect(dbtNodeRendererSource).toContain('useRunEventFeedQuery');
    expect(operationalDrawerModelSource).toContain('RunEventFeedHealthCopy');
    expect(operationalDrawerModelSource).toContain('copy.messages.idle');
    expect(operationalDrawerModelSource).not.toContain('not available');
    expect(feedHealthCopySource).toContain('Start a run to see live run events here.');
    expect(operationalLogSource).toContain('lazy(() => import');
    expect(operationalLogSource).toContain('../console/XtermConsole');
    expect(xtermConsoleSource).toContain('@xterm/xterm');
    expect(xtermConsoleSource).toContain('disableStdin: true');

    expect(workspaceSource).toContain('RunDiagnosticsTab');
    const diagnosticsSource = readAppSource('views/runs/RunDiagnosticsTab.tsx');
    expect(diagnosticsSource).toContain('RunEventTimelineTable');
    expect(diagnosticsSource).not.toContain('RunTimelineEventCard');
    expect(timelineTableSource).toContain('useReactTable');
    expect(timelineTableSource).toContain('buildRunEventTableRows');
    expect(timelineTableSource).toContain('getRowId: (row) => row.eventId');
    expect(timelineTableModelSource).toContain('buildRunEventPresentationModel');
    expect(timelineTableModelSource).toContain('resolveRunEventHeadline');
    expect(timelineTableModelSource).not.toContain('listRunEvents');
    expect(timelineTableModelSource).not.toContain('getRunSnapshot');

    expect(shellGuide).toContain('xterm-backed live companion');
    expect(shellGuide).not.toContain(
      'final structured-versus-terminal presentation choice remain future'
    );
    expect(timelineGuide).toContain('xterm-backed shell companion');
    expect(timelineGuide).toContain('observation cursor across');
  });

  it('guards dense operational table semantics instead of only table component presence', () => {
    const packageJson = readRepoFile('apps/web/package.json');
    const listViewSource = readAppSource('views/runs/RunListStateView.tsx');
    const runTableSource = readAppSource('views/runs/RunOperationalTable.tsx');
    const runTableModelSource = readAppSource('views/runs/runOperationalTableModel.ts');

    expect(packageJson).toContain('@tanstack/react-table');
    expect(listViewSource).toContain('parseRunOperationalTableSearchParams');
    expect(listViewSource).toContain('serializeRunOperationalTableSearchParams');
    expect(listViewSource).toContain('RunOperationalTable');
    expect(listViewSource).not.toContain('Card');
    expect(runTableSource).toContain('useReactTable');
    expect(runTableSource).toContain('data-slot="run-operational-table"');
    expect(runTableSource).toContain('getRowId: (row) => row.runId');
    expect(runTableModelSource).toContain('filterRunOperationalRows');
    expect(runTableModelSource).toContain('sortRunOperationalRows');
    expect(runTableModelSource).toContain('isKnownRunField');
  });

  it('keeps heading projection and semantic navigation free of a second state or route authority', () => {
    const table = readAppSource('views/runs/RunOperationalTable.tsx');
    const list = readAppSource('views/runs/RunListStateView.tsx');
    const heading = readAppSource('components/shell/ShellRouteHeading.tsx');
    const navigation = readAppSource('shell/shellNavigationModel.ts');
    const style = readAppSource('views/runs/RunOperationalTable.module.css');
    expect(table).toContain("from 'react-router'");
    expect(table).not.toContain('onOpenRun');
    expect(table).not.toContain("id: 'action'");
    expect(list).not.toContain('useNavigate');
    expect(list).not.toContain('max-w-6xl');
    expect(heading).not.toMatch(/useState|useReducer|\/stores\/|\/queries\//u);
    expect(navigation).toContain('view.placement.showRouteHeading');
    expect(navigation).not.toContain("view.path === '/runs'");
    expect(style).not.toMatch(/#[0-9a-fA-F]{3,8}\b|font-family:\s*['"]/u);
    expect(style).toContain('var(--font-sans)');
    expect(style).toContain('var(--font-mono)');
    expect(style).toContain('var(--focus-ring-width)');
  });

  it('keeps Runs presentation copy on the application-language token authority', () => {
    const copySource = readAppSource('views/runs/runStatesCopy.ts');
    const listSource = readAppSource('views/runs/RunListStateView.tsx');
    const workspaceSource = readAppSource('views/runs/RunWorkspaceStateView.tsx');
    const runTableSource = readAppSource('views/runs/RunOperationalTable.tsx');
    const eventTableSource = readAppSource('views/runs/RunEventTimelineTable.tsx');
    const routeBootstrapSource = readAppSource('views/runs/runsRouteBootstrap.ts');

    expect(copySource).toContain('useApplicationLanguageStore');
    expect(copySource).toContain('resolveRunStatesCopy');
    expect(copySource).toContain("runSummaryTabLabel: 'Summary'");
    expect(copySource).toContain("runSummaryTabLabel: 'Resumen'");
    expect(listSource).toContain('useRunStatesCopy');
    expect(workspaceSource).toContain('useRunStatesCopy');
    expect(workspaceSource).toContain('<Tabs');
    expect(workspaceSource).toContain('<TabsList');
    expect(workspaceSource).toContain('routeWorkbenchTabListClassName');
    expect(workspaceSource).toContain('routeWorkbenchTabTriggerClassName');
    expect(workspaceSource).toContain('aria-label={copy.runDetailSectionsLabel}');
    expect(workspaceSource).not.toContain('role="tablist"');
    expect(runTableSource).toContain('copy.runTableHeaders');
    expect(runTableSource).not.toContain("header: 'Run ID'");
    expect(eventTableSource).toContain('copy.eventTableHeaders');
    expect(eventTableSource).not.toContain("header: 'Level'");
    expect(routeBootstrapSource).toContain('resolveRunStatesCopy');
  });

  it('keeps dense table visual styling behind the route workbench token component', () => {
    const tokenSource = readAppSource('components/workbench/routeWorkbenchTableTokens.ts');
    const runStatusSource = readAppSource('views/runs/runStatesModel.ts');
    const runTableSource = readAppSource('views/runs/RunOperationalTable.tsx');
    const eventTableSource = readAppSource('views/runs/RunEventTimelineTable.tsx');
    const denseTableGuide = readRepoFile('docs/architecture/components/web/runs/component-runs.md');
    const visualTokenGuide = readRepoFile('docs/architecture/components/web/style-guide.md');
    const visualTokenStories = readRepoFile('docs/architecture/components/web/style-guide.md');

    expect(hasOwnedConcernDocblock(tokenSource)).toBe(true);
    expect(tokenSource).toContain('routeWorkbenchDenseTableClasses');
    expect(tokenSource).toContain('routeWorkbenchStatusToneClasses');
    expect(tokenSource).toContain('getRouteWorkbenchStatusToneClassName');

    expect(runStatusSource).toContain('getRouteWorkbenchStatusToneClassName');
    expect(runTableSource).toContain('routeWorkbenchDenseTableClasses');
    expect(eventTableSource).toContain('routeWorkbenchDenseTableClasses');
    expect(eventTableSource).toContain('getRouteWorkbenchStatusToneClassName');

    for (const source of [runStatusSource, runTableSource, eventTableSource]) {
      expect(source).not.toMatch(/\b(?:slate|gray|zinc)-(?:\d{2,3}|950)\b/);
      expect(source).not.toMatch(/\bbg-(?:red|yellow|green|blue)-\d{3}\b/);
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }

    for (const section of [
      '## Public API',
      '## Invariants',
      '## Transitions',
      '## Consumer Diagram',
      '## Consumers',
      'routeWorkbenchDenseTableClasses',
      'routeWorkbenchStatusToneClasses',
      'getRouteWorkbenchStatusToneClassName',
      '```mermaid',
    ]) {
      expect(visualTokenGuide).toContain(section);
    }

    for (const storyId of [
      'US-F24-RUNS-TOKEN-01',
      'US-F24-RUNS-TOKEN-02',
      'US-F24-RUNS-TOKEN-03',
    ]) {
      expect(visualTokenStories).toContain(storyId);
    }

    expect(denseTableGuide).toContain('Runs Dense Table Visual Tokens Component');
  });
});
