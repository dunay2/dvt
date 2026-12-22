/** Owned concern: discardable form state and dispatch to the existing draft command owner. */
import { useContext, useEffect, useRef, useState } from 'react';
import { initialValues, missingOperand, type OperatorFormValues } from './operatorFormValues';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import type { DvtSubstraitProjectionDraft } from '../canvasDvtSubstraitProjection';
import type { CanvasRelationalOperatorTool } from './OperatorTool';
import { operatorFormCopy } from './operatorFormCopy';
import { CanvasRelationAnalysisContext } from '../CanvasRelationAnalysisContext';
import { applySelectedUnaryTool } from './applySelectedUnaryTool';
import { useRelationRemoval } from '../useRelationRemoval';

export function useOperatorForm({
  tool,
  onChange,
  onClose,
  targetRelationId,
  onPendingChange,
}: Readonly<{
  tool: CanvasRelationalOperatorTool;
  draft: DvtSubstraitProjectionDraft;
  onChange: (draft: DvtSubstraitProjectionDraft) => void | boolean;
  onClose: () => void;
  targetRelationId?: string;
  onPendingChange?: (pending: boolean) => void;
}>) {
  const analysis = useContext(CanvasRelationAnalysisContext);
  const [revision] = useState(analysis?.revision);
  const lifetime = useRef(new AbortController());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);
  useEffect(() => () => onPendingChange?.(false), [onPendingChange]);
  const language = useApplicationLanguageStore((state) => state.language);
  const [values, setValues] = useState(() => initialValues(tool));
  const [error, setError] = useState(false);
  function accept(next: DvtSubstraitProjectionDraft) {
    if (onChange(next) === false) {
      setError(true);
      return;
    }
    onPendingChange?.(false);
    onClose();
  }
  const removal = useRelationRemoval(accept, !busy);
  const incomplete = missingOperand(tool, values);
  const intent = tool.active ? 'edit' : 'insert';
  const canSubmit = !busy && !incomplete;
  const commit = async () => {
    if (!canSubmit) return;
    if (!analysis || revision == null) return;
    if (!targetRelationId) return;
    setBusy(true);
    setError(false);
    const signal = lifetime.current.signal;
    try {
      const next = await applySelectedUnaryTool(analysis.session, {
        ...values,
        tool: tool.id,
        relationId: targetRelationId,
        expectedRevision: revision,
        intent,
        signal,
      });
      signal.throwIfAborted();
      accept(next);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };
  return {
    values,
    incomplete,
    error,
    busy,
    copy: operatorFormCopy[language],
    change: (patch: Partial<OperatorFormValues>) => {
      setValues((current) => ({ ...current, ...patch }));
      onPendingChange?.(true);
    },
    submit: () => {
      void commit();
    },
    removal,
    remove: () => {
      if (targetRelationId != null) removal.remove(targetRelationId);
    },
    cancel: () => {
      lifetime.current.abort();
      onPendingChange?.(false);
      onClose();
    },
  };
}

export type OperatorFormModel = ReturnType<typeof useOperatorForm>;
