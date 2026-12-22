/** Bind the output form to a producer snapshot, never to the mutable workbench session. */
import { canonicalConsumer } from './canvasCanonicalInsertion';
import { resolveCanonicalEditingDocument } from './canvasConfiguredConsumers';
import type { CanvasConnection } from './canvasEdgeInsertion';
import { CanvasEdgeTransformAction } from './CanvasEdgeTransformAction';
import { useMemo } from 'react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import {
  CanvasStagedAnalysisProvider,
  type CanvasStagedAnalysisBinding,
} from './CanvasStagedAnalysisProvider';
import {
  StagedUnaryForm,
  type ConfigurableStagedOperation,
} from './CanvasStagedUnaryOperationInspector';
import { resolveCanvasStagedProducerDocument } from './canvasStagedOperationDocument';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';

type Model = ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;

function useProducerDocument(model: Model, edge: CanvasConnection) {
  const producer = edge.producer;
  const { analysis, insertion } = model.session;
  const { stagedOperations, pendingSources } = insertion.snapshot;
  const canonical = analysis?.document ?? null;
  const internal = canonicalConsumer(insertion.snapshot, edge);
  return useMemo(
    () =>
      internal
        ? resolveCanonicalEditingDocument(canonical, stagedOperations)
        : resolveCanvasStagedProducerDocument({
            relationId: producer,
            canonical,
            operations: stagedOperations,
            sources: pendingSources,
          }),
    [producer, internal, canonical, stagedOperations, pendingSources]
  );
}

export function CanvasOutputInsertion({
  model,
  binding,
  edge,
  kind,
  title,
  onChange,
  onClose,
}: Readonly<{
  model: Model;
  binding: CanvasStagedAnalysisBinding;
  edge: CanvasConnection;
  kind: ConfigurableStagedOperation | 'field_transform';
  title: string;
  onChange: (document: SubstraitDocument) => boolean;
  onClose: () => void;
}>) {
  const document = useProducerDocument(model, edge);
  const producer = edge.producer;
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = resolveCanvasSemanticEditorCopy(language).connections;
  const unavailable = (
    <p role="status" className="text-sm">
      {labels.missingFields}
    </p>
  );
  if (!document) return unavailable;
  return (
    <CanvasStagedAnalysisProvider scope={producer} document={document} binding={binding}>
      {kind === 'field_transform' ? (
        <CanvasEdgeTransformAction producer={producer} onChange={onChange} onClose={onClose} />
      ) : (
        <StagedUnaryForm
          operation={kind}
          targetRelationId={producer}
          title={title}
          onChange={onChange}
          onClose={onClose}
        />
      )}
    </CanvasStagedAnalysisProvider>
  );
}
