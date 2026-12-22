/**
 * Owned concern: present Model composition and output through the canonical projection and command.
 * @baseline ADR-0064: sidecar names are not relation-type authority.
 * @decision Reuse shared node copy and omit absent secondary detail in the composition summary.
 * @consequence Cards and summaries agree without rewriting stored names or semantic data.
 * @version 1.0.0
 */
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { Database } from 'lucide-react';
import type { ReactNode } from 'react';

import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasModelOutputSample } from './CanvasModelOutputSample';
import { CanvasRelationOutputs } from './CanvasRelationOutputs';
import { projectCanvasModelComposition } from './canvasModelCompositionProjection';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { resolveCanvasRelationalNodeCopy } from './canvasRelationalNodePresentation';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import {
  CanvasStagedAnalysisProvider,
  type CanvasStagedAnalysisBinding,
} from './CanvasStagedAnalysisProvider';
import { CanvasRelationalTreeEditorFrame } from './CanvasRelationalTreeEditorFrame';
import { useCanvasInspectorEditing } from './canvasOperationInspectorPresentation';

export function CanvasModelOutputInspector({
  modelName,
  sqlOutput,
  root,
  draftAnalysis,
  copy,
  editable,
  onOutputChange,
  onPendingOutputChange,
  onClose,
}: Readonly<{
  modelName: string;
  sqlOutput?: ReactNode;
  root: CanvasRelationalTreeNode | null;
  draftAnalysis?: Readonly<{ binding: CanvasStagedAnalysisBinding; document: SubstraitDocument }>;
  copy: CanvasRelationalTreeWorkbenchCopy;
  editable: boolean;
  onOutputChange: (document: SubstraitDocument) => void | boolean;
  onPendingOutputChange: (pending: boolean) => void;
  onClose: () => void;
}>): JSX.Element {
  const relationId = root?.relationId;
  const language = useApplicationLanguageStore((state) => state.language);
  const labels = resolveCanvasSemanticEditorCopy(language);
  const [editing, setEditing] = useCanvasInspectorEditing(relationId);
  const output =
    relationId == null ? (
      <output>{copy.relationalTreeUnavailableMessage}</output>
    ) : (
      <>
        {root != null && !editing && (
          <CanvasModelOutputSample key={relationId} root={root} modelName={modelName} />
        )}
        <CanvasRelationOutputs
          modelRoot={root}
          relationId={relationId}
          disabled={!editable}
          onChange={onOutputChange}
          onPendingChange={onPendingOutputChange}
        />
      </>
    );

  return (
    <CanvasRelationalTreeEditorFrame
      operation="projection"
      label={modelName}
      relationId={relationId}
      hasExpression={false}
      onClose={onClose}
      dataSlot="canvas-model-output-inspector"
      initialTab="output"
      editing={editing && editable}
      onEdit={editable && relationId != null ? () => setEditing(true) : undefined}
      sqlOutput={sqlOutput}
      output={
        draftAnalysis == null ? (
          output
        ) : (
          <CanvasStagedAnalysisProvider {...draftAnalysis} scope={`${relationId}:model-output`}>
            {output}
          </CanvasStagedAnalysisProvider>
        )
      }
    >
      <h4 className="mb-2 text-xs font-semibold text-(--text-strong)">{labels.operations}</h4>
      {root == null ? (
        <output>{copy.relationalTreeUnavailableMessage}</output>
      ) : (
        <ModelOutputComposition root={root} copy={copy} />
      )}
    </CanvasRelationalTreeEditorFrame>
  );
}

function ModelOutputComposition({
  root,
  copy,
}: Readonly<{
  root: CanvasRelationalTreeNode;
  copy: CanvasRelationalTreeWorkbenchCopy;
}>): JSX.Element {
  return (
    <ol className="space-y-2" data-slot="canvas-model-composition-steps">
      {projectCanvasModelComposition(root).map((step, index) => {
        const presentation = resolveCanvasRelationalNodeCopy(step.node, copy);
        const Icon = step.kind === 'input' ? Database : presentation.presentation.icon;
        return (
          <li
            key={step.locator}
            data-kind={step.kind}
            data-step-operator={step.node.operator}
            className="flex items-start gap-3 rounded-md border border-(--border-subtle) bg-(--surface-elevated) px-3 py-2.5"
          >
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-(--border-default) text-[10px] text-(--text-muted)">
              {index + 1}
            </span>
            <Icon aria-hidden="true" className="mt-1 size-4 shrink-0 text-(--status-info)" />
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold text-(--text-strong)">
                {presentation.title}
              </span>
              {step.kind === 'input' || presentation.detail.length === 0 ? null : (
                <span className="block truncate text-[11px] text-(--text-muted)">
                  {presentation.detail}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
