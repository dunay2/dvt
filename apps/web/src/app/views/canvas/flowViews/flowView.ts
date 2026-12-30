/** Only serializable presentation state crosses the Workspace Files boundary. */
import { z } from 'zod';
import type { Node, NodePositionChange } from '@xyflow/react';
import type { WorkspaceFileVersionScope } from '../../../ports/workspace';
import { validCanvasViewport } from '../canvasViewportBounds';
import type { CanvasHexColor } from '../canvasPalette';

const namePattern = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,79}$/u;
const reserved = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
export function flowViewPath(value: string): string | null {
  const name = value.trim().normalize('NFC');
  return namePattern.test(name) && !reserved.test(name) ? 'views/' + name + '.flow.json' : null;
}
export function flowViewName(path: string): string | null {
  const name = path.slice('views/'.length, -'.flow.json'.length);
  return flowViewPath(name) === path ? name : null;
}
const id = z.string().min(1);
const color = z.custom<CanvasHexColor>((v) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v));
const point = z.object({ x: z.number().finite(), y: z.number().finite() }).strict();
const presentation = z
  .object({
    canvasId: id,
    viewport: point.extend({ zoom: z.number() }).refine(validCanvasViewport),
    compact: z.boolean(),
    files: z.boolean(),
    settings: z
      .object({
        palette: color,
        gridColor: color,
        gridSize: z.number().positive().max(100),
        gridVisible: z.boolean(),
        snap: z.boolean(),
        impact: z.boolean(),
        columns: z.boolean(),
      })
      .strict(),
  })
  .strict();
const documentSchema = presentation
  .extend({
    version: z.literal(1),
    scope: z.object({ tenantId: id, projectId: id, environmentId: id }).strict(),
    positions: z
      .array(point.extend({ id }))
      .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length),
  })
  .strict();

export type FlowPresentation = z.infer<typeof presentation>;
export type FlowView = z.infer<typeof documentSchema>;

export function encodeFlowView(
  { tenantId, projectId, environmentId }: WorkspaceFileVersionScope,
  view: FlowPresentation,
  nodes: readonly Node[]
): string {
  const positions = nodes
    .map(({ id, position: { x, y } }) => ({ id, x, y }))
    .sort((a, b) => a.id.localeCompare(b.id, 'en'));
  const parsed = documentSchema.parse({
    ...view,
    version: 1,
    scope: { tenantId, projectId, environmentId },
    positions,
  });
  return JSON.stringify(parsed, null, 2) + '\n';
}
export function readFlowView(content: string, scope: WorkspaceFileVersionScope): FlowView {
  const view = documentSchema.parse(JSON.parse(content));
  assertViewScope(view, scope);
  return view;
}
export function restorePositions(view: FlowView, nodes: readonly Node[]): NodePositionChange[] {
  const visible = new Set(nodes.map((node) => node.id));
  return view.positions
    .filter((row) => visible.has(row.id))
    .map(({ id, x, y }) => ({ id, type: 'position', position: { x, y } }));
}

export function assertViewScope(
  { scope: saved }: FlowView,
  scope: WorkspaceFileVersionScope
): void {
  const fields = ['tenantId', 'projectId', 'environmentId'] as const;
  if (fields.some((key) => saved[key] !== scope[key])) throw new Error('View scope mismatch');
}
