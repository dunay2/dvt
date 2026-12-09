// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { buildSemanticWorkbenchFixture } from '../../labs/semanticWorkbenchFixture';
import { CanvasRelationalTreeWorkbench } from './CanvasRelationalTreeWorkbench';
import { projectSubstraitToPostgresSql } from '@dvt/postgres-projection';
import { fireEvent } from '@testing-library/dom';
import { JoinRel_JoinType } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { CanvasRelationalTreeJoinEditor } from './CanvasRelationalTreeJoinEditor';
import { CanvasRelationFields } from './CanvasRelationFields';
import { RelationAnalysisTestHost } from './SelectedUnaryForm.test-support';
import {
  setupWorkbenchTest,
  root,
  container,
  COPY,
} from './CanvasRelationalTreeWorkbench.test-support';
import { createSourceJoin } from './canvasSourceJoin';
import { source } from './canvasRelationalOperator.test-support';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { querySelectedJoin } from './canvasSelectedJoin';
import { graphJoin, graphModel } from './canvasRelationGraph.test-support';
import { replaceSelectedJoinConditions } from './canvasSelectedJoinPredicate';

describe('selected JOIN type control', () => {
  setupWorkbenchTest();

  it('navigates from an unconditional JOIN warning to the condition and keeps the saved model', async () => {
    const { session, sources } = graphJoin();
    const saved = await replaceSelectedJoinConditions(session, {
      relationId: session.rootId,
      expectedRevision: session.revision,
      formula: 'EQUAL(1, 1)',
    });
    const model = graphModel(saved);
    const apply = vi.fn(() => ({ outcome: 'no_changes' }) as const);
    const edges = sources.map(({ id }) => ({
      id,
      sourceId: id,
      targetId: model.id,
      relation: 'lineage' as const,
    }));
    vi.stubGlobal('CSS', { escape: (value: string) => value });
    try {
      await act(async () =>
        root.render(
          <CanvasRelationalTreeWorkbench
            transformNode={model}
            nodes={[...sources, model]}
            edges={edges}
            copy={COPY}
            authoring={{ canEditNode: true, onApplyNodeDraft: apply }}
          />
        )
      );
      const notice = container.querySelector<HTMLButtonElement>(
        '[data-slot="canvas-relational-join-diagnostic"]'
      )!;
      expect(notice.getAttribute('aria-label')).toBe('Review always-true JOIN condition');
      await act(async () => {
        notice.focus();
        notice.click();
      });
      await vi.waitFor(() => {
        const target = container.querySelector('[data-slot="canvas-operation-properties-tab"]');
        expect(target?.getAttribute('aria-selected')).toBe('true');
        expect(target?.closest('[data-canvas-inspector]')?.getAttribute('data-relation-id')).toBe(
          session.rootId
        );
        expect(document.activeElement).toBe(target);
        expect(container.textContent).toContain('matches every left row with every right row');
      });
      expect(apply).not.toHaveBeenCalled();
    } finally {
      session.dispose();
      vi.unstubAllGlobals();
    }
  });
  it('opens a configured JOIN glyph independently and cancels its working-copy change', async () => {
    const { transform, sources, edges } = buildSemanticWorkbenchFixture();
    const onApplyNodeDraft = vi.fn(() => ({ outcome: 'no_changes' }) as const);
    const render = async (editable: boolean): Promise<void> => {
      await act(async () =>
        root.render(
          <CanvasRelationalTreeWorkbench
            transformNode={transform}
            nodes={[...sources, transform]}
            edges={edges}
            copy={COPY}
            authoring={{ canEditNode: editable, onApplyNodeDraft }}
          />
        )
      );
    };
    const trigger = '[data-slot="canvas-join-type-trigger"]';
    const card = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
    await render(false);
    expect(container.querySelector(card)).not.toBeNull();
    expect(container.querySelector(trigger)).toBeNull();
    await render(true);
    const button = container.querySelector<HTMLButtonElement>(trigger);
    expect(button).not.toBeNull();
    expect(button!.closest('[role="treeitem"]')).toBeNull();
    const previouslySelected = container.querySelector('[aria-selected="true"][role="treeitem"]');
    await act(async () => fireEvent.keyDown(button!, { key: 'Enter' }));
    const options = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitemradio"]'));
    expect(container.querySelector('[aria-selected="true"][role="treeitem"]')).toBe(
      previouslySelected
    );
    const left = options.find((item) => item.textContent === 'LEFT JOIN');
    expect(left).toBeDefined();
    await act(async () => fireEvent.click(left!));
    expect(container.querySelector(card)?.textContent).toContain('LEFT JOIN');
    expect(onApplyNodeDraft).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent.click(container.querySelector('[data-slot="canvas-relational-tree-cancel"]')!)
    );
    expect(container.querySelector(card)?.textContent).toContain('INNER JOIN');
    expect(onApplyNodeDraft).not.toHaveBeenCalled();
  });

  it.each([JoinRel_JoinType.LEFT, JoinRel_JoinType.RIGHT, JoinRel_JoinType.OUTER])(
    'persists type %s without replacing the selected relation',
    async (joinType) => {
      const requiredInput = (name: string): Parameters<typeof createSourceJoin>[0]['left'] => ({
        source: source(name),
        fields: ['customer_id'],
        fieldNullabilities: [false],
      });
      const document = createSourceJoin({
        left: requiredInput('left'),
        right: requiredInput('right'),
        leftFieldName: 'customer_id',
        rightFieldName: 'customer_id',
        targetNodeId: 'model',
      });
      const session = new CanvasRelationAnalysisSession('model');
      session.receive(document);
      const id = session.rootId;
      let saved = document;
      function Host(): React.JSX.Element {
        const [draft, setDraft] = useState(document);
        return (
          <RelationAnalysisTestHost document={draft}>
            <CanvasRelationalTreeJoinEditor
              copy={COPY}
              selectedRelationId={id}
              onChange={(next) => {
                saved = next;
                setDraft(next);
              }}
            />
            <CanvasRelationFields relationId={id} />
          </RelationAnalysisTestHost>
        );
      }
      await act(async () => root.render(<Host />));
      const select = container.querySelector<HTMLSelectElement>(
        '[data-slot="canvas-relational-tree-join-type"]'
      )!;
      expect(
        Array.from(select.options).find(
          (option) => Number(option.value) === JoinRel_JoinType.LEFT_SEMI
        )?.disabled
      ).toBe(true);
      await act(async () => fireEvent.change(select, { target: { value: String(joinType) } }));
      expect(select.parentElement?.textContent).not.toContain('unavailable');
      const outputTypes = [
        ...container.querySelectorAll('[data-slot="canvas-relation-fields"] dd'),
      ];
      expect(outputTypes.map((column) => column.textContent)).toEqual([
        joinType === JoinRel_JoinType.LEFT ? 'string' : 'string · Allows nulls',
        joinType === JoinRel_JoinType.RIGHT ? 'string' : 'string · Allows nulls',
      ]);
      const sql = await projectSubstraitToPostgresSql(saved);
      const expectedSql = joinType === JoinRel_JoinType.OUTER ? 'FULL' : JoinRel_JoinType[joinType];
      expect(sql.sql).toMatch(new RegExp(expectedSql + '(?: OUTER)? JOIN', 'i'));
      const reopened = new CanvasRelationAnalysisSession('model');
      reopened.receive(saved);
      expect(await querySelectedJoin(reopened, id, reopened.revision)).toMatchObject({
        type: joinType,
      });
      expect(saved.sidecar.relations.map((binding) => binding.relationId)).toEqual(
        document.sidecar.relations.map((binding) => binding.relationId)
      );
      expect(container.querySelector('[role="alert"]')).toBeNull();
    }
  );
});
