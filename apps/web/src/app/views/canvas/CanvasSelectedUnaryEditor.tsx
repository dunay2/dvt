/** Present one selected unary operation through the shared command form. */
import { resolveCanvasRelationalOperationPresentation } from './canvasRelationalOperationPresentation';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { DvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjection';
import { useSelectedRelationTool } from './useSelectedRelationTool';
import { CanvasRelationalTreeEditorFrame } from './CanvasRelationalTreeEditorFrame';
import { CanvasRelationalTreeOperatorForm } from './CanvasRelationalTreeOperatorForm';
import type { CanvasRelationalOperatorTool } from './relational-operator-form/OperatorTool';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasRelationalOperation } from './canvasRelationalOperationChoices';
import { CanvasRelationalExpressionTree } from './CanvasRelationalExpressionTree';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { CanvasRelationOutputs } from './CanvasRelationOutputs';
import { usePendingRelationEdits } from './usePendingRelationEdits';
import { relationExpressionRefs } from './canvasRelationalTreeRelationProjection';
import { useSelectedRelation } from './useSelectedRelation';

export function CanvasSelectedUnaryEditor({
  draft,
  operation,
  relationId,
  onChange,
  onClose,
  onPendingChange,
  transformNode,
  modelOperation,
}: Readonly<{
  draft: DvtSubstraitProjectionDraft;
  operation: CanvasRelationalOperatorTool['id'];
  transformNode?: CanonicalNode;
  modelOperation?: CanvasRelationalOperation;
  relationId: string;
  onChange: (draft: DvtSubstraitProjectionDraft) => void;
  onClose: () => void;
  onPendingChange?: (pending: boolean) => void;
}>): JSX.Element | null {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const selected = useSelectedRelationTool(relationId, operation, 'edit');
  const target = useSelectedRelation(relationId);
  const [setPropertiesPending, setOutputsPending] = usePendingRelationEdits(onPendingChange);
  if (target == null) return null;
  const hasExpression =
    transformNode != null &&
    relationExpressionRefs(target.relation).some((ref) => ref.slot !== 'sort-key');
  const title =
    resolveCanvasViewCopy(language)[
      resolveCanvasRelationalOperationPresentation(operation).labelKey
    ];
  return (
    <CanvasRelationalTreeEditorFrame
      key={relationId}
      hasExpression={hasExpression}
      readOnly={false}
      operation={operation}
      relationId={relationId}
      onClose={onClose}
      output={
        <CanvasRelationOutputs
          relationId={relationId}
          disabled={false}
          onChange={onChange}
          onPendingChange={setOutputsPending}
        />
      }
    >
      {!hasExpression ? null : (
        <CanvasRelationalExpressionTree
          transformNode={transformNode}
          draft={draft}
          operation={modelOperation}
          relationId={relationId}
        />
      )}
      <div className="min-h-0 overflow-auto p-3">
        {selected == null ? null : selected.tool.enabled ? (
          <CanvasRelationalTreeOperatorForm
            key={`${relationId}:${selected.analysis.revision}`}
            inline
            tool={selected.tool}
            draft={draft}
            targetRelationId={relationId}
            title={title}
            onChange={onChange}
            onClose={onClose}
            onPendingChange={setPropertiesPending}
          />
        ) : (
          <p role="status" data-slot="canvas-operation-restriction">
            {selected.tool.restriction
              ? copy.operatorRestrictions[selected.tool.restriction]
              : copy.inspectionOnly}
          </p>
        )}
      </div>
    </CanvasRelationalTreeEditorFrame>
  );
}
