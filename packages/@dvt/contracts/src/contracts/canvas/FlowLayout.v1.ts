/**
 * Explicitly saved Flow layout, independent from the renderer and from execution semantics.
 * @baseline ADR-0064: Visual metadata carries no execution authority.
 * @decision Persist the viewport and display settings as layout data within the Flow.
 * @version 1.0.0
 */
import { z } from 'zod';

export const MIN_CANVAS_ZOOM = 0.1;
export const MAX_CANVAS_ZOOM = 2;

const color = z.custom<`#${string}`>((v) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v));
const point = z.object({ x: z.number().finite(), y: z.number().finite() }).strict();
export const FlowLayoutV1Schema = z
  .object({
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
export type FlowLayout = z.infer<typeof FlowLayoutV1Schema>;
