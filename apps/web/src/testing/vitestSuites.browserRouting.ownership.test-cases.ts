// @vitest-environment node
/**
 * Owned concern: browser consumer ownership.
 * @reason GH-3765 separates proof contracts without weakening their existing assertions.
 * @consequence The existing architecture entry registers every family in one isolated runtime.
 */
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WEB_CYPRESS_SPECS } from '../../cypress.changed';
import { resolveWebVitestChangedSuitePlan } from '../../vitest/changedPlan';
import { liveCommand } from './vitestSuites.browserRouting.fixtures';
import {
  browserModules,
  reachesModule,
  runtimeImports,
} from './vitestSuites.browserRouting.moduleGraph';

export function registerBrowserRoutingOwnership(): void {
  describe('browser consumer ownership', () => {
    it('routes publication, inspector and explorer changes to their actual runtimes', () => {
      for (const path of [
        'apps/web/cypress/e2e/canvas/canvas-dvt-flow-publication-live.cy.ts',
        'apps/web/cypress/e2e/canvas/canvas-dvt-dependent-publication-live.cy.ts',
        'apps/web/cypress/support/dependentPublicationDraft.ts',
      ]) {
        expect(resolveWebVitestChangedSuitePlan([path]).browserCommands).toEqual([liveCommand]);
      }
      const inspector = resolveWebVitestChangedSuitePlan([
        'apps/web/cypress/support/canvasInspectorNavigation.ts',
      ]);
      expect(inspector.browserCommands).toMatchObject([
        {
          capability: 'controlled',
          specPaths: ['apps/web/cypress/e2e/canvas/canvas-connection-provenance.cy.ts'],
        },
      ]);
      const explorer = resolveWebVitestChangedSuitePlan([
        'apps/web/cypress/support/workbenchExplorer.ts',
      ]);
      expect(explorer.browserCommands).toMatchObject([
        { capability: 'controlled', specPaths: WEB_CYPRESS_SPECS.controlled },
        liveCommand,
      ]);
    });

    it('routes the real native keyboard support closure through both complete consumer baselines', () => {
      // A shared input adapter omitted from routing made otherwise admitted shell changes fail closed.
      const helperPath = 'apps/web/cypress/support/nativeKeyboard.ts';
      const graph = new Map(
        [...browserModules].map(([path, ast]) => [path, runtimeImports(path, ast)])
      );
      const target = resolve('cypress/support/nativeKeyboard.ts');
      const consumers = [...browserModules.keys()]
        .filter((path) => path.endsWith('.cy.ts') && reachesModule(graph, path, target))
        .map((path) => `apps/web/${path.slice(resolve('.').length + 1).replaceAll('\\', '/')}`)
        .sort();
      const expectedConsumers = [
        ['controlled', 'apps/web/cypress/e2e/canvas/canvas-connection-provenance.cy.ts'],
        ['available', 'apps/web/cypress/e2e/canvas/canvas-dvt-join-preview-live.cy.ts'],
        ['available', 'apps/web/cypress/e2e/canvas/canvas-dvt-sink-publication-live.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/canvas/canvas-happy-path-draggable.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/canvas/canvas-model-composition.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/canvas/canvas-model-output-toggle.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/canvas/canvas-model-sql-authoring.cy.ts'],
        ['available', 'apps/web/cypress/e2e/canvas/canvas-postgres-typed-join-live.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/canvas/canvas-project-snapshot-roundtrip.cy.ts'],
        ['available', 'apps/web/cypress/e2e/canvas/canvas-relational-workbench-cross.cy.ts'],
        ['available', 'apps/web/cypress/e2e/canvas/canvas-relational-workbench-output-code.cy.ts'],
        [
          'controlled',
          'apps/web/cypress/e2e/canvas/canvas-relational-workbench-pending-join.cy.ts',
        ],
        ['available', 'apps/web/cypress/e2e/canvas/canvas-transform-stage.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/canvas/canvas-visual-audit.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/canvas/code-workbench-references.cy.ts'],
        ['available', 'apps/web/cypress/e2e/dbt/dbt-model-navigation-live.cy.ts'],
        ['available', 'apps/web/cypress/e2e/dbt/dbt-model-sql-reapplication-live.cy.ts'],
        ['available', 'apps/web/cypress/e2e/dbt/dbt-project-file-projection-live.cy.ts'],
        ['available', 'apps/web/cypress/e2e/dbt/native-model-publication-live.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/runs/runs-runtime-contract.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/shell/canvas-workbench-screen-composition.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/shell/route-workbench-slots.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/shell/shell-context-menu.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/shell/shell-layout-contract.cy.ts'],
        ['available', 'apps/web/cypress/e2e/sql/sql-worksheet-analytics-live.cy.ts'],
        ['controlled', 'apps/web/cypress/e2e/sql/sql-worksheet.cy.ts'],
      ] as const;
      expect(consumers).toEqual(expectedConsumers.map(([, consumer]) => consumer).sort());
      for (const [capability, consumer] of expectedConsumers) {
        expect(
          Object.entries(WEB_CYPRESS_SPECS)
            .filter(([, paths]) => paths.includes(consumer))
            .map(([capability]) => capability),
          consumer
        ).toEqual([capability]);
      }
      const plan = resolveWebVitestChangedSuitePlan([helperPath]);
      expect(plan.commandPlan).toEqual([]);
      expect(plan.browserCommands).toMatchObject([
        { capability: 'controlled', specPaths: WEB_CYPRESS_SPECS.controlled },
        liveCommand,
      ]);
      expect(plan.browserFiles).toEqual([
        helperPath,
        ...WEB_CYPRESS_SPECS.controlled,
        ...WEB_CYPRESS_SPECS.available,
      ]);
    });

    it('admits retained shell menu consumers in their actual independent runtimes', () => {
      const controlled = 'apps/web/cypress/e2e/templates/templates-workbench.cy.ts';
      const available = 'apps/web/cypress/e2e/shell/active-project-creation-live.cy.ts';
      const controlledPlan = resolveWebVitestChangedSuitePlan([controlled]);
      expect(controlledPlan.browserCommands).toMatchObject([
        { capability: 'controlled', specPaths: [controlled] },
      ]);
      expect(resolveWebVitestChangedSuitePlan([available]).browserCommands).toEqual([liveCommand]);
      const body = browserModules.get(resolve(available.slice('apps/web/'.length)))!.getText();
      expect(body).toContain('visitWithLiveWorkspaceSession');
      expect(body).toContain('hasLiveProtectedRuntimeEnv');
      expect(body).not.toContain('liveProjectCreation');
      expect(body).not.toContain('this.skip');
    });

    it('routes all real source-import helper consumers to the available runtime', () => {
      const graph = new Map(
        [...browserModules].map(([path, ast]) => [path, runtimeImports(path, ast)])
      );
      const target = resolve('cypress/support/liveWarehouseSourceImport.ts');
      const consumers = [...browserModules.keys()]
        .filter((path) => path.endsWith('.cy.ts') && reachesModule(graph, path, target))
        .map((path) => `apps/web/${path.slice(resolve('.').length + 1).replaceAll('\\', '/')}`)
        .sort();
      expect(consumers.length).toBeGreaterThan(0);
      for (const consumer of consumers) {
        expect(
          Object.entries(WEB_CYPRESS_SPECS)
            .filter(([, paths]) => paths.includes(consumer))
            .map(([capability]) => capability),
          consumer
        ).toEqual(['available']);
      }
      for (const path of [...consumers, 'apps/web/cypress/support/liveWarehouseSourceImport.ts']) {
        expect(resolveWebVitestChangedSuitePlan([path]).browserCommands).toEqual([liveCommand]);
      }
    });

    it('admits the real project-authoring consumers in the available runtime', () => {
      const graph = new Map(
        [...browserModules].map(([path, ast]) => [path, runtimeImports(path, ast)])
      );
      const target = resolve('cypress/support/liveProjectAuthoring.ts');
      const consumers = [...browserModules.keys()]
        .filter((path) => path.endsWith('.cy.ts') && reachesModule(graph, path, target))
        .sort();
      const expected = [
        'canvas-dvt-join-preview-live',
        'canvas-dvt-sink-publication-live',
        'canvas-first-authoring-live',
        'canvas-graph-search-filter-live',
        'canvas-minimap-focus-live',
        'canvas-postgres-typed-join-live',
        'canvas-source-identity-live',
        'canvas-source-import-live-clean',
      ].map((name) => `apps/web/cypress/e2e/canvas/${name}.cy.ts`);
      expected.push(
        'apps/web/cypress/e2e/dbt/native-model-publication-live.cy.ts',
        'apps/web/cypress/e2e/shell/active-project-creation-live.cy.ts',
        'apps/web/cypress/e2e/sql/sql-worksheet-analytics-live.cy.ts'
      );
      expect(consumers).toEqual(
        expected.map((path) => resolve(path.replace('apps/web/', ''))).sort()
      );
      for (const path of expected) {
        const plan = resolveWebVitestChangedSuitePlan([path]);
        expect(
          plan.browserCommands.map((command) => command.capability),
          path
        ).toEqual(['available']);
      }
      expect(
        resolveWebVitestChangedSuitePlan([
          'apps/web/cypress/support/liveProjectAuthoring.ts',
        ]).browserCommands.map((command) => command.capability)
      ).toEqual(['available']);
    });
  });
}
