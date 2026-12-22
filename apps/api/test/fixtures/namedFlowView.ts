/** Isolated named view with no physical data dependencies. */
import { FlowViewV1Schema } from '@dvt/contracts';

import type { WorkspaceStorageScope } from '../../src/application/ports/workspaceFiles.js';

export const viewPath = 'views/Índice de ventas.flow.json';
export function namedFlowView(scope: WorkspaceStorageScope): string {
  return JSON.stringify(
    FlowViewV1Schema.parse({
      scope,
      version: 1,
      canvasId: 'sales',
      viewport: { x: 12, y: -7, zoom: 1.25 },
      compact: true,
      files: false,
      positions: [{ id: 'one', x: 10, y: 15 }],
      settings: {
        palette: '#000000',
        gridColor: '#101010',
        gridSize: 10,
        gridVisible: true,
        snap: false,
        impact: false,
        columns: false,
      },
    })
  );
}
