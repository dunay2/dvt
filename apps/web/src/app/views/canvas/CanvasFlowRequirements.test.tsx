// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent, screen } from '@testing-library/dom';
import { describe, it, expect, vi } from 'vitest';
import { buildCanvasShellProps, buildPlanRunReadiness } from './CanvasShell.testHarness';
import { requirementContribution } from './CanvasFlowRequirements';
import { requirementConflict, type FlowRequirements } from './canvasRequirementPolicy';

const outputs: {
  id: string;
  name: string;
  publication?: { modelId: string; connectionId: string; inputs: string[] };
}[] = [
  {
    id: 'quality',
    name: 'Quality',
    publication: { modelId: 'quality', connectionId: 'pg', inputs: [] },
  },
  {
    id: 'sink',
    name: 'Publish',
    publication: { modelId: 'model', connectionId: 'pg', inputs: [] },
  },
  {
    id: 'other',
    name: 'Other',
    publication: { modelId: 'other', connectionId: 'other', inputs: [] },
  },
  { id: 'preview', name: 'Sample' },
];

describe('Flow inspector requirements', () => {
  it('checks the limit of a downstream publication through physical reads', () => {
    const roots = ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      name: id,
      publication: { modelId: id, connectionId: 'pg', inputs: id === 'c' ? ['a'] : [] },
    }));
    expect(requirementConflict([{ publicationId: 'a', requires: ['b'] }], roots, 'b', 'd')).toEqual(
      'limit'
    );
  });

  it('pins the change to the selected Sink and saved revision, and protects cyclic and read-only edits', async () => {
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    const command = vi.fn().mockResolvedValue('rev-2');
    const { panels } = buildCanvasShellProps({
      panels: {
        activeCanvasId: 'sales',
        inspectorNode: {
          id: 'model',
          name: 'Sales',
          kind: 'dvt:transform',
          pluginId: 'dvt',
          status: 'idle',
          role: 'transform',
          tags: [],
        },
      },
    });
    const readiness = buildPlanRunReadiness({
      diagnostic: { blocker: 'plan_integrity', message: 'Choose', outputCandidates: outputs },
    });
    const show = async (rules: FlowRequirements, editable = true): Promise<void> => {
      const activeCanvas = {
        id: 'sales',
        title: 'Sales',
        kind: 'project',
        publicationRequirements: rules,
      };
      const [field] = requirementContribution(
        { ...panels, activeCanvas, canEditNode: editable },
        readiness,
        command,
        'rev-1'
      );
      expect(field).toMatchObject({ sectionId: 'general', nodeId: 'model' });
      await act(async () => root.render(field!.content));
    };
    const quality = (): HTMLInputElement =>
      screen.getByRole('checkbox', { name: /Quality/ }) as HTMLInputElement;
    try {
      await show(undefined);
      expect(screen.getAllByRole('checkbox')).toHaveLength(1);
      await act(async () =>
        fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } })
      );
      expect(command).toHaveBeenLastCalledWith({
        kind: 'stage',
        flowId: 'sales',
        revision: 'rev-1',
        publicationId: 'sink',
        stage: 1,
      });
      await act(async () => fireEvent.click(quality()));
      expect(command).toHaveBeenCalledWith({
        kind: 'requirement',
        flowId: 'sales',
        revision: 'rev-1',
        publicationId: 'sink',
        predecessorId: 'quality',
        required: true,
      });
      await show([{ publicationId: 'sink', requires: ['quality'] }]);
      expect(quality().checked).toBe(true);
      await act(async () => fireEvent.click(quality()));
      expect(command).toHaveBeenLastCalledWith(expect.objectContaining({ required: false }));
      await show([{ publicationId: 'quality', requires: ['sink'] }]);
      expect(quality().disabled).toBe(true);
      expect(screen.getByText(/create a cycle/)).toBeTruthy();
      outputs[0]!.publication!.inputs.push('sink');
      await show(undefined);
      expect(quality().disabled).toBe(true);
      await show(undefined, false);
      expect(quality().matches(':disabled')).toBe(true);
    } finally {
      await act(async () => root.unmount());
    }
  });
});
