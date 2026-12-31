/** Offer the admitted outputs of this Flow through the same command as the plan bar. */
import { useContext } from 'react';
import { Button } from '../../components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../../components/ui/dialog';
import { FlowOutputPickerContext } from './useFlowOutputReview';
import type { CanvasPreviewOutputCandidate } from './canvasPlanReadiness';
import type { CanvasViewCopy } from './canvasCopy.types';

export function CanvasOutputPicker({
  outputs,
  choose,
  copy,
}: Readonly<{
  outputs: readonly CanvasPreviewOutputCandidate[];
  choose: (id: string) => void;
  copy: CanvasViewCopy;
}>) {
  const close = useContext(FlowOutputPickerContext);
  if (!close || outputs.length < 2) return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent data-slot="flow-output-picker">
        <DialogTitle>{copy.previewChooseOutputAction}</DialogTitle>
        <DialogDescription>{copy.previewChooseOutputMessage}</DialogDescription>
        <div className="flex max-h-[50dvh] flex-col gap-2 overflow-auto">
          {outputs.map(({ id, name }) => (
            <Button
              key={id}
              type="button"
              variant="outline"
              className="min-w-0 justify-start"
              onClick={() => {
                close();
                choose(id);
              }}
            >
              <span className="truncate">{name}</span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
