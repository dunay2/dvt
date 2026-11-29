/** Owned concern: render Canvas draft save status without owning toolbar or graph layout. */
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { cn } from '../../components/ui/utils';
import { canvasChromeClasses, resolveCanvasDraftStatusClassName } from './canvasChromeTokens';
import { canvasViewCopy } from './copy';
import type { CanvasDraftStatusState } from './canvasDraftStatusState';

export function CanvasDraftStatusIndicator({
  status,
  slot,
  className,
  appearance,
}: Readonly<{
  status: Pick<CanvasDraftStatusState, 'label' | 'tone'>;
  slot: string;
  className?: string;
  appearance: 'badge' | 'text';
}>): JSX.Element {
  const label = { 'data-slot': slot, 'data-tone': status.tone, children: status.label };
  return appearance === 'badge' ? (
    <Badge {...label} variant="outline" className={className} />
  ) : (
    <span {...label} role="status" className={className} />
  );
}

type CanvasDraftSaveStatusProps = {
  draftStatusState: CanvasDraftStatusState;
  onReloadLatestDraft: () => void;
};

export function CanvasDraftSaveStatus({
  draftStatusState,
  onReloadLatestDraft,
}: CanvasDraftSaveStatusProps): JSX.Element {
  const statusBadge = (
    <CanvasDraftStatusIndicator
      status={draftStatusState}
      slot="canvas-draft-save-status"
      appearance="badge"
      className={cn(
        canvasChromeClasses.statusBadge,
        resolveCanvasDraftStatusClassName(draftStatusState.tone)
      )}
    />
  );

  if (!draftStatusState.showReloadAction) {
    return statusBadge;
  }

  return (
    <div className="flex items-center gap-2">
      {statusBadge}
      <Button
        type="button"
        variant={draftStatusState.tone === 'danger' ? 'destructive' : 'outline'}
        size="sm"
        onClick={onReloadLatestDraft}
        className="h-8 px-3 text-xs"
      >
        {canvasViewCopy.reloadLatestDraftLabel}
      </Button>
    </div>
  );
}
