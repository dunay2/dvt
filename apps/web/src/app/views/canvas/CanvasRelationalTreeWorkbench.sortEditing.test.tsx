import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
// @vitest-environment jsdom
/** Verify direct entry into an editable Sort without changing the saved document. */
import React, { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SortField_SortDirection } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { applyDvtSubstraitSort } from './canvasSortFetch.test-support';
import { projectionScenario } from './canvasProjectionScenario.test-support';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { CanvasRelationalTreeWorkbench } from './CanvasRelationalTreeWorkbench';
import {
  setupWorkbenchTest,
  COPY,
  transformNode,
  root,
  container,
  sourceNode,
  sourceRef,
  edge,
} from './CanvasRelationalTreeWorkbench.test-support';

describe('sort card editing', () => {
  setupWorkbenchTest();
  it('opens the editable criteria on the first pencil click without applying the plan', async () => {
    const pilot = projectionScenario({ sourceNodeId: 'source', targetNodeId: 'transform' });
    const { index } = deriveSubstraitSchemas(pilot);
    pilot.sidecar.relations[0]!.sourceRef = sourceRef('customers');
    const sorted = applyDvtSubstraitSort(pilot, [
      {
        fieldId: index.relations.get(index.rootId)!.fields[0]!.fieldId,
        direction: SortField_SortDirection.ASC_NULLS_LAST,
      },
    ]);
    const transform = applyDvtSubstraitSemanticDocument(
      transformNode(),
      encodeDvtSubstraitSemanticDocument(sorted)
    );
    const source = sourceNode('source', 'customers');
    const onApplyNodeDraft = vi.fn(() => ({ outcome: 'no_changes' as const }));
    await act(async () =>
      root.render(
        <CanvasRelationalTreeWorkbench
          transformNode={transform}
          nodes={[source, transform]}
          edges={[edge(source.id)]}
          copy={COPY}
          authoring={{ canEditNode: true, onApplyNodeDraft }}
        />
      )
    );
    const edit = container.querySelector<HTMLButtonElement>(
      '[data-slot="canvas-relational-card"] button[aria-label="Edit"]'
    );
    expect(edit).toBeTruthy();
    await act(async () => edit!.click());
    expect(container.querySelector('form select:not(:disabled)')).toBeTruthy();
    expect(onApplyNodeDraft).not.toHaveBeenCalled();
  });
});
