// @vitest-environment jsdom
/** Prove explicit SQL actions, late-response fencing and existing Model command handoff. */
import React, { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fireEvent, getByRole, waitFor } from '@testing-library/dom';
import { afterEach, expect, vi } from 'vitest';
import {
  TRANSFORM_DATA_SAMPLE_CONTRACT_VERSION,
  TransformSqlDraftDataSampleResponseSchema,
  type ExecuteWorkspaceSqlRequest,
  type ModelSqlCompilationRequest,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

import { AppServicesProvider } from '../../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { transformNode, sourceRef } from '../CanvasRelationalTreeWorkbench.test-support';
import type { CanvasRelationalTreeWorkbenchHandle } from '../useCanvasRelationalTreeWorkbenchHandle';
import type {
  CanvasRelationalTreeAuthoringContract,
  CanvasModelLayoutCapture,
} from '../canvasRelationalTreeWorkbench.types';
import { CanvasModelSqlPanel } from './CanvasModelSqlPanel';
import { modelSqlContext as context, proposal } from './modelSqlProtocol.test-fixtures';
import { buildSqlWorksheetTestResponse } from '../../sql/sqlWorksheet.test-fixtures';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | undefined;
export let container: HTMLDivElement;
export let dataHost: HTMLDivElement;
afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  dataHost?.remove();
  useApplicationLanguageStore.setState({ language: 'en' });
});
export async function mount(captureGeneratedLayout?: CanvasModelLayoutCapture) {
  useApplicationLanguageStore.setState({ language: 'en' });
  container = documentElement();
  dataHost = documentElement();
  root = createRoot(container);
  const ref = createRef<CanvasRelationalTreeWorkbenchHandle>();
  const visual = createRef<CanvasRelationalTreeWorkbenchHandle>();
  const onApplyNodeDraft = vi.fn<CanvasRelationalTreeAuthoringContract['onApplyNodeDraft']>(() => ({
    outcome: 'no_changes',
  }));
  const query = {
    context: vi.fn(async () => context),
    compile: vi.fn(async (input: ModelSqlCompilationRequest) => proposal(input)),
    preview: vi.fn(async (input: ModelSqlCompilationRequest) =>
      TransformSqlDraftDataSampleResponseSchema.parse({
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        contextSha256: input.contextSha256,
        sqlSha256: sha256HexUtf8(input.sql),
        sample: {
          contractVersion: TRANSFORM_DATA_SAMPLE_CONTRACT_VERSION,
          canvasId: input.canvasId,
          transformNodeId: input.transformNodeId,
          draftRevision: input.draftRevision,
          semanticPlanSha256: proposal(input).semanticDocument.semanticPlan.sha256,
          columns: [{ name: 'orders_id', type: 'text', nullable: true }],
          rows: [{ values: ['SQL_ROW_3944'] }],
          truncated: false,
          limit: 20,
          provenance: {
            mode: 'live',
            sourceRefs: [sourceRef('orders')],
            queriedAt: '2026-11-17T00:00:00.000Z',
            navigation: 'bounded-first-page',
            limit: 20,
          },
        },
      })
    ),
  };
  const onOpenData = vi.fn();
  const sqlWorksheet = {
    execute: vi.fn(async (input: ExecuteWorkspaceSqlRequest) =>
      buildSqlWorksheetTestResponse(input)
    ),
    listHistory: vi.fn(),
    getExecution: vi.fn(),
  };
  const render = (revision = 'r1') =>
    root!.render(
      <AppServicesProvider overrides={{ canvasModelSqlQuery: query, sqlWorksheet }}>
        <CanvasModelSqlPanel
          ref={ref}
          panelId="sql-panel"
          canvasId="canvas"
          node={transformNode()}
          revision={revision}
          open
          active
          visual={visual}
          authoring={{ canEditNode: true, onApplyNodeDraft }}
          ownsData
          dataHost={dataHost}
          onOpenData={onOpenData}
          captureGeneratedLayout={captureGeneratedLayout}
          onClose={vi.fn()}
        />
      </AppServicesProvider>
    );
  await act(async () => render());
  await waitFor(() => expect(query.context).toHaveBeenCalled());
  const type = async (sql: string) => {
    await act(async () => {
      fireEvent.input(getByRole(container, 'textbox', { name: 'Model SQL source' }), {
        target: { value: sql },
      });
    });
  };
  const click = async (name: string) => {
    await act(async () => {
      fireEvent.click(getByRole(container, 'button', { name }));
    });
  };
  return { ref, visual, query, sqlWorksheet, onApplyNodeDraft, onOpenData, type, click, render };
}
function documentElement() {
  const element = globalThis.document.createElement('div');
  globalThis.document.body.append(element);
  return element;
}
