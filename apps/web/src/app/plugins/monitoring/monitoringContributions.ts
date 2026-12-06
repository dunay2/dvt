import { Activity, Check, createLucideIcon, GitMerge, Minus, Play, X } from 'lucide-react';

import type { PluginContributions } from '../registry';
import type { LucideIcon } from 'lucide-react';
import {
  RUN_DETAIL_ROUTE_BOOTSTRAP_HANDLE,
  RUNS_ROUTE_BOOTSTRAP_HANDLE,
} from '../../views/runs/runsRouteBootstrap';
import { createDeferredView } from '../createDeferredView';

// ---------------------------------------------------------------------------
// monitoring plugin - static contributions v1
// ---------------------------------------------------------------------------

const MONITORING_PLUGIN_ID = 'monitoring';
const RunsView = createDeferredView(() => import('../../views/RunsView'));
const RunHistory = createLucideIcon('RunHistory', [
  ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', key: 'history' }],
  ['path', { d: 'M3 3v5h5', key: 'arrow' }],
  ['path', { d: 'm10 8 6 4-6 4Z', key: 'play' }],
]);

// Run status → overlay border color
const STATUS_BORDER_COLOR: Record<string, string> = {
  running: '#3b82f6', // blue-500
  success: '#22c55e', // green-500
  failed: '#ef4444', // red-500
  skipped: '#eab308', // yellow-500
};

type BadgeColor = 'green' | 'red' | 'yellow' | 'blue' | 'gray';

const STATUS_BADGE: Record<string, { icon: LucideIcon; color: BadgeColor }> = {
  running: { icon: Play, color: 'blue' },
  success: { icon: Check, color: 'green' },
  failed: { icon: X, color: 'red' },
  skipped: { icon: Minus, color: 'yellow' },
};

export const monitoringContributions: PluginContributions = {
  id: MONITORING_PLUGIN_ID,
  displayName: 'Monitoring',
  version: '1.0.0',
  capabilities: ['run.start', 'run.observe', 'run.cancel', 'canvas.overlay'],

  // ---- Views ---------------------------------------------------------------
  views: [
    {
      pluginId: MONITORING_PLUGIN_ID,
      id: 'monitoring.runs',
      path: '/runs',
      component: RunsView,
      handle: {
        routeBootstrap: RUNS_ROUTE_BOOTSTRAP_HANDLE,
      },
      placement: {
        kind: 'shell-nav',
        label: {
          key: 'navigation.runs',
          fallback: 'Runs',
          translations: { es: 'Ejecuciones' },
        },
        icon: RunHistory,
        order: 20,
        level: 'core',
        showRouteHeading: true,
      },
    },
    {
      pluginId: MONITORING_PLUGIN_ID,
      id: 'monitoring.run-detail',
      path: '/runs/:runId',
      // Same component - RunsView reads :runId from params internally
      component: RunsView,
      handle: {
        routeBootstrap: RUN_DETAIL_ROUTE_BOOTSTRAP_HANDLE,
      },
    },
  ],

  routeHeaderContributions: [
    {
      id: 'monitoring.runs.status',
      pluginId: MONITORING_PLUGIN_ID,
      routeId: 'runs',
      label: 'Runtime status',
      icon: Activity,
      order: 20,
      slot: 'status',
    },
  ],

  commandPaletteContributions: [
    {
      id: 'monitoring.open-runs',
      pluginId: MONITORING_PLUGIN_ID,
      title: 'Open runs',
      keywords: ['runtime', 'execution', 'monitoring'],
      order: 20,
      routeId: 'runs',
      onSelect: () => undefined,
    },
  ],

  bottomDiagnosticsContributions: [
    {
      id: 'monitoring.run-events',
      pluginId: MONITORING_PLUGIN_ID,
      label: 'Run events',
      order: 20,
      kind: 'events',
      routeId: 'runs',
    },
  ],

  // ---- Overlays ------------------------------------------------------------

  overlays: [
    // runtime overlay - colors nodes by their run execution status
    {
      id: 'runtime',
      label: 'Runtime Status',
      icon: Activity,
      mode: 'exclusive',
      priority: 100,
      nodeDecorator: (node, ctx) => {
        if (!ctx.activeRun) return null;
        const status = ctx.runStatusByNodeId.get(node.id);
        if (!status) return null;
        const borderColor = STATUS_BORDER_COLOR[status];
        return borderColor ? { borderColor } : null;
      },
    },

    // impact overlay - dims nodes not related to the selection
    {
      id: 'impact',
      label: 'Impact Highlight',
      icon: GitMerge,
      mode: 'additive',
      priority: 10,
      nodeDecorator: (node, ctx) => {
        if (ctx.selectedNodeIds.size === 0) return null;
        const isAffected =
          ctx.selectedNodeIds.has(node.id) ||
          ctx.upstreamOfSelected.has(node.id) ||
          ctx.downstreamOfSelected.has(node.id);
        return isAffected ? null : { dimmed: true };
      },
    },
  ],

  // ---- Node badges ---------------------------------------------------------

  nodeBadges: [
    {
      id: 'monitoring.run-status',
      pluginId: MONITORING_PLUGIN_ID,
      forKinds: 'all',
      priority: 100,
      getBadge: (node, ctx) => {
        if (!ctx.activeRunId) return null;
        const status = ctx.runStatusByNodeId.get(node.id);
        if (!status || status === 'idle') return null;
        const badge = STATUS_BADGE[status];
        return {
          icon: badge?.icon,
          color: badge?.color ?? 'gray',
          position: 'top-right',
          tooltip: `Run status: ${status}`,
        };
      },
    },
  ],
};
