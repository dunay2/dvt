/** The same authorized selection governs a Code file, the Flow plan and its blocker. */
import { describe, expect, it } from 'vitest';

import { dbtModelProjection as projection } from '../canvas/canvasDbtModelReference.test-fixtures';
import { presentPlanRunReadiness } from '../canvas/canvasReadinessPresentation';
import { evaluateCanvasExecutionGraph } from '../canvas/canvasExecutionGraph';
import { buildDbtProjectFileExecutionStrategy } from '../canvas/dbtProjectFileExecutionStrategy';
import { observeCodeFilePlan, prepareCodeFileModel } from './codeFileModelPlan';

const base = projection.nodes[0]!;
const score = {
  ...base,
  uniqueId: 'model.demo.score',
  name: 'score',
  originalFilePath: 'models/score.py',
};
const report = {
  ...base,
  uniqueId: 'model.demo.report',
  name: 'report',
  originalFilePath: 'models/report.sql',
};
const project = {
  ...projection,
  nodes: [base, score, report],
  edges: [
    {
      id: 'a',
      sourceUniqueId: base.uniqueId,
      targetUniqueId: score.uniqueId,
      relation: 'dependency' as const,
    },
    {
      id: 'b',
      sourceUniqueId: score.uniqueId,
      targetUniqueId: report.uniqueId,
      relation: 'dependency' as const,
    },
  ],
};

describe('Python dependencies on the dbt PostgreSQL profile', () => {
  it.each([score, report])('identifies the Python model when selecting $name', ({ uniqueId }) => {
    const model = prepareCodeFileModel(project, uniqueId);
    expect(model.graph.canPlanGraph).toBe(false);
    const state = observeCodeFilePlan(model, { allowed: true }, null);
    expect(presentPlanRunReadiness(state, 'es').summary).toMatch(
      /PostgreSQL.*Python.*model\.demo\.score.*SQL/
    );
    expect(presentPlanRunReadiness(state, 'en').summary).toMatch(
      /PostgreSQL.*Python.*model\.demo\.score.*SQL/
    );
    const denied = observeCodeFilePlan(
      model,
      { allowed: false, reason: 'authorization_denied' },
      null
    );
    expect(presentPlanRunReadiness(denied, 'es').summary).not.toContain('model.demo.score');
  });

  it.each(['docs generate', 'build'] as const)(
    'rejects %s even with a narrowed command graph',
    (command) => {
      const { context } = prepareCodeFileModel(project, report.uniqueId);
      const registeredStrategy = buildDbtProjectFileExecutionStrategy(project, {
        command,
        resourceId: report.uniqueId,
      });
      const graph = evaluateCanvasExecutionGraph({ ...context, registeredStrategy });
      expect(graph.failure).toMatchObject({
        cause: 'dbt_python_unsupported',
        resourceId: score.uniqueId,
      });
    }
  );

  it('keeps the upstream SQL model selectable despite downstream Python', () => {
    const { graph } = prepareCodeFileModel(project, base.uniqueId);
    expect(graph.canPlanGraph).toBe(true);
    expect(graph.selectedNodeIds).toEqual([base.uniqueId]);
  });
});
