/** Owned concern: render the typed applied inspector without deciding operation support. */
import type { CanonicalNode } from '../../../types/canonical';
import type { CanvasRelationalTreeWorkbenchCopy } from '../canvasRelationalTreeWorkbench.types';
import { CanvasRelationalTreeEditorFrame } from '../CanvasRelationalTreeEditorFrame';
import { CanvasRelationalExpressionTree } from '../CanvasRelationalExpressionTree';
import { CanvasRelationalCrossNotice } from '../CanvasRelationalCrossNotice';
import type { RelationalInspection } from './inspectionModel';
import { CanvasRelationFields } from '../CanvasRelationFields';
import type { ReactNode } from 'react';
import { useInspectedOperator } from '../useSelectedRelationTool';
import { JoinConditionSummary } from './JoinConditionSummary';

type InspectionContentProps = Readonly<{
  inspection: RelationalInspection;
  transformNode: CanonicalNode;
  copy: CanvasRelationalTreeWorkbenchCopy;
}>;

function InspectionContent({
  inspection,
  transformNode,
  copy,
}: InspectionContentProps): JSX.Element | null {
  switch (inspection.kind) {
    case 'source':
      return null;
    case 'join':
      return (
        <JoinConditionSummary relationId={inspection.relationId} transformNode={transformNode} />
      );
    case 'summary':
      return <p className="text-xs text-(--text-default)">{inspection.text}</p>;
    case 'unsupported':
      return <p className="text-xs text-(--text-muted)">{copy.operationUnsupportedLabel}</p>;
    case 'cross':
      return <CanvasRelationalCrossNotice />;
    case 'expressions':
      return (
        <CanvasRelationalExpressionTree
          transformNode={transformNode}
          relationId={inspection.relationId}
          showSummary
        />
      );
  }
}

function inspectionOutput(inspection: RelationalInspection, sourceOutput: ReactNode): ReactNode {
  if (inspection.relationId == null || inspection.kind === 'unsupported') return null;
  if (inspection.kind === 'source') return sourceOutput;
  return <CanvasRelationFields relationId={inspection.relationId} />;
}

export function RelationalInspectionPanel({
  inspection,
  onClose,
  onEdit,
  sourceOutput,
  branches,
  sqlOutput,
  ...content
}: Readonly<{
  inspection: RelationalInspection | null;
  transformNode: CanonicalNode;
  copy: CanvasRelationalTreeWorkbenchCopy;
  onClose: () => void;
  onEdit?: () => void;
  sourceOutput?: ReactNode;
  branches?: ReactNode;
  sqlOutput?: ReactNode;
}>): JSX.Element | null {
  const tool = useInspectedOperator(inspection);
  if (inspection == null) return null;
  const output = inspectionOutput(inspection, sourceOutput);
  return (
    <CanvasRelationalTreeEditorFrame
      operation={inspection.operation}
      label={inspection.kind === 'source' ? inspection.label : undefined}
      relationId={inspection.relationId}
      hasExpression={inspection.kind === 'expressions' || inspection.kind === 'join'}
      readOnly
      restriction={tool?.restriction}
      onEdit={inspection.kind === 'unsupported' || tool?.enabled === false ? undefined : onEdit}
      onClose={onClose}
      output={output}
      sqlOutput={sqlOutput}
      initialTab={inspection.kind === 'source' ? 'output' : 'properties'}
    >
      <InspectionContent inspection={inspection} {...content} />
      {branches}
    </CanvasRelationalTreeEditorFrame>
  );
}
