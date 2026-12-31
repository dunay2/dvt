/** Use the existing Transform transaction inside the isolated insertion session. */
import { useContext, useEffect, useRef, useState } from 'react';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { Button } from '../../components/ui/button';
import { DialogFooter } from '../../components/ui/dialog';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import { insertSelectedRelationTransform } from './canvasSelectedRelationTransform';

export function CanvasEdgeTransformAction({
  producer,
  onChange,
  onClose,
}: Readonly<{
  producer: string;
  onChange: (next: SubstraitDocument) => boolean;
  onClose: () => void;
}>) {
  const analysis = useContext(CanvasRelationAnalysisContext);
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = resolveCanvasSemanticEditorCopy(language).connections;
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function confirm() {
    if (!analysis) return;
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setBusy(true);
    try {
      const next = await insertSelectedRelationTransform(analysis.session, {
        relationId: producer,
        expectedRevision: analysis.revision,
        signal,
      });
      signal.throwIfAborted();
      if (onChange(next.document)) onClose();
    } catch {
      if (!signal.aborted) setFailed(true);
    } finally {
      pending.current = null;
      if (!signal.aborted) setBusy(false);
    }
  }
  return (
    <>
      {failed && <p role="alert">{labels.rejected}</p>}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          {labels.cancel}
        </Button>
        <Button
          disabled={busy || !analysis}
          onClick={() => void confirm()}
          data-slot="canvas-insert-accept"
        >
          {labels.confirm}
        </Button>
      </DialogFooter>
    </>
  );
}
