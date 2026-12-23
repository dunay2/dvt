/** Model return, inspector priority and camera boundaries share the same visible surface. */
import { expect, it } from 'vitest';
import { resolveFlowFrameTarget } from './canvasFlowFrameTarget';
import { cameraForFrame, outsideFrame } from './canvasViewportBounds';

const flow = {
  centerSurfaceVisible: false,
  modelWorkspace: { currentId: 'model-b', openIds: ['model-a', 'model-b'] },
  inspectorPanelVisible: false,
};
const panels = { inspectorPreferredTabRequestId: 8, inspectorTarget: null };

it.each([
  { y: 560, shift: 0 },
  { y: 580, shift: 0 },
  { y: 600, shift: -16 },
])('reveals only the clipped portion of a returning model at y=$y', ({ y, shift }) => {
  const inspection = resolveFlowFrameTarget(flow, panels, false);
  const anchor = { x: 0, y: 0, zoom: 0.8 };
  const frame = { clientWidth: 960, clientHeight: 600 };
  const a = {
    id: 'model-a',
    position: { x: 12, y: 14 },
    measured: { width: 350, height: 170 },
    data: {},
  };
  const b = { ...a, id: 'model-b', position: { x: 480, y } };
  const next = cameraForFrame(
    { anchor, inspection, grouped: false, width: 960, height: 600 },
    [a, b],
    frame,
    true
  );
  expect(outsideFrame(a, anchor, frame)).toBe(false);
  expect(outsideFrame(b, anchor, frame)).toBe(shift !== 0);
  expect(next.y).toBe(shift);
  expect(outsideFrame(b, next, frame)).toBe(false);
  expect(next.zoom).toBe(anchor.zoom);
  expect(next.x).toBe(anchor.x);
  expect(b.position).toEqual({ x: 480, y });
});

it('does not follow a hidden model editor, a foreign surface or a closed model', () => {
  expect(
    resolveFlowFrameTarget({ ...flow, centerSurfaceVisible: true }, panels, false)
  ).toBeUndefined();
  expect(resolveFlowFrameTarget(flow, panels, true)).toBeUndefined();
  expect(resolveFlowFrameTarget({ inspectorPanelVisible: false }, panels, false)).toBeUndefined();
  expect(
    resolveFlowFrameTarget(
      { ...flow, modelWorkspace: { currentId: null, openIds: [] } },
      panels,
      false
    )
  ).toBeUndefined();
});

it('gives explicit inspections priority by placement, without reusing a closed inspector', () => {
  const inspectorTarget = {
    kind: 'canonical-node' as const,
    nodeId: 'a',
    placementId: 'copy-a',
    workspaceScope: { tenantId: 'tenant', projectId: 'sales', environmentId: 'dev' },
  };
  const selection = { ...panels, inspectorTarget };
  expect(resolveFlowFrameTarget({ ...flow, inspectorPanelVisible: true }, selection, true)).toEqual(
    { id: 'copy-a', request: 8 }
  );
  expect(resolveFlowFrameTarget(flow, selection, false)?.id).toBe('model-b');
});
