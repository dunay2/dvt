/**
 * Owned concern: present output inclusion, alias and expression without owning mutations.
 * @baseline ADR-0064: hiding an output does not remove its canonical definition.
 * @decision Keep alias and formula distinct for both included and hidden calculations.
 * @consequence Users can identify a result before publishing it through the existing command.
 * @version 1.0.0
 */
import { useId } from 'react';
import { GripVertical } from 'lucide-react';
import type { DragEventHandler, KeyboardEventHandler } from 'react';
import { Input } from '../../components/ui/input';
import type { CanvasViewCopy } from './canvasCopy.types';
import type { PresentedSlot } from './canvasWindowAlias';
import type { CanvasInspectorNodeDraftErrorCode } from './canvasInspectorAuthoringErrorCodes';
import { formatCanvasInspectorNodeDraftError } from './canvasCopyFormatting';
import { FieldInclusionToggle } from '../../components/inspector/FieldInclusionToggle';
import { canAcceptWorkbenchFieldBlur } from '../../components/workbench/workbenchFieldBlur';
import { formatCanvasOutputType } from './canvasOutputTypeLabel';

export function RelationOutputRow({
  field,
  disabled,
  busy = false,
  copy,
  name,
  error,
  onNameChange,
  onInclude,
  onRename,
  draggable,
  dropPlacement,
  reorderLabel,
  reorderHint,
  inclusionLabel,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onKeyDown,
  orderingOnly = false,
}: Readonly<{
  field: PresentedSlot;
  disabled: boolean;
  busy?: boolean;
  copy: CanvasViewCopy;
  name: string;
  error: CanvasInspectorNodeDraftErrorCode | null;
  onNameChange: (name: string) => void;
  onInclude: (included: boolean) => void;
  onRename: (name: string) => void;
  draggable: boolean;
  dropPlacement?: 'before' | 'after';
  reorderLabel: string;
  reorderHint: string;
  inclusionLabel: string;
  onDragStart: DragEventHandler<HTMLDivElement>;
  onDragEnd: DragEventHandler<HTMLDivElement>;
  onDragOver: DragEventHandler<HTMLDivElement>;
  onDragLeave: DragEventHandler<HTMLDivElement>;
  onDrop: DragEventHandler<HTMLDivElement>;
  onKeyDown: KeyboardEventHandler<HTMLDivElement>;
  orderingOnly?: boolean;
}>) {
  const errorId = useId();
  const inclusionName = field.expression == null ? name : `${name}: ${field.expression}`;
  return (
    <div
      data-slot="relation-output-field"
      data-field-id={field.output?.fieldId ?? field.key}
      data-drop-placement={dropPlacement}
      draggable={draggable && !busy}
      tabIndex={draggable ? 0 : undefined}
      aria-label={draggable ? `${reorderLabel}: ${name}` : undefined}
      title={draggable ? reorderHint : undefined}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onKeyDown={onKeyDown}
      className="relative rounded-md"
    >
      {dropPlacement == null ? null : (
        <span
          data-slot="relation-output-drop-indicator"
          aria-hidden="true"
          className={`pointer-events-none absolute left-1 right-1 z-10 h-0.5 bg-(--status-info) ${dropPlacement === 'before' ? 'top-0' : 'bottom-0'}`}
        />
      )}
      <div className="flex items-center gap-2">
        {draggable ? (
          <GripVertical
            data-slot="relation-output-drag-handle"
            aria-hidden="true"
            className="size-4 shrink-0 cursor-grab text-(--text-muted)"
          />
        ) : null}
        {orderingOnly ? (
          <span className="min-w-0 flex-1 truncate">
            {field.outputAlias ? `${field.outputAlias} · ${field.name}` : field.name}
          </span>
        ) : (
          <>
            <FieldInclusionToggle
              slot="relation-output-toggle"
              fieldName={field.name}
              included={field.output != null}
              disabled={disabled}
              busy={busy}
              label={`${inclusionLabel}: ${inclusionName}`}
              title={inclusionLabel}
              onChange={onInclude}
            />
            <div className="min-w-0 flex-1">
              <Input
                aria-label={name}
                value={name}
                disabled={disabled || field.output == null}
                aria-invalid={error == null ? undefined : true}
                aria-describedby={error == null ? undefined : errorId}
                onChange={(event) => onNameChange(event.currentTarget.value)}
                onBlur={(event) => {
                  if (canAcceptWorkbenchFieldBlur(event.currentTarget, event.relatedTarget))
                    onRename(event.currentTarget.value);
                }}
              />
              {field.expression != null ? (
                <code
                  data-slot="relation-output-expression"
                  className="block wrap-break-word text-xs text-(--text-muted)"
                >
                  {field.outputAlias
                    ? `${field.outputAlias} · ${field.expression}`
                    : field.expression}
                </code>
              ) : null}
            </div>
          </>
        )}
        <span className="shrink-0 text-xs text-(--text-muted)">
          {formatCanvasOutputType(field.schema.type, copy.inspectorOutputAllowsNullLabel)}
        </span>
      </div>
      {error == null ? null : (
        <p id={errorId} role="alert" className="text-xs text-red-400">
          {formatCanvasInspectorNodeDraftError(error, copy)}
        </p>
      )}
    </div>
  );
}
