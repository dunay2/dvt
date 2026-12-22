/**
 * Own the canonical identity and portable presentation of a saved Flow view.
 * @baseline ADR-0060: dbt Project Authoring Authority
 * @decision Bind layout to one authorized workspace and a canonical, flat filename.
 * @consequence Readers and commands agree on scope without serializing graph semantics.
 * @version 1.0.0
 */
import { z } from 'zod';

export const MIN_CANVAS_ZOOM = 0.1;
export const MAX_CANVAS_ZOOM = 2;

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
const color = z.custom<`#${string}`>((v) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v));
const point = z.object({ x: z.number().finite(), y: z.number().finite() }).strict();
const presentation = z
  .object({
    canvasId: id,
    viewport: point.extend({ zoom: z.number().min(MIN_CANVAS_ZOOM).max(MAX_CANVAS_ZOOM) }),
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
export const FlowViewV1Schema = presentation
  .extend({
    version: z.literal(1),
    scope: z.object({ tenantId: id, projectId: id, environmentId: id }).strict(),
    positions: z
      .array(point.extend({ id }))
      .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length),
  })
  .strict();

export type FlowPresentation = z.infer<typeof presentation>;
export type FlowView = z.infer<typeof FlowViewV1Schema>;

export function readFlowView(content: string, scope: FlowView['scope']): FlowView {
  const view = FlowViewV1Schema.parse(JSON.parse(content));
  assertViewScope(view, scope);
  return view;
}

export function assertViewScope({ scope: saved }: FlowView, scope: FlowView['scope']): void {
  const fields = ['tenantId', 'projectId', 'environmentId'] as const;
  if (fields.some((key) => saved[key] !== scope[key])) throw new Error('View scope mismatch');
}
