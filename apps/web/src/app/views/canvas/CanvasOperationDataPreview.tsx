/** Bind the selected relation to the existing protected sample query. */
import './canvasSemanticEditor.css';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasSelectedOperationData } from './CanvasSelectedOperationData';
import { useCanvasModelDataQuery } from './useCanvasModelDataQuery';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import {
  CanvasOperationPreviewContext,
  type CanvasOperationPreviewPorts,
  type OperationSelection,
  type SampleSurface,
} from './canvasOperationSample';
export type { CanvasOperationPreviewPorts } from './canvasOperationSample';

export function CanvasOperationPreviewProvider({
  ports: transport,
  scope,
  selection,
  children,
  ...state
}: Readonly<{
  ports?: CanvasOperationPreviewPorts;
  selection: OperationSelection;
  scope?: Pick<
    CanvasOperationPreviewPorts,
    | 'sourceOutputFieldsByRelationId'
    | 'connectedModelRelationIds'
    | 'inputRevision'
    | 'unavailableRelationIds'
  >;
  nodeId: string;
  semanticDigest: string | null;
  outputPlanRelationIds: ReadonlySet<string>;
  canEditModel: boolean;
  unapplied: boolean;
  children: ReactNode;
}>): JSX.Element {
  const ports = transport == null ? undefined : { ...transport, ...scope };
  const [requested, setRequested] = useState<string | null>(null);
  const language = useApplicationLanguageStore((value) => value.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const previewCopy = {
    ...copy,
    previewEmpty: copy.operationPreviewEmpty,
    failed: copy.operationPreviewFailed,
  };
  const selected = selection.node;
  const admitted = (id: string) =>
    state.outputPlanRelationIds.has(id) && !ports?.unavailableRelationIds?.has(id);
  const data = useCanvasModelDataQuery({
    ...state,
    canvasId: ports?.canvasId ?? '',
    query: ports?.query,
    preparePreview: ports?.preparePreview,
    relationId: selected?.relationId ?? undefined,
    copy: previewCopy,
    blocked: state.unapplied,
    inputRevision: ports?.inputRevision,
  });
  const { reset } = data;
  const invalid =
    requested != null &&
    (requested !== selected?.relationId || !data.available || !admitted(requested));
  useLayoutEffect(() => {
    if (!invalid) return;
    setRequested(null);
    reset();
  }, [invalid, reset]);
  useLayoutEffect(() => {
    setRequested(null);
    reset();
  }, [ports?.canvasId, state.nodeId, state.semanticDigest, ports?.inputRevision, reset]);

  function execute(relationId: string, surface: SampleSurface = 'drawer'): void {
    if (!data.available || !admitted(relationId)) return;
    if (selected?.relationId !== relationId) selection.select(relationId);
    if (surface === 'drawer') ports?.onOpenData?.();
    setRequested(relationId);
    void data.load(relationId);
  }
  const current =
    requested != null && !invalid
      ? {
          ...data,
          stale: data.sample != null && data.sample.semanticPlanSha256 !== state.semanticDigest,
        }
      : null;
  const result =
    current != null && requested != null ? { relationId: requested, data: current } : null;
  return (
    <CanvasOperationPreviewContext.Provider
      value={
        ports == null
          ? null
          : { ...ports, ...state, execute, available: data.available, current: result }
      }
    >
      {children}
      {ports?.dataHost != null
        ? createPortal(
            <CanvasSelectedOperationData selection={selection} data={current} copy={previewCopy} />,
            ports.dataHost
          )
        : null}
    </CanvasOperationPreviewContext.Provider>
  );
}
