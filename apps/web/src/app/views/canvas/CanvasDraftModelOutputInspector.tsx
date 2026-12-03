/** Inspect the terminal producer and show SQL from the applied output when current. */
import { indexSubstraitRelations } from '@dvt/substrait-analysis';
import { useMemo, type ComponentProps } from 'react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasModelOutputInspector } from './CanvasModelOutputInspector';
import { CanvasModelSqlOutput } from './CanvasModelSqlOutput';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { CanvasOperationInspectorTabs } from './canvasOperationInspectorPresentation';
import { buildCanvasRelationalTreeRelation } from './canvasRelationalTreeRelationProjection';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { CanvasRelationalTreeAuthoringDto } from './canvasRelationalTreeAuthoringView';
import { resolveCanvasStagedProducerDocument } from './canvasStagedOperationDocument';
import type { CanvasTransformSqlQueryBinding } from '../../ports/canvasTransformSql';
import type { CanvasRelationalTreeSqlInspection } from './canvasRelationalTreeSessionActionsModel';

export function CanvasDraftModelOutputInspector({
  data,
  canonicalRoot,
  codeProjection,
  sqlInspection,
  ...inspector
}: Omit<
  ComponentProps<typeof CanvasModelOutputInspector>,
  'modelName' | 'root' | 'editable' | 'sqlOutput' | 'draftAnalysis'
> &
  Readonly<{
    data: CanvasRelationalTreeAuthoringDto;
    canonicalRoot: CanvasRelationalTreeNode | null;
    codeProjection?: CanvasTransformSqlQueryBinding;
    sqlInspection: CanvasRelationalTreeSqlInspection;
  }>): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasViewCopy(language);
  const { outputRelationId, draft, stagedOperations, pendingSources } = data;
  const terminal = useMemo(() => {
    if (outputRelationId == null) return { root: null };
    if (canonicalRoot?.relationId === outputRelationId) return { root: canonicalRoot };
    const document = resolveCanvasStagedProducerDocument({
      relationId: outputRelationId,
      canonical: draft,
      operations: stagedOperations,
      sources: pendingSources,
    });
    if (document == null) return { root: null };
    const indexed = indexSubstraitRelations(document);
    if (!indexed.ok || indexed.index.rootId !== outputRelationId) return { root: null };
    return {
      root: buildCanvasRelationalTreeRelation({ index: indexed.index, digest: outputRelationId }),
      document,
    };
  }, [canonicalRoot, draft, outputRelationId, pendingSources, stagedOperations]);
  const draftAnalysis =
    terminal.document == null
      ? undefined
      : { binding: data.analysisBinding, document: terminal.document };
  const sqlMessages = {
    unapplied: copy.inspectorModelSqlApplyHint,
    blocked: copy.inspectorModelSqlPendingHint,
    saving: copy.savingDraftLabel,
    unavailable: copy.inspectorModelSqlNoAppliedOutput,
  };
  return (
    <CanvasOperationInspectorTabs>
      <CanvasModelOutputInspector
        {...inspector}
        modelName={data.transformNode.name}
        root={terminal.root}
        draftAnalysis={draftAnalysis}
        editable={false}
        sqlOutput={
          sqlInspection === 'saved' ? (
            <CanvasModelSqlOutput
              transformNode={data.transformNode}
              nodes={data.nodes}
              edges={data.edges}
              codeProjection={codeProjection}
            />
          ) : (
            <output>{sqlMessages[sqlInspection]}</output>
          )
        }
      />
    </CanvasOperationInspectorTabs>
  );
}
