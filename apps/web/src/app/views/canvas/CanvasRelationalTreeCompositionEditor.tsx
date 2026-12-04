/** Own the JOIN/CROSS/SET inspector frame and its independent pending form channels. */
import type { Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { usePendingRelationEdits } from './usePendingRelationEdits';
import { useSelectedRelation } from './useSelectedRelation';
import { CanvasRelationalTreeEditorFrame } from './CanvasRelationalTreeEditorFrame';
import { canvasJoinOperationForType } from './canvasRelationalTreeJoinType';
import { CanvasCalculatedRelationOutputs } from './CanvasCalculatedRelationOutputs';
import type { CanvasRelationalOperation } from './canvasRelationalOperationChoices';
import {
  CanvasRelationalTreeOperationEditor,
  type CanvasRelationalTreeOperationEditorProps,
} from './CanvasRelationalTreeOperationEditor';

export type CanvasRelationalTreeCompositionEditorProps = Omit<
  CanvasRelationalTreeOperationEditorProps,
  'cross' | 'set'
> &
  Readonly<{
    operation: CanvasRelationalOperation;
    expanded: boolean;
    onClose: () => void;
    onSelectRelation?: (relationId: string) => void;
  }>;

function compositionPresentation(
  selected: Rel['relType'] | undefined,
  operation: CanvasRelationalOperation
) {
  const cross = selected?.case === 'cross';
  const set = selected?.case === 'set';
  const join = selected?.case === 'join';
  return {
    cross,
    set,
    join,
    visible: join || cross || set,
    operation: join ? canvasJoinOperationForType(selected.value.type) : operation,
  };
}

export function CanvasRelationalTreeCompositionEditor(
  props: CanvasRelationalTreeCompositionEditorProps
): JSX.Element {
  const [setPropertiesPending, setOutputsPending] = usePendingRelationEdits(
    props.onPendingConditionChange
  );
  const selection = useSelectedRelation(props.selectedRelationId);
  const presentation = compositionPresentation(selection?.relation.relType, props.operation);
  return (
    <CanvasRelationalTreeEditorFrame
      operation={presentation.operation}
      relationId={props.selectedRelationId}
      hasExpression={presentation.join}
      draftSql={presentation.join}
      hidden={!presentation.visible || !props.expanded}
      onClose={props.onClose}
      output={
        props.selectedRelationId == null ? null : (
          <CanvasCalculatedRelationOutputs
            key={props.selectedRelationId}
            relationId={props.selectedRelationId}
            onChange={props.onChangeJoinDraft}
            onPendingChange={setOutputsPending}
            onSaved={props.onSelectRelation}
            allowCalculatedFields={presentation.join}
          />
        )
      }
    >
      <CanvasRelationalTreeOperationEditor
        {...props}
        cross={presentation.cross}
        set={presentation.set}
        onPendingConditionChange={setPropertiesPending}
      />
    </CanvasRelationalTreeEditorFrame>
  );
}
